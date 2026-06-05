import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
})

export const skusAPI = {
  getAll: () => api.get('/skus'),
  get: (sku) => api.get(`/skus/${sku}`),
  create: (data) => api.post('/skus', data),
  update: (sku, data) => api.put(`/skus/${sku}`, data),
  getWarnings: () => api.get('/skus/warning/list'),
}

export const warehousesAPI = {
  getAll: () => api.get('/warehouses'),
  get: (id) => api.get(`/warehouses/${id}`),
  create: (data) => api.post('/warehouses', data),
  getStock: (id) => api.get(`/warehouses/${id}/stock`),
}

export const transfersAPI = {
  create: (data) => api.post('/transfer', data),
  getAll: (status) => api.get('/transfers', { params: { status } }),
  approve: (id, approver) => api.post(`/transfers/${id}/approve`, null, { params: { approver } }),
  reject: (id, approver) => api.post(`/transfers/${id}/reject`, null, { params: { approver } }),
  downloadPDF: (id) => window.open(`/api/transfers/${id}/pdf`, '_blank'),
  moveWarehouse: (fromId, toId, operator) => api.post('/move-warehouse', null, {
    params: { from_warehouse_id: fromId, to_warehouse_id: toId, operator }
  }),
}

export const inventoryAPI = {
  restock: (data) => api.post('/restock', data),
  getRestocks: (status) => api.get('/restocks', { params: { status } }),
  approveRestock: (id, approver) => api.post(`/restocks/${id}/approve`, null, { params: { approver } }),
  rejectRestock: (id, approver) => api.post(`/restocks/${id}/reject`, null, { params: { approver } }),
  adjust: (data) => api.post('/adjust', data),
  startInventory: (warehouseId, operator) => api.post('/inventory/start', null, {
    params: { warehouse_id: warehouseId, operator }
  }),
  submitInventory: (id, counts) => api.post(`/inventory/${id}/submit`, counts),
  approveInventory: (id, approver) => api.post(`/inventory/${id}/approve`, null, { params: { approver } }),
  getInventoryOrders: (status) => api.get('/inventory/orders', { params: { status } }),
  getInventoryReport: (id) => api.get(`/inventory/${id}/report`),
  getLogs: (limit) => api.get('/logs', { params: { limit } }),
  getNationalStock: () => api.get('/reports/national-stock'),
  triggerWarningEmail: () => api.post('/trigger-warning-email'),
}

export const purchaseAPI = {
  create: (warehouseId, items, supplier, operator) => api.post('/purchase-orders', null, {
    params: { warehouse_id: warehouseId, supplier, operator },
    data: items,
  }),
  getAll: (status) => api.get('/purchase-orders', { params: { status } }),
  approve: (id, approver) => api.post(`/purchase-orders/${id}/approve`, null, { params: { approver } }),
}

export default api
