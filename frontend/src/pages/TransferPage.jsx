import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Table, Button, Modal, Form, Select, InputNumber, Input, Space, message, Tag, Tabs } from 'antd'
import { PlusOutlined, CheckOutlined, CloseOutlined, FilePdfOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { transfersAPI, skusAPI, warehousesAPI } from '../api'
import dayjs from 'dayjs'

function TransferPage() {
  const [modalOpen, setModalOpen] = useState(false)
  const [items, setItems] = useState([{ key: 0 }])
  const [form] = Form.useForm()
  const queryClient = useQueryClient()

  const { data: transfers, isLoading } = useQuery({
    queryKey: ['transfers'],
    queryFn: () => transfersAPI.getAll().then(res => res.data),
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
    mutationFn: (data) => transfersAPI.create(data),
    onSuccess: () => {
      message.success('调拨单创建成功')
      setModalOpen(false)
      form.resetFields()
      setItems([{ key: 0 }])
      queryClient.invalidateQueries(['transfers', 'skus', 'warehouses'])
    },
    onError: (err) => {
      message.error(err.response?.data?.detail || '创建失败')
    },
  })

  const approveMutation = useMutation({
    mutationFn: ({ id, approver }) => transfersAPI.approve(id, approver),
    onSuccess: () => {
      message.success('审批通过')
      queryClient.invalidateQueries(['transfers', 'skus', 'warehouses'])
    },
  })

  const rejectMutation = useMutation({
    mutationFn: ({ id, approver }) => transfersAPI.reject(id, approver),
    onSuccess: () => {
      message.success('已拒绝')
      queryClient.invalidateQueries(['transfers'])
    },
  })

  const addItem = () => {
    setItems([...items, { key: items.length }])
  }

  const removeItem = (key) => {
    if (items.length > 1) {
      setItems(items.filter(item => item.key !== key))
    }
  }

  const handleSubmit = (values) => {
    const transferItems = values.items?.filter(item => item.sku && item.quantity) || []
    if (transferItems.length === 0) {
      message.error('请至少添加一个商品')
      return
    }

    createMutation.mutate({
      from_warehouse_id: values.from_warehouse_id,
      to_warehouse_id: values.to_warehouse_id,
      items: transferItems,
      operator: values.operator,
      type: values.type || 'normal',
      remark: values.remark,
    })
  }

  const statusTag = (status) => {
    const colors = { pending: 'orange', approved: 'green', rejected: 'red' }
    const labels = { pending: '待审批', approved: '已通过', rejected: '已拒绝' }
    return <Tag color={colors[status]}>{labels[status]}</Tag>
  }

  const columns = [
    { title: '调拨单号', dataIndex: 'id', key: 'id', width: 150, render: v => v.slice(0, 8) },
    { title: '调出仓库', dataIndex: 'from_warehouse_id', key: 'from', render: v => warehouses?.find(w => w.id === v)?.name || v },
    { title: '调入仓库', dataIndex: 'to_warehouse_id', key: 'to', render: v => warehouses?.find(w => w.id === v)?.name || v },
    {
      title: '商品明细',
      key: 'items',
      render: (_, record) => (
        <Space direction="vertical" size="small">
          {record.items?.map((item, idx) => (
            <div key={idx}>
              {skus?.find(s => s.sku === item.sku)?.name || item.sku}: {item.quantity}
            </div>
          ))}
        </Space>
      ),
    },
    { title: '操作人', dataIndex: 'operator', key: 'operator' },
    { 
      title: '类型', 
      dataIndex: 'type', 
      key: 'type',
      render: v => v === 'urgent' ? <Tag color="red" icon={<ThunderboltOutlined />}>紧急</Tag> : <Tag>普通</Tag>
    },
    { title: '状态', dataIndex: 'status', key: 'status', render: statusTag },
    { title: '创建时间', dataIndex: 'create_time', key: 'time', render: v => dayjs(v).format('MM-DD HH:mm') },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Space>
          {record.status === 'pending' && (
            <>
              <Button type="link" icon={<CheckOutlined />} onClick={() => approveMutation.mutate({ id: record.id, approver: 'admin' })}>
                通过
              </Button>
              <Button type="link" danger icon={<CloseOutlined />} onClick={() => rejectMutation.mutate({ id: record.id, approver: 'admin' })}>
                拒绝
              </Button>
            </>
          )}
          {record.status === 'approved' && (
            <Button type="link" icon={<FilePdfOutlined />} onClick={() => transfersAPI.downloadPDF(record.id)}>
              下载PDF
            </Button>
          )}
        </Space>
      ),
    },
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <h2>库存调拨</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
          新建调拨
        </Button>
      </div>

      <Tabs
        items={[
          {
            key: 'all',
            label: '全部',
            children: (
              <Table columns={columns} dataSource={transfers} loading={isLoading} rowKey="id" />
            ),
          },
          {
            key: 'pending',
            label: '待审批',
            children: (
              <Table
                columns={columns}
                dataSource={transfers?.filter(t => t.status === 'pending')}
                loading={isLoading}
                rowKey="id"
              />
            ),
          },
        ]}
      />

      <Modal
        title="新建调拨单"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
        width={700}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item name="operator" label="操作人" rules={[{ required: true }]}>
            <Input placeholder="请输入操作人姓名" />
          </Form.Item>
          <div style={{ display: 'flex', gap: 16 }}>
            <Form.Item
              name="from_warehouse_id"
              label="调出仓库"
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <Select placeholder="选择调出仓库">
                {warehouses?.filter(w => w.status === 'active').map(wh => (
                  <Select.Option key={wh.id} value={wh.id}>{wh.name}</Select.Option>
                ))}
              </Select>
            </Form.Item>
            <Form.Item
              name="to_warehouse_id"
              label="调入仓库"
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <Select placeholder="选择调入仓库">
                {warehouses?.filter(w => w.status === 'active').map(wh => (
                  <Select.Option key={wh.id} value={wh.id}>{wh.name}</Select.Option>
                ))}
              </Select>
            </Form.Item>
          </div>
          <Form.Item name="type" label="调拨类型" initialValue="normal">
            <Select>
              <Select.Option value="normal">普通调拨</Select.Option>
              <Select.Option value="urgent">紧急调拨（跳过审批）</Select.Option>
            </Select>
          </Form.Item>

          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <strong>商品明细</strong>
              <Button type="link" onClick={addItem}>+ 添加商品</Button>
            </div>
            <Form.List name="items">
              {() => (
                <>
                  {items.map((item, index) => (
                    <div key={item.key} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                      <Form.Item
                        name={[index, 'sku']}
                        rules={[{ required: true }]}
                        style={{ flex: 2, marginBottom: 0 }}
                      >
                        <Select placeholder="选择商品" showSearch>
                          {skus?.map(s => (
                            <Select.Option key={s.sku} value={s.sku}>{s.name} ({s.sku})</Select.Option>
                          ))}
                        </Select>
                      </Form.Item>
                      <Form.Item
                        name={[index, 'quantity']}
                        rules={[{ required: true }]}
                        style={{ flex: 1, marginBottom: 0 }}
                      >
                        <InputNumber style={{ width: '100%' }} min={1} placeholder="数量" />
                      </Form.Item>
                      {items.length > 1 && (
                        <Button danger onClick={() => removeItem(item.key)}>删除</Button>
                      )}
                    </div>
                  ))}
                </>
              )}
            </Form.List>
          </div>

          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>

          <Form.Item>
            <Button type="primary" htmlType="submit" loading={createMutation.isPending}>
              提交调拨单
            </Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default TransferPage
