export interface Tenant {
  id: string;
  tenant_name: string;
  email: string;
  subdomain: string;
  supabase_project_ref: string;
  supabase_api_url: string;
  supabase_anon_key: string;
  status: 'active' | 'suspended' | 'pending';
  created_at: string;
  updated_at: string;
}

export interface TenantCreateInput {
  tenant_name: string;
  email: string;
  subdomain: string;
}

export interface ResolveTenantResponse {
  tenant_id: string;
  tenant_name: string;
  supabase_api_url: string;
  supabase_anon_key: string;
}

export interface SupabaseProject {
  id: string;
  ref: string;
  name: string;
  status: string;
  organization_id: string;
  region: string;
  created_at: string;
}

export interface SupabaseApiKey {
  api_key: string;
  anon_key: string;
  service_key: string;
}

export interface MigrationResult {
  success: boolean;
  table: string;
  error?: string;
}
