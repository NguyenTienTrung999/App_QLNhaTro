import { createClient } from '@supabase/supabase-js'
import { Preferences } from '@capacitor/preferences'

// Multi-tenant: dynamic client (khởi tạo từ central backend)
let _dynamicClient: any = null

export function setDynamicClient(client: any) {
  _dynamicClient = client
}

export function getDynamicClient(): any {
  return _dynamicClient
}

// DB mode: 'supabase' (cloud) hoặc 'mysql' (local)
const dbMode = localStorage.getItem('app_db_mode') || 'supabase'
const supabaseUrl = localStorage.getItem('app_supabase_url')
const supabaseAnonKey = localStorage.getItem('app_supabase_anon_key')
// Initialize official Supabase client nếu có cấu hình
let realSupabase: any = null
if (dbMode === 'supabase' && supabaseUrl && supabaseAnonKey) {
  try {
    realSupabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    })
  } catch (err) {
    console.error('Failed to create real Supabase client:', err)
  }
}

// Helper: get the correct API base URL for the current platform
export function getApiBaseUrl(): string {
  const override = localStorage.getItem('app_server_url')
  if (override) return override
  return 'https://perceptive-blessing-production-167e.up.railway.app'
}

// Start fetching config from central backend immediately (module-level, before React mounts)
let _initPromise: Promise<void> | null = null
if (!supabaseUrl) {
  _initPromise = (async () => {
    try {
      const res = await fetch(getApiBaseUrl() + '/api/auth/resolve-tenant', { method: 'POST' })
      const body = await res.json()
      if (!body.error && body.data) {
        const d = body.data
        if (d.supabase_api_url) localStorage.setItem('app_supabase_url', d.supabase_api_url)
        if (d.supabase_anon_key) localStorage.setItem('app_supabase_anon_key', d.supabase_anon_key)
        if (d.supabase_service_key) {
          // Service key không còn được lưu ở client — dùng proxy API
          console.log('[supabaseClient] ignoring service key (using proxy)')
        }
        if (!localStorage.getItem('app_db_mode')) localStorage.setItem('app_db_mode', 'supabase')
      }
    } catch {}
  })()
}

export function waitForInit(): Promise<void> {
  return _initPromise || Promise.resolve()
}

// Service-role client (bypasses RLS — used for tenant queries without real auth)
let serviceClient: any = null

function readServiceKeyFromStorage(): string | null {
  return localStorage.getItem('app_supabase_service_key') || null
}

function readSupabaseUrlFromStorage(): string {
  return localStorage.getItem('app_supabase_url') || ''
}

function getOrCreateServiceClient() {
  const key = readServiceKeyFromStorage()
  const url = readSupabaseUrlFromStorage()
  if (key && url) {
    if (serviceClient) return serviceClient
    try {
      serviceClient = createClient(url, key, { auth: { persistSession: false, storageKey: 'sb-service-role' } })
    } catch (err) {
      console.error('Failed to create service-role client:', err)
    }
  } else {
    serviceClient = null
  }
  return serviceClient
}

export async function initSupabaseClient() {
  // Module-level fetch already started; await its completion
  if (_initPromise) await _initPromise

  const envMap: Record<string, string | undefined> = {
    'app_supabase_url': import.meta.env.VITE_SUPABASE_URL,
    'app_supabase_anon_key': import.meta.env.VITE_SUPABASE_ANON_KEY,
    'app_db_mode': import.meta.env.VITE_DB_MODE,
  }
  for (const [key, val] of Object.entries(envMap)) {
    if (val && !localStorage.getItem(key)) {
      localStorage.setItem(key, val)
    }
  }
  try {
    const keys = Object.keys(envMap)
    for (const key of keys) {
      if (!localStorage.getItem(key)) {
        const { value } = await Preferences.get({ key })
        if (value) localStorage.setItem(key, value)
      }
    }
  } catch (e) {
    // Preferences not available (web/desktop) — ignore
  }

  // Re-init realSupabase if config was populated after module load
  if (!realSupabase) {
    const url = localStorage.getItem('app_supabase_url')
    const anonKey = localStorage.getItem('app_supabase_anon_key')
    if (url && anonKey) {
      try {
        realSupabase = createClient(url, anonKey, {
          auth: { persistSession: true, autoRefreshToken: true }
        })
      } catch (err) {
        console.error('Failed to create real Supabase client after init:', err)
      }
    }
  }
}

// Save a config value to both localStorage and native storage
export async function setConfigItem(key: string, value: string) {
  localStorage.setItem(key, value)
  try {
    await Preferences.set({ key, value })
  } catch (e) {
    // Native storage not available
  }
}

interface Filter {
  col: string;
  op: string;
  val: any;
}

class QueryBuilder {
  private tableName: string;
  private action: 'select' | 'insert' | 'update' | 'delete' | 'upsert';
  private selectStr: string = '*';
  private filters: Filter[] = [];
  private data: any = null;
  private countOnly: boolean = false;
  private isSingle: boolean = false;
  private orderCol: string | null = null;
  private orderAscending: boolean = true;
  private limitCount: number | null = null;
  private upsertOptions: any = null;

  constructor(tableName: string) {
    this.tableName = tableName;
    this.action = 'select';
  }

  select(selectStr = '*', options?: { count?: string; head?: boolean }) {
    if (this.action === 'select') {
      this.action = 'select';
    }
    this.selectStr = selectStr;
    if (options?.count === 'exact') {
      this.countOnly = true;
    }
    return this;
  }

  insert(data: any) {
    this.action = 'insert';
    this.data = data;
    return this;
  }

  update(data: any) {
    this.action = 'update';
    this.data = data;
    return this;
  }

  delete() {
    this.action = 'delete';
    return this;
  }

  upsert(data: any, options?: { onConflict?: string }) {
    this.action = 'upsert';
    this.data = data;
    this.upsertOptions = options || null;
    return this;
  }

  eq(colName: string, val: any) {
    this.filters.push({ col: colName, op: 'eq', val });
    return this;
  }

  neq(colName: string, val: any) {
    this.filters.push({ col: colName, op: 'neq', val });
    return this;
  }

  in(colName: string, vals: any[]) {
    this.filters.push({ col: colName, op: 'in', val: vals });
    return this;
  }

  gte(colName: string, val: any) {
    this.filters.push({ col: colName, op: 'gte', val });
    return this;
  }

  lte(colName: string, val: any) {
    this.filters.push({ col: colName, op: 'lte', val });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orderCol = column;
    this.orderAscending = options?.ascending ?? true;
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  single() {
    this.isSingle = true;
    return this;
  }

  maybeSingle() {
    this.isSingle = true;
    return this;
  }

  async then(onfulfilled?: (value: any) => any, onrejected?: (reason: any) => any) {
    try {
      const savedSession = localStorage.getItem('ql_nhatro_session');
      let currentAdminId: string | null = null;
      let userRole: string | null = null;
      let tenantOwnerId: string | null = null;
      if (savedSession) {
        try {
          const sessionObj = JSON.parse(savedSession);
          if (sessionObj.user?.id) {
            currentAdminId = sessionObj.user.id;
          }
          userRole = sessionObj.user?.user_metadata?.role || null;
          tenantOwnerId = sessionObj.user?.user_metadata?.ownerId || null;
        } catch (e) { console.warn('Failed to parse session in QueryBuilder.then:', e); }
      }

      // Auto-assign owner_id for insert/upsert operations
      if ((this.action === 'insert' || this.action === 'upsert') && this.data) {
        if (!this.data.id) {
          this.data.id = crypto.randomUUID();
        }
        if (userRole === 'tenant' && tenantOwnerId) {
          this.data.owner_id = tenantOwnerId;
        } else if (currentAdminId && ['zones', 'expenses', 'services', 'accounts', 'rooms', 'tenants', 'contracts', 'invoices', 'settings'].includes(this.tableName)) {
          this.data.owner_id = currentAdminId;
        }
      }

      // Auto-append owner_id filter for select/update/delete operations
      if (['zones', 'expenses', 'services', 'rooms', 'tenants', 'contracts', 'invoices', 'accounts', 'settings'].includes(this.tableName)) {
        const ownerId = userRole === 'tenant' ? tenantOwnerId : currentAdminId;
        if (ownerId) {
          const hasOwnerFilter = this.filters.some(f => f.col === 'owner_id');
          if (!hasOwnerFilter) {
            this.filters.push({ col: 'owner_id', op: 'eq', val: ownerId });
          }
        }
      }

      // Cloud mode: dùng JWT-based client (hỗ trợ RLS), fallback về service client
      const dynClient = getDynamicClient()
      const dbClient = dynClient || realSupabase || getOrCreateServiceClient();
      if (dbClient && dbMode === 'supabase') {
        try {
          let result: any = { data: [], error: null }

          if (this.action === 'select') {
            let query = dbClient
              .from(this.tableName)
              .select(this.selectStr, this.countOnly ? { count: 'exact', head: true } : undefined)

            for (const f of this.filters) {
              if (f.op === 'eq') query = query.eq(f.col, f.val)
              else if (f.op === 'neq') query = query.neq(f.col, f.val)
              else if (f.op === 'in') query = query.in(f.col, f.val)
              else if (f.op === 'gte') query = query.gte(f.col, f.val)
              else if (f.op === 'lte') query = query.lte(f.col, f.val)
            }
            if (this.orderCol) query = query.order(this.orderCol, { ascending: this.orderAscending })
            if (this.limitCount) query = query.limit(this.limitCount)
            if (this.isSingle) query = query.maybeSingle()

            const { data, error, count } = await query

            if (error) {
              result = { data: this.isSingle ? null : [], error: { message: error.message } }
            } else if (this.countOnly) {
              result = { data: null, count: count || 0, error: null }
            } else {
              result = { data: data || (this.isSingle ? null : []), count: count || (Array.isArray(data) ? data.length : (data ? 1 : 0)), error: null }
            }

          } else if (this.action === 'insert') {
            const { data, error } = await dbClient
              .from(this.tableName)
              .insert(this.data)
              .select()

            if (error) {
              result = { data: [], error: { message: error.message } }
            } else {
              let insertData = data || []
              if (this.isSingle) {
                insertData = insertData.length > 0 ? insertData[0] : null
              }
              result = { data: insertData, count: this.isSingle ? 1 : (Array.isArray(data) ? data.length : (data ? 1 : 0)), error: null }
            }

          } else if (this.action === 'update') {
            let query = dbClient.from(this.tableName).update(this.data)
            for (const f of this.filters) {
              if (f.op === 'eq') query = query.eq(f.col, f.val)
              else if (f.op === 'neq') query = query.neq(f.col, f.val)
              else if (f.op === 'gte') query = query.gte(f.col, f.val)
              else if (f.op === 'lte') query = query.lte(f.col, f.val)
            }
            const { data, error } = await query.select()

            if (error) {
              result = { data: [], error: { message: error.message } }
            } else {
              let updateData = data || []
              if (this.isSingle) {
                updateData = updateData.length > 0 ? updateData[0] : null
              }
              result = { data: updateData, count: this.isSingle ? 1 : (Array.isArray(data) ? data.length : (data ? 1 : 0)), error: null }
            }

          } else if (this.action === 'upsert') {
            let query = dbClient.from(this.tableName).upsert(this.data, this.upsertOptions || undefined)
            for (const f of this.filters) {
              if (f.op === 'eq') query = query.eq(f.col, f.val)
              else if (f.op === 'neq') query = query.neq(f.col, f.val)
            }
            const { data, error } = await query.select()

            if (error) {
              result = { data: [], error: { message: error.message } }
            } else {
              result = { data: data || [], count: Array.isArray(data) ? data.length : (data ? 1 : 0), error: null }
            }

          } else if (this.action === 'delete') {
            if (!this.filters || this.filters.length === 0) {
              throw new Error('Delete without filters is not allowed');
            }
            let query = dbClient.from(this.tableName).delete()
            for (const f of this.filters) {
              if (f.op === 'eq') query = query.eq(f.col, f.val)
              else if (f.op === 'neq') query = query.neq(f.col, f.val)
              else if (f.op === 'gte') query = query.gte(f.col, f.val)
              else if (f.op === 'lte') query = query.lte(f.col, f.val)
            }
            const { error } = await query
            if (error) {
              result = { data: [], error: { message: error.message } }
            } else {
              result = { data: [], error: null }
            }
          }

          if (result.error) {
            if (onrejected) return onrejected(result.error);
            if (onfulfilled) return onfulfilled(result);
            return result;
          }

          if (this.countOnly) {
            const countRes = { data: null, count: result.count || 0, error: null }
            if (onfulfilled) return onfulfilled(countRes)
            return countRes
          }

          // Auto-sync tenant account in cloud mode
          if (this.tableName === 'tenants' && !result.error) {
            try {
              if (this.action === 'insert') {
                const tData = Array.isArray(result.data) ? result.data[0] : result.data;
                const tenantId = tData?.id || this.data?.id;
                const idCard = tData?.id_card || this.data?.id_card;
                const fullName = tData?.full_name || this.data?.full_name;
                if (tenantId && idCard) {
                  await realSupabase.from('accounts').insert({
                    id: `acc-${tenantId}`,
                    username: idCard,
                    password: idCard,
                    role: 'tenant',
                    target_id: tenantId,
                    display_name: fullName || '',
                    owner_id: currentAdminId
                  });
                }
              } else if (this.action === 'update') {
                const idFilter = this.filters?.find(f => f.col === 'id');
                const recordId = idFilter?.val;
                if (recordId) {
                  const { id_card, full_name } = this.data || {};
                  const updatePayload: any = {};
                  if (full_name) updatePayload.display_name = full_name;
                  if (id_card) {
                    updatePayload.username = id_card;
                    updatePayload.password = id_card;
                  }
                  if (Object.keys(updatePayload).length > 0) {
                    await realSupabase.from('accounts').update(updatePayload).eq('target_id', recordId);
                  }
                }
              } else if (this.action === 'delete') {
                const idFilter = this.filters?.find(f => f.col === 'id');
                const recordId = idFilter?.val;
                if (recordId) {
                  await realSupabase.from('accounts').delete().eq('target_id', recordId);
                }
              }
            } catch (e) {
              console.error('Error auto-syncing tenant account:', e);
            }
          }

          const cloudResponse = {
            data: result.data,
            count: result.count || 0,
            error: null
          }

          if (onfulfilled) return onfulfilled(cloudResponse)
          return cloudResponse
        } catch (err: any) {
          const errResponse = { data: this.isSingle ? null : [], count: 0, error: { message: translateDatabaseError(err.toString()) } }
          if (onrejected) return onrejected(err)
          if (onfulfilled) return onfulfilled(errResponse)
          return errResponse
        }
      }

      // Offline mode (fallback to pywebview local MySQL server)
      const pywebview = (window as any).pywebview;
      let oldData: any = null;
      const isMutation = ['insert', 'update', 'delete'].includes(this.action);
      const tablesToTrack = ['zones', 'rooms', 'tenants', 'contracts'];
      const shouldTrackNotification = isMutation && tablesToTrack.includes(this.tableName);

      if (shouldTrackNotification && (this.action === 'update' || this.action === 'delete') && pywebview && pywebview.api && pywebview.api.db_query) {
        try {
          const checkRes = await pywebview.api.db_query(
            this.tableName,
            'select',
            '*',
            this.filters
          );
          if (checkRes && checkRes.data) {
            oldData = checkRes.data;
          }
        } catch (e) {
          console.error('Error fetching old data for undo:', e);
        }
      }

      if (this.action === 'delete' && (!this.filters || this.filters.length === 0)) {
        throw new Error('Không thể xoá nếu không có điều kiện lọc');
      }

      let result;
      if (pywebview && pywebview.api && pywebview.api.db_query) {
        result = await pywebview.api.db_query(
          this.tableName,
          this.action,
          this.selectStr,
          this.filters,
          this.data,
          this.countOnly,
          this.orderCol,
          this.orderAscending,
          this.limitCount
        );
      } else {
        console.warn('pywebview JS bridge not loaded. Using fallback.');
        result = { data: [], count: 0 };
      }

      if (shouldTrackNotification && !result.error) {
        let actionVietnamese = '';
        let tableVietnamese = '';
        
        switch (this.tableName) {
          case 'zones': tableVietnamese = 'khu vực'; break;
          case 'rooms': tableVietnamese = 'phòng trọ'; break;
          case 'tenants': tableVietnamese = 'khách thuê'; break;
          case 'contracts': tableVietnamese = 'hợp đồng'; break;
        }

        switch (this.action) {
          case 'insert': actionVietnamese = 'Thêm mới'; break;
          case 'update': actionVietnamese = 'Cập nhật'; break;
          case 'delete': actionVietnamese = 'Xóa'; break;
        }

        let entityName = '';
        if (this.action === 'insert' || this.action === 'update') {
          entityName = this.data?.name || this.data?.full_name || '';
        } else if (this.action === 'delete' && oldData) {
          const target = Array.isArray(oldData) ? oldData[0] : oldData;
          entityName = target?.name || target?.full_name || '';
        }

        let recordId = '';
        if (this.action === 'insert') {
          recordId = this.data?.id || (Array.isArray(result.data) ? result.data[0]?.id : result.data?.id) || '';
        } else {
          const idFilter = this.filters?.find(f => f.col === 'id');
          if (idFilter) {
            recordId = idFilter.val;
          } else {
            const target = Array.isArray(oldData) ? oldData[0] : oldData;
            recordId = target?.id || this.data?.id || '';
          }
        }

        if (this.tableName === 'tenants' && pywebview && pywebview.api && pywebview.api.db_query) {
          try {
            if (this.action === 'insert') {
              const tData = Array.isArray(result.data) ? result.data[0] : (result.data || this.data);
              const tenantId = tData?.id || recordId;
              const idCard = tData?.id_card;
              const fullName = tData?.full_name;
              if (tenantId && idCard) {
                const accPayload = {
                  id: `acc-${tenantId}`,
                  username: idCard,
                  password: idCard,
                  role: 'tenant',
                  target_id: tenantId,
                  display_name: fullName
                };
                await pywebview.api.db_query('accounts', 'insert', '*', null, accPayload);
              }
            } else if (this.action === 'update' && recordId) {
              const tData = this.data || {};
              const updatePayload: any = {};
              if (tData.full_name) updatePayload.display_name = tData.full_name;
              if (tData.id_card) {
                updatePayload.username = tData.id_card;
                updatePayload.password = tData.id_card;
              }
              if (Object.keys(updatePayload).length > 0) {
                await pywebview.api.db_query(
                  'accounts',
                  'update',
                  '*',
                  [{ col: 'target_id', op: 'eq', val: recordId }],
                  updatePayload
                );
              }
            } else if (this.action === 'delete' && recordId) {
              await pywebview.api.db_query(
                'accounts',
                'delete',
                '*',
                [{ col: 'target_id', op: 'eq', val: recordId }]
              );
            }
          } catch (e) {
            console.error('Error auto-syncing tenant account:', e);
          }
        }

        const message = `${actionVietnamese} thành công ${tableVietnamese} ${entityName ? `"${entityName}"` : ''}`;
        
        window.dispatchEvent(new CustomEvent('app-notification', {
          detail: {
            type: 'mutation',
            title: `${actionVietnamese} ${tableVietnamese}`,
            message: message,
            mutationInfo: {
              table: this.tableName,
              action: this.action,
              recordId: recordId,
              oldData: Array.isArray(oldData) ? oldData[0] : oldData,
              newData: this.data
            }
          }
        }));
      }

      // Post-query filtering for staff role
      if (savedSession && this.action === 'select' && result.data && Array.isArray(result.data)) {
        try {
          const sessionObj = JSON.parse(savedSession);
          const role = sessionObj.user?.user_metadata?.role;
          const zoneId = sessionObj.user?.user_metadata?.targetId;

          if (role === 'staff' && zoneId) {
            if (this.tableName === 'zones') {
              result.data = result.data.filter((row: any) => row.id === zoneId);
            } else if (this.tableName === 'rooms') {
              result.data = result.data.filter((row: any) => row.zone_id === zoneId);
            } else if (this.tableName === 'contracts') {
              result.data = result.data.filter((row: any) => row.rooms?.zone_id === zoneId);
            } else if (this.tableName === 'invoices') {
              result.data = result.data.filter((row: any) => row.rooms?.zone_id === zoneId);
            } else if (this.tableName === 'tenants') {
              result.data = result.data.filter((row: any) => row.rooms?.zone_id === zoneId);
            }
            result.count = result.data.length;
          }
        } catch (e) {
          console.error('Error applying staff filter:', e);
        }
      }

      let data = result.data || [];
      if (this.isSingle) {
        data = data.length > 0 ? data[0] : null;
      }

      const response = {
        data: data,
        count: result.count || 0,
        error: result.error ? { message: translateDatabaseError(result.error) } : null
      };

      if (onfulfilled) return onfulfilled(response);
      return response;
    } catch (err: any) {
      const response = {
        data: this.isSingle ? null : [],
        count: 0,
        error: { message: translateDatabaseError(err.toString()) }
      };
      if (onrejected) return onrejected(err);
      if (onfulfilled) return onfulfilled(response);
      return response;
    }
  }
}

function translateDatabaseError(errMsg: string): string {
  if (!errMsg) return 'Đã xảy ra lỗi không xác định.';
  
  const errStr = errMsg.toString();
  
  if (errStr.includes('1048') || errStr.includes('cannot be null') || errStr.includes('Column') && errStr.includes('null')) {
    const match = errStr.match(/Column '([^']+)'/);
    const colName = match ? match[1] : '';
    const colMap: { [key: string]: string } = {
      end_date: 'Ngày kết thúc tạm trú (Ngày đi)',
      start_date: 'Ngày bắt đầu tạm trú (Ngày đến)',
      full_name: 'Họ và tên',
      phone: 'Số điện thoại',
      id_card: 'Số CCCD',
      rent_price: 'Giá thuê phòng',
      deposit: 'Tiền đặt cọc',
      name: 'Tên/Số phòng',
      birth_year: 'Năm sinh',
      permanent_address: 'Hộ khẩu thường trú'
    };
    const friendlyColName = colName ? (colMap[colName] || colName) : 'thông tin bắt buộc';
    return `Lỗi: Trường "${friendlyColName}" bắt buộc phải nhập và không thể để trống.`;
  }
  
  if (errStr.includes('1062') || errStr.includes('Duplicate entry')) {
    return 'Lỗi: Thông tin này đã tồn tại trong hệ thống (trùng lặp dữ liệu dữ liệu quan trọng).';
  }
  
  if (errStr.includes('1451') || errStr.includes('foreign key constraint fails')) {
    if (errStr.toLowerCase().includes('delete') || errStr.includes('DELETE')) {
      return 'Lỗi: Không thể xóa mục này vì đang có dữ liệu khác liên kết với nó.';
    }
    return 'Lỗi liên kết dữ liệu: Ràng buộc khóa ngoại không hợp lệ.';
  }
  
  if (errStr.includes('1452')) {
    return 'Lỗi: Dữ liệu liên kết không hợp lệ hoặc không tồn tại.';
  }

  if (errStr.includes('1146')) {
    return 'Lỗi hệ thống: Bảng cơ sở dữ liệu không tồn tại. Vui lòng liên hệ kỹ thuật.';
  }

  if (errStr.includes('1054')) {
    return 'Lỗi hệ thống: Cột cơ sở dữ liệu không tồn tại. Vui lòng liên hệ kỹ thuật.';
  }
  
  return `Lỗi: ${errStr}`;
}

const mockAuth = {
  getSession: async () => {
    // Always use localStorage session (custom accounts table auth)
    const saved = localStorage.getItem('ql_nhatro_session');
    if (saved) {
      try {
        const session = JSON.parse(saved);
        return { data: { session }, error: null };
      } catch (e) { console.warn('Failed to parse session in getSession:', e); }
    }
    return { data: { session: null }, error: null };
  },
  getUser: async () => {
    const saved = localStorage.getItem('ql_nhatro_session');
    if (saved) {
      try {
        const session = JSON.parse(saved);
        return { data: { user: session.user }, error: null };
      } catch (e) { console.warn('Failed to parse session in getUser:', e); }
    }
    return { data: { user: null }, error: null };
  },
  onAuthStateChange: (callback: (event: string, session: any) => void) => {
    // Cloud mode: subscribe to real Supabase Auth
    if (realSupabase) {
      const result = realSupabase.auth.onAuthStateChange((event, session) => {
        // Never let real Supabase Auth overwrite a mocked session or erase it
        const current = localStorage.getItem('ql_nhatro_session');
        let currentParsed: any = null;
        try { currentParsed = current ? JSON.parse(current) : null } catch (e) { console.warn('Failed to parse current session in onAuthStateChange:', e); }
        if (currentParsed && currentParsed.access_token?.startsWith('mocked-')) {
          callback(event, currentParsed);
          return;
        }
        if (session) {
          // Preserve enriched metadata (role, targetId) from currently stored session
          const current = localStorage.getItem('ql_nhatro_session');
          let currentParsed: any = null;
          try { currentParsed = current ? JSON.parse(current) : null } catch (e) {}
          if (currentParsed?.user?.user_metadata?.role) {
            session = {
              ...session,
              user: {
                ...session.user,
                user_metadata: {
                  ...session.user.user_metadata,
                  role: currentParsed.user.user_metadata.role,
                  targetId: currentParsed.user.user_metadata.targetId,
                  full_name: currentParsed.user.user_metadata.full_name,
                }
              }
            };
          }
          localStorage.setItem('ql_nhatro_session', JSON.stringify(session));
        } else {
          localStorage.removeItem('ql_nhatro_session');
        }
        callback(event, session);
      });
      return result;
    }

    // Offline mode: read from localStorage once
    const saved = localStorage.getItem('ql_nhatro_session');
    let session: any = null;
    if (saved) {
      try {
        session = JSON.parse(saved);
      } catch (e) { console.warn('Failed to parse saved session in onAuthStateChange:', e); }
    }
    setTimeout(() => {
      callback('SIGNED_IN', session);
    }, 50);

    return {
      data: {
        subscription: {
          unsubscribe: () => {}
        }
      }
    };
  },
  signInWithPassword: async (credentials: any) => {
    const input = credentials.email ? credentials.email.trim() : '';
    const password = credentials.password ? credentials.password.trim() : '';
    if (!input || !password) {
      return { data: null, error: { message: 'Vui lòng điền đầy đủ tên đăng nhập và mật khẩu!' } };
    }

    const hasServiceKey = !!localStorage.getItem('app_supabase_service_key')
    const authLookupClient = getOrCreateServiceClient() || realSupabase;
    console.log('[signInWithPassword] input=%s hasServiceKey=%s authLookupClient=%s realSupabase=%s', input, hasServiceKey, !!authLookupClient, !!realSupabase)
    if (authLookupClient) {
      try {
        // Use ilike (case-insensitive) to find the account, then check case with JS ===
        const { data: account } = await authLookupClient
          .from('accounts')
          .select('*')
          .ilike('username', input)
          .maybeSingle();
        if (account) {
          if (account.username === input && account.password === password) {
            // Case-sensitive check passed.
            // Try to get a real Supabase Auth session for JWT-based RLS support.
            try {
              const { data: authData } = await realSupabase.auth.signInWithPassword({
                email: input,
                password,
              });
              if (authData?.session) {
                // Preserve role from accounts table in stored session (RLS still uses original JWT)
                const enriched = {
                  ...authData.session,
                  user: {
                    ...authData.session.user,
                    user_metadata: {
                      ...authData.session.user.user_metadata,
                      role: account.role,
                      targetId: account.target_id || null,
                    }
                  }
                };
                localStorage.setItem('ql_nhatro_session', JSON.stringify(enriched));
                return { data: { ...authData, session: enriched }, error: null };
              }
            } catch (_e) { console.warn('No Supabase Auth session for account (expected for tenant/offline accounts):', _e); }
            // Fallback: no real Supabase Auth session (account without auth.users).
            // Check if account points to a valid target; if not, fall through to tenant lookup
            let targetValid = true
            if (account.role === 'tenant' && account.target_id) {
              const { data: checkTenant } = await authLookupClient
                .from('tenants').select('id').eq('id', account.target_id).maybeSingle();
              if (!checkTenant) {
                console.log('[signInWithPassword] account target tenant gone, falling through');
                targetValid = false
              }
            }
            if (targetValid) {
              const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
              let sessionUserId = account.target_id || account.id
              if (account.role === 'admin') {
                sessionUserId = isUUID.test(account.id) ? account.id : (account.id.startsWith('acc-auto-') ? account.id.replace('acc-auto-', '') : account.id)
              }
              const session = {
                access_token: `mocked-${account.role}-token`,
                user: {
                  id: sessionUserId,
                  email: account.username,
                  user_metadata: {
                    role: account.role,
                    targetId: account.target_id || null,
                    full_name: account.display_name || account.username
                  }
                }
              };
              localStorage.setItem('ql_nhatro_session', JSON.stringify(session));
              return { data: { session }, error: null };
            }
            // targetValid=false → fall through to tenant lookup below
          } else {
            return { data: null, error: { message: 'Sai tên đăng nhập hoặc mật khẩu!' } };
          }
        }
        // Check tenants table by id_card via proxy (chỉ cho CCCD, không phải email)
        if (!input.includes('@')) {
          console.log('[signInWithPassword] proxy tenant-login for:', input)
          try {
            const baseUrl = getApiBaseUrl()
            const proxyRes = await fetch(`${baseUrl}/api/proxy/tenant-login`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id_card: input, password }),
            })
            const proxyJson = await proxyRes.json()
            if (!proxyJson.error && proxyJson.data?.session) {
              const session = proxyJson.data.session
              localStorage.setItem('ql_nhatro_session', JSON.stringify(session))
              // Set real session on realSupabase so auth.uid() works for RLS
              if (realSupabase && session.access_token && session.refresh_token) {
                try { await realSupabase.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token }) } catch {}
              }
              return { data: { session }, error: null }
            }
            if (proxyRes.status === 404) {
              // No tenant found with this CCCD
            } else if (proxyJson.message) {
              return { data: null, error: { message: proxyJson.message } }
            }
          } catch (e) {
            console.warn('[signInWithPassword] proxy tenant-login failed:', e)
          }
        }
        // Fallback to Supabase Auth (case-insensitive email, for legacy accounts not in accounts table)
        if (realSupabase) {
          try {
            const { data, error } = await realSupabase.auth.signInWithPassword({
              email: input,
              password,
            });
            if (!error && data?.session) {
              const { user } = data;
              localStorage.setItem('ql_nhatro_session', JSON.stringify(data.session));
              // Auto-sync legacy Supabase Auth accounts to accounts table on first login
              try {
                const { data: profiles } = await authLookupClient
                  .from('app_profiles')
                  .select('*')
                  .ilike('email', user.email)
                  .limit(1);
                const profile = profiles && profiles.length > 0 ? profiles[0] : null;
                if (profile) {
                  const roleFromProfile = profile.role || 'admin';
                  await authLookupClient.from('accounts').insert({
                    id: user.id,
                    username: user.email,
                    password: password,
                    role: roleFromProfile,
                    target_id: profile.target_id || null,
                    display_name: profile.display_name || user.email,
                    owner_id: user.id,
                  });
                } else {
                  const guessedRole = user.user_metadata?.role || 'admin';
                  await authLookupClient.from('accounts').insert({
                    id: user.id,
                    username: user.email,
                    password: password,
                    role: guessedRole,
                    target_id: null,
                    display_name: user.email,
                    owner_id: user.id,
                  });
                }
              } catch (e) { console.warn('auto-sync accounts', e) }
              return { data, error: null };
            }
            return { data: null, error: { message: error?.message || 'Sai tên đăng nhập hoặc mật khẩu!' } };
          } catch (err: any) {
            console.error('Error in Supabase Auth signIn:', err);
            return { data: null, error: { message: 'Lỗi đăng nhập: ' + (err.message || 'Không thể kết nối máy chủ.') } };
          }
        }
      } catch {}
      } else {
        // Offline mode: query via pywebview bridge (fallback when no cloud config)
        const hasCloudConfig = !!localStorage.getItem('app_supabase_url')
        if (!hasCloudConfig) {
          console.warn('[signInWithPassword] No cloud config found — user needs to login via central backend with email first')
        }
        try {
          const py = (window as any).pywebview;
          if (py && py.api) {
            const resObj = await py.api.db_query(
              'accounts',
              'select',
              'id, username, password, role, target_id, display_name',
              [{ col: 'username', op: 'eq', val: input }]
            );
            const rows = resObj && resObj.data ? resObj.data : [];
            if (rows.length > 0) {
              const acc = rows[0];
              if (acc.username === input && password === acc.password) {
                const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
                let sessionUserId = acc.target_id || acc.id
                if (acc.role === 'admin') {
                  sessionUserId = isUUID.test(acc.id) ? acc.id : (acc.id.startsWith('acc-auto-') ? acc.id.replace('acc-auto-', '') : acc.id)
                }
                const session = {
                  access_token: `mocked-${acc.role}-token`,
                  user: {
                    id: sessionUserId,
                    email: acc.username,
                    user_metadata: {
                      role: acc.role,
                      targetId: acc.target_id || null,
                      full_name: acc.display_name || acc.username
                    }
                  }
                };
                localStorage.setItem('ql_nhatro_session', JSON.stringify(session));
                return { data: { session }, error: null };
              } else {
                return { data: null, error: { message: 'Mật khẩu không chính xác!' } };
              }
            } else {
              return { data: null, error: { message: 'Không tìm thấy tài khoản với tên đăng nhập này!' } };
            }
          } else {
            return { data: null, error: { message: 'Lỗi kết nối ứng dụng nền (WebView2 chưa sẵn sàng).' } };
          }
        } catch (err: any) {
          const hasCloudConfig = !!localStorage.getItem('app_supabase_url')
          console.error('Error in accounts auth (cloud:', hasCloudConfig, '):', err);
          const msg = hasCloudConfig
            ? 'Lỗi hệ thống khi xác thực tài khoản: ' + (err.message || 'Không thể kết nối cơ sở dữ liệu')
            : 'Chưa có cấu hình hệ thống. Vui lòng đăng nhập bằng email qua trung tâm quản trị trước.'
          return { data: null, error: { message: msg } };
        }
      }
    },
  signUp: async (credentials: any) => {
    const email = credentials.email ? credentials.email.trim() : '';
    const password = credentials.password ? credentials.password.trim() : '';
    if (!email || !password) {
      return { data: null, error: { message: 'Vui lòng điền đầy đủ email và mật khẩu!' } };
    }

    const newAdminId = crypto.randomUUID();
    const displayName = email.split('@')[0];

    const payload = {
      id: newAdminId,
      username: email,
      password: password,
      role: 'admin',
      display_name: displayName
    };

    // Cloud Mode: use real Supabase Auth (secure)
    if (realSupabase) {
      try {
        const { data, error } = await realSupabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              role: 'admin',
              targetId: null,
              full_name: displayName,
            },
          },
        });
        if (error) {
          if (error.message.includes('already registered') || error.message.includes('already exists')) {
            return { data: null, error: { message: 'Email đăng ký này đã tồn tại trong hệ thống!' } };
          }
          return { data: null, error: { message: error.message } };
        }
        // auto trigger tạo app_profiles, lưu session
        if (data?.session) {
          localStorage.setItem('ql_nhatro_session', JSON.stringify(data.session));
          return { data, error: null };
        }
        // Nếu cần confirm email, trả về user nhưng không có session
        return { data, error: null };
      } catch (err: any) {
        console.error('Error during cloud signUp:', err);
        return { data: null, error: { message: 'Lỗi đăng ký: ' + (err.message || 'Không thể kết nối máy chủ.') } };
      }
    } else {
      // Local Mode (Offline via pywebview)
      try {
        const py = (window as any).pywebview;
        if (py && py.api) {
          // Check if username already exists
          const checkRes = await py.api.db_query(
            'accounts',
            'select',
            'id',
            [{ col: 'username', op: 'eq', val: email }]
          );
          if (checkRes && checkRes.data && checkRes.data.length > 0) {
            return { data: null, error: { message: 'Email đăng ký này đã tồn tại trong hệ thống!' } };
          }

          // Insert account
          const insertRes = await py.api.db_query(
            'accounts',
            'insert',
            '*',
            null,
            payload
          );

          if (insertRes && insertRes.error) {
            return { data: null, error: { message: insertRes.error.message || 'Lỗi khi chèn dữ liệu vào bảng accounts local.' } };
          }
        } else {
          return { data: null, error: { message: 'Lỗi kết nối ứng dụng nền (WebView2 chưa sẵn sàng).' } };
        }
      } catch (err: any) {
        console.error('Error during offline signUp:', err);
        return { data: null, error: { message: 'Lỗi hệ thống khi tạo tài khoản ngoại tuyến.' } };
      }
    }

    const session = {
      access_token: `mocked-admin-token-${newAdminId}`,
      user: {
        id: newAdminId,
        email: email,
        user_metadata: {
          role: 'admin',
          targetId: null,
          full_name: displayName
        }
      }
    };
    localStorage.setItem('ql_nhatro_session', JSON.stringify(session));
    return { data: { session }, error: null };
  },
  signOut: async () => {
    localStorage.removeItem('ql_nhatro_session');
    if (realSupabase) {
      try {
        await realSupabase.auth.signOut();
      } catch (e) {
        console.error('Error signing out from Supabase:', e);
      }
    }
    return { error: null };
  },
  updateUser: async (attributes: any) => {
    if (realSupabase) {
      try {
        const { data, error } = await realSupabase.auth.updateUser(attributes);
        if (error) return { data: null, error };
        // Sync password change to accounts table if applicable
        if (attributes.password) {
          const session = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}');
          const userId = session.user?.id;
          if (userId) {
            try {
              await realSupabase.from('accounts').update({ password: attributes.password }).eq('id', userId);
            } catch (e) { console.warn('Could not update password in accounts table:', e); }
          }
        }
        return { data, error: null };
      } catch (e: any) {
        return { data: null, error: { message: e.message || 'Lỗi đổi mật khẩu.' } };
      }
    }
    return { data: null, error: { message: 'Không có kết nối đến máy chủ.' } };
  }
};

export const supabase: any = {
  from: (tableName: string) => {
    return new QueryBuilder(tableName) as any;
  },
  auth: mockAuth as any
};
