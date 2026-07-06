import openpyxl

wb = openpyxl.load_workbook("../DinhDangNguoiO.xlsx")
sheet = wb.active
print(f"Sheet Title: {sheet.title}")

# Print first 10 rows and columns
for r in range(1, 15):
    row_vals = [sheet.cell(row=r, column=c).value for c in range(1, 20)]
    # Filter out trailing Nones
    while row_vals and row_vals[-1] is None:
        row_vals.pop()
    if row_vals:
        print(f"Row {r:02d}: {row_vals}")
