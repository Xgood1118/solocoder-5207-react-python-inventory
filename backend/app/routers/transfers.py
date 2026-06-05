from fastapi import APIRouter, HTTPException, BackgroundTasks
from datetime import datetime

from ..models import (
    TransferRequest, TransferRecord, TransferType,
    ApprovalStatus, InventoryLog, LogOperation,
    Warehouse, SKU
)
from ..storage import store, generate_id
from ..pdf_generator import generate_transfer_pdf

router = APIRouter(prefix="/api", tags=["transfers"])

APPROVAL_QUANTITY_THRESHOLD = 100


def _needs_approval(transfer: TransferRequest, sku_map: dict[str, SKU]) -> bool:
    if transfer.type == TransferType.URGENT:
        return False
    total_qty = sum(item.quantity for item in transfer.items)
    has_high_value = any(sku_map.get(item.sku) and sku_map[item.sku].high_value for item in transfer.items)
    return total_qty > APPROVAL_QUANTITY_THRESHOLD or has_high_value


async def _execute_transfer(transfer: TransferRequest, transfer_id: str):
    lock_keys = []
    for item in transfer.items:
        lock_keys.append((item.sku, transfer.from_warehouse_id))
        lock_keys.append((item.sku, transfer.to_warehouse_id))

    sku_map = {}
    for item in transfer.items:
        sku = await store.get_sku(item.sku)
        if sku:
            sku_map[item.sku] = sku

    async with store.multi_row_lock(lock_keys):
        for item in transfer.items:
            sku = sku_map.get(item.sku)
            if not sku:
                raise HTTPException(status_code=404, detail=f"SKU {item.sku} not found")
            if sku.frozen:
                raise HTTPException(status_code=409, detail=f"SKU {item.sku} is frozen for inventory")

            from_qty = sku.stock.get(transfer.from_warehouse_id, 0)
            if from_qty < item.quantity:
                raise HTTPException(
                    status_code=400,
                    detail=f"Insufficient stock for SKU {item.sku}: have {from_qty}, need {item.quantity}"
                )

            to_warehouse = await store.get_warehouse(transfer.to_warehouse_id)
            volume_needed = item.quantity * sku.volume_per_unit
            new_capacity = to_warehouse.current_capacity + volume_needed
            if new_capacity > to_warehouse.max_capacity:
                raise HTTPException(
                    status_code=400,
                    detail=f"Target warehouse capacity exceeded. Need {volume_needed}m3, remaining {to_warehouse.max_capacity - to_warehouse.current_capacity}m3"
                )

        for item in transfer.items:
            sku = sku_map[item.sku]
            from_qty = sku.stock.get(transfer.from_warehouse_id, 0)
            to_qty = sku.stock.get(transfer.to_warehouse_id, 0)

            new_stock = sku.stock.copy()
            new_stock[transfer.from_warehouse_id] = from_qty - item.quantity
            new_stock[transfer.to_warehouse_id] = to_qty + item.quantity

            await store.update_sku(item.sku, {"stock": new_stock})

            from_warehouse = await store.get_warehouse(transfer.from_warehouse_id)
            new_from_capacity = from_warehouse.current_capacity - (item.quantity * sku.volume_per_unit)
            async with store._global_lock:
                store._warehouses[transfer.from_warehouse_id] = from_warehouse.model_copy(
                    update={"current_capacity": new_from_capacity}
                )

            to_warehouse = await store.get_warehouse(transfer.to_warehouse_id)
            new_to_capacity = to_warehouse.current_capacity + (item.quantity * sku.volume_per_unit)
            async with store._global_lock:
                store._warehouses[transfer.to_warehouse_id] = to_warehouse.model_copy(
                    update={"current_capacity": new_to_capacity}
                )

            log_out = InventoryLog(
                id=generate_id(),
                sku=item.sku,
                warehouse_id=transfer.from_warehouse_id,
                delta=-item.quantity,
                reason=f"transfer to {transfer.to_warehouse_id}",
                operator=transfer.operator,
                operation=LogOperation.TRANSFER_OUT,
                timestamp=datetime.now(),
                related_id=transfer_id
            )
            await store.add_inventory_log(log_out)

            log_in = InventoryLog(
                id=generate_id(),
                sku=item.sku,
                warehouse_id=transfer.to_warehouse_id,
                delta=item.quantity,
                reason=f"transfer from {transfer.from_warehouse_id}",
                operator=transfer.operator,
                operation=LogOperation.TRANSFER_IN,
                timestamp=datetime.now(),
                related_id=transfer_id
            )
            await store.add_inventory_log(log_in)


@router.post("/transfer", response_model=TransferRecord)
async def create_transfer(transfer: TransferRequest):
    if transfer.from_warehouse_id == transfer.to_warehouse_id:
        raise HTTPException(status_code=400, detail="Cannot transfer to same warehouse")

    from_warehouse = await store.get_warehouse(transfer.from_warehouse_id)
    to_warehouse = await store.get_warehouse(transfer.to_warehouse_id)

    if not from_warehouse or not to_warehouse:
        raise HTTPException(status_code=404, detail="Warehouse not found")

    sku_map = {}
    for item in transfer.items:
        sku = await store.get_sku(item.sku)
        if not sku:
            sku_map[item.sku] = sku
        if item.quantity <= 0:
            raise HTTPException(status_code=400, detail=f"Quantity must be positive")

    needs_approval = _needs_approval(transfer, sku_map)
    status = ApprovalStatus.PENDING if needs_approval else ApprovalStatus.APPROVED

    record = TransferRecord(
        id=generate_id(),
        from_warehouse_id=transfer.from_warehouse_id,
        to_warehouse_id=transfer.to_warehouse_id,
        items=transfer.items,
        operator=transfer.operator,
        type=transfer.type,
        status=status,
        create_time=datetime.now(),
        remark=transfer.remark
    )

    await store.add_transfer(record)

    if not needs_approval:
        await _execute_transfer(transfer, record.id)

    return record


@router.get("/transfers", response_model=list[TransferRecord])
async def get_transfers(status: ApprovalStatus | None = None):
    transfers = await store.get_all_transfers()
    if status:
        transfers = [t for t in transfers if t.status == status]
    return transfers


@router.post("/transfers/{transfer_id}/approve", response_model=TransferRecord)
async def approve_transfer(transfer_id: str, approver: str):
    transfer = await store.get_transfer(transfer_id)
    if not transfer:
        raise HTTPException(status_code=404, detail="Transfer not found")
    if transfer.status != ApprovalStatus.PENDING:
        raise HTTPException(status_code=400, detail="Transfer not pending")

    await _execute_transfer(transfer, transfer_id)
    updated = await store.update_transfer_status(transfer_id, ApprovalStatus.APPROVED, approver)
    return updated


@router.post("/transfers/{transfer_id}/reject", response_model=TransferRecord)
async def reject_transfer(transfer_id: str, approver: str):
    transfer = await store.get_transfer(transfer_id)
    if not transfer:
        raise HTTPException(status_code=404, detail="Transfer not found")
    if transfer.status != ApprovalStatus.PENDING:
        raise HTTPException(status_code=400, detail="Transfer not pending")

    updated = await store.update_transfer_status(transfer_id, ApprovalStatus.REJECTED, approver)
    return updated


@router.post("/move-warehouse")
async def move_warehouse(from_warehouse_id: str, to_warehouse_id: str, operator: str):
    if from_warehouse_id == to_warehouse_id:
        raise HTTPException(status_code=400, detail="Cannot move to same warehouse")

    from_warehouse = await store.get_warehouse(from_warehouse_id)
    to_warehouse = await store.get_warehouse(to_warehouse_id)

    if not from_warehouse or not to_warehouse:
        raise HTTPException(status_code=404, detail="Warehouse not found")

    skus = await store.get_all_skus()
    transfer_items = []
    for sku in skus:
        qty = sku.stock.get(from_warehouse_id, 0)
        if qty > 0:
            transfer_items.append({"sku": sku.sku, "quantity": qty})

    if not transfer_items:
        raise HTTPException(status_code=400, detail="No stock to move")

    transfer_req = TransferRequest(
        from_warehouse_id=from_warehouse_id,
        to_warehouse_id=to_warehouse_id,
        items=transfer_items,
        operator=operator,
        type=TransferType.NORMAL,
        remark=f"Warehouse move"
    )

    return await create_transfer(transfer_req)


@router.get("/transfers/{transfer_id}/pdf")
async def download_transfer_pdf(transfer_id: str):
    from fastapi.responses import Response
    transfer = await store.get_transfer(transfer_id)
    if not transfer:
        raise HTTPException(status_code=404, detail="Transfer not found")

    from_wh = await store.get_warehouse(transfer.from_warehouse_id)
    to_wh = await store.get_warehouse(transfer.to_warehouse_id)

    sku_details = []
    for item in transfer.items:
        sku = await store.get_sku(item.sku)
        sku_details.append({
            "sku": item.sku,
            "name": sku.name if sku else "Unknown",
            "quantity": item.quantity
        })

    pdf_bytes = generate_transfer_pdf(transfer, from_wh, to_wh, sku_details)

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=transfer_{transfer_id}.pdf"}
    )
