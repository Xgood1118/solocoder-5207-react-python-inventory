from datetime import datetime
from enum import Enum
from typing import Optional, Dict, List
from pydantic import BaseModel, Field


class WarehouseStatus(str, Enum):
    ACTIVE = "active"
    INACTIVE = "inactive"


class AdjustReason(str, Enum):
    DAMAGED = "damaged"
    LOST = "lost"
    RETURNED = "returned"
    INVENTORY_ADJUST = "inventory_adjust"


class ApprovalStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class TransferType(str, Enum):
    NORMAL = "normal"
    URGENT = "urgent"


class LogOperation(str, Enum):
    TRANSFER_OUT = "transfer_out"
    TRANSFER_IN = "transfer_in"
    RESTOCK = "restock"
    ADJUST = "adjust"
    INVENTORY_OVERWRITE = "inventory_overwrite"
    INITIAL_STOCK = "initial_stock"


class Warehouse(BaseModel):
    id: str
    name: str
    address: str
    status: WarehouseStatus
    max_capacity: float = Field(description="最大容量（立方米）")
    current_capacity: float = Field(default=0, description="当前已用容量")


class WarehouseCreate(BaseModel):
    name: str
    address: str
    status: WarehouseStatus = WarehouseStatus.ACTIVE
    max_capacity: float


class SKU(BaseModel):
    sku: str
    name: str
    category: str
    unit: str
    safety_stock: Dict[str, int] = Field(default_factory=dict, description="分仓库安全库存: {warehouse_id: threshold}")
    avg_cost: float = Field(default=0, description="当前平均成本")
    high_value: bool = Field(default=False, description="是否高价值SKU")
    frozen: bool = Field(default=False, description="是否冻结（盘点中）")
    stock: Dict[str, int] = Field(default_factory=dict, description="分仓库库存: {warehouse_id: quantity}")
    volume_per_unit: float = Field(default=0.001, description="每单位体积（立方米）")


class SKUCreate(BaseModel):
    sku: str
    name: str
    category: str
    unit: str
    safety_stock: Dict[str, int] = Field(default_factory=dict)
    avg_cost: float = 0
    high_value: bool = False
    volume_per_unit: float = 0.001
    initial_stock: Dict[str, int] = Field(default_factory=dict)


class SKUUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    unit: Optional[str] = None
    safety_stock: Optional[Dict[str, int]] = None
    avg_cost: Optional[float] = None
    high_value: Optional[bool] = None
    volume_per_unit: Optional[float] = None


class TransferItem(BaseModel):
    sku: str
    quantity: int


class TransferRequest(BaseModel):
    from_warehouse_id: str
    to_warehouse_id: str
    items: List[TransferItem]
    operator: str
    type: TransferType = TransferType.NORMAL
    remark: Optional[str] = None


class TransferRecord(BaseModel):
    id: str
    from_warehouse_id: str
    to_warehouse_id: str
    items: List[TransferItem]
    operator: str
    type: TransferType
    status: ApprovalStatus
    approver: Optional[str] = None
    approve_time: Optional[datetime] = None
    create_time: datetime
    remark: Optional[str] = None


class RestockRequest(BaseModel):
    warehouse_id: str
    sku: str
    quantity: int
    supplier: str
    operator: str
    unit_cost: float


class RestockRecord(BaseModel):
    id: str
    warehouse_id: str
    sku: str
    quantity: int
    supplier: str
    operator: str
    unit_cost: float
    status: ApprovalStatus
    approver: Optional[str] = None
    approve_time: Optional[datetime] = None
    create_time: datetime


class AdjustRequest(BaseModel):
    warehouse_id: str
    sku: str
    quantity: int
    reason: AdjustReason
    operator: str
    remark: Optional[str] = None


class InventoryLog(BaseModel):
    id: str
    sku: str
    warehouse_id: str
    delta: int
    reason: str
    operator: str
    operation: LogOperation
    timestamp: datetime
    related_id: Optional[str] = None


class InventoryItem(BaseModel):
    sku: str
    expected_qty: int
    actual_qty: Optional[int] = None
    difference: Optional[int] = None


class InventoryOrder(BaseModel):
    id: str
    warehouse_id: str
    status: ApprovalStatus
    items: List[InventoryItem]
    operator: str
    approver: Optional[str] = None
    create_time: datetime
    submit_time: Optional[datetime] = None


class PurchaseOrderItem(BaseModel):
    sku: str
    quantity: int
    unit_cost: float


class PurchaseOrder(BaseModel):
    id: str
    warehouse_id: str
    items: List[PurchaseOrderItem]
    supplier: str
    total_amount: float
    operator: str
    status: ApprovalStatus
    approver: Optional[str] = None
    approve_time: Optional[datetime] = None
    create_time: datetime


class WarningItem(BaseModel):
    sku: str
    sku_name: str
    warehouse_id: str
    warehouse_name: str
    current_stock: int
    safety_stock: int
    deficit_percent: float


class EmailNotification(BaseModel):
    id: str
    recipient: str
    subject: str
    content: str
    send_time: datetime
    items: List[WarningItem]
