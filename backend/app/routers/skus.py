from fastapi import APIRouter, HTTPException
from datetime import datetime

from ..models import SKU, SKUCreate, SKUUpdate, InventoryLog, LogOperation
from ..storage import store, generate_id

router = APIRouter(prefix="/api/skus", tags=["skus"])


@router.get("", response_model=list[SKU])
async def get_skus(category: str | None = None, low_stock: bool = False):
    skus = await store.get_all_skus()
    if category:
        skus = [s for s in skus if s.category == category]
    return skus


@router.get("/{sku_id}", response_model=SKU)
async def get_sku(sku_id: str):
    sku = await store.get_sku(sku_id)
    if not sku:
        raise HTTPException(status_code=404, detail="SKU not found")
    return sku


@router.post("", response_model=SKU)
async def create_sku(sku_data: SKUCreate):
    existing = await store.get_sku(sku_data.sku)
    if existing:
        raise HTTPException(status_code=400, detail="SKU already exists")

    sku = SKU(
        sku=sku_data.sku,
        name=sku_data.name,
        category=sku_data.category,
        unit=sku_data.unit,
        safety_stock=sku_data.safety_stock,
        avg_cost=sku_data.avg_cost,
        high_value=sku_data.high_value,
        volume_per_unit=sku_data.volume_per_unit,
        stock=sku_data.initial_stock.copy()
    )

    created_sku = await store.add_sku(sku)

    for warehouse_id, qty in sku_data.initial_stock.items():
        warehouse = await store.get_warehouse(warehouse_id)
        if warehouse:
            volume = qty * sku_data.volume_per_unit
            async with store._global_lock:
                store._warehouses[warehouse_id] = warehouse.model_copy(
                    update={"current_capacity": warehouse.current_capacity + volume}
                )

        log = InventoryLog(
            id=generate_id(),
            sku=sku_data.sku,
            warehouse_id=warehouse_id,
            delta=qty,
            reason="initial stock",
            operator="system",
            operation=LogOperation.INITIAL_STOCK,
            timestamp=datetime.now()
        )
        await store.add_inventory_log(log)

    return created_sku


@router.put("/{sku_id}", response_model=SKU)
async def update_sku(sku_id: str, update_data: SKUUpdate):
    sku = await store.get_sku(sku_id)
    if not sku:
        raise HTTPException(status_code=404, detail="SKU not found")

    update_dict = update_data.model_dump(exclude_unset=True)
    updated = await store.update_sku(sku_id, update_dict)
    return updated


@router.get("/warning/list")
async def get_low_stock_warning():
    skus = await store.get_all_skus()
    warehouses = await store.get_all_warehouses()
    warehouse_map = {w.id: w.name for w in warehouses}

    warnings = []
    for sku in skus:
        for warehouse_id, safety_threshold in sku.safety_stock.items():
            current_qty = sku.stock.get(warehouse_id, 0)
            if current_qty < safety_threshold:
                deficit = safety_threshold - current_qty
                deficit_percent = (deficit / safety_threshold * 100) if safety_threshold > 0 else 100
                warnings.append({
                    "sku": sku.sku,
                    "sku_name": sku.name,
                    "warehouse_id": warehouse_id,
                    "warehouse_name": warehouse_map.get(warehouse_id, warehouse_id),
                    "current_stock": current_qty,
                    "safety_stock": safety_threshold,
                    "deficit_percent": round(deficit_percent, 2)
                })

    warnings.sort(key=lambda x: x["deficit_percent"], reverse=True)
    return warnings
