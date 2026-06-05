import { useState } from 'react'
import { Layout, Menu, theme } from 'antd'
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import {
  AppstoreOutlined,
  ShopOutlined,
  SwapOutlined,
  PlusOutlined,
  MinusOutlined,
  BarChartOutlined,
  ExclamationCircleOutlined,
  FileTextOutlined,
  HistoryOutlined,
} from '@ant-design/icons'

import SKUPage from './pages/SKUPage'
import WarehousePage from './pages/WarehousePage'
import TransferPage from './pages/TransferPage'
import RestockPage from './pages/RestockPage'
import AdjustPage from './pages/AdjustPage'
import InventoryPage from './pages/InventoryPage'
import WarningPage from './pages/WarningPage'
import ReportPage from './pages/ReportPage'
import LogPage from './pages/LogPage'

const { Header, Sider, Content } = Layout

const menuItems = [
  { key: '/skus', icon: <AppstoreOutlined />, label: '商品管理' },
  { key: '/warehouses', icon: <ShopOutlined />, label: '仓库管理' },
  { key: '/transfers', icon: <SwapOutlined />, label: '库存调拨' },
  { key: '/restock', icon: <PlusOutlined />, label: '补货管理' },
  { key: '/adjust', icon: <MinusOutlined />, label: '库存调整' },
  { key: '/inventory', icon: <FileTextOutlined />, label: '盘点管理' },
  { key: '/warnings', icon: <ExclamationCircleOutlined />, label: '库存预警' },
  { key: '/reports', icon: <BarChartOutlined />, label: '统计报表' },
  { key: '/logs', icon: <HistoryOutlined />, label: '操作日志' },
]

function App() {
  const [collapsed, setCollapsed] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken()

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider collapsible collapsed={collapsed} onCollapse={setCollapsed}>
        <div style={{ height: 64, margin: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <h2 style={{ color: 'white', margin: 0, fontSize: collapsed ? 14 : 20 }}>
            {collapsed ? 'IMS' : '库存管理系统'}
          </h2>
        </div>
        <Menu
          theme="dark"
          selectedKeys={[location.pathname]}
          mode="inline"
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header style={{ padding: 0, background: colorBgContainer }} />
        <Content style={{ margin: '24px 16px', padding: 24, minHeight: 280, background: colorBgContainer, borderRadius: borderRadiusLG }}>
          <Routes>
            <Route path="/skus" element={<SKUPage />} />
            <Route path="/warehouses" element={<WarehousePage />} />
            <Route path="/transfers" element={<TransferPage />} />
            <Route path="/restock" element={<RestockPage />} />
            <Route path="/adjust" element={<AdjustPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/warnings" element={<WarningPage />} />
            <Route path="/reports" element={<ReportPage />} />
            <Route path="/logs" element={<LogPage />} />
            <Route path="/" element={<SKUPage />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  )
}

export default App
