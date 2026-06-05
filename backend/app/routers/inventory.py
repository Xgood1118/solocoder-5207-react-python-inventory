from fastapi import APIRouter, HTTPException, Query
from datetime import datetime

from ..models import (
    RestockRequest, RestockRecord, AdjustRequest, InventoryLog,
    LogOperation, ApprovalStatus, InventoryOrder, InventoryItem,
    PurchaseOrder, PurchaseOrderItem
)
from ..storage import store, generate_id

router = APIRouter(prefix="/api", tags=["inventory"])

PURCHASE_APPROVAL_AMOUNT = 10000


@router.post("/restock", response_model=RestockRecord)
async def restock(restock_data: RestockRequest):
    warehouse = await store.get_warehouse(restock_data.warehouse_id)
    if not warehouse:
        raise HTTPException(status_code=404, detail="Warehouse not found")

    sku = await store.get_sku(restock_data.sku)
    if not sku:
        raise HTTPException(status_code=404, detail="SKU not found")

    if sku.frozen:
        raise HTTPException(status_code=409, detail="SKU is frozen for inventory")

    if restock_data.quantity <= 0:
        raise HTTPException(status_code=400, detail="Quantity must be positive")

    volume_needed = restock_data.quantity * sku.volume_per_unit
    new_capacity = warehouse.current_capacity + volume_needed
    if new_capacity > warehouse.max_capacity:
        raise HTTPException(
            status_code=400,
            detail=f"Warehouse capacity exceeded. Need {volume_needed}m3, remaining {warehouse.max_capacity - warehouse.current_capacity}m3"
        )

    needs_approval = (restock_data.quantity * restock_data.unit_cost) >= PURCHASE_APPROVAL_AMOUNT
    status = ApprovalStatus.PENDING if needs_approval else ApprovalStatus.APPROVED

    record = RestockRecord(
        id=generate_id(),
        warehouse_id=restock_data.warehouse_id,
        sku=restock_data.sku,
        quantity=restock_data.quantity,
        supplier=restock_data.supplier,
        operator=restock_data.operator,
        unit_cost=restock_data.unit_cost,
        status=status,
        create_time=datetime.now()
    )

    await store.add_restock(record)

    if not needs_approval:
        async with store.row_lock(restock_data.sku, restock_data.warehouse_id):
            current_qty = sku.stock.get(restock_data.warehouse_id, 0)
            new_stock = sku.stock.copy()
            new_stock[restock_data.warehouse_id] = current_qty + restock_data.quantity
            await store.update_sku(restock_data.sku, {"stock": new_stock})

            async with store._global_lock:
                store._warehouses[restock_data.warehouse_id] = warehouse.model_copy(
                    update={"current_capacity": new_capacity}
                )

            log = InventoryLog(
                id=generate_id(),
                sku=restock_data.sku,
                warehouse_id=restock_data.warehouse_id,
                delta=restock_data.quantity,
                reason=f"restock from {restock_data.supplier}",
                operator=restock_data.operator,
                operation=LogOperation.RESTOCK,
                timestamp=datetime.now(),
                related_id=record.id
            )
            await store.add_inventory_log(log)

    return record


@router.get("/restocks", response_model=list[RestockRecord])
async def get_restocks(status: ApprovalStatus | None = None):
    restocks = await store.get_all_restocks()
    if status:
        restocks = [r for r in restocks if r.status == status]
    return restocks


@router.post("/restocks/{restock_id}/approve", response_model=RestockRecord)
async def approve_restock(restock_id: str, approver: str):
    restock = await store.get_restock(restock_id)
    if not restock:
        raise HTTPException(status_code=404, detail="Restock not found")
    if restock.status != ApprovalStatus.PENDING:
        raise HTTPException(status_code=400, detail="Restock not pending")

    sku = await store.get_sku(restock.sku)
    warehouse = await store.get_warehouse(restock.warehouse_id)

    async with store.row_lock(restock.sku, restock.warehouse_id):
        current_qty = sku.stock.get(restock.warehouse_id, 0)
        new_stock = sku.stock.copy()
        new_stock[restock.warehouse_id] = current_qty + restock.quantity
        await store.update_sku(restock.sku, {"stock": new_stock})

        volume_needed = restock.quantity * sku.volume_per_unit
        async with store._global_lock:
            store._warehouses[restock.warehouse_id] = warehouse.model_copy(
                update={"current_capacity": warehouse.current_capacity + volume_needed}
            )

        log = InventoryLog(
            id=generate_id(),
            sku=restock.sku,
            warehouse_id=restock.warehouse_id,
            delta=restock.quantity,
            reason=f"restock from {restock.supplier}",
            operator=restock.operator,
            operation=LogOperation.RESTOCK,
            timestamp=datetime.now(),
            related_id=restock_id
        )
        await store.add_inventory_log(log)

    updated = await store.update_restock_status(restock_id, ApprovalStatus.APPROVED, approver)
    return updated


@router.post("/restocks/{restock_id}/reject", response_model=RestockRecord)
async def reject_restock(restock_id: str, approver: str):
    restock = await store.get_restock(restock_id)
    if not restock:
        raise HTTPException(status_code=404, detail="Restock not found")
    if restock.status != ApprovalStatus.PENDING:
        raise HTTPException(status_code=400, detail="Restock not pending")

    updated = await store.update_restock_status(restock_id, ApprovalStatus.REJECTED, approver)
    return updated


@router.post("/adjust")
async def adjust_inventory(adjust_data: AdjustRequest):
    warehouse = await store.get_warehouse(adjust_data.warehouse_id)
    if not warehouse:
        raise HTTPException(status_code=404, detail="Warehouse not found")

    sku = await store.get_sku(adjust_data.sku)
    if not sku:
        raise HTTPException(status_code=404, detail="SKU not found")

    if sku.frozen:
        raise HTTPException(status_code=409, detail="SKU is frozen for inventory")

    async with store.row_lock(adjust_data.sku, adjust_data.warehouse_id):
        current_qty = sku.stock.get(adjust_data.warehouse_id, 0)
        new_qty = current_qty + adjust_data.quantity

        if new_qty < 0:
            raise HTTPException(status_code=400, detail="Cannot have negative inventory")

        if adjust_data.quantity > 0:
            volume_needed = adjust_data.quantity * sku.volume_per_unit
            if warehouse.current_capacity + volume_needed > warehouse.max_capacity:
                raise HTTPException(status_code=400, detail="Warehouse capacity exceeded")

        new_stock = sku.stock.copy()
        new_stock[adjust_data.warehouse_id] = new_qty
        await store.update_sku(adjust_data.sku, {"stock": new_stock})

        volume_change = adjust_data.quantity * sku.volume_per_unit
        async with store._global_lock:
            store._warehouses[adjust_data.warehouse_id] = warehouse.model_copy(
                update={"current_capacity": warehouse.current_capacity + volume_change}
            )

        log = InventoryLog(
            id=generate_id(),
            sku=adjust_data.sku,
            warehouse_id=adjust_data.warehouse_id,
            delta=adjust_data.quantity,
            reason=f"{adjust_data.reason}: {adjust_data.remark or ''}",
            operator=adjust_data.operator,
            operation=LogOperation.ADJUST,
            timestamp=datetime.now()
        )
        await store.add_inventory_log(log)

    return {"success": True, "new_quantity": new_qty}


@router.post("/inventory/start")
async def start_inventory(warehouse_id: str, operator: str):
    warehouse = await store.get_warehouse(warehouse_id)
    if not warehouse:
        raise HTTPException(status_code=404, detail="Warehouse not found")

    skus = await store.get_all_skus()
    items = []
    for sku in skus:
        qty = sku.stock.get(warehouse_id, 0)
        items.append(InventoryItem(
            sku=sku.sku,
            expected_qty=qty,
            actual_qty=None,
            difference=None
        ))
        await store.update_sku(sku.sku, {"frozen": True})

    order = InventoryOrder(
        id=generate_id(),
        warehouse_id=warehouse_id,
        status=ApprovalStatus.PENDING,
        items=items,
        operator=operator,
        create_time=datetime.now()
    )

    await store.add_inventory_order(order)
    return order


@router.post("/inventory/{order_id}/submit")
async def submit_inventory(order_id: str, actual_counts: list[dict]):
    order = await store.get_inventory_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Inventory order not found")

    actual_map = {item["sku"]: item["actual_qty"] for item in actual_counts}

    updated_items = []
    for item in order.items:
        actual_qty = actual_map.get(item.sku, item.expected_qty)
        difference = actual_qty - item.expected_qty
        updated_items.append(InventoryItem(
            sku=item.sku,
            expected_qty=item.expected_qty,
            actual_qty=actual_qty,
            difference=difference
        ))

    await store.update_inventory_order(order_id, {
        "items": updated_items,
        "submit_time": datetime.now()
    })

    return {"order_id": order_id, "items": updated_items}


@router.post("/inventory/{order_id}/approve")
async def approve_inventory(order_id: str, approver: str):
    order = await store.get_inventory_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Inventory order not found")
    if order.status != ApprovalStatus.PENDING:
        raise HTTPException(status_code=400, detail="Inventory order not pending")

    warehouse = await store.get_warehouse(order.warehouse_id)

    for item in order.items:
        if item.actual_qty is not None and item.difference != 0:
            sku = await store.get_sku(item.sku)
            async with store.row_lock(item.sku, order.warehouse_id):
                new_stock = sku.stock.copy()
                new_stock[order.warehouse_id] = item.actual_qty
                await store.update_sku(item.sku, {"stock": new_stock})

                volume_change = item.difference * sku.volume_per_unit
                async with store._global_lock:
                    new_cap = warehouse.current_capacity + volume_change
                    store._warehouses[order.warehouse_id] = warehouse.model_copy(
                        update={"current_capacity": max(0, new_cap)}
                    )

                log = InventoryLog(
                    id=generate_id(),
                    sku=item.sku,
                    warehouse_id=order.warehouse_id,
                    delta=item.difference,
                    reason="inventory count overwrite",
                    operator=approver,
                    operation=LogOperation.INVENTORY_OVERWRITE,
                    timestamp=datetime.now(),
                    related_id=order_id
                )
                await store.add_inventory_log(log)

    skus = await store.get_all_skus()
    for sku in skus:
        await store.update_sku(sku.sku, {"frozen": False})

    await store.update_inventory_order(order_id, {"status": ApprovalStatus.APPROVED})
    return {"success": True}


@router.get("/inventory/orders")
async def get_inventory_orders(status: ApprovalStatus | None = None):
    orders = await store.get_all_inventory_orders()
    if status:
        orders = [o for o in orders if o.status == status]
    return orders


@router.get("/inventory/{order_id}/report")
async def get_inventory_report(order_id: str):
    order = await store.get_inventory_order(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Inventory order not found")

    skus = await store.get_all_skus()
    sku_map = {s.sku: s for s in skus}

    report_items = []
    total_diff_value = 0

    for item in order.items:
        if item.difference is not None:
            sku = sku_map.get(item.sku)
            diff_value = (item.difference or 0) * (sku.avg_cost if sku else 0)
            total_diff_value += diff_value
            report_items.append({
                "sku": item.sku,
                "sku_name": sku.name if sku else "Unknown",
                "expected_qty": item.expected_qty,
                "actual_qty": item.actual_qty,
                "difference": item.difference,
                "diff_value": diff_value,
                "avg_cost": sku.avg_cost if sku else 0
            })

    report_items.sort(key=lambda x: abs(x["diff_value"]), reverse=True)

    return {
        "order_id": order_id,
        "warehouse_id": order.warehouse_id,
        "create_time": order.create_time,
        "submit_time": order.submit_time,
        "total_diff_value": total_diff_value,
        "items": report_items
    }


@router.get("/logs")
async def get_inventory_logs(limit: int = Query(100, ge=1, le=1000)):
    logs = await store.get_all_inventory_logs(limit)
    return logs


@router.get("/reports/national-stock")
async def get_national_stock_report():
    skus = await store.get_all_skus()
    warehouses = await store.get_all_warehouses()

    report = []
    for sku in skus:
        total_stock = sum(sku.stock.values())
        stock_by_warehouse = {}
        for wh in warehouses:
            stock_by_warehouse[wh.id] = sku.stock.get(wh.id, 0)

        report.append({
            "sku": sku.sku,
            "name": sku.name,
            "category": sku.category,
            "total_stock": total_stock,
            "stock_by_warehouse": stock_by_warehouse,
            "avg_cost": sku.avg_cost,
            "total_value": total_stock * sku.avg_cost
        })

    return report


@router.post("/purchase-orders")
async def create_purchase_order(warehouse_id: str, items: list[PurchaseOrderItem],
                                supplier: str, operator: str):
    warehouse = await store.get_warehouse(warehouse_id)
    if not warehouse:
        raise HTTPException(status_code=404, detail="Warehouse not found")

    total_amount = sum(item.quantity * item.unit_cost for item in items)
    needs_approval = total_amount >= PURCHASE_APPROVAL_AMOUNT
    status = ApprovalStatus.PENDING if needs_approval else ApprovalStatus.APPROVED

    po = PurchaseOrder(
        id=generate_id(),
        warehouse_id=warehouse_id,
        items=items,
        supplier=supplier,
        total_amount=total_amount,
        operator=operator,
        status=status,
        create_time=datetime.now()
    )

    await store.add_purchase_order(po)

    if not needs_approval:
        for item in items:
            sku = await store.get_sku(item.sku)
            if sku:
                async with store.row_lock(item.sku, warehouse_id):
                    current_qty = sku.stock.get(warehouse_id, 0)
                    new_stock = sku.stock.copy()
                    new_stock[warehouse_id] = current_qty + item.quantity
                    await store.update_sku(item.sku, {"stock": new_stock})

    return po


@router.get("/purchase-orders")
async def get_purchase_orders(status: ApprovalStatus | None = None):
    pos = await store.get_all_purchase_orders()
    if status:
        pos = [po for po in pos if po.status == status]
    return pos


@router.post("/purchase-orders/{po_id}/approve")
async def approve_purchase_order(po_id: str, approver: str):
    po = await store.get_purchase_order(po_id)
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if po.status != ApprovalStatus.PENDING:
        raise HTTPException(status_code=400, detail="Purchase order not pending")

    warehouse = await store.get_warehouse(po.warehouse_id)

    for item in po.items:
        sku = await store.get_sku(item.sku)
        if sku:
            async with store.row_lock(item.sku, po.warehouse_id):
                current_qty = sku.stock.get(po.warehouse_id, 0)
                new_stock = sku.stock.copy()
                new_stock[po.warehouse_id] = current_qty + item.quantity
                await store.update_sku(item.sku, {"stock": new_stock})

                volume_change = item.quantity * sku.volume_per_unit
                async with store._global_lock:
                    new_cap = warehouse.current_capacity + volume_change
                    store._warehouses[po.warehouse_id] = warehouse.model_copy(
                        update={"current_capacity": new_cap}
                    )

    await store.update_purchase_order_status(po_id, ApprovalStatus.APPROVED, approver)
    return {"success": True}
