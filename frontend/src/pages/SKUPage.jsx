import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Table, Button, Modal, Form, Input, InputNumber, Select, Space, message, Tag } from 'antd'
import { PlusOutlined, EditOutlined } from '@ant-design/icons'
import { skusAPI, warehousesAPI } from '../api'

function SKUPage() {
  const [modalOpen, setModalOpen] = useState(false)
  const [editingSKU, setEditingSKU] = useState(null)
  const [form] = Form.useForm()
  const queryClient = useQueryClient()

  const { data: skus, isLoading } = useQuery({
    queryKey: ['skus'],
    queryFn: () => skusAPI.getAll().then(res => res.data),
  })

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehousesAPI.getAll().then(res => res.data),
  })

  const createMutation = useMutation({
    mutationFn: (data) => skusAPI.create(data),
    onSuccess: () => {
      message.success('创建成功')
      setModalOpen(false)
      form.resetFields()
      queryClient.invalidateQueries(['skus'])
    },
    onError: (err) => {
      message.error(err.response?.data?.detail || '创建失败')
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ sku, data }) => skusAPI.update(sku, data),
    onSuccess: () => {
      message.success('更新成功')
      setModalOpen(false)
      setEditingSKU(null)
      form.resetFields()
      queryClient.invalidateQueries(['skus'])
    },
    onError: (err) => {
      message.error(err.response?.data?.detail || '更新失败')
    },
  })

  const handleCreate = () => {
    setEditingSKU(null)
    form.resetFields()
    setModalOpen(true)
  }

  const handleEdit = (sku) => {
    setEditingSKU(sku)
    form.setFieldsValue({
      name: sku.name,
      category: sku.category,
      unit: sku.unit,
      avg_cost: sku.avg_cost,
      high_value: sku.high_value,
    })
    setModalOpen(true)
  }

  const handleSubmit = (values) => {
    if (editingSKU) {
      updateMutation.mutate({ sku: editingSKU.sku, data: values })
    } else {
      createMutation.mutate(values)
    }
  }

  const columns = [
    { title: 'SKU', dataIndex: 'sku', key: 'sku' },
    { title: '商品名称', dataIndex: 'name', key: 'name' },
    { title: '分类', dataIndex: 'category', key: 'category' },
    { title: '单位', dataIndex: 'unit', key: 'unit' },
    { title: '平均成本', dataIndex: 'avg_cost', key: 'avg_cost', render: v => `¥${v?.toFixed(2) || 0}` },
    { 
      title: '高价值', 
      dataIndex: 'high_value', 
      key: 'high_value',
      render: v => v ? <Tag color="red">是</Tag> : <Tag color="green">否</Tag>
    },
    { 
      title: '状态', 
      dataIndex: 'frozen', 
      key: 'frozen',
      render: v => v ? <Tag color="orange">盘点中</Tag> : <Tag color="green">正常</Tag>
    },
    { 
      title: '分仓库存', 
      key: 'stock',
      render: (_, record) => (
        <Space wrap>
          {Object.entries(record.stock || {}).map(([wh, qty]) => (
            <Tag key={wh}>{warehouses?.find(w => w.id === wh)?.name || wh}: {qty}</Tag>
          ))}
        </Space>
      )
    },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>
          编辑
        </Button>
      ),
    },
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <h2>商品管理</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
          新增商品
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={skus}
        loading={isLoading}
        rowKey="sku"
      />

      <Modal
        title={editingSKU ? '编辑商品' : '新增商品'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          {!editingSKU && (
            <Form.Item name="sku" label="SKU编码" rules={[{ required: true }]}>
              <Input placeholder="请输入SKU编码" />
            </Form.Item>
          )}
          <Form.Item name="name" label="商品名称" rules={[{ required: true }]}>
            <Input placeholder="请输入商品名称" />
          </Form.Item>
          <Form.Item name="category" label="分类" rules={[{ required: true }]}>
            <Input placeholder="请输入分类" />
          </Form.Item>
          <Form.Item name="unit" label="单位" rules={[{ required: true }]}>
            <Input placeholder="请输入单位（如：个、件）" />
          </Form.Item>
          <Form.Item name="avg_cost" label="平均成本">
            <InputNumber style={{ width: '100%' }} placeholder="请输入平均成本" />
          </Form.Item>
          <Form.Item name="high_value" label="是否高价值商品">
            <Select>
              <Select.Option value={true}>是</Select.Option>
              <Select.Option value={false}>否</Select.Option>
            </Select>
          </Form.Item>
          {!editingSKU && (
            <Form.Item label="初始库存">
              {warehouses?.map(wh => (
                <Form.Item key={wh.id} name={['initial_stock', wh.id]} noStyle>
                  <InputNumber
                    style={{ width: '100%', marginBottom: 8 }}
                    placeholder={`${wh.name} 库存数量`}
                    min={0}
                  />
                </Form.Item>
              ))}
            </Form.Item>
          )}
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={createMutation.isPending || updateMutation.isPending}>
              {editingSKU ? '更新' : '创建'}
            </Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default SKUPage
