from datetime import datetime
from .models import EmailNotification, WarningItem
from .storage import store, generate_id


async def check_and_send_warning_email():
    skus = await store.get_all_skus()
    warehouses = await store.get_all_warehouses()
    warehouse_map = {w.id: w.name for w in warehouses}

    warnings = []
    for sku in skus:
        for warehouse_id, safety_threshold in sku.safety_stock.items():
            current_qty = sku.stock.get(warehouse_id, 0)
            if current_qty < safety_threshold:
                deficit = safety_threshold - current_qty
                deficit_percent = (deficit / safety_threshold * 100) if safety_threshold > 0 else 100
                warnings.append(WarningItem(
                    sku=sku.sku,
                    sku_name=sku.name,
                    warehouse_id=warehouse_id,
                    warehouse_name=warehouse_map.get(warehouse_id, warehouse_id),
                    current_stock=current_qty,
                    safety_stock=safety_threshold,
                    deficit_percent=round(deficit_percent, 2)
                ))

    if not warnings:
        return None

    warnings.sort(key=lambda x: x.deficit_percent, reverse=True)

    subject = f"库存预警通知 - {datetime.now().strftime('%Y-%m-%d')}"
    content_lines = [
        "以下SKU库存低于安全库存阈值：",
        "",
        "| SKU | 商品名称 | 仓库 | 当前库存 | 安全库存 | 缺口百分比 |",
        "|-----|---------|------|---------|---------|-----------|"
    ]

    for w in warnings:
        content_lines.append(
            f"| {w.sku} | {w.sku_name} | {w.warehouse_name} | {w.current_stock} | {w.safety_stock} | {w.deficit_percent}% |"
        )

    content_lines.extend([
        "",
        "请及时安排补货。",
        "",
        "此邮件由系统自动生成。"
    ])

    email = EmailNotification(
        id=generate_id(),
        recipient="buyer@company.com",
        subject=subject,
        content="\n".join(content_lines),
        send_time=datetime.now(),
        items=warnings
    )

    await store.add_email_notification(email)

    print(f"=== 模拟发送邮件 ===")
    print(f"收件人: {email.recipient}")
    print(f"主题: {email.subject}")
    print(f"内容:")
    print(email.content)
    print(f"====================")

    return email
