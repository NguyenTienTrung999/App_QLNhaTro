import os
import sys
import webview
import db
import json
import datetime
import shutil
import threading
from http.server import HTTPServer, SimpleHTTPRequestHandler
from decimal import Decimal

# Monkeypatch webview's evaluate_js to suppress noisy callback-GC race errors
import webview.window as _ww
import webview.errors as _we
_orig_eval_js = _ww.Window.evaluate_js
def _safe_eval_js(self, script):
    try:
        return _orig_eval_js(self, script)
    except _we.JavascriptException:
        pass  # JS callback already GC'd — harmless race in pywebview
_ww.Window.evaluate_js = _safe_eval_js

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

    def _get_settings_path(self, user_id='default'):
        appdata = os.environ.get('LOCALAPPDATA', os.path.expanduser('~'))
        d = os.path.join(appdata, 'AppQLNhaTro', 'settings')
        if not os.path.exists(d):
            os.makedirs(d, exist_ok=True)
        safe_id = user_id.replace('|', '_').replace('/', '_').replace('\\', '_')
        return os.path.join(d, f'settings_{safe_id}.json')

    def save_settings(self, data, user_id='default'):
        try:
            with open(self._get_settings_path(user_id), 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
            return {"status": "success"}
        except Exception as e:
            return {"error": str(e)}

    def load_settings(self, user_id='default'):
        try:
            p = self._get_settings_path(user_id)
            if os.path.exists(p):
                with open(p, 'r', encoding='utf-8') as f:
                    return {"data": json.load(f)}
            return {"data": None}
        except Exception as e:
            return {"error": str(e)}

    def export_tax_excel(self, start_month, end_month, invoices_data=None, expenses_data=None):
        try:
            if not self._window:
                return {"error": "Window not initialized"}
                
            default_fn = f"BaoCaoThue_Tu_{start_month}_Den_{end_month}.xlsx"
            
            save_path_tuple = self._window.create_file_dialog(
                webview.SAVE_DIALOG,
                file_types=('Excel Files (*.xlsx)', 'All Files (*.*)'),
                save_filename=default_fn
            )
            if not save_path_tuple:
                return {"status": "cancelled"}
            save_path = save_path_tuple[0] if isinstance(save_path_tuple, (list, tuple)) else save_path_tuple
            if not save_path:
                return {"status": "cancelled"}

            if invoices_data is not None:
                rows = invoices_data
                if not rows:
                    return {"error": "Không có hóa đơn Đã thanh toán nào trong khoảng thời gian này."}
                expenses_rows = expenses_data or []
            else:
                sql = f"""
                    SELECT 
                        i.*, 
                        r.name AS room_name, 
                        t.full_name AS tenant_name,
                        t.phone AS tenant_phone,
                        t.id_card AS tenant_id_card
                    FROM invoices i
                    LEFT JOIN rooms r ON i.room_id = r.id
                    LEFT JOIN tenants t ON i.tenant_id = t.id
                    WHERE i.status = 'paid' AND i.billing_month >= %s AND i.billing_month <= %s
                    ORDER BY i.billing_month ASC, r.name ASC
                """
                rows = db.query_db(sql, (start_month, end_month))
                if not rows:
                    return {"error": "Không có hóa đơn Đã thanh toán nào trong khoảng thời gian này."}
                    
                # Query expenses in the same period
                sql_exp = """
                    SELECT 
                        e.*, 
                        r.name AS room_name 
                    FROM expenses e
                    LEFT JOIN rooms r ON e.room_id = r.id
                    WHERE DATE_FORMAT(e.expense_date, '%%Y-%%m') >= %s AND DATE_FORMAT(e.expense_date, '%%Y-%%m') <= %s
                    ORDER BY e.expense_date ASC
                """
                expenses_rows = db.query_db(sql_exp, (start_month, end_month))
                if expenses_rows is None:
                    expenses_rows = []
                
            import openpyxl
            from openpyxl.styles import Border, Side, Alignment, Font, PatternFill
            
            wb = openpyxl.Workbook()
            
            # Sheet 1: Tong Quan
            sheet_sum = wb.active
            sheet_sum.title = "Tổng Quan"
            sheet_sum.views.sheetView[0].showGridLines = True
            
            # Calculations
            total_room = sum(float(r.get('base_rent') or 0) for r in rows)
            total_elec = sum(max(0, float(r.get('electricity_curr') or 0) - float(r.get('electricity_prev') or 0)) * float(r.get('electricity_price') or 0) for r in rows)
            total_water = sum(max(0, float(r.get('water_curr') or 0) - float(r.get('water_prev') or 0)) * float(r.get('water_price') or 0) for r in rows)
            total_services = sum(float(r.get('internet_price') or 0) + float(r.get('cleaning_price') or 0) for r in rows)
            total_rev = total_room + total_elec + total_water + total_services
            tax_est = total_rev * 0.015
            
            total_exp = sum(float(e.get('amount') or 0) for e in expenses_rows)
            net_profit = total_rev - total_exp
            
            font_title = Font(name="Segoe UI", size=16, bold=True, color="1D3557")
            font_header = Font(name="Segoe UI", size=11, bold=True, color="FFFFFF")
            font_bold = Font(name="Segoe UI", size=11, bold=True)
            font_regular = Font(name="Segoe UI", size=11)
            fill_header = PatternFill(start_color="1D3557", end_color="1D3557", fill_type="solid")
            fill_zebra = PatternFill(start_color="F8F9FA", end_color="F8F9FA", fill_type="solid")
            thin_border = Border(
                left=Side(style='thin', color='CCCCCC'),
                right=Side(style='thin', color='CCCCCC'),
                top=Side(style='thin', color='CCCCCC'),
                bottom=Side(style='thin', color='CCCCCC')
            )
            
            sheet_sum.cell(row=2, column=2, value="BÁO CÁO TỔNG HỢP DOANH THU THUẾ").font = font_title
            sheet_sum.cell(row=3, column=2, value=f"Kỳ báo cáo: Từ {start_month} đến {end_month}").font = font_bold
            
            sheet_sum.cell(row=5, column=2, value="Chỉ số").font = font_header
            sheet_sum.cell(row=5, column=2).fill = fill_header
            sheet_sum.cell(row=5, column=3, value="Số tiền (VNĐ)").font = font_header
            sheet_sum.cell(row=5, column=3).fill = fill_header
            
            metrics = [
                ("Tổng doanh thu phòng trọ (Tiền phòng)", total_room),
                ("Tổng doanh thu điện nước", total_elec + total_water),
                ("Tổng doanh thu dịch vụ khác (Internet, vệ sinh...)", total_services),
                ("TỔNG DOANH THU TOÀN KHU TRỌ TRONG KỲ (A)", total_rev),
                ("Tổng chi phí vận hành & sửa chữa khu trọ (B)", total_exp),
                ("LỢI NHUẬN RÒNG THỰC TẾ TRONG KỲ (A - B)", net_profit)
            ]
            
            for idx, (label, val) in enumerate(metrics, start=6):
                c1 = sheet_sum.cell(row=idx, column=2, value=label)
                c2 = sheet_sum.cell(row=idx, column=3, value=val)
                c1.border = thin_border
                c2.border = thin_border
                c2.number_format = '#,##0'
                
                if "TỔNG DOANH THU" in label or "LỢI NHUẬN RÒNG" in label or "Tổng chi phí" in label:
                    c1.font = font_bold
                    c2.font = font_bold
                    if "Tổng chi phí" in label:
                        c2.font = Font(name="Segoe UI", size=11, bold=True, color="E63946")
                    elif "LỢI NHUẬN RÒNG" in label:
                        c2.font = Font(name="Segoe UI", size=11, bold=True, color="1D3557")
                else:
                    c1.font = font_regular
                    c2.font = font_regular
                    
            tax_row = 13
            c1 = sheet_sum.cell(row=tax_row, column=2, value="ƯỚC TÍNH SỐ THUẾ PHẢI NỘP (Thuế khoán kinh doanh nhà trọ: 1.5%)")
            c2 = sheet_sum.cell(row=tax_row, column=3, value=tax_est)
            c1.font = Font(name="Segoe UI", size=11, bold=True, color="E63946")
            c2.font = Font(name="Segoe UI", size=11, bold=True, color="E63946")
            c1.border = thin_border
            c2.border = thin_border
            c2.number_format = '#,##0'
            
            # Sheet 2: Chi Tiet
            sheet_det = wb.create_sheet(title="Chi Tiết Hóa Đơn")
            sheet_det.views.sheetView[0].showGridLines = True
            
            headers = [
                "STT", "Tháng kỳ", "Số phòng", "Họ tên khách thuê", "Số điện thoại", "Số CCCD",
                "Tiền phòng", "Tiền điện", "Tiền nước", "Tiền dịch vụ khác", "Tổng thực thu", "Trạng thái"
            ]
            
            for col_idx, h in enumerate(headers, start=1):
                cell = sheet_det.cell(row=2, column=col_idx, value=h)
                cell.font = font_header
                cell.fill = fill_header
                cell.alignment = Alignment(horizontal="center", vertical="center")
                
            for idx, r in enumerate(rows, start=1):
                row_num = 2 + idx
                
                elec_val = max(0, float(r.get('electricity_curr') or 0) - float(r.get('electricity_prev') or 0)) * float(r.get('electricity_price') or 0)
                water_val = max(0, float(r.get('water_curr') or 0) - float(r.get('water_prev') or 0)) * float(r.get('water_price') or 0)
                serv_val = float(r.get('internet_price') or 0) + float(r.get('cleaning_price') or 0)
                
                sheet_det.cell(row=row_num, column=1, value=idx).alignment = Alignment(horizontal="center")
                sheet_det.cell(row=row_num, column=2, value=r.get('billing_month')).alignment = Alignment(horizontal="center")
                sheet_det.cell(row=row_num, column=3, value=r.get('room_name')).alignment = Alignment(horizontal="center")
                sheet_det.cell(row=row_num, column=4, value=r.get('tenant_name'))
                sheet_det.cell(row=row_num, column=5, value=r.get('tenant_phone')).alignment = Alignment(horizontal="center")
                sheet_det.cell(row=row_num, column=6, value=r.get('tenant_id_card')).alignment = Alignment(horizontal="center")
                
                c_room = sheet_det.cell(row=row_num, column=7, value=float(r.get('base_rent') or 0))
                c_elec = sheet_det.cell(row=row_num, column=8, value=elec_val)
                c_wat = sheet_det.cell(row=row_num, column=9, value=water_val)
                c_serv = sheet_det.cell(row=row_num, column=10, value=serv_val)
                c_tot = sheet_det.cell(row=row_num, column=11, value=float(r.get('amount_paid') or 0) if float(r.get('amount_paid') or 0) > 0 else float(r.get('total_amount') or 0))
                
                for c in [c_room, c_elec, c_wat, c_serv, c_tot]:
                    c.number_format = '#,##0'
                    
                sheet_det.cell(row=row_num, column=12, value="Đã thanh toán").alignment = Alignment(horizontal="center")
                
                for col_idx in range(1, 13):
                    cell = sheet_det.cell(row=row_num, column=col_idx)
                    cell.font = font_regular
                    cell.border = thin_border
                    if idx % 2 == 0:
                        cell.fill = fill_zebra
                        
            # Sheet 3: Chi Tiet Chi Phi
            sheet_exp = wb.create_sheet(title="Chi Tiết Chi Phí")
            sheet_exp.views.sheetView[0].showGridLines = True
            
            headers_exp = [
                "STT", "Ngày chi", "Phòng áp dụng", "Mô tả chi phí", "Loại chi phí", "Số tiền (VNĐ)"
            ]
            
            for col_idx, h in enumerate(headers_exp, start=1):
                cell = sheet_exp.cell(row=2, column=col_idx, value=h)
                cell.font = font_header
                cell.fill = fill_header
                cell.alignment = Alignment(horizontal="center", vertical="center")
                
            for idx, e_row in enumerate(expenses_rows, start=1):
                row_num = 2 + idx
                
                sheet_exp.cell(row=row_num, column=1, value=idx).alignment = Alignment(horizontal="center")
                sheet_exp.cell(row=row_num, column=2, value=str(e_row.get('expense_date'))).alignment = Alignment(horizontal="center")
                sheet_exp.cell(row=row_num, column=3, value=e_row.get('room_name') or "Hệ thống / Chung").alignment = Alignment(horizontal="center")
                sheet_exp.cell(row=row_num, column=4, value=e_row.get('description'))
                
                type_label = "Định kỳ" if e_row.get('type') == 'recurring' else "Một lần"
                sheet_exp.cell(row=row_num, column=5, value=type_label).alignment = Alignment(horizontal="center")
                
                c_amt = sheet_exp.cell(row=row_num, column=6, value=float(e_row.get('amount') or 0))
                c_amt.number_format = '#,##0'
                c_amt.font = font_regular
                
                for col_idx in range(1, 7):
                    cell = sheet_exp.cell(row=row_num, column=col_idx)
                    cell.font = font_regular
                    cell.border = thin_border
                    if idx % 2 == 0:
                        cell.fill = fill_zebra
                        
            # Auto width columns
            for ws in [sheet_sum, sheet_det, sheet_exp]:
                for col in ws.columns:
                    max_len = max(len(str(cell.value or '')) for cell in col)
                    col_letter = openpyxl.utils.get_column_letter(col[0].column)
                    ws.column_dimensions[col_letter].width = max(max_len + 3, 12)
                    
            wb.save(save_path)
            return {"status": "success", "path": save_path}
            
        except Exception as e:
            print("Excel tax export error:", e)
            return {"error": str(e)}

    def export_tax_zip(self, start_month, end_month, invoices_data=None):
        try:
            if not self._window:
                return {"error": "Window not initialized"}
                
            default_fn = f"ChungTuGoc_Thue_Tu_{start_month}_Den_{end_month}.zip"
            
            save_path_tuple = self._window.create_file_dialog(
                webview.SAVE_DIALOG,
                file_types=('ZIP Archives (*.zip)', 'All Files (*.*)'),
                save_filename=default_fn
            )
            if not save_path_tuple:
                return {"status": "cancelled"}
            save_path = save_path_tuple[0] if isinstance(save_path_tuple, (list, tuple)) else save_path_tuple
            if not save_path:
                return {"status": "cancelled"}

            if invoices_data is not None:
                rows = invoices_data
                if not rows:
                    return {"error": "Không có hóa đơn Đã thanh toán nào để xuất chứng từ."}
            else:
                sql = f"""
                    SELECT 
                        i.*, 
                        r.name AS room_name, 
                        t.full_name AS tenant_name,
                        t.phone AS tenant_phone,
                        t.id_card AS tenant_id_card
                    FROM invoices i
                    LEFT JOIN rooms r ON i.room_id = r.id
                    LEFT JOIN tenants t ON i.tenant_id = t.id
                    WHERE i.status = 'paid' AND i.billing_month >= %s AND i.billing_month <= %s
                """
                rows = db.query_db(sql, (start_month, end_month))
                if not rows:
                    return {"error": "Không có hóa đơn Đã thanh toán nào để xuất chứng từ."}
                
            import zipfile
            
            with zipfile.ZipFile(save_path, 'w', zipfile.ZIP_DEFLATED) as zip_file:
                for idx, r in enumerate(rows, start=1):
                    rent = float(r.get('base_rent') or 0)
                    elec_qty = max(0, float(r.get('electricity_curr') or 0) - float(r.get('electricity_prev') or 0))
                    elec_price = float(r.get('electricity_price') or 0)
                    elec_tot = elec_qty * elec_price
                    
                    water_qty = max(0, float(r.get('water_curr') or 0) - float(r.get('water_prev') or 0))
                    water_price = float(r.get('water_price') or 0)
                    water_tot = water_qty * water_price
                    
                    receipt_content = f"""==================================================
CHUNG TU BIEN NHAN HOA DON THU TIEN NHA TRO
==================================================
So chung tu: CT-{r.get('id')[:8].upper()}
Ky hoa don: {r.get('billing_month')}
Phong: {r.get('room_name')}
Khach thue: {r.get('tenant_name')}
So CCCD: {r.get('tenant_id_card') or '-'}
So dien thoai: {r.get('tenant_phone') or '-'}
--------------------------------------------------
KHOAN MUC THU TIEN:
1. Tien phong co ban: {rent:,.0f} VND
2. Tien dien (CS cu: {r.get('electricity_prev')} -> CS moi: {r.get('electricity_curr')}):
   So luong: {elec_qty} kWh x {elec_price:,.0f} VND/kWh
   Thanh tien: {elec_tot:,.0f} VND
3. Tien nuoc (CS cu: {r.get('water_prev')} -> CS moi: {r.get('water_curr')}):
   So luong: {water_qty} m3 x {water_price:,.0f} VND/m3
   Thanh tien: {water_tot:,.0f} VND
4. Phi Internet: {float(r.get('internet_price') or 0):,.0f} VND
5. Phi ve sinh: {float(r.get('cleaning_price') or 0):,.0f} VND
--------------------------------------------------
TONG SO TIEN THUC THU: {float(r.get('amount_paid') or 0):,.0f} VND
Trang thai: DA THANH TOAN (Hop le)
=================================================="""
                    filename = f"ChungTu_Phong_{r.get('room_name').replace(' ', '_')}_Ky_{r.get('billing_month')}.txt"
                    zip_file.writestr(filename, receipt_content)
                    
            return {"status": "success", "path": save_path}
            
        except Exception as e:
            print("ZIP tax export error:", e)
            return {"error": str(e)}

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

    def export_tenants_excel(self, tenants_data=None):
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

        try:
            if tenants_data is not None:
                rows = tenants_data
            else:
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
                rows = db.query_db(sql)
            
            import openpyxl
            from openpyxl.styles import Border, Side, Alignment, Font
            
            # Locate template file — bundled in exe, next to exe, or in CWD
            template_path = os.path.join(get_base_path(), "DinhDangNguoiO.xlsx")
            if not os.path.exists(template_path):
                exe_dir = os.path.dirname(os.path.abspath(sys.argv[0])) if sys.argv else ''
                template_path = os.path.join(exe_dir, "DinhDangNguoiO.xlsx")
            if not os.path.exists(template_path):
                template_path = "DinhDangNguoiO.xlsx" # fallback
            if os.path.exists(template_path):
                shutil.copy(template_path, save_path)
                wb = openpyxl.load_workbook(save_path)
                sheet = wb.active
            else:
                # No template — create workbook with matching 12-column layout
                wb = openpyxl.Workbook()
                sheet = wb.active
                sheet.title = "Sheet1"
                thin = Side(style='thin')
                hdr_font = Font(name="Aptos Narrow", size=11)
                hdr_align = Alignment(horizontal='center', vertical='center', wrap_text=True)
                hdr_border = Border(left=thin, right=thin, top=thin, bottom=thin)
                hdr = [(1,1,"Số TT"),(2,2,"Họ và tên người tạm trú"),(5,5,"Nơi đăng ký hộ khẩu thường trú"),
                       (6,6,"Số giấy CCCD hoặc giấy tờ khác"),(7,7,"Nghề nghiệp"),(8,8,"Số phòng"),
                       (9,9,"Lý do tạm trú"),(12,12,"Xác nhận của công an"),
                       (3,4,"Năm sinh"),(10,11,"Thời gian tạm trú")]
                for c1, c2, v in hdr:
                    if c1 != c2:
                        sheet.merge_cells(start_row=1, start_column=c1, end_row=1, end_column=c2)
                    sheet.cell(row=1, column=c1, value=v).font = hdr_font
                    sheet.cell(row=1, column=c1).alignment = hdr_align
                    sheet.cell(row=1, column=c1).border = hdr_border
                for m in ["A1:A2","B1:B2","E1:E2","F1:F2","G1:G2","H1:H2","I1:I2","L1:L2"]:
                    sheet.merge_cells(m)
                # Row 2 sub-headers
                for c, v in {3:"Nam",4:"Nữ",10:"Ngày đến",11:"Ngày đi"}.items():
                    sheet.cell(row=2, column=c, value=v).font = hdr_font
                    sheet.cell(row=2, column=c).alignment = hdr_align
                    sheet.cell(row=2, column=c).border = hdr_border
                for col_letter, w in [('A',13),('B',19.45),('C',13),('D',13),('E',25.54),
                                      ('F',26.36),('G',10.73),('H',13),('I',11.09),('J',8.18),('K',13),('L',18.36)]:
                    sheet.column_dimensions[col_letter].width = w
                wb.save(save_path)
            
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
                # Always ensure zones is joined to filter by owner_id if requested
                joins += " LEFT JOIN zones ON rooms.zone_id = zones.id "
                if "zones" in select_str:
                    select_cols += ", zones.id AS `zones.id`, zones.name AS `zones.name`, zones.owner_id AS `zones.owner_id`"
                if "tenants" in select_str:
                    joins += " LEFT JOIN (SELECT room_id, MIN(id) AS primary_contract_id FROM contracts WHERE status = 'active' GROUP BY room_id) AS pc ON rooms.id = pc.room_id "
                    joins += " LEFT JOIN contracts ON pc.primary_contract_id = contracts.id "
                    joins += " LEFT JOIN tenants ON contracts.tenant_id = tenants.id "
                    select_cols += ", tenants.id AS `tenants.id`, tenants.full_name AS `tenants.full_name`"
            elif table == "tenants":
                # Join contracts and rooms to allow owner filtering
                joins += " LEFT JOIN contracts ON tenants.id = contracts.tenant_id AND contracts.status = 'active' "
                joins += " LEFT JOIN rooms ON contracts.room_id = rooms.id "
                joins += " LEFT JOIN zones ON rooms.zone_id = zones.id "
                if "rooms" in select_str:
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
                joins += " LEFT JOIN zones ON rooms.zone_id = zones.id "
                joins += " LEFT JOIN tenants ON invoices.tenant_id = tenants.id "
                select_cols += ", rooms.name AS `rooms.name`"
                select_cols += ", tenants.full_name AS `tenants.full_name`, tenants.phone AS `tenants.phone`, tenants.id_card AS `tenants.id_card`"
            elif table == "zones":
                if "rooms" in select_str:
                    joins += " LEFT JOIN rooms ON zones.id = rooms.zone_id "
                    select_cols += ", rooms.zone_id AS `rooms.zone_id`"

        # Build WHERE clause
        where_clauses = []
        params = []

        # Detect if we have an owner_id filter passed from frontend
        owner_id_val = None
        cleaned_filters = []
        if filters:
            for f in filters:
                if f.get("col") == "owner_id":
                    owner_id_val = f.get("val")
                else:
                    cleaned_filters.append(f)
            filters = cleaned_filters

        # Apply multi-tenancy rules if owner_id_val is provided
        if owner_id_val:
            if table in ["zones", "expenses", "services"]:
                where_clauses.append(f"{table}.owner_id = %s")
                params.append(owner_id_val)
            elif table == "accounts":
                # Admins should see their own account AND any sub-accounts (staff/tenant) they own
                where_clauses.append("(accounts.owner_id = %s OR accounts.id = %s)")
                params.extend([owner_id_val, owner_id_val])
            elif table in ["rooms", "contracts", "invoices", "tenants"]:
                # Filter via zones table relation
                where_clauses.append("zones.owner_id = %s")
                params.append(owner_id_val)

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
                elif op == "gte":
                    where_clauses.append(f"{db_col} >= %s")
                    params.append(val)
                elif op == "lte":
                    where_clauses.append(f"{db_col} <= %s")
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
            if not where_clauses:
                return {"error": "Delete without filters is not allowed — would delete entire table"}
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

    def archive_cold_invoices(self):
        try:
            import zipfile
            current_year = datetime.datetime.now().year
            cutoff_year = current_year - 3  # E.g. in 2026, archives 2023 and older
            
            # Find distinct years that can be archived
            sql_years = "SELECT DISTINCT LEFT(billing_month, 4) AS year FROM invoices"
            rows_years = db.query_db(sql_years)
            
            years_to_archive = []
            for r in rows_years:
                try:
                    y = int(r['year'])
                    if y <= cutoff_year:
                        years_to_archive.append(y)
                except Exception:
                    continue
            
            if not years_to_archive:
                return {"status": "success", "archived_years": [], "message": "Không có hóa đơn nào đủ điều kiện lưu trữ lạnh (phải cũ hơn 3 năm)."}
            
            archived = []
            archive_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "archive")
            if not os.path.exists(archive_dir):
                os.makedirs(archive_dir)
                
            for year in years_to_archive:
                # Query invoices with room and tenant details
                sql_inv = """
                    SELECT 
                        i.*, 
                        r.name AS room_name, 
                        t.full_name AS tenant_name,
                        t.phone AS tenant_phone,
                        t.id_card AS tenant_citizen_id
                    FROM invoices i
                    LEFT JOIN rooms r ON i.room_id = r.id
                    LEFT JOIN tenants t ON i.tenant_id = t.id
                    WHERE LEFT(i.billing_month, 4) = %s
                """
                invoices = db.query_db(sql_inv, (str(year),))
                if not invoices:
                    continue
                
                # Serialize decimal/datetime
                serialized_invoices = []
                for inv in invoices:
                    serialized_inv = {}
                    for k, v in inv.items():
                        serialized_inv[k] = serialize_val(v)
                    serialized_invoices.append(serialized_inv)
                
                # Save JSON
                json_filename = f"archive_{year}.json"
                json_filepath = os.path.join(archive_dir, json_filename)
                with open(json_filepath, "w", encoding="utf-8") as f:
                    json.dump(serialized_invoices, f, ensure_ascii=False, indent=2)
                
                # Compress to ZIP
                zip_filename = f"archive_{year}.zip"
                zip_filepath = os.path.join(archive_dir, zip_filename)
                with zipfile.ZipFile(zip_filepath, 'w', zipfile.ZIP_DEFLATED) as zip_f:
                    zip_f.write(json_filepath, json_filename)
                
                # Clean up JSON
                os.remove(json_filepath)
                
                # Delete from database
                delete_sql = "DELETE FROM invoices WHERE LEFT(billing_month, 4) = %s"
                db.execute_db(delete_sql, (str(year),))
                
                archived.append(year)
                
            return {
                "status": "success", 
                "archived_years": archived, 
                "message": f"Đã lưu trữ lạnh thành công hóa đơn các năm: {', '.join(map(str, archived))}"
            }
        except Exception as e:
            import traceback
            traceback.print_exc()
            return {"error": f"Lỗi lưu trữ lạnh: {str(e)}"}

    def list_cold_archives(self):
        try:
            archive_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "archive")
            if not os.path.exists(archive_dir):
                return {"status": "success", "archives": []}
                
            files = os.listdir(archive_dir)
            archives = []
            for f in files:
                if f.startswith("archive_") and f.endswith(".zip"):
                    year = f.replace("archive_", "").replace(".zip", "")
                    file_path = os.path.join(archive_dir, f)
                    size = os.path.getsize(file_path)
                    archives.append({
                        "filename": f,
                        "year": year,
                        "size_bytes": size,
                        "created_at": datetime.datetime.fromtimestamp(os.path.getmtime(file_path)).isoformat()
                    })
            # Sort by year descending
            archives.sort(key=lambda x: x['year'], reverse=True)
            return {"status": "success", "archives": archives}
        except Exception as e:
            return {"error": str(e)}

    def get_cold_archive_data(self, archive_name):
        try:
            import zipfile
            archive_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "archive")
            file_path = os.path.join(archive_dir, archive_name)
            if not os.path.exists(file_path):
                return {"error": f"Không tìm thấy tệp lưu trữ {archive_name}"}
                
            json_filename = archive_name.replace(".zip", ".json")
            with zipfile.ZipFile(file_path, 'r') as zip_f:
                with zip_f.open(json_filename) as f:
                    data = json.load(f)
                    return {"status": "success", "data": data}
        except Exception as e:
            return {"error": f"Lỗi đọc file lưu trữ: {str(e)}"}


def get_base_path():
    """Return the base path for data files (handles PyInstaller packaging)."""
    if getattr(sys, 'frozen', False):
        return sys._MEIPASS
    return os.path.dirname(os.path.abspath(__file__))

def get_frontend_url():
    is_prod = getattr(sys, 'frozen', False) or '--prod' in sys.argv

    if is_prod:
        dist_dir = os.path.join(get_base_path(), 'frontend_dist')
        if not os.path.exists(dist_dir):
            print(f'WARNING: frontend_dist not found at {dist_dir}')
            print('Run npm run build in frontend/ first, or copy frontend/dist to backend/frontend_dist/')
            sys.exit(1)
        
        class SilentHandler(SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=dist_dir, **kwargs)
            def log_message(self, format, *args):
                pass  # suppress HTTP server logs

        # Use fixed port so WebView2 localStorage origin stays stable across restarts
        base_port = 18080
        server = None
        for offset in range(10):
            try:
                server = HTTPServer(('127.0.0.1', base_port + offset), SilentHandler)
                break
            except OSError:
                continue
        if server is None:
            raise RuntimeError(f'Could not bind to any port in range {base_port}-{base_port + 9}')
        port = server.server_address[1]
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        
        print(f'Production mode: serving frontend on http://127.0.0.1:{port}')
        return f'http://127.0.0.1:{port}', server
    else:
        return 'http://localhost:5173', None


def main():
    api = Api()
    
    is_mobile = '--mobile' in sys.argv
    frontend_url, http_server = get_frontend_url()
    
    if is_mobile:
        title = 'App Quản lý Nhà Trọ (Mobile)'
        width = 390
        height = 800
        min_size = (390, 600)
    else:
        title = 'App Quản lý Nhà Trọ'
        width = 1280
        height = 800
        min_size = (1024, 768)

    window = webview.create_window(
        title, 
        frontend_url, 
        width=width, 
        height=height,
        min_size=min_size,
        js_api=api
    )
    api._window = window
    webview.start(debug=True)

    if http_server:
        http_server.shutdown()

if __name__ == '__main__':
    main()
