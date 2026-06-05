import { useState, useEffect, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Table, Button, Modal, Form, Select, Input, InputNumber, Space, message, Tag, Tabs, List, Typography } from 'antd'
import { PlusOutlined, CheckOutlined, EyeOutlined, QrcodeOutlined } from '@ant-design/icons'
import { inventoryAPI, skusAPI, warehousesAPI } from '../api'
import dayjs from 'dayjs'

const { Text } = Typography

function InventoryPage() {
  const [startModalOpen, setStartModalOpen] = useState(false)
  const [countModalOpen, setCountModalOpen] = useState(false)
  const [reportModalOpen, setReportModalOpen] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [counts, setCounts] = useState({})
  const [scanResult, setScanResult] = useState(null)
  const videoRef = useRef(null)
  const [isScanning, setIsScanning] = useState(false)
  const [form] = Form.useForm()
  const queryClient = useQueryClient()

  const { data: orders, isLoading } = useQuery({
    queryKey: ['inventoryOrders'],
    queryFn: () => inventoryAPI.getInventoryOrders().then(res => res.data),
  })

  const { data: skus } = useQuery({
    queryKey: ['skus'],
    queryFn: () => skusAPI.getAll().then(res => res.data),
  })

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehousesAPI.getAll().then(res => res.data),
  })

  const { data: report } = useQuery({
    queryKey: ['inventoryReport', selectedOrder?.id],
    queryFn: () => selectedOrder ? inventoryAPI.getInventoryReport(selectedOrder.id).then(res => res.data) : null,
    enabled: !!selectedOrder && reportModalOpen,
  })

  const startMutation = useMutation({
    mutationFn: ({ warehouseId, operator }) => inventoryAPI.startInventory(warehouseId, operator),
    onSuccess: () => {
      message.success('盘点已开始，相关商品已冻结')
      setStartModalOpen(false)
      form.resetFields()
      queryClient.invalidateQueries(['inventoryOrders', 'skus'])
    },
  })

  const submitMutation = useMutation({
    mutationFn: ({ id, counts }) => inventoryAPI.submitInventory(id, counts),
    onSuccess: () => {
      message.success('盘点结果已提交')
      setCountModalOpen(false)
      queryClient.invalidateQueries(['inventoryOrders'])
    },
  })

  const approveMutation = useMutation({
    mutationFn: ({ id, approver }) => inventoryAPI.approveInventory(id, approver),
    onSuccess: () => {
      message.success('盘点已确认，库存已更新')
      queryClient.invalidateQueries(['inventoryOrders', 'skus', 'warehouses'])
    },
  })

  const startScan = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        setIsScanning(true)
        detectBarcode()
      }
    } catch (err) {
      message.error('无法访问摄像头，请检查权限')
    }
  }

  const stopScan = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach(track => track.stop())
      setIsScanning(false)
    }
  }

  const detectBarcode = () => {
    if ('BarcodeDetector' in window) {
      const detector = new window.BarcodeDetector()
      const detect = async () => {
        if (!videoRef.current || !isScanning) return
        try {
          const barcodes = await detector.detect(videoRef.current)
          if (barcodes.length > 0) {
            const code = barcodes[0].rawValue
            setScanResult(code)
            if (selectedOrder) {
              setCounts(prev => ({ ...prev, [code]: (prev[code] || 0) + 1 }))
            }
            stopScan()
            return
          }
        } catch (e) {
        }
        requestAnimationFrame(detect)
      }
      detect()
    } else {
      message.info('浏览器不支持条码检测，请手动输入')
    }
  }

  useEffect(() => {
    return () => stopScan()
  }, [])

  const handleCount = (order) => {
    setSelectedOrder(order)
    const initialCounts = {}
    order.items.forEach(item => {
      initialCounts[item.sku] = item.expected_qty
    })
    setCounts(initialCounts)
    setCountModalOpen(true)
  }

  const handleViewReport = (order) => {
    setSelectedOrder(order)
    setReportModalOpen(true)
  }

  const handleSubmitCount = () => {
    const countArray = Object.entries(counts).map(([sku, actual_qty]) => ({ sku, actual_qty }))
    submitMutation.mutate({ id: selectedOrder.id, counts: countArray })
  }

  const reportColumns = [
    { title: 'SKU', dataIndex: 'sku', key: 'sku' },
    { title: '商品名称', dataIndex: 'sku_name', key: 'name' },
    { title: '账面数量', dataIndex: 'expected_qty', key: 'expected' },
    { title: '实际数量', dataIndex: 'actual_qty', key: 'actual' },
    { 
      title: '差异', 
      dataIndex: 'difference', 
      key: 'diff',
      render: v => <Text type={v > 0 ? 'success' : v < 0 ? 'danger' : undefined}>{v}</Text>
    },
    { 
      title: '差异金额', 
      dataIndex: 'diff_value', 
      key: 'value',
      render: v => `¥${v?.toFixed(2) || 0}`
    },
  ]

  const columns = [
    { title: '盘点单号', dataIndex: 'id', key: 'id', width: 150, render: v => v.slice(0, 8) },
    { title: '仓库', dataIndex: 'warehouse_id', key: 'warehouse', render: v => warehouses?.find(w => w.id === v)?.name || v },
    { title: '商品数', dataIndex: 'items', key: 'items', render: v => v?.length || 0 },
    { title: '操作人', dataIndex: 'operator', key: 'operator' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status) => {
        const colors = { pending: 'orange', approved: 'green', rejected: 'red' }
        const labels = { pending: '盘点中', approved: '已完成', rejected: '已取消' }
        return <Tag color={colors[status]}>{labels[status]}</Tag>
      },
    },
    { title: '创建时间', dataIndex: 'create_time', key: 'time', render: v => dayjs(v).format('MM-DD HH:mm') },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Space>
          {record.status === 'pending' && !record.submit_time && (
            <Button type="link" onClick={() => handleCount(record)}>
              录入盘点
            </Button>
          )}
          {record.submit_time && record.status === 'pending' && (
            <Button type="link" icon={<CheckOutlined />} onClick={() => approveMutation.mutate({ id: record.id, approver: 'admin' })}>
              确认更新
            </Button>
          )}
          {record.status === 'approved' && (
            <Button type="link" icon={<EyeOutlined />} onClick={() => handleViewReport(record)}>
              查看报告
            </Button>
          )}
        </Space>
      ),
    },
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <h2>盘点管理</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setStartModalOpen(true)}>
          开始盘点
        </Button>
      </div>

      <Tabs
        items={[
          {
            key: 'all',
            label: '全部盘点单',
            children: (
              <Table columns={columns} dataSource={orders} loading={isLoading} rowKey="id" />
            ),
          },
          {
            key: 'pending',
            label: '进行中',
            children: (
              <Table
                columns={columns}
                dataSource={orders?.filter(o => o.status === 'pending')}
                loading={isLoading}
                rowKey="id"
              />
            ),
          },
        ]}
      />

      <Modal
        title="开始盘点"
        open={startModalOpen}
        onCancel={() => setStartModalOpen(false)}
        footer={null}
      >
        <Form form={form} layout="vertical" onFinish={(v) => startMutation.mutate(v)}>
          <Form.Item name="operator" label="操作人" rules={[{ required: true }]}>
            <Input placeholder="请输入操作人姓名" />
          </Form.Item>
          <Form.Item name="warehouseId" label="盘点仓库" rules={[{ required: true }]}>
            <Select placeholder="选择仓库">
              {warehouses?.filter(w => w.status === 'active').map(wh => (
                <Select.Option key={wh.id} value={wh.id}>{wh.name}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={startMutation.isPending}>
              开始盘点（冻结商品）
            </Button>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="录入盘点数量"
        open={countModalOpen}
        onCancel={() => setCountModalOpen(false)}
        onOk={handleSubmitCount}
        width={900}
        okText="提交盘点结果"
      >
        <div style={{ marginBottom: 16 }}>
          <Button icon={<QrcodeOutlined />} onClick={isScanning ? stopScan : startScan}>
            {isScanning ? '停止扫码' : '扫码盘点'}
          </Button>
          {scanResult && <Tag color="green" style={{ marginLeft: 8 }}>已扫描: {scanResult}</Tag>}
          {isScanning && (
            <video ref={videoRef} autoPlay playsInline style={{ width: '100%', maxHeight: 200, marginTop: 8 }} />
          )}
        </div>

        <List
          dataSource={selectedOrder?.items}
          renderItem={(item) => {
            const skuInfo = skus?.find(s => s.sku === item.sku)
            return (
              <List.Item key={item.sku}>
                <Space style={{ width: '100%' }}>
                  <div style={{ flex: 1 }}>
                    <div><strong>{skuInfo?.name || item.sku}</strong></div>
                    <div style={{ color: '#666', fontSize: 12 }}>账面: {item.expected_qty}</div>
                  </div>
                  <InputNumber
                    value={counts[item.sku]}
                    onChange={(v) => setCounts(prev => ({ ...prev, [item.sku]: v }))}
                    min={0}
                    style={{ width: 120 }}
                  />
                </Space>
              </List.Item>
            )
          }}
        />
      </Modal>

      <Modal
        title="盘点差异报告"
        open={reportModalOpen}
        onCancel={() => setReportModalOpen(false)}
        footer={null}
        width={1000}
      >
        <div style={{ marginBottom: 16 }}>
          <p><strong>总差异金额：</strong>¥{report?.total_diff_value?.toFixed(2) || 0}</p>
        </div>
        <Table
          columns={reportColumns}
          dataSource={report?.items}
          rowKey="sku"
          size="small"
          pagination={false}
        />
      </Modal>
    </div>
  )
}

export default InventoryPage
