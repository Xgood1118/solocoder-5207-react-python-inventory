import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Table, Button, Modal, Form, Select, InputNumber, Input, Space, message, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { inventoryAPI, skusAPI, warehousesAPI } from '../api'

function AdjustPage() {
  const [modalOpen, setModalOpen] = useState(false)
  const [form] = Form.useForm()
  const queryClient = useQueryClient()

  const { data: logs } = useQuery({
    queryKey: ['logs'],
    queryFn: () => inventoryAPI.getLogs(200).then(res => res.data.filter(l => l.operation === 'adjust')),
  })

  const { data: skus } = useQuery({
    queryKey: ['skus'],
    queryFn: () => skusAPI.getAll().then(res => res.data),
  })

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehousesAPI.getAll().then(res => res.data),
  })

  const createMutation = useMutation({
    mutationFn: (data) => inventoryAPI.adjust(data),
    onSuccess: () => {
      message.success('调整成功')
      setModalOpen(false)
      form.resetFields()
      queryClient.invalidateQueries(['logs', 'skus', 'warehouses'])
    },
    onError: (err) => {
      message.error(err.response?.data?.detail || '调整失败')
    },
  })

  const reasonMap = {
    damaged: { label: '损坏', color: 'red' },
    lost: { label: '丢失', color: 'orange' },
    returned: { label: '退回供应商', color: 'blue' },
    inventory_adjust: { label: '盘盈调整', color: 'green' },
  }

  const columns = [
    { title: '商品', dataIndex: 'sku', key: 'sku', render: v => skus?.find(s => s.sku === v)?.name || v },
    { title: '仓库', dataIndex: 'warehouse_id', key: 'warehouse', render: v => warehouses?.find(w => w.id === v)?.name || v },
    {
      title: '调整数量',
      dataIndex: 'delta',
      key: 'delta',
      render: v => (
        <span style={{ color: v > 0 ? 'green' : 'red' }}>
          {v > 0 ? '+' : ''}{v}
        </span>
      ),
    },
    {
      title: '原因',
      key: 'reason',
      render: (_, record) => {
        const reasonKey = record.reason?.split(':')[0]
        const info = reasonMap[reasonKey] || { label: record.reason, color: 'default' }
        return <Tag color={info.color}>{info.label}</Tag>
      },
    },
    { title: '操作人', dataIndex: 'operator', key: 'operator' },
    { title: '时间', dataIndex: 'timestamp', key: 'time', render: v => new Date(v).toLocaleString() },
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <h2>库存调整</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
          新建调整
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={logs}
        loading={!logs}
        rowKey="id"
      />

      <Modal
        title="库存调整"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
      >
        <Form form={form} layout="vertical" onFinish={(v) => createMutation.mutate(v)}>
          <Form.Item name="operator" label="操作人" rules={[{ required: true }]}>
            <Input placeholder="请输入操作人姓名" />
          </Form.Item>
          <Form.Item name="warehouse_id" label="仓库" rules={[{ required: true }]}>
            <Select placeholder="选择仓库">
              {warehouses?.filter(w => w.status === 'active').map(wh => (
                <Select.Option key={wh.id} value={wh.id}>{wh.name}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="sku" label="商品" rules={[{ required: true }]}>
            <Select placeholder="选择商品" showSearch>
              {skus?.map(s => (
                <Select.Option key={s.sku} value={s.sku}>{s.name} ({s.sku})</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="quantity" label="调整数量（正数增加，负数减少）" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} placeholder="请输入调整数量" />
          </Form.Item>
          <Form.Item name="reason" label="原因" rules={[{ required: true }]}>
            <Select placeholder="选择原因">
              <Select.Option value="damaged">损坏</Select.Option>
              <Select.Option value="lost">丢失</Select.Option>
              <Select.Option value="returned">退回供应商</Select.Option>
              <Select.Option value="inventory_adjust">盘盈调整</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={createMutation.isPending}>
              确认调整
            </Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default AdjustPage
