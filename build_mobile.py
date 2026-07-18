import os
import subprocess
import base64
import sys

def main():
    root_dir = os.path.dirname(os.path.abspath(__file__))
    frontend_dir = os.path.join(root_dir, 'frontend')
    mobile_dir = os.path.join(root_dir, 'mobile')
    
    dist_html_path = os.path.join(frontend_dir, 'dist', 'index.html')
    output_ts_dir = os.path.join(mobile_dir, 'src', 'assets')
    output_ts_path = os.path.join(output_ts_dir, 'index_html.ts')
    
    # 1. Build the Frontend
    print("========== 1. Đang build frontend... ==========")
    try:
        subprocess.run(['npm', 'run', 'build'], cwd=frontend_dir, shell=True, check=True)
        print("Build frontend thành công!")
    except subprocess.CalledProcessError as e:
        print(f"Lỗi: Build frontend thất bại: {e}")
        sys.exit(1)
        
    # 2. Đọc và mã hoá base64 file index.html
    print("\n========== 2. Đang đóng gói file HTML... ==========")
    if not os.path.exists(dist_html_path):
        print(f"Lỗi: Không tìm thấy file build {dist_html_path}")
        sys.exit(1)
        
    with open(dist_html_path, 'rb') as f:
        html_bytes = f.read()
        
    base64_str = base64.b64encode(html_bytes).decode('utf-8')
    print(f"Đóng gói thành công! Dung lượng file base64: {len(base64_str)} ký tự (~{len(html_bytes) / 1024:.2f} KB).")
    
    # 3. Ghi vào file index_html.ts trong dự án mobile
    print("\n========== 3. Đang ghi dữ liệu vào Mobile... ==========")
    os.makedirs(output_ts_dir, exist_ok=True)
    
    ts_content = f"// File này được tự động sinh ra bởi script build_mobile.py. Không được sửa tay.\nexport const base64Html = '{base64_str}';\n"
    
    with open(output_ts_path, 'w', encoding='utf-8') as f:
        f.write(ts_content)
        
    print(f"Đã cập nhật file: {output_ts_path}")
    print("\n========== HOÀN THÀNH! Bạn có thể build APK ngay bây giờ. ==========")

if __name__ == '__main__':
    main()
