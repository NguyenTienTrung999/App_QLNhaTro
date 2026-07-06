interface Filter {
  col: string;
  op: string;
  val: any;
}

class QueryBuilder {
  private tableName: string;
  private action: 'select' | 'insert' | 'update' | 'delete';
  private selectStr: string = '*';
  private filters: Filter[] = [];
  private data: any = null;
  private countOnly: boolean = false;
  private isSingle: boolean = false;
  private orderCol: string | null = null;
  private orderAscending: boolean = true;
  private limitCount: number | null = null;

  constructor(tableName: string) {
    this.tableName = tableName;
    this.action = 'select';
  }

  select(selectStr = '*', options?: { count?: string; head?: boolean }) {
    this.action = 'select';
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
      if (this.action === 'insert' && this.data && !this.data.id) {
        this.data.id = crypto.randomUUID();
      }

      const pywebview = (window as any).pywebview;
      
      // 1. Fetch old data before mutating for update/delete actions to support Undo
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

      // 2. Execute actual query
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

      // 3. Dispatch global custom notification event on success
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

        // Automatic accounts sync for tenants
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
      const savedSession = localStorage.getItem('ql_nhatro_session');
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
  
  // 1048: Column cannot be null
  if (errStr.includes('1048') || errStr.includes('cannot be null') || errStr.includes('Column') && errStr.includes('null')) {
    const match = errStr.match(/Column '([^']+)'/);
    const colName = match ? match[1] : '';
    // Map column names to Vietnamese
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
  
  // 1062: Duplicate entry
  if (errStr.includes('1062') || errStr.includes('Duplicate entry')) {
    return 'Lỗi: Thông tin này đã tồn tại trong hệ thống (trùng lặp dữ liệu dữ liệu quan trọng).';
  }
  
  // 1451: Foreign key constraint fails on delete
  if (errStr.includes('1451') || errStr.includes('foreign key constraint fails')) {
    if (errStr.toLowerCase().includes('delete') || errStr.toLowerCase().includes('delete') || errStr.includes('DELETE')) {
      return 'Lỗi: Không thể xóa mục này vì đang có dữ liệu khác (hợp đồng, hóa đơn, khách thuê,...) liên kết chặt chẽ với nó.';
    }
    return 'Lỗi liên kết dữ liệu: Ràng buộc khóa ngoại không hợp lệ.';
  }
  
  // 1452: Foreign key constraint fails on insert/update
  if (errStr.includes('1452')) {
    return 'Lỗi: Dữ liệu liên kết không hợp lệ hoặc không tồn tại.';
  }

  // 1146: Table doesn't exist
  if (errStr.includes('1146')) {
    return 'Lỗi hệ thống: Bảng cơ sở dữ liệu không tồn tại. Vui lòng liên hệ kỹ thuật.';
  }

  // 1054: Unknown column
  if (errStr.includes('1054')) {
    return 'Lỗi hệ thống: Cột cơ sở dữ liệu không tồn tại. Vui lòng liên hệ kỹ thuật.';
  }
  
  return `Lỗi: ${errStr}`;
}

const mockAuth = {
  getSession: async () => {
    const saved = localStorage.getItem('ql_nhatro_session');
    if (saved) {
      try {
        const session = JSON.parse(saved);
        return { data: { session }, error: null };
      } catch (e) {}
    }
    return { data: { session: null }, error: null };
  },
  getUser: async () => {
    const saved = localStorage.getItem('ql_nhatro_session');
    if (saved) {
      try {
        const session = JSON.parse(saved);
        return { data: { user: session.user }, error: null };
      } catch (e) {}
    }
    return { data: { user: null }, error: null };
  },
  onAuthStateChange: (callback: (event: string, session: any) => void) => {
    const saved = localStorage.getItem('ql_nhatro_session');
    let session: any = null;
    if (saved) {
      try {
        session = JSON.parse(saved);
      } catch (e) {}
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

    try {
      const py = (window as any).pywebview;
      if (py && py.api) {
        // Query accounts table via pywebview API
        const resObj = await py.api.db_query(
          'accounts',
          'select',
          'id, username, password, role, target_id, display_name',
          [{ col: 'username', op: 'eq', val: input }]
        );
        const rows = resObj && resObj.data ? resObj.data : [];
        if (rows.length > 0) {
          const acc = rows[0];
          if (password === acc.password) {
            const session = {
              access_token: `mocked-${acc.role}-token`,
              user: {
                id: acc.target_id || acc.id,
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
      console.error('Error in accounts auth:', err);
      return { data: null, error: { message: 'Lỗi hệ thống khi xác thực tài khoản.' } };
    }
  },
  signUp: async (credentials: any) => {
    const session = {
      access_token: 'mocked-admin-token',
      user: {
        id: 'mocked-admin-id',
        email: credentials.email,
        user_metadata: { role: 'admin' }
      }
    };
    localStorage.setItem('ql_nhatro_session', JSON.stringify(session));
    return { data: { session }, error: null };
  },
  signOut: async () => {
    localStorage.removeItem('ql_nhatro_session');
    return { error: null };
  }
};

export const supabase: any = {
  from: (tableName: string) => {
    return new QueryBuilder(tableName) as any;
  },
  auth: mockAuth as any
};
