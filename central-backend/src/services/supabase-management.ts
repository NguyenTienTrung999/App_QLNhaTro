/**
 * Supabase Management API Service
 * 
 * Tài liệu tham khảo:
 * - https://supabase.com/docs/reference/api
 * - https://api.supabase.com/api/v1
 * 
 * Cần SUPABASE_ACCESS_TOKEN từ Supabase Dashboard → Account → Access Tokens
 */

const SUPABASE_API_BASE = 'https://api.supabase.com';

interface ApiOptions {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  body?: any;
}

async function callSupabaseApi(options: ApiOptions) {
  const { method, path, body } = options;
  const accessToken = process.env.SUPABASE_ACCESS_TOKEN;

  if (!accessToken) {
    throw new Error('SUPABASE_ACCESS_TOKEN không được cấu hình trong .env');
  }

  const url = `${SUPABASE_API_BASE}${path}`;
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  console.log(`[SupabaseAPI] ${method} ${url}`);

  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    let errorBody = '';
    try {
      errorBody = await response.text();
    } catch {}
    throw new Error(
      `Supabase API error (${response.status}): ${errorBody || response.statusText}`
    );
  }

  if (response.status === 204) return null;
  return response.json();
}

// ========== Project Management ==========

export interface CreateProjectParams {
  name: string;
  organization_id: string;
  db_pass: string;
  region: string;
  plan?: 'free' | 'pro' | 'team' | 'enterprise';
}

export async function createProject(params: CreateProjectParams) {
  return callSupabaseApi({
    method: 'POST',
    path: '/v1/projects',
    body: {
      name: params.name,
      organization_id: params.organization_id,
      db_pass: params.db_pass,
      region: params.region,
      plan: params.plan || 'free',
    },
  });
}

export async function getProject(projectRef: string) {
  return callSupabaseApi({
    method: 'GET',
    path: `/v1/projects/${projectRef}`,
  });
}

export async function getProjects() {
  return callSupabaseApi({
    method: 'GET',
    path: '/v1/projects',
  });
}

// ========== API Keys ==========

export async function getProjectApiKeys(projectRef: string) {
  const keys = await callSupabaseApi({
    method: 'GET',
    path: `/v1/projects/${projectRef}/api-keys`,
  });

  // Parse keys to find anon + service_role
  const result: { anon_key: string; service_key: string; api_url: string } = {
    anon_key: '',
    service_key: '',
    api_url: '',
  };

  if (Array.isArray(keys)) {
    for (const key of keys) {
      const name = (key.name || '').toLowerCase();
      if (name.includes('anon')) {
        result.anon_key = key.api_key || '';
      }
      if (name.includes('service_role') || name.includes('service_role')) {
        result.service_key = key.api_key || '';
      }
    }
  }

  // Build Supabase URL
  result.api_url = `https://${projectRef}.supabase.co`;

  return result;
}

// ========== SQL Execution via Management API ==========

export async function executeSqlViaMgmtApi(
  projectRef: string,
  sql: string
): Promise<any> {
  return callSupabaseApi({
    method: 'POST',
    path: `/v1/projects/${projectRef}/database/query`,
    body: { query: sql },
  });
}

// ========== Health check ==========

export async function checkProjectHealth(
  projectRef: string
): Promise<{ healthy: boolean; status: string }> {
  try {
    const project = await getProject(projectRef);
    const status = (project as any)?.status || 'unknown';
    return {
      healthy: status === 'ACTIVE_HEALTHY' || status === 'active',
      status,
    };
  } catch (err: any) {
    return { healthy: false, status: err.message };
  }
}
