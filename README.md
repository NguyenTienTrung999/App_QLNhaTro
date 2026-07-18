# Ứng Dụng Quản Lý Nhà Trọ

Ứng dụng quản lý nhà trọ đa nền tảng (Windows + Android) với khả năng quản lý phòng trọ, hợp đồng, hóa đơn, chi phí, và thông báo cho người thuê.

## Tải Ứng Dụng

| Nền tảng | Tải về |
|----------|--------|
| 🪟 Windows (EXE) | [Tải xuống](https://github.com/NguyenTienTrung999/App_QLNhaTro/releases/latest) |
| 📱 Android (APK) | [Tải xuống](https://github.com/NguyenTienTrung999/App_QLNhaTro/releases/latest) |

### Yêu Cầu

- **Windows**: Windows 10/11, không cần cài đặt gì thêm.
- **Android**: Android 8.0 (API 26) trở lên.

## Tính Năng Chính

- 🏠 **Quản lý khu vực & phòng**: Thêm, sửa, xoá khu vực và phòng trọ.
- 👥 **Quản lý người thuê**: Lưu thông tin CCCD, số điện thoại, hợp đồng.
- 📄 **Hợp đồng**: Tạo và quản lý hợp đồng thuê phòng.
- 💰 **Hóa đơn**: Tự động tính tiền phòng, điện, nước, dịch vụ.
- 📊 **Dashboard**: Xem thống kê tổng quan.
- 📢 **Thông báo**: Gửi thông báo đến người thuê qua ứng dụng.
- 🔐 **Đăng nhập người thuê**: Người thuê có thể xem hóa đơn và thông tin phòng của mình (dùng CCCD hoặc số điện thoại).

## Cấu Trúc Dự Án

```
App_QLNhaTro/
├── frontend/                    # Ứng dụng React + Capacitor (web/mobile/desktop)
│   ├── src/
│   │   ├── components/         # Components React
│   │   └── lib/                # Utils, Supabase client, proxy
│   ├── android/                # Android project (Capacitor)
│   └── package.json
├── central-backend/            # Backend proxy server (Node.js + Express)
│   └── src/
│       ├── routes/             # API routes (auth, proxy, admin)
│       └── services/           # Service layer
├── backend/                    # Python backend (legacy, MySQL)
└── dist/                       # Build output (EXE)
```

## Cách 1: Sử Dụng Ứng Dụng (Không Cần Cài Đặt)

1. Tải EXE hoặc APK từ [Releases](https://github.com/NguyenTienTrung999/App_QLNhaTro/releases/latest).
2. Mở ứng dụng → Đăng nhập bằng tài khoản admin hoặc CCCD người thuê.
3. Dùng thử với dữ liệu mẫu hoặc kết nối Supabase của riêng bạn.

> **Lưu ý**: Ứng dụng mặc định kết nối đến server proxy của chúng tôi. Nếu muốn tự host, xem hướng dẫn bên dưới.

## Cách 2: Tự Host (Supabase + Central Backend)

### 1. Tạo Supabase Project

1. Đăng ký tại [supabase.com](https://supabase.com) và tạo project mới.
2. Vào **SQL Editor**, chạy file schema: `backend/supabase_schema_final.sql` (tạo bảng, RLS policies).
3. Vào **Authentication → Settings**, bật **Allow anonymous sign-ins** nếu cần.
4. Lấy **Project URL** và **anon key** từ **Project Settings → API**.

### 2. Cấu Hình Frontend

Tạo file `frontend/.env`:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_DB_MODE=supabase
```

### 3. Deploy Central Backend (Tùy Chọn)

Central backend là proxy server chứa **service key** ở server-side, dùng cho:
- Tenant login bằng CCCD (tạo real Supabase Auth account).
- Các thao tác admin cần bypass RLS.

#### Deploy lên Railway (Miễn Phí)

```bash
npm install -g @railway/cli
cd central-backend
railway login
railway up
```

Set environment variables trên Railway dashboard:

| Variable | Mô tả |
|----------|-------|
| `SHARED_SUPABASE_URL` | Supabase Project URL |
| `SHARED_SUPABASE_ANON_KEY` | Supabase anon key |
| `SHARED_SUPABASE_SERVICE_KEY` | Supabase service role key (lấy từ Supabase Dashboard → Settings → API) |
| `JWT_SECRET` | Chuỗi bí mật để ký JWT |

#### Chạy Local

Tạo file `central-backend/.env`:

```env
SHARED_SUPABASE_URL=https://your-project.supabase.co
SHARED_SUPABASE_ANON_KEY=your-anon-key
SHARED_SUPABASE_SERVICE_KEY=your-service-role-key
JWT_SECRET=your-jwt-secret
PORT=3001
```

```bash
cd central-backend
npm install
npm start
```

Sau đó cập nhật `frontend/src/lib/supabaseClient.ts` → `getApiBaseUrl()` trỏ về URL của bạn.

## Cách 3: Chạy Development

### Yêu Cầu

- Node.js 18+
- npm 9+
- Python 3.9+ (cho backend legacy MySQL)
- Android Studio (cho build APK)

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:5173`.

### Build APK

```bash
cd frontend
npm run build
npx cap copy android
cd android
./gradlew assembleRelease
```

APK sẽ ở `frontend/android/app/build/outputs/apk/release/app-release.apk`.

### Build EXE (Windows)

```bash
# Frontend build trước
cd frontend && npm run build && cd ..

# Build EXE
python build_exe.py
```

EXE sẽ ở `dist/AppQLNhaTro.exe`.

## Công Nghệ

| Layer | Công nghệ |
|-------|-----------|
| Frontend | React 19, TypeScript, Vite |
| Mobile | Capacitor (Android) |
| Desktop | pywebview (Python + Chromium) |
| Backend | Node.js, Express (central-backend) |
| Database | Supabase (PostgreSQL), MySQL (legacy) |
| Auth | Supabase Auth + Proxy API |
| Hosting | Railway (central-backend) |

## License

MIT
