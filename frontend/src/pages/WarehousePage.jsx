import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Table, Button, Modal, Form, Input, InputNumber, Select, message, Tag, Card, Row, Col, Progress } from 'antd'
import { PlusOutlined, EyeOutlined } from '@ant-design/icons'
import { warehousesAPI } from '../api'
import dayjs from 'dayjs'

function WarehousePage() {
  const [modalOpen, setModalOpen] = useState(false)
  const [stockModalOpen, setStockModalOpen] = useState(false)
  const [selectedWarehouse, setSelectedWarehouse] = useState(null)
  const [form] = Form.useForm()
  const queryClient = useQueryClient()

  const { data: warehouses, isLoading } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehousesAPI.getAll().then(res => res.data),
  })

  const { data: warehouseStock, isLoading: stockLoading } = useQuery({
    queryKey: ['warehouseStock', selectedWarehouse?.id],
    queryFn: () => selectedWarehouse ? warehousesAPI.getStock(selectedWarehouse.id).then(res => res.data) : null,
    enabled: !!selectedWarehouse && stockModalOpen,
  })

  const createMutation = useMutation({
    mutationFn: (data) => warehousesAPI.create(data),
    onSuccess: () => {
      message.success('创建成功')
      setModalOpen(false)
      form.resetFields()
      queryClient.invalidateQueries(['warehouses'])
    },
    onError: (err) => {
      message.error(err.response?.data?.detail || '创建失败')
    },
  })

  const handleViewStock = (wh) => {
    setSelectedWarehouse(wh)
    setStockModalOpen(true)
  }

  const stockColumns = [
    { title: 'SKU', dataIndex: 'sku', key: 'sku' },
    { title: '商品名称', dataIndex: 'name', key: 'name' },
    { title: '分类', dataIndex: 'category', key: 'category' },
    { title: '库存数量', dataIndex: 'quantity', key: 'quantity', render: v => v || 0 },
    { title: '单位', dataIndex: 'unit', key: 'unit' },
  ]

  const columns = [
    { title: '仓库名称', dataIndex: 'name', key: 'name' },
    { title: '地址', dataIndex: 'address', key: 'address' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: v => v === 'active' ? <Tag color="green">在用</Tag> : <Tag color="gray">停用</Tag>,
    },
    {
      title: '容量使用',
      key: 'capacity',
      render: (_, record) => {
        const percent = record.max_capacity > 0 ? (record.current_capacity / record.max_capacity * 100) : 0
        return (
          <Progress
            percent={percent.toFixed(1)}
            format={() => `${record.current_capacity?.toFixed(2) || 0} / ${record.max_capacity} m³`}
          />
        )
      },
    },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewStock(record)}>
          查看库存
        </Button>
      ),
    },
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <h2>仓库管理</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
          新增仓库
        </Button>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {warehouses?.map(wh => (
          <Col span={8} key={wh.id}>
            <Card 
              title={wh.name} 
              size="small"
              extra={
                <Tag color={wh.status === 'active' ? 'green' : 'default'}>
                  {wh.status === 'active' ? '在用' : '停用'}
                </Tag>
              }
            >
              <p><strong>地址：</strong>{wh.address}</p>
              <p><strong>最大容量：</strong>{wh.max_capacity} m³</p>
              <p><strong>已用容量：</strong>{wh.current_capacity?.toFixed(2)} m³</p>
              <Progress
                percent={wh.max_capacity > 0 ? (wh.current_capacity / wh.max_capacity * 100) : 0}
                size="small"
              />
              <Button 
                type="link" 
                style={{ padding: 0, marginTop: 8 }}
                onClick={() => handleViewStock(wh)}
              >
                查看库存详情
              </Button>
            </Card>
          </Col>
        ))}
      </Row>

      <Table
        columns={columns}
        dataSource={warehouses}
        loading={isLoading}
        rowKey="id"
        pagination={false}
      />

      <Modal
        title="新增仓库"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
      >
        <Form form={form} layout="vertical" onFinish={(v) => createMutation.mutate(v)}>
          <Form.Item name="name" label="仓库名称" rules={[{ required: true }]}>
            <Input placeholder="请输入仓库名称" />
          </Form.Item>
          <Form.Item name="address" label="地址" rules={[{ required: true }]}>
            <Input placeholder="请输入地址" />
          </Form.Item>
          <Form.Item name="status" label="状态" initialValue="active">
            <Select>
              <Select.Option value="active">在用</Select.Option>
              <Select.Option value="inactive">停用</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="max_capacity" label="最大容量 (m³)" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} min={0} placeholder="请输入最大容量" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={createMutation.isPending}>
              创建
            </Button>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`${selectedWarehouse?.name} - 库存明细`}
        open={stockModalOpen}
        onCancel={() => setStockModalOpen(false)}
        footer={null}
        width={800}
      >
        <Table
          columns={stockColumns}
          dataSource={warehouseStock?.stock}
          loading={stockLoading}
          rowKey="sku"
          size="small"
        />
      </Modal>
    </div>
  )
}

export default WarehousePage
