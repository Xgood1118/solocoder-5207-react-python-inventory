from io import BytesIO
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.units import cm


def generate_transfer_pdf(transfer, from_warehouse, to_warehouse, sku_details):
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=2*cm, leftMargin=2*cm,
                            topMargin=2*cm, bottomMargin=2*cm)

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=20,
        alignment=1,
        spaceAfter=20
    )
    subtitle_style = ParagraphStyle(
        'Subtitle',
        parent=styles['Heading2'],
        fontSize=14,
        spaceAfter=10
    )
    normal_style = styles['Normal']

    elements = []

    elements.append(Paragraph("调拨单", title_style))
    elements.append(Spacer(1, 12))

    info_data = [
        ["调拨单号:", transfer.id, "日期:", transfer.create_time.strftime("%Y-%m-%d %H:%M")],
        ["调出仓库:", from_warehouse.name, "调入仓库:", to_warehouse.name],
        ["操作人:", transfer.operator, "类型:", transfer.type],
        ["状态:", transfer.status, "审批人:", transfer.approver or "-"],
    ]
    info_table = Table(info_data, colWidths=[3*cm, 5*cm, 3*cm, 5*cm])
    info_table.setStyle(TableStyle([
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.lightgrey),
    ]))
    elements.append(info_table)
    elements.append(Spacer(1, 20))

    elements.append(Paragraph("商品明细", subtitle_style))

    table_data = [["序号", "SKU", "商品名称", "数量", "单位"]]
    for idx, item in enumerate(sku_details, 1):
        table_data.append([str(idx), item["sku"], item["name"], str(item["quantity"]), "个"])

    table = Table(table_data, colWidths=[1.5*cm, 3*cm, 6*cm, 2.5*cm, 2*cm])
    table.setStyle(TableStyle([
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 11),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 10),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
        ('BACKGROUND', (0, 0), (-1, 0), colors.lightblue),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
    ]))
    elements.append(table)
    elements.append(Spacer(1, 20))

    if transfer.remark:
        elements.append(Paragraph(f"备注: {transfer.remark}", normal_style))
        elements.append(Spacer(1, 15))

    signature_data = [
        ["调出方签字:", "_______________", "调入方签字:", "_______________"],
        ["日期:", "_______________", "日期:", "_______________"],
    ]
    sig_table = Table(signature_data, colWidths=[3*cm, 4*cm, 3*cm, 4*cm])
    sig_table.setStyle(TableStyle([
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 10),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 10),
    ]))
    elements.append(sig_table)

    doc.build(elements)
    buffer.seek(0)
    return buffer.getvalue()


def generate_inventory_report_pdf(order, report_items):
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=2*cm, leftMargin=2*cm,
                            topMargin=2*cm, bottomMargin=2*cm)

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=20,
        alignment=1,
        spaceAfter=20
    )
    subtitle_style = ParagraphStyle(
        'Subtitle',
        parent=styles['Heading2'],
        fontSize=14,
        spaceAfter=10
    )

    elements = []
    elements.append(Paragraph("盘点差异报告", title_style))
    elements.append(Spacer(1, 12))

    info_data = [
        ["盘点单号:", order.id, "仓库:", order.warehouse_id],
        ["创建时间:", order.create_time.strftime("%Y-%m-%d %H:%M"),
         "提交时间:", order.submit_time.strftime("%Y-%m-%d %H:%M") if order.submit_time else "-"],
    ]
    info_table = Table(info_data, colWidths=[3*cm, 5*cm, 3*cm, 5*cm])
    info_table.setStyle(TableStyle([
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.lightgrey),
    ]))
    elements.append(info_table)
    elements.append(Spacer(1, 20))

    elements.append(Paragraph("差异明细（按差异金额排序）", subtitle_style))

    table_data = [["序号", "SKU", "商品名称", "账面数量", "实际数量", "差异", "单价", "差异金额"]]
    for idx, item in enumerate(report_items, 1):
        diff_value = item.get("diff_value", 0)
        table_data.append([
            str(idx),
            item["sku"],
            item["sku_name"],
            str(item["expected_qty"]),
            str(item["actual_qty"]),
            str(item["difference"]),
            f"{item['avg_cost']:.2f}",
            f"{diff_value:.2f}"
        ])

    col_widths = [1.2*cm, 2.5*cm, 3.5*cm, 2*cm, 2*cm, 1.5*cm, 2*cm, 2.5*cm]
    table = Table(table_data, colWidths=col_widths)
    table.setStyle(TableStyle([
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 9),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
        ('BACKGROUND', (0, 0), (-1, 0), colors.lightblue),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
    ]))
    elements.append(table)

    doc.build(elements)
    buffer.seek(0)
    return buffer.getvalue()
