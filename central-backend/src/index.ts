/**
 * NHÀ TRỌ — Central Backend Server
 *
 * Multi-tenant management server:
 * - Quản lý khách hàng (tenants)
 * - Tự động tạo Supabase project cho mỗi tenant
 * - Resolve tenant config cho client app
 * - Proxy login vào tenant project
 */

import express from 'express';
import path from 'path';
import cors from 'cors';
import dotenv from 'dotenv';

// Load env
dotenv.config();

import authRoutes from './routes/auth';
import adminRoutes from './routes/admin';
import proxyRoutes from './routes/proxy';
import { testConnection } from './db/connection';

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

// ===== Middleware =====
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '1mb' }));

// ===== Admin UI (static files) =====
app.use('/admin', express.static(path.join(__dirname, '../admin-ui')));

// ===== API Routes =====
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/proxy', proxyRoutes);

// ===== Health check =====
app.get('/api/health', async (_req, res) => {
  const dbOk = await testConnection();
  res.json({
    status: dbOk ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    database: dbOk ? 'connected' : 'disconnected',
  });
});

// ===== 404 handler =====
app.use((_req, res) => {
  res.status(404).json({
    error: true,
    message: 'Endpoint không tồn tại.',
  });
});

// ===== Global error handler =====
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Server] Unhandled error:', err);
  res.status(500).json({
    error: true,
    message: 'Lỗi hệ thống nội bộ.',
  });
});

// ===== Start server =====
async function start() {
  // Kiểm tra kết nối database (không bắt buộc — proxy routes vẫn chạy)
  const dbOk = await testConnection();
  if (!dbOk) {
    console.warn('[Server] ⚠️ Database trung tâm KHÔNG kết nối được — auth/admin routes sẽ không hoạt động');
    console.warn('[Server] Proxy routes (/api/proxy/*) vẫn hoạt động bình thường');
  } else {
    console.log('[Server] ✅ Database trung tâm kết nối thành công');
  }

  // Kiểm tra Supabase Access Token
  if (!process.env.SUPABASE_ACCESS_TOKEN) {
    console.warn('[Server] ⚠️ SUPABASE_ACCESS_TOKEN chưa được cấu hình');
    console.warn('[Server] Tenant provisioning sẽ không hoạt động');
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] ✅ NHÀ TRỌ Central Backend đang chạy tại port ${PORT}`);
    console.log(`[Server] Endpoints:`);
    console.log(`  POST /api/auth/resolve-tenant`);
    console.log(`  POST /api/auth/login`);
    console.log(`  POST /api/admin/register-tenant`);
    console.log(`  GET  /api/admin/tenants`);
    console.log(`  GET  /api/admin/tenants/:id`);
    console.log(`  GET  /api/health`);
  });
}

start().catch((err) => {
  console.error('[Server] Fatal error:', err);
  process.exit(1);
});
