import fs from 'fs';
import path from 'path';
import { query, closePool, testConnection } from './connection';

async function runCentralMigration() {
  console.log('[Migration] Bắt đầu migration database trung tâm...');

  const connected = await testConnection();
  if (!connected) {
    console.error('[Migration] Không thể kết nối database trung tâm!');
    process.exit(1);
  }

  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf-8');

  try {
    await query(sql);
    console.log('[Migration] ✅ Central database migration thành công!');
  } catch (err: any) {
    console.error('[Migration] ❌ Lỗi migration:', err.message);
    process.exit(1);
  } finally {
    await closePool();
  }
}

runCentralMigration();
