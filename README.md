# 库存管理系统

一个完整的在线库存管理系统，前端使用 React + Ant Design + React Query，后端使用 Python FastAPI。

## 功能特性

### 核心功能
- **商品管理**：SKU 管理、分类、单位、安全库存配置
- **仓库管理**：多仓库支持、容量限制、容量使用率监控
- **库存调拨**：批量调拨、并发锁保护、审批流程、紧急调拨、PDF 导出
- **补货管理**：供应商管理、补货审批
- **库存调整**：支持损坏/丢失/退回/盘盈等原因调整
- **盘点管理**：商品冻结、扫码盘点、差异分析、盘点报告
- **库存预警**：分仓库阈值配置、邮件通知（模拟）
- **操作日志**：完整的库存变动记录
- **统计报表**：全国库存汇总、SKU 总览

### 技术特性
- 后端全异步 async/await 支持
- 行级并发锁（sku_id + warehouse_id）防止并发写穿
- Pydantic 请求体校验
- 内存数据存储（重启丢失，适合每日盘点场景）
- 前端 React Query 数据缓存
- 浏览器 BarcodeDetector API 扫码支持

## 快速开始

### 方式一：分别启动（推荐）

#### 启动后端服务
```bash
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

后端 API 文档：http://localhost:8000/docs

#### 启动前端服务
```bash
cd frontend
npm install
npm run dev
```

前端访问：http://localhost:3000

## 项目结构

```
.
├── backend/
│   ├── app/
│   │   ├── main.py           # FastAPI 入口
│   │   ├── models.py         # Pydantic 数据模型
│   │   ├── storage.py        # 内存存储 + 并发锁
│   │   ├── pdf_generator.py  # PDF 生成
│   │   ├── email_service.py  # 预警邮件服务
│   │   └── routers/
│   │       ├── skus.py       # 商品 API
│   │       ├── warehouses.py # 仓库 API
│   │       ├── transfers.py  # 调拨 API
│   │       └── inventory.py  # 补货/调整/盘点 API
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── App.jsx           # 主应用
    │   ├── api.js            # API 封装
    │   └── pages/            # 页面组件
    ├── package.json
    └── vite.config.js
```

## API 接口

### 商品管理
- `GET /api/skus` - 获取商品列表
- `POST /api/skus` - 创建商品
- `PUT /api/skus/{sku}` - 更新商品
- `GET /api/skus/warning/list` - 获取库存预警列表

### 仓库管理
- `GET /api/warehouses` - 获取仓库列表
- `POST /api/warehouses` - 创建仓库
- `GET /api/warehouses/{id}/stock` - 获取仓库库存

### 库存调拨
- `POST /api/transfer` - 创建调拨单
- `GET /api/transfers` - 获取调拨单列表
- `POST /api/transfers/{id}/approve` - 审批通过
- `POST /api/transfers/{id}/reject` - 审批拒绝
- `GET /api/transfers/{id}/pdf` - 下载调拨单 PDF

### 补货管理
- `POST /api/restock` - 创建补货单
- `GET /api/restocks` - 获取补货单列表
- `POST /api/restocks/{id}/approve` - 审批通过

### 库存调整
- `POST /api/adjust` - 调整库存

### 盘点管理
- `POST /api/inventory/start` - 开始盘点（冻结商品）
- `POST /api/inventory/{id}/submit` - 提交盘点结果
- `POST /api/inventory/{id}/approve` - 确认盘点更新
- `GET /api/inventory/{id}/report` - 盘点差异报告

### 其他
- `GET /api/logs` - 操作日志
- `GET /api/reports/national-stock` - 全国库存报表
- `POST /api/trigger-warning-email` - 触发预警邮件

## 审批规则

### 调拨审批
- 数量超过 100 件需审批
- 涉及高价值 SKU 需审批
- 紧急调拨跳过审批（记录日志）

### 补货审批
- 金额超过 10,000 元需审批

## 并发控制

使用行级锁 (`sku_id + warehouse_id` 作为 key) 防止并发问题：
- 调拨操作：同时锁定调出和调入仓库
- 盘点冻结：盘点期间商品禁止所有写入操作（返回 409）

## 注意事项

- 数据存储在内存中，服务重启后数据丢失
- 适合每日盘点的动态库存场景
- 邮件发送为模拟实现，仅在控制台输出
- 扫码功能需要支持 BarcodeDetector API 的浏览器
