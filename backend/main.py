import os
import webview
import db
import json
import datetime
import shutil
from decimal import Decimal

def serialize_val(val):
    if isinstance(val, (datetime.datetime, datetime.date)):
        return val.isoformat()
    if isinstance(val, Decimal):
        return float(val)
    return val

def nest_row(row):
    nested = {}
    for k, v in row.items():
        if k == 'utilities' and isinstance(v, str):
            try:
                v = json.loads(v)
            except Exception:
                pass
        
        parts = k.split('.')
        current = nested
        for part in parts[:-1]:
            if part not in current:
                current[part] = {}
            current = current[part]
        
        # If the value is serializable
        current[parts[-1]] = serialize_val(v)
    return nested

class Api:
    def __init__(self):
        self._window = None

    def export_invoice_pdf(self, inv):
        """Generate a PDF invoice and save it to user-chosen location via native dialog."""
        if not self._window:
            return {"error": "Window not initialized"}

        room_name  = (inv.get('rooms') or {}).get('name') or inv.get('room_name') or 'Phong'
        billing    = inv.get('billing_month') or ''
        safe_room  = room_name.replace(' ', '_').replace('/', '-')
        default_fn = f"HoaDon_{safe_room}_Thang_{billing}.pdf"

        save_path_tuple = self._window.create_file_dialog(
            webview.SAVE_DIALOG,
            file_types=('PDF Files (*.pdf)', 'All Files (*.*)'),
            save_filename=default_fn
        )

        if not save_path_tuple:
            return {"status": "cancelled"}
        save_path = save_path_tuple[0] if isinstance(save_path_tuple, (list, tuple)) else save_path_tuple
        if not save_path:
            return {"status": "cancelled"}

        try:
            from reportlab.lib.pagesizes import A4
            from reportlab.lib.units import mm
            from reportlab.lib import colors
            from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
            from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, HRFlowable
            from reportlab.pdfbase import pdfmetrics
            from reportlab.pdfbase.ttfonts import TTFont
            import os

            # Try to register a UTF-8 font for Vietnamese
            font_name = 'Helvetica'
            for candidate in [
                r'C:\Windows\Fonts\arial.ttf',
                r'C:\Windows\Fonts\calibri.ttf',
                r'C:\Windows\Fonts\times.ttf',
            ]:
                if os.path.exists(candidate):
                    try:
                        pdfmetrics.registerFont(TTFont('VietFont', candidate))
                        font_name = 'VietFont'
                        break
                    except Exception:
                        pass

            doc = SimpleDocTemplate(
                save_path,
                pagesize=A4,
                leftMargin=20*mm,
                rightMargin=20*mm,
                topMargin=20*mm,
                bottomMargin=20*mm,
            )

            styles  = getSampleStyleSheet()
            brand   = colors.HexColor('#1D3557')
            light   = colors.HexColor('#f8f9ff')
            gray    = colors.HexColor('#666666')

            title_style  = ParagraphStyle('title',  fontName=font_name, fontSize=18, textColor=brand, alignment=1, spaceAfter=4)
            sub_style    = ParagraphStyle('sub',    fontName=font_name, fontSize=11, textColor=gray,  alignment=1, spaceAfter=12)
            label_style  = ParagraphStyle('label',  fontName=font_name, fontSize=10, textColor=brand, leading=14)
            value_style  = ParagraphStyle('value',  fontName=font_name, fontSize=10, leading=14)

            story = []

            # --- Header ---
            story.append(Paragraph('HÓA ĐƠN TIỀN PHÒNG & DỊCH VỤ', title_style))
            story.append(Paragraph(f"Kỳ hóa đơn: Tháng {billing}", sub_style))
            story.append(HRFlowable(width='100%', thickness=2, color=brand, spaceAfter=10))

            # --- Info grid (2 columns) ---
            tenant_name = (inv.get('tenants') or {}).get('full_name') or inv.get('tenant_name') or 'N/A'
            created_at  = inv.get('created_at') or ''
            try:
                created_at = datetime.datetime.fromisoformat(created_at).strftime('%d/%m/%Y')
            except Exception:
                pass

            info_data = [
                [Paragraph('<b>Nhà trọ:</b>', label_style), Paragraph('Hương Xuân', value_style),
                 Paragraph('<b>Phòng trọ:</b>', label_style), Paragraph(room_name, value_style)],
                [Paragraph('<b>Khách thuê:</b>', label_style), Paragraph(tenant_name, value_style),
                 Paragraph('<b>Ngày tạo:</b>', label_style), Paragraph(created_at, value_style)],
            ]
            info_table = Table(info_data, colWidths=[35*mm, 55*mm, 35*mm, 55*mm])
            info_table.setStyle(TableStyle([
                ('FONTSIZE', (0,0), (-1,-1), 10),
                ('BOTTOMPADDING', (0,0), (-1,-1), 6),
            ]))
            story.append(info_table)
            story.append(Spacer(1, 8*mm))

            # --- Line items table ---
            def fmt(n):
                try:
                    return f"{int(float(n)):,}".replace(',', '.') + ' đ'
                except Exception:
                    return '0 đ'

            base_rent = float(inv.get('base_rent') or 0)
            el_prev   = float(inv.get('electricity_prev') or 0)
            el_curr   = float(inv.get('electricity_curr') or 0)
            el_price  = float(inv.get('electricity_price') or 0)
            el_total  = (el_curr - el_prev) * el_price

            wa_prev   = float(inv.get('water_prev') or 0)
            wa_curr   = float(inv.get('water_curr') or 0)
            wa_price  = float(inv.get('water_price') or 0)
            wa_total  = (wa_curr - wa_prev) * wa_price

            total_amt = float(inv.get('total_amount') or 0)
            old_debt  = float(inv.get('old_debt') or 0)
            other_svc = total_amt - base_rent - old_debt

            header_style = ParagraphStyle('th', fontName=font_name, fontSize=9, textColor=brand, leading=12)
            cell_style   = ParagraphStyle('td', fontName=font_name, fontSize=9, leading=12)

            rows = [
                [Paragraph('<b>Hạng mục</b>', header_style),
                 Paragraph('<b>Chỉ số cũ</b>', header_style),
                 Paragraph('<b>Chỉ số mới</b>', header_style),
                 Paragraph('<b>Tiêu thụ</b>', header_style),
                 Paragraph('<b>Đơn giá</b>', header_style),
                 Paragraph('<b>Thành tiền</b>', header_style)],
                [Paragraph('Tiền thuê phòng cố định', cell_style),
                 Paragraph('-', cell_style), Paragraph('-', cell_style),
                 Paragraph('-', cell_style), Paragraph('-', cell_style),
                 Paragraph(fmt(base_rent), cell_style)],
                [Paragraph('Tiền điện', cell_style),
                 Paragraph(f'{el_prev:.0f} kWh', cell_style),
                 Paragraph(f'{el_curr:.0f} kWh', cell_style),
                 Paragraph(f'{el_curr - el_prev:.0f} kWh', cell_style),
                 Paragraph(fmt(el_price), cell_style),
                 Paragraph(fmt(el_total), cell_style)],
                [Paragraph('Tiền nước', cell_style),
                 Paragraph(f'{wa_prev:.0f} m³', cell_style),
                 Paragraph(f'{wa_curr:.0f} m³', cell_style),
                 Paragraph(f'{wa_curr - wa_prev:.0f} m³', cell_style),
                 Paragraph(fmt(wa_price), cell_style),
                 Paragraph(fmt(wa_total), cell_style)],
                [Paragraph('Dịch vụ khác (Rác, Internet...)', cell_style),
                 Paragraph('-', cell_style), Paragraph('-', cell_style),
                 Paragraph('-', cell_style), Paragraph('-', cell_style),
                 Paragraph(fmt(other_svc), cell_style)],
            ]
            if old_debt > 0:
                rows.append([
                    Paragraph('Nợ cũ cộng dồn (kỳ trước)', cell_style),
                    Paragraph('-', cell_style), Paragraph('-', cell_style),
                    Paragraph('-', cell_style), Paragraph('-', cell_style),
                    Paragraph(fmt(old_debt), cell_style),
                ])

            col_w = [60*mm, 22*mm, 22*mm, 22*mm, 22*mm, 22*mm]
            items_table = Table(rows, colWidths=col_w, repeatRows=1)
            items_table.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,0), light),
                ('TEXTCOLOR',  (0,0), (-1,0), brand),
                ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#f5f8ff')]),
                ('GRID',       (0,0), (-1,-1), 0.5, colors.HexColor('#dddddd')),
                ('BOTTOMPADDING', (0,0), (-1,-1), 8),
                ('TOPPADDING',    (0,0), (-1,-1), 8),
            ]))
            story.append(items_table)
            story.append(Spacer(1, 6*mm))

            # --- Totals ---
            amount_paid = float(inv.get('amount_paid') or 0)
            remaining   = total_amt - amount_paid

            total_data = [
                ['', Paragraph('Tổng cộng:', label_style), Paragraph(fmt(total_amt), value_style)],
                ['', Paragraph('Đã thanh toán:', label_style), Paragraph(fmt(amount_paid), value_style)],
                ['', Paragraph('<b>Còn lại phải thu:</b>', label_style), Paragraph(f'<b>{fmt(remaining)}</b>', value_style)],
            ]
            total_table = Table(total_data, colWidths=[110*mm, 40*mm, 30*mm])
            total_table.setStyle(TableStyle([
                ('LINEABOVE', (1, 2), (-1, 2), 1.5, brand),
                ('FONTSIZE',  (0,0), (-1,-1), 10),
                ('BOTTOMPADDING', (0,0), (-1,-1), 6),
            ]))
            story.append(total_table)

            story.append(Spacer(1, 12*mm))
            story.append(HRFlowable(width='100%', thickness=0.5, color=colors.HexColor('#eeeeee'), spaceAfter=6))
            story.append(Paragraph('Cảm ơn quý khách đã thuê phòng tại nhà trọ Hương Xuân.', 
                          ParagraphStyle('footer', fontName=font_name, fontSize=9, textColor=gray, alignment=1)))
            story.append(Paragraph('Hóa đơn được xuất tự động từ hệ thống quản lý nhà trọ.',
                          ParagraphStyle('footer2', fontName=font_name, fontSize=9, textColor=gray, alignment=1)))

            doc.build(story)
            return {"status": "success", "path": save_path}

        except Exception as e:
            import traceback
            traceback.print_exc()
            return {"error": f"Lỗi khi tạo PDF: {str(e)}"}

    def export_tenants_excel(self):
        if not self._window:
            return {"error": "Window not initialized"}
        
        # Open native Save File dialog
        save_path_tuple = self._window.create_file_dialog(
            webview.SAVE_DIALOG,
            file_types=('Excel Files (*.xlsx)', 'All Files (*.*)'),
            save_filename='DanhSachDangKyTamTru.xlsx'
        )
        
        # pywebview on some platforms returns a tuple/list or None
        if not save_path_tuple:
            return {"status": "cancelled"}
            
        save_path = save_path_tuple[0] if isinstance(save_path_tuple, (list, tuple)) else save_path_tuple
        if not save_path:
            return {"status": "cancelled"}

        # Query all tenants with room info
        sql = """
            SELECT 
                t.full_name,
                t.gender,
                t.birth_year,
                t.permanent_address,
                t.id_card,
                t.occupation,
                r.name AS room_name,
                t.reason,
                t.arrival_date,
                t.departure_date
            FROM tenants t
            LEFT JOIN contracts c ON t.id = c.tenant_id AND c.status = 'active'
            LEFT JOIN rooms r ON c.room_id = r.id
            ORDER BY r.name ASC, t.full_name ASC
        """
        try:
            rows = db.query_db(sql)
            
            import openpyxl
            from openpyxl.styles import Border, Side, Alignment, Font
            
            # Locate template file DinhDangNguoiO.xlsx in project root
            backend_dir = os.path.dirname(os.path.abspath(__file__))
            template_path = os.path.join(backend_dir, "..", "DinhDangNguoiO.xlsx")
            if not os.path.exists(template_path):
                template_path = "DinhDangNguoiO.xlsx" # fallback
                
            if not os.path.exists(template_path):
                return {"error": "Không tìm thấy file mẫu DinhDangNguoiO.xlsx trong thư mục gốc."}
                
            shutil.copy(template_path, save_path)
            
            wb = openpyxl.load_workbook(save_path)
            sheet = wb.active
            
            thin_border = Border(
                left=Side(style='thin', color='000000'),
                right=Side(style='thin', color='000000'),
                top=Side(style='thin', color='000000'),
                bottom=Side(style='thin', color='000000')
            )
            font = Font(name="Times New Roman", size=11)
            
            for idx, r in enumerate(rows, start=1):
                row_num = 2 + idx # data starts at row 3
                
                # Col 1: Số TT
                sheet.cell(row=row_num, column=1, value=idx).font = font
                sheet.cell(row=row_num, column=1).alignment = Alignment(horizontal="center", vertical="center")
                sheet.cell(row=row_num, column=1).border = thin_border
                
                # Col 2: Họ và tên
                sheet.cell(row=row_num, column=2, value=r['full_name']).font = font
                sheet.cell(row=row_num, column=2).alignment = Alignment(horizontal="left", vertical="center")
                sheet.cell(row=row_num, column=2).border = thin_border
                
                # Col 3 & 4: Năm sinh (Nam / Nữ)
                gender = r.get('gender') or 'Nam'
                birth_year = r.get('birth_year') or ''
                if gender == 'Nam':
                    sheet.cell(row=row_num, column=3, value=birth_year).font = font
                    sheet.cell(row=row_num, column=3).alignment = Alignment(horizontal="center", vertical="center")
                    sheet.cell(row=row_num, column=4, value="").font = font
                else:
                    sheet.cell(row=row_num, column=3, value="").font = font
                    sheet.cell(row=row_num, column=4, value=birth_year).font = font
                    sheet.cell(row=row_num, column=4).alignment = Alignment(horizontal="center", vertical="center")
                    
                sheet.cell(row=row_num, column=3).border = thin_border
                sheet.cell(row=row_num, column=4).border = thin_border
                
                # Col 5: Thường trú HKTT
                sheet.cell(row=row_num, column=5, value=r['permanent_address'] or "").font = font
                sheet.cell(row=row_num, column=5).alignment = Alignment(horizontal="left", vertical="center")
                sheet.cell(row=row_num, column=5).border = thin_border
                
                # Col 6: CCCD
                sheet.cell(row=row_num, column=6, value=r['id_card'] or "").font = font
                sheet.cell(row=row_num, column=6).alignment = Alignment(horizontal="center", vertical="center")
                sheet.cell(row=row_num, column=6).border = thin_border
                
                # Col 7: Nghề nghiệp
                sheet.cell(row=row_num, column=7, value=r['occupation'] or "").font = font
                sheet.cell(row=row_num, column=7).alignment = Alignment(horizontal="left", vertical="center")
                sheet.cell(row=row_num, column=7).border = thin_border
                
                # Col 8: Số phòng
                room_display = r['room_name'] or "Chưa nhận phòng"
                if room_display != "Chưa nhận phòng" and " - " in room_display:
                    room_display = room_display.split(" - ")[-1]
                sheet.cell(row=row_num, column=8, value=room_display).font = font
                sheet.cell(row=row_num, column=8).alignment = Alignment(horizontal="center", vertical="center")
                sheet.cell(row=row_num, column=8).border = thin_border
                
                # Col 9: Lý do
                sheet.cell(row=row_num, column=9, value=r['reason'] or "Thuê nhà để ở").font = font
                sheet.cell(row=row_num, column=9).alignment = Alignment(horizontal="left", vertical="center")
                sheet.cell(row=row_num, column=9).border = thin_border
                
                # Col 10: Ngày đến
                arr_val = r['arrival_date']
                if isinstance(arr_val, (datetime.date, datetime.datetime)):
                    arr_val = arr_val.strftime("%d/%m/%Y")
                sheet.cell(row=row_num, column=10, value=arr_val or "").font = font
                sheet.cell(row=row_num, column=10).alignment = Alignment(horizontal="center", vertical="center")
                sheet.cell(row=row_num, column=10).border = thin_border
                
                # Col 11: Ngày đi
                dep_val = r['departure_date']
                if isinstance(dep_val, (datetime.date, datetime.datetime)):
                    dep_val = dep_val.strftime("%d/%m/%Y")
                sheet.cell(row=row_num, column=11, value=dep_val or "").font = font
                sheet.cell(row=row_num, column=11).alignment = Alignment(horizontal="center", vertical="center")
                sheet.cell(row=row_num, column=11).border = thin_border
                
                # Col 12: Xác nhận công an
                sheet.cell(row=row_num, column=12, value="").border = thin_border
                
            wb.save(save_path)
            return {"status": "success", "path": save_path}
            
        except Exception as e:
            print(f"Excel Export error: {e}")
            return {"error": f"Lỗi khi xuất file Excel: {str(e)}"}

    def db_query(self, table, action, select_str="*", filters=None, data=None, count_only=False, order_col=None, order_asc=True, limit_count=None):
        # Build SELECT clause / JOINs
        joins = ""
        select_cols = f"{table}.*"
        
        if action == "select":
            # Detect joins based on table and select_str
            if table == "rooms":
                if "zones" in select_str:
                    joins += " LEFT JOIN zones ON rooms.zone_id = zones.id "
                    select_cols += ", zones.id AS `zones.id`, zones.name AS `zones.name`"
                if "tenants" in select_str:
                    joins += " LEFT JOIN (SELECT room_id, MIN(id) AS primary_contract_id FROM contracts WHERE status = 'active' GROUP BY room_id) AS pc ON rooms.id = pc.room_id "
                    joins += " LEFT JOIN contracts ON pc.primary_contract_id = contracts.id "
                    joins += " LEFT JOIN tenants ON contracts.tenant_id = tenants.id "
                    select_cols += ", tenants.id AS `tenants.id`, tenants.full_name AS `tenants.full_name`"
            elif table == "tenants":
                if "rooms" in select_str:
                    joins += " LEFT JOIN contracts ON tenants.id = contracts.tenant_id AND contracts.status = 'active' "
                    joins += " LEFT JOIN rooms ON contracts.room_id = rooms.id "
                    select_cols += ", rooms.id AS `rooms.id`, rooms.name AS `rooms.name`, rooms.rent_price AS `rooms.rent_price`, rooms.area AS `rooms.area`, rooms.status AS `rooms.status`, rooms.zone_id AS `rooms.zone_id`, rooms.image_url AS `rooms.image_url`"
                    select_cols += ", contracts.id AS `contracts.id`, contracts.start_date AS `contracts.start_date`, contracts.status AS `contracts.status`"
            elif table == "contracts":
                joins += " LEFT JOIN rooms ON contracts.room_id = rooms.id "
                joins += " LEFT JOIN zones ON rooms.zone_id = zones.id "
                joins += " LEFT JOIN tenants ON contracts.tenant_id = tenants.id "
                select_cols += ", rooms.id AS `rooms.id`, rooms.name AS `rooms.name`, rooms.rent_price AS `rooms.rent_price`, rooms.area AS `rooms.area`, rooms.status AS `rooms.status`, rooms.zone_id AS `rooms.zone_id`, rooms.image_url AS `rooms.image_url`"
                select_cols += ", zones.name AS `rooms.zones.name`"
                select_cols += ", tenants.id AS `tenants.id`, tenants.full_name AS `tenants.full_name`, tenants.phone AS `tenants.phone`, tenants.id_card AS `tenants.id_card`, tenants.id_card_date AS `tenants.id_card_date`, tenants.id_card_place AS `tenants.id_card_place`, tenants.hometown AS `tenants.hometown`, tenants.occupation AS `tenants.occupation`, tenants.avatar_url AS `tenants.avatar_url`"
            elif table == "invoices":
                joins += " LEFT JOIN rooms ON invoices.room_id = rooms.id "
                joins += " LEFT JOIN tenants ON invoices.tenant_id = tenants.id "
                select_cols += ", rooms.name AS `rooms.name`"
                select_cols += ", tenants.full_name AS `tenants.full_name`, tenants.phone AS `tenants.phone`"
            elif table == "zones":
                if "rooms" in select_str:
                    # In this case, we just want to count or check if rooms exist
                    joins += " LEFT JOIN rooms ON zones.id = rooms.zone_id "
                    select_cols += ", rooms.zone_id AS `rooms.zone_id`"

        # Build WHERE clause
        where_clauses = []
        params = []
        if filters:
            for f in filters:
                col = f.get("col")
                op = f.get("op")
                val = f.get("val")
                
                # If column has dot-notation, use it directly (e.g. rooms.zone_id)
                db_col = col if "." in col else f"{table}.{col}"
                
                # Check for single value vs list
                if op == "eq":
                    if val is None:
                        where_clauses.append(f"{db_col} IS NULL")
                    else:
                        where_clauses.append(f"{db_col} = %s")
                        params.append(val)
                elif op == "neq":
                    where_clauses.append(f"{db_col} != %s")
                    params.append(val)
                elif op == "in":
                    placeholders = ", ".join(["%s"] * len(val))
                    where_clauses.append(f"{db_col} IN ({placeholders})")
                    params.extend(val)

        where_str = ""
        if where_clauses:
            where_str = " WHERE " + " AND ".join(where_clauses)

        # Handle Action Types
        if action == "select":
            if count_only:
                sql = f"SELECT COUNT(*) as count FROM {table} {joins} {where_str}"
                result = db.query_db(sql, params, one=True)
                return {"count": result["count"] if result else 0, "data": []}
            
            # Handle sorting
            order_str = ""
            if order_col:
                db_order_col = order_col if "." in order_col else f"{table}.{order_col}"
                order_str = f" ORDER BY {db_order_col} {'ASC' if order_asc else 'DESC'}"
                
            # Handle limits
            limit_str = ""
            if limit_count is not None:
                limit_str = f" LIMIT {int(limit_count)}"
                
            sql = f"SELECT {select_cols} FROM {table} {joins} {where_str}{order_str}{limit_str}"
            rows = db.query_db(sql, params)
            
            # Map utility list or JSON
            nested_rows = [nest_row(row) for row in rows]
            return {"data": nested_rows, "count": len(nested_rows)}
            
        elif action == "insert":
            if not data:
                return {"error": "No data provided for insert"}
            
            # If utilities is a list, convert to JSON string for MySQL
            if "utilities" in data and isinstance(data["utilities"], list):
                data["utilities"] = json.dumps(data["utilities"])
                
            cols = ", ".join(data.keys())
            placeholders = ", ".join(["%s"] * len(data))
            sql = f"INSERT INTO {table} ({cols}) VALUES ({placeholders})"
            db.execute_db(sql, list(data.values()))
            return {"data": data, "error": None}
            
        elif action == "update":
            if not data:
                return {"error": "No data provided for update"}
            
            if "utilities" in data and isinstance(data["utilities"], list):
                data["utilities"] = json.dumps(data["utilities"])
                
            set_clauses = ", ".join([f"{k} = %s" for k in data.keys()])
            sql = f"UPDATE {table} SET {set_clauses} {where_str}"
            
            # Combine update params and where params
            exec_params = list(data.values()) + params
            db.execute_db(sql, exec_params)
            return {"data": data, "error": None}
            
        elif action == "delete":
            sql = f"DELETE FROM {table} {where_str}"
            db.execute_db(sql, params)
            return {"error": None}
            
        return {"error": f"Unsupported action: {action}"}

    def save_notifications(self, data):
        try:
            db.execute_db("DELETE FROM notifications")
            if data:
                sql = """
                    REPLACE INTO notifications 
                    (id, type, title, message, timestamp, invoice_id, mutation_info) 
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                """
                for item in data:
                    timestamp_str = item.get("timestamp")
                    if isinstance(timestamp_str, str):
                        try:
                            ts = timestamp_str.replace('T', ' ').replace('Z', '')
                            if '.' in ts:
                                ts = ts.split('.')[0]
                            timestamp_str = ts
                        except Exception:
                            pass
                    
                    mutation_info_str = None
                    if "mutationInfo" in item and item["mutationInfo"] is not None:
                        mutation_info_str = json.dumps(item["mutationInfo"], ensure_ascii=False)
                    elif "mutation_info" in item and item["mutation_info"] is not None:
                        mutation_info_str = json.dumps(item["mutation_info"], ensure_ascii=False)

                    params = (
                        item.get("id"),
                        item.get("type"),
                        item.get("title"),
                        item.get("message"),
                        timestamp_str,
                        item.get("invoiceId") or item.get("invoice_id"),
                        mutation_info_str
                    )
                    db.execute_db(sql, params)
            return {"error": None}
        except Exception as e:
            print("Error saving notifications to DB:", e)
            return {"error": str(e)}

    def load_notifications(self):
        try:
            sql = "SELECT id, type, title, message, timestamp, invoice_id, mutation_info FROM notifications ORDER BY timestamp DESC"
            rows = db.query_db(sql)
            
            result_list = []
            for row in rows:
                mut_info = None
                raw_mut = row.get("mutation_info")
                if raw_mut:
                    if isinstance(raw_mut, str):
                        try:
                            mut_info = json.loads(raw_mut)
                        except Exception:
                            pass
                    elif isinstance(raw_mut, dict):
                        mut_info = raw_mut
                
                ts = row.get("timestamp")
                if isinstance(ts, (datetime.datetime, datetime.date)):
                    ts = ts.isoformat()

                result_list.append({
                  "id": row.get("id"),
                  "type": row.get("type"),
                  "title": row.get("title"),
                  "message": row.get("message"),
                  "timestamp": ts,
                  "invoiceId": row.get("invoice_id"),
                  "mutationInfo": mut_info
                })
            return {"data": result_list, "error": None}
        except Exception as e:
            print("Error loading notifications from DB:", e)
            return {"data": [], "error": str(e)}


def main():
    api = Api()
    # In development, pywebview will load Vite's local dev server URL
    # In production, it would load the built index.html
    window = webview.create_window(
        'App Quản lý Nhà Trọ', 
        'http://localhost:5173', 
        width=1280, 
        height=800,
        min_size=(1024, 768),
        js_api=api
    )
    api._window = window
    webview.start(debug=True)

if __name__ == '__main__':
    main()
