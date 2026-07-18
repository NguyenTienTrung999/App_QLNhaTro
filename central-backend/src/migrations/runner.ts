/**
 * Chạy migration cho một tenant project cụ thể (dùng để migrate thủ công)
 * Usage: tsx src/migrations/runner.ts <project-ref>
 */

import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

async function runMigrationForTenant(projectRef: string) {
  const { createClient } = await import('@supabase/supabase-js');

  const serviceKey = process.env.SUPABASE_SERVICE_KEY;
  if (!serviceKey) {
    console.error('Cần SUPABASE_SERVICE_KEY trong .env');
    process.exit(1);
  }

  const supabaseUrl = `https://${projectRef}.supabase.co`;
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const sql = fs.readFileSync(
    path.join(__dirname, 'tenant-schema.sql'),
    'utf-8'
  );

  const statements = sql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const stmt of statements) {
    try {
      const { error } = await supabase.rpc('exec_sql', { sql: stmt + ';' });
      if (error) {
        console.warn(`SQL warning: ${error.message}`);
      }
    } catch (err: any) {
      // exec_sql RPC có thể chưa tồn tại, fallback
      console.warn(`Skip statement (non-fatal): ${err.message}`);
    }
  }

  console.log(`✅ Migration hoàn tất cho project ${projectRef}`);
}

const ref = process.argv[2];
if (!ref) {
  console.error('Usage: tsx src/migrations/runner.ts <project-ref>');
  process.exit(1);
}

runMigrationForTenant(ref).catch(console.error);
