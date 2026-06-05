import { useQuery } from '@tanstack/react-query'
import { Table, Card, Statistic, Row, Col, Space, Tag } from 'antd'
import { inventoryAPI, skusAPI, warehousesAPI } from '../api'

function ReportPage() {
  const { data: nationalStock, isLoading } = useQuery({
    queryKey: ['nationalStock'],
    queryFn: () => inventoryAPI.getNationalStock().then(res => res.data),
  })

  const { data: skus } = useQuery({
    queryKey: ['skus'],
    queryFn: () => skusAPI.getAll().then(res => res.data),
  })

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehousesAPI.getAll().then(res => res.data),
  })

  const totalValue = nationalStock?.reduce((sum, item) => sum + (item.total_value || 0), 0) || 0
  const totalStock = nationalStock?.reduce((sum, item) => sum + (item.total_stock || 0), 0) || 0

  const columns = [
    { title: 'SKU', dataIndex: 'sku', key: 'sku', fixed: 'left' },
    { title: '商品名称', dataIndex: 'name', key: 'name', fixed: 'left' },
    { title: '分类', dataIndex: 'category', key: 'category' },
    { 
      title: '全国总库存', 
      dataIndex: 'total_stock', 
      key: 'total',
      render: v => <strong>{v}</strong>,
    },
    ...(warehouses?.map(wh => ({
      title: wh.name,
      key: wh.id,
      render: (_, record) => {
        const qty = record.stock_by_warehouse?.[wh.id] || 0
        return <Tag color={qty > 0 ? 'green' : 'default'}>{qty}</Tag>
      },
    })) || []),
    { title: '平均成本', dataIndex: 'avg_cost', key: 'cost', render: v => `¥${v?.toFixed(2) || 0}` },
    { 
      title: '总价值', 
      dataIndex: 'total_value', 
      key: 'value',
      render: v => `¥${v?.toFixed(2) || 0}`,
    },
  ]

  return (
    <div>
      <h2>全国库存汇总报表</h2>

      <Row gutter={16} style={{ marginBottom: 24, marginTop: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="SKU总数"
              value={skus?.length || 0}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="仓库数"
              value={warehouses?.length || 0}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="全国总库存"
              value={totalStock}
              suffix="件"
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="库存总价值"
              value={totalValue}
              precision={2}
              prefix="¥"
              valueStyle={{ color: '#3f8600' }}
            />
          </Card>
        </Col>
      </Row>

      <Table
        columns={columns}
        dataSource={nationalStock}
        loading={isLoading}
        rowKey="sku"
        scroll={{ x: 1200 }}
      />
    </div>
  )
}

export default ReportPage
