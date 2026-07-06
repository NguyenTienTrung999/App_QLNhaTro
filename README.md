# 🏠 Hướng dẫn Cài đặt & Khởi chạy Ứng dụng Quản lý Nhà Trọ

Dự án này là ứng dụng Quản lý Nhà Trọ với giao diện Frontend viết bằng **React/Vite (TypeScript + TailwindCSS)** và Backend được xây dựng bằng **Python (PyWebview)** kết nối cơ sở dữ liệu **MySQL**.

---

## 📋 Yêu cầu hệ thống

Trước khi bắt đầu, hãy đảm bảo máy tính của bạn đã cài đặt các công cụ sau:
1. **Node.js** (Phiên bản khuyến nghị: >= 18.0)
2. **Python** (Phiên bản khuyến nghị: >= 3.10)
3. **MySQL Server** (Có thể sử dụng XAMPP, Laragon hoặc MySQL Community Server)

---

## 🛠️ Các bước cài đặt chi tiết

### Bước 1: Cài đặt Frontend (Giao diện)

1. Mở terminal và chuyển đến thư mục `frontend`:
   ```bash
   cd frontend
   ```
2. Cài đặt các gói thư viện Node.js cần thiết:
   ```bash
   npm install
   ```

---

### Bước 2: Cài đặt Backend & Cơ sở dữ liệu MySQL

1. Chuyển đến thư mục `backend`:
   ```bash
   cd ../backend
   ```
2. Khởi tạo môi trường ảo Python (`venv`):
   ```bash
   python -m venv venv
   ```
3. Kích hoạt môi trường ảo:
   - **Trên Windows**:
     ```bash
     venv\Scripts\activate
     ```
   - **Trên macOS / Linux**:
     ```bash
     source venv/bin/activate
     ```
4. Cài đặt các thư viện Python phụ thuộc:
   ```bash
   pip install pywebview pymysql reportlab openpyxl python-dotenv
   ```

5. **Cấu hình Cơ sở dữ liệu MySQL**:
   - Tạo một file `.env` nằm bên trong thư mục `backend/` với nội dung cấu hình kết nối MySQL của bạn:
     ```env
     MYSQL_HOST=localhost
     MYSQL_PORT=3306
     MYSQL_USER=root
     MYSQL_PASSWORD=mật_khẩu_mysql_của_bạn
     MYSQL_DB=ql_nhatro
     ```
   - Khởi động MySQL Server của bạn (ví dụ bật Apache & MySQL trên XAMPP).
   - Chạy tập lệnh để tự động tạo cơ sở dữ liệu, các bảng và nạp dữ liệu mẫu:
     ```bash
     python init_mysql.py
     ```

---

## 🚀 Hướng dẫn khởi chạy ứng dụng

Ứng dụng có thể được chạy nhanh chóng bằng cách sử dụng file chạy gộp `run.py` ở thư mục gốc.

1. Đảm bảo bạn đang ở **thư mục gốc** của dự án.
2. Chạy lệnh:
   ```bash
   python run.py
   ```
   *Lệnh này sẽ tự động khởi chạy Vite server cho frontend ở cổng `5173`, sau đó mở cửa sổ ứng dụng desktop PyWebview kết nối với Backend.*

---

## 💡 Phương pháp chạy thủ công (Nếu chạy gộp lỗi)

Nếu gặp sự cố với file chạy gộp, bạn có thể chạy song song 2 dịch vụ bằng 2 cửa sổ terminal riêng biệt:

1. **Khởi chạy Frontend** (Terminal 1):
   ```bash
   cd frontend
   ```
   ```bash
   npm run dev
   ```
2. **Khởi chạy Backend** (Terminal 2):
   ```bash
   cd backend
   ```
   *Kích hoạt môi trường ảo (`venv\Scripts\activate` hoặc `source venv/bin/activate`)*
   ```bash
   python main.py
   ```
