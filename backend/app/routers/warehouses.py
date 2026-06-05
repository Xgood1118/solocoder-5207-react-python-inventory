from fastapi import APIRouter, HTTPException

from ..models import Warehouse, WarehouseCreate, WarehouseStatus
from ..storage import store, generate_id

router = APIRouter(prefix="/api/warehouses", tags=["warehouses"])


@router.get("", response_model=list[Warehouse])
async def get_warehouses(status: WarehouseStatus | None = None):
    warehouses = await store.get_all_warehouses()
    if status:
        warehouses = [w for w in warehouses if w.status == status]
    return warehouses


@router.get("/{warehouse_id}", response_model=Warehouse)
async def get_warehouse(warehouse_id: str):
    warehouse = await store.get_warehouse(warehouse_id)
    if not warehouse:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    return warehouse


@router.post("", response_model=Warehouse)
async def create_warehouse(warehouse_data: WarehouseCreate):
    warehouse = Warehouse(
        id=generate_id(),
        name=warehouse_data.name,
        address=warehouse_data.address,
        status=warehouse_data.status,
        max_capacity=warehouse_data.max_capacity,
        current_capacity=0
    )
    return await store.add_warehouse(warehouse)


@router.get("/{warehouse_id}/stock")
async def get_warehouse_stock(warehouse_id: str):
    warehouse = await store.get_warehouse(warehouse_id)
    if not warehouse:
        raise HTTPException(status_code=404, detail="Warehouse not found")

    stock = await store.get_warehouse_stock(warehouse_id)
    return {
        "warehouse": warehouse,
        "stock": stock
    }
