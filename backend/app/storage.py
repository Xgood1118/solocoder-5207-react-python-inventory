import asyncio
import uuid
from datetime import datetime
from typing import Dict, Optional
from contextlib import asynccontextmanager

from .models import (
    SKU, Warehouse, TransferRecord, RestockRecord,
    InventoryLog, InventoryOrder, PurchaseOrder, EmailNotification,
    ApprovalStatus
)


class DataStore:
    def __init__(self):
        self._skus: Dict[str, SKU] = {}
        self._warehouses: Dict[str, Warehouse] = {}
        self._transfers: Dict[str, TransferRecord] = {}
        self._restocks: Dict[str, RestockRecord] = {}
        self._inventory_logs: Dict[str, InventoryLog] = {}
        self._inventory_orders: Dict[str, InventoryOrder] = {}
        self._purchase_orders: Dict[str, PurchaseOrder] = {}
        self._email_notifications: Dict[str, EmailNotification] = {}

        self._global_lock = asyncio.Lock()
        self._row_locks: Dict[str, asyncio.Lock] = {}
        self._row_lock_count: Dict[str, int] = {}

    def _get_row_lock_key(self, sku: str, warehouse_id: str) -> str:
        return f"{sku}:{warehouse_id}"

    @asynccontextmanager
    async def row_lock(self, sku: str, warehouse_id: str):
        key = self._get_row_lock_key(sku, warehouse_id)
        async with self._global_lock:
            if key not in self._row_locks:
                self._row_locks[key] = asyncio.Lock()
                self._row_lock_count[key] = 0
            self._row_lock_count[key] += 1

        lock = self._row_locks[key]
        try:
            async with lock:
                yield
        finally:
            async with self._global_lock:
                self._row_lock_count[key] -= 1
                if self._row_lock_count[key] == 0:
                    del self._row_locks[key]
                    del self._row_lock_count[key]

    @asynccontextmanager
    async def multi_row_lock(self, keys: list[tuple[str, str]]):
        sorted_keys = sorted([self._get_row_lock_key(s, w) for s, w in keys])
        locks = []
        async with self._global_lock:
            for key in sorted_keys:
                if key not in self._row_locks:
                    self._row_locks[key] = asyncio.Lock()
                    self._row_lock_count[key] = 0
                self._row_lock_count[key] += 1
                locks.append(self._row_locks[key])

        try:
            for lock in locks:
                await lock.acquire()
            yield
        finally:
            for lock in locks:
                lock.release()
            async with self._global_lock:
                for key in sorted_keys:
                    self._row_lock_count[key] -= 1
                    if self._row_lock_count[key] == 0:
                        del self._row_locks[key]
                        del self._row_lock_count[key]

    async def add_sku(self, sku: SKU) -> SKU:
        async with self._global_lock:
            self._skus[sku.sku] = sku
            return sku

    async def get_sku(self, sku: str) -> Optional[SKU]:
        return self._skus.get(sku)

    async def get_all_skus(self) -> list[SKU]:
        return list(self._skus.values())

    async def update_sku(self, sku: str, update_data: dict) -> Optional[SKU]:
        async with self._global_lock:
            if sku in self._skus:
                current = self._skus[sku]
                updated = current.model_copy(update=update_data)
                self._skus[sku] = updated
                return updated
            return None

    async def add_warehouse(self, warehouse: Warehouse) -> Warehouse:
        async with self._global_lock:
            self._warehouses[warehouse.id] = warehouse
            return warehouse

    async def get_warehouse(self, warehouse_id: str) -> Optional[Warehouse]:
        return self._warehouses.get(warehouse_id)

    async def get_all_warehouses(self) -> list[Warehouse]:
        return list(self._warehouses.values())

    async def add_transfer(self, transfer: TransferRecord) -> TransferRecord:
        async with self._global_lock:
            self._transfers[transfer.id] = transfer
            return transfer

    async def get_transfer(self, transfer_id: str) -> Optional[TransferRecord]:
        return self._transfers.get(transfer_id)

    async def get_all_transfers(self) -> list[TransferRecord]:
        return list(self._transfers.values())

    async def update_transfer_status(self, transfer_id: str, status: ApprovalStatus,
                                     approver: str) -> Optional[TransferRecord]:
        async with self._global_lock:
            if transfer_id in self._transfers:
                transfer = self._transfers[transfer_id]
                updated = transfer.model_copy(update={
                    "status": status,
                    "approver": approver,
                    "approve_time": datetime.now()
                })
                self._transfers[transfer_id] = updated
                return updated
            return None

    async def add_restock(self, restock: RestockRecord) -> RestockRecord:
        async with self._global_lock:
            self._restocks[restock.id] = restock
            return restock

    async def get_restock(self, restock_id: str) -> Optional[RestockRecord]:
        return self._restocks.get(restock_id)

    async def get_all_restocks(self) -> list[RestockRecord]:
        return list(self._restocks.values())

    async def update_restock_status(self, restock_id: str, status: ApprovalStatus,
                                    approver: str) -> Optional[RestockRecord]:
        async with self._global_lock:
            if restock_id in self._restocks:
                restock = self._restocks[restock_id]
                updated = restock.model_copy(update={
                    "status": status,
                    "approver": approver,
                    "approve_time": datetime.now()
                })
                self._restocks[restock_id] = updated
                return updated
            return None

    async def add_inventory_log(self, log: InventoryLog) -> InventoryLog:
        async with self._global_lock:
            self._inventory_logs[log.id] = log
            return log

    async def get_all_inventory_logs(self, limit: int = 100) -> list[InventoryLog]:
        logs = sorted(self._inventory_logs.values(), key=lambda x: x.timestamp, reverse=True)
        return logs[:limit]

    async def add_inventory_order(self, order: InventoryOrder) -> InventoryOrder:
        async with self._global_lock:
            self._inventory_orders[order.id] = order
            return order

    async def get_inventory_order(self, order_id: str) -> Optional[InventoryOrder]:
        return self._inventory_orders.get(order_id)

    async def get_all_inventory_orders(self) -> list[InventoryOrder]:
        return list(self._inventory_orders.values())

    async def update_inventory_order(self, order_id: str, update_data: dict) -> Optional[InventoryOrder]:
        async with self._global_lock:
            if order_id in self._inventory_orders:
                current = self._inventory_orders[order_id]
                updated = current.model_copy(update=update_data)
                self._inventory_orders[order_id] = updated
                return updated
            return None

    async def add_purchase_order(self, po: PurchaseOrder) -> PurchaseOrder:
        async with self._global_lock:
            self._purchase_orders[po.id] = po
            return po

    async def get_purchase_order(self, po_id: str) -> Optional[PurchaseOrder]:
        return self._purchase_orders.get(po_id)

    async def get_all_purchase_orders(self) -> list[PurchaseOrder]:
        return list(self._purchase_orders.values())

    async def update_purchase_order_status(self, po_id: str, status: ApprovalStatus,
                                           approver: str) -> Optional[PurchaseOrder]:
        async with self._global_lock:
            if po_id in self._purchase_orders:
                po = self._purchase_orders[po_id]
                updated = po.model_copy(update={
                    "status": status,
                    "approver": approver,
                    "approve_time": datetime.now()
                })
                self._purchase_orders[po_id] = updated
                return updated
            return None

    async def add_email_notification(self, email: EmailNotification) -> EmailNotification:
        async with self._global_lock:
            self._email_notifications[email.id] = email
            return email

    async def get_all_email_notifications(self) -> list[EmailNotification]:
        return list(self._email_notifications.values())

    async def get_warehouse_stock(self, warehouse_id: str) -> list[dict]:
        stock_list = []
        for sku in self._skus.values():
            qty = sku.stock.get(warehouse_id, 0)
            stock_list.append({
                "sku": sku.sku,
                "name": sku.name,
                "category": sku.category,
                "quantity": qty,
                "unit": sku.unit,
                "avg_cost": sku.avg_cost
            })
        return stock_list


store = DataStore()


def generate_id() -> str:
    return str(uuid.uuid4())
