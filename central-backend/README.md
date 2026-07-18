# NHÀ TRỌ — Central Backend Server

Hệ thống quản lý multi-tenant: mỗi khách hàng có một Supabase project riêng biệt.

## Kiến trúc

```
┌──────────────────────────────┐
│     Client App (APK/Web)     │
│  ┌────────────────────────┐  │
│  │  TenantLoginView       │  │
│  │  → nhập email/pass/    │  │
│  │    subdomain           │  │
│  └────────┬───────────────┘  │
│           │ POST /login       │
│           ▼                   │
│  ┌────────────────────────┐  │
│  │  Dynamic Supabase      │  │
│  │  Client (khởi tạo từ   │  │
│  │  tenant config)        │  │
│  └────────┬───────────────┘  │
│           │ supabase.auth.   │
│           │ signInWithPass.  │
│           ▼                   │
│     ┌────┴────┐              │
│     │ Tenant  │              │
│     │ Project │              │
│     └─────────┘              │
└──────────────────────────────┘

         │ POST /resolve-tenant
         ▼
┌──────────────────────────────┐
│   Central Backend Server     │
│  ┌────────────────────────┐  │
│  │  /api/auth/*           │  │
│  │  /api/admin/*          │  │
│  └────────┬───────────────┘  │
│           │                   │
│  ┌────────▼───────────────┐  │
│  │   Central Database     │  │
│  │   (PostgreSQL)         │  │
│  │   - tenants            │  │
│  │   - audit_logs         │  │
│  └────────────────────────┘  │
│           │                   │
│           │ Supabase Mgmt API │
│           ▼                   │
│  ┌────────────────────────┐  │
│  │  Supabase Cloud        │  │
│  │  (Tạo project mới      │  │
│  │   + chạy migration)    │  │
│  └────────────────────────┘  │
└──────────────────────────────┘
```

## Cấu trúc thư mục

```
central-backend/
├── src/
│   ├── index.ts              # Entry point, Express server
│   ├── db/
│   │   ├── connection.ts     # Kết nối PostgreSQL pool
│   │   ├── schema.sql        # Central database schema
│   │   └── migrate.ts        # Migration script
│   ├── routes/
│   │   ├── auth.ts           # /api/auth/resolve-tenant, /api/auth/login
│   │   └── admin.ts          # /api/admin/register-tenant, ...
│   ├── services/
│   │   ├── supabase-management.ts  # Supabase Management API wrapper
│   │   └── tenant-provisioner.ts   # Orchestrates tenant creation
│   ├── migrations/
│   │   ├── tenant-schema.sql       # SQL migration cho tenant project
│   │   └── runner.ts               # Migration runner (thủ công)
│   ├── middleware/
│   │   └── auth.ts           # Admin auth middleware
│   └── types/
│       └── index.ts          # TypeScript types
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── package.json
└── tsconfig.json
```

## Triển khai

### 1. Setup Supabase Access Token

1. Vào https://supabase.com/dashboard/account/tokens
2. Tạo Access Token mới
3. Copy vào `.env`

### 2. Lấy Organization ID

1. Vào https://supabase.com/dashboard/org/{org-id}
2. Copy Organization ID vào `.env`

### 3. Chạy Central Backend

```bash
cd central-backend
cp .env.example .env
# Sửa .env với thông tin của bạn

# Cài đặt
npm install

# Tạo database trung tâm
createdb nhatro_central
npm run migrate:central

# Chạy dev
npm run dev

# Hoặc Docker
docker compose up -d
```

### 4. Tạo tenant mới (Admin API)

```bash
curl -X POST http://localhost:3001/api/admin/register-tenant \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ADMIN_API_KEY" \
  -d '{
    "tenant_name": "Nhà Trọ An Khang",
    "email": "admin@nhatroankhang.com",
    "subdomain": "nhatroankhang"
  }'
```

## API Endpoints

| Method | Path | Mô tả |
|--------|------|-------|
| POST | `/api/auth/resolve-tenant` | Client lấy cấu hình tenant |
| POST | `/api/auth/login` | Proxy login vào tenant project |
| POST | `/api/admin/register-tenant` | Tạo tenant mới (có auth) |
| GET | `/api/admin/tenants` | Danh sách tenants |
| GET | `/api/admin/tenants/:id` | Chi tiết tenant |
| POST | `/api/admin/tenants/:id/suspend` | Khóa tenant |
| POST | `/api/admin/tenants/:id/activate` | Kích hoạt tenant |
| GET | `/api/health` | Health check |

## Bảo mật

- **Không hardcode key** trong client app. Key được lấy động từ central backend khi login.
- **Mỗi tenant có Supabase project riêng**, dữ liệu hoàn toàn biệt lập.
- **Anon key** là public key, không nguy hiểm nếu bị lộ.
- **Service role key** tuyệt đối KHÔNG bao giờ gửi xuống client.
- Admin routes yêu cầu `Authorization: Bearer <ADMIN_API_KEY>`.
- Client routes có rate limiting (cần cấu hình thêm).
