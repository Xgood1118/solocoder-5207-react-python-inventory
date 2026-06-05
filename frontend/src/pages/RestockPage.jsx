import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Table, Button, Modal, Form, Select, InputNumber, Input, Space, message, Tag, Tabs } from 'antd'
import { PlusOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons'
import { inventoryAPI, skusAPI, warehousesAPI } from '../api'
import dayjs from 'dayjs'

function RestockPage() {
  const [modalOpen, setModalOpen] = useState(false)
  const [form] = Form.useForm()
  const queryClient = useQueryClient()

  const { data: restocks, isLoading } = useQuery({
    queryKey: ['restocks'],
    queryFn: () => inventoryAPI.getRestocks().then(res => res.data),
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
    mutationFn: (data) => inventoryAPI.restock(data),
    onSuccess: () => {
      message.success('补货单创建成功')
      setModalOpen(false)
      form.resetFields()
      queryClient.invalidateQueries(['restocks', 'skus', 'warehouses'])
    },
    onError: (err) => {
      message.error(err.response?.data?.detail || '创建失败')
    },
  })

  const approveMutation = useMutation({
    mutationFn: ({ id, approver }) => inventoryAPI.approveRestock(id, approver),
    onSuccess: () => {
      message.success('审批通过')
      queryClient.invalidateQueries(['restocks', 'skus', 'warehouses'])
    },
  })

  const rejectMutation = useMutation({
    mutationFn: ({ id, approver }) => inventoryAPI.rejectRestock(id, approver),
    onSuccess: () => {
      message.success('已拒绝')
      queryClient.invalidateQueries(['restocks'])
    },
  })

  const statusTag = (status) => {
    const colors = { pending: 'orange', approved: 'green', rejected: 'red' }
    const labels = { pending: '待审批', approved: '已通过', rejected: '已拒绝' }
    return <Tag color={colors[status]}>{labels[status]}</Tag>
  }

  const columns = [
    { title: '补货单号', dataIndex: 'id', key: 'id', width: 150, render: v => v.slice(0, 8) },
    { title: '仓库', dataIndex: 'warehouse_id', key: 'warehouse', render: v => warehouses?.find(w => w.id === v)?.name || v },
    { title: '商品', dataIndex: 'sku', key: 'sku', render: v => skus?.find(s => s.sku === v)?.name || v },
    { title: '数量', dataIndex: 'quantity', key: 'quantity' },
    { title: '供应商', dataIndex: 'supplier', key: 'supplier' },
    { title: '单价', dataIndex: 'unit_cost', key: 'cost', render: v => `¥${v?.toFixed(2)}` },
    { title: '操作人', dataIndex: 'operator', key: 'operator' },
    { title: '状态', dataIndex: 'status', key: 'status', render: statusTag },
    { title: '创建时间', dataIndex: 'create_time', key: 'time', render: v => dayjs(v).format('MM-DD HH:mm') },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        record.status === 'pending' && (
          <Space>
            <Button type="link" icon={<CheckOutlined />} onClick={() => approveMutation.mutate({ id: record.id, approver: 'admin' })}>
              通过
            </Button>
            <Button type="link" danger icon={<CloseOutlined />} onClick={() => rejectMutation.mutate({ id: record.id, approver: 'admin' })}>
              拒绝
            </Button>
          </Space>
        )
      ),
    },
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <h2>补货管理</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
          新建补货
        </Button>
      </div>

      <Tabs
        items={[
          {
            key: 'all',
            label: '全部',
            children: (
              <Table columns={columns} dataSource={restocks} loading={isLoading} rowKey="id" />
            ),
          },
          {
            key: 'pending',
            label: '待审批',
            children: (
              <Table
                columns={columns}
                dataSource={restocks?.filter(r => r.status === 'pending')}
                loading={isLoading}
                rowKey="id"
              />
            ),
          },
        ]}
      />

      <Modal
        title="新建补货单"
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
          <Form.Item name="quantity" label="补货数量" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} min={1} placeholder="请输入数量" />
          </Form.Item>
          <Form.Item name="supplier" label="供应商" rules={[{ required: true }]}>
            <Input placeholder="请输入供应商名称" />
          </Form.Item>
          <Form.Item name="unit_cost" label="单价" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} min={0} step={0.01} placeholder="请输入单价" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={createMutation.isPending}>
              提交
            </Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default RestockPage
