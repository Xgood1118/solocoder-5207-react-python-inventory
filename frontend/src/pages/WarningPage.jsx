import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Table, Button, message, Space, Tag, Statistic, Card, Row, Col } from 'antd'
import { BellOutlined, MailOutlined } from '@ant-design/icons'
import { skusAPI, inventoryAPI } from '../api'

function WarningPage() {
  const queryClient = useQueryClient()

  const { data: warnings, isLoading } = useQuery({
    queryKey: ['warnings'],
    queryFn: () => skusAPI.getWarnings().then(res => res.data),
  })

  const triggerEmailMutation = useMutation({
    mutationFn: () => inventoryAPI.triggerWarningEmail(),
    onSuccess: (res) => {
      if (res.data.email_id) {
        message.success('预警邮件已发送（模拟）')
      } else {
        message.info('当前没有需要预警的商品')
      }
      queryClient.invalidateQueries(['warnings'])
    },
  })

  const columns = [
    { title: 'SKU', dataIndex: 'sku', key: 'sku' },
    { title: '商品名称', dataIndex: 'sku_name', key: 'name' },
    { title: '仓库', dataIndex: 'warehouse_name', key: 'warehouse' },
    { 
      title: '当前库存', 
      dataIndex: 'current_stock', 
      key: 'current',
      render: v => <Tag color="red">{v}</Tag>
    },
    { title: '安全库存', dataIndex: 'safety_stock', key: 'safety' },
    { 
      title: '缺口百分比', 
      dataIndex: 'deficit_percent', 
      key: 'percent',
      render: v => <span style={{ color: v > 50 ? 'red' : 'orange' }}>{v}%</span>,
      sorter: (a, b) => a.deficit_percent - b.deficit_percent,
      defaultSortOrder: 'descend',
    },
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>库存预警</h2>
        <Button 
          type="primary" 
          icon={<MailOutlined />} 
          onClick={() => triggerEmailMutation.mutate()}
          loading={triggerEmailMutation.isPending}
        >
          发送预警邮件
        </Button>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={8}>
          <Card>
            <Statistic
              title="预警商品数"
              value={warnings?.length || 0}
              prefix={<BellOutlined />}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="严重预警 (>50%缺口)"
              value={warnings?.filter(w => w.deficit_percent > 50).length || 0}
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="涉及仓库数"
              value={new Set(warnings?.map(w => w.warehouse_id)).size || 0}
              valueStyle={{ color: '#3f8600' }}
            />
          </Card>
        </Col>
      </Row>

      <Table
        columns={columns}
        dataSource={warnings}
        loading={isLoading}
        rowKey={(record) => `${record.sku}-${record.warehouse_id}`}
      />
    </div>
  )
}

export default WarningPage
