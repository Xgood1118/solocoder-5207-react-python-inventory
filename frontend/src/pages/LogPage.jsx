import { useQuery } from '@tanstack/react-query'
import { Table, Tag, Space } from 'antd'
import { inventoryAPI, skusAPI, warehousesAPI } from '../api'
import dayjs from 'dayjs'

function LogPage() {
  const { data: logs, isLoading } = useQuery({
    queryKey: ['allLogs'],
    queryFn: () => inventoryAPI.getLogs(500).then(res => res.data),
  })

  const { data: skus } = useQuery({
    queryKey: ['skus'],
    queryFn: () => skusAPI.getAll().then(res => res.data),
  })

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehousesAPI.getAll().then(res => res.data),
  })

  const operationMap = {
    transfer_out: { label: '调拨出库', color: 'red' },
    transfer_in: { label: '调拨入库', color: 'green' },
    restock: { label: '补货', color: 'blue' },
    adjust: { label: '调整', color: 'orange' },
    inventory_overwrite: { label: '盘点覆盖', color: 'purple' },
    initial_stock: { label: '初始库存', color: 'default' },
  }

  const columns = [
    { title: '时间', dataIndex: 'timestamp', key: 'time', width: 160, render: v => dayjs(v).format('YYYY-MM-DD HH:mm:ss') },
    { title: '商品', dataIndex: 'sku', key: 'sku', render: v => skus?.find(s => s.sku === v)?.name || v },
    { title: '仓库', dataIndex: 'warehouse_id', key: 'warehouse', render: v => warehouses?.find(w => w.id === v)?.name || v },
    {
      title: '变动数量',
      dataIndex: 'delta',
      key: 'delta',
      render: v => (
        <span style={{ color: v > 0 ? 'green' : 'red' }}>
          {v > 0 ? '+' : ''}{v}
        </span>
      ),
    },
    {
      title: '操作类型',
      dataIndex: 'operation',
      key: 'operation',
      render: v => {
        const info = operationMap[v] || { label: v, color: 'default' }
        return <Tag color={info.color}>{info.label}</Tag>
      },
    },
    { title: '原因', dataIndex: 'reason', key: 'reason', ellipsis: true },
    { title: '操作人', dataIndex: 'operator', key: 'operator' },
    { 
      title: '关联单号', 
      dataIndex: 'related_id', 
      key: 'related',
      render: v => v ? v.slice(0, 8) : '-'
    },
  ]

  return (
    <div>
      <h2>操作日志</h2>
      <p style={{ color: '#666', marginBottom: 16 }}>
        记录所有库存变动操作，按时间倒序排列（最近500条）
      </p>
      <Table
        columns={columns}
        dataSource={logs}
        loading={isLoading}
        rowKey="id"
        pagination={{ pageSize: 20 }}
      />
    </div>
  )
}

export default LogPage
