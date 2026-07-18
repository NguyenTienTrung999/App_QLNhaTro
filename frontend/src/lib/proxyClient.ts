import { getApiBaseUrl } from './supabaseClient'

type Op = 'select' | 'insert' | 'update' | 'delete'

interface ExecResult {
  data: any
  error: any | null
}

function getAuthHeaders(): Record<string, string> {
  const session = JSON.parse(localStorage.getItem('ql_nhatro_session') || '{}')
  const token = session.access_token || ''
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  }
}

class ProxyMutationBuilder {
  private parent: ProxyQueryBuilder
  private op: Op
  private data: any

  constructor(parent: ProxyQueryBuilder, op: Op, data: any) {
    this.parent = parent
    this.op = op
    this.data = data
  }

  eq(col: string, val: any) {
    this.parent.eqFilters[col] = val
    return this
  }

  async then(resolve: (v: any) => void, reject?: (e: any) => void): Promise<any> {
    const result = await this.parent.request(this.op, {
      data: this.data,
      eq: Object.keys(this.parent.eqFilters).length > 0 ? this.parent.eqFilters : undefined,
    })
    if (result.error) return reject ? reject(result.error) : result
    return resolve({ data: result.data, error: null })
  }
}

class ProxyQueryBuilder {
  private table: string
  eqFilters: Record<string, any> = {}
  private orderBy: { column: string; ascending: boolean } | null = null
  private limitBy: number | null = null
  private rangeFrom: number | null = null
  private rangeTo: number | null = null
  private selectCols: string = '*'

  constructor(table: string) {
    this.table = table
  }

  select(columns = '*') {
    this.selectCols = columns
    return this as any
  }

  eq(col: string, val: any) {
    this.eqFilters[col] = val
    return this
  }

  order(column: string, opts?: { ascending?: boolean }) {
    this.orderBy = { column, ascending: opts?.ascending ?? true }
    return this
  }

  limit(n: number) {
    this.limitBy = n
    return this
  }

  range(from: number, to: number) {
    this.rangeFrom = from
    this.rangeTo = to
    return this
  }

  async request(op: Op, body: any): Promise<ExecResult> {
    try {
      const url = `${getApiBaseUrl()}/api/proxy/${op}`
      const res = await fetch(url, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ table: this.table, ...body }),
      })
      const json = await res.json()
      if (json.error) return { data: null, error: new Error(json.message) }
      return { data: json.data, error: null }
    } catch (e: any) {
      return { data: null, error: e }
    }
  }

  async then(resolve: (v: any) => void, reject?: (e: any) => void): Promise<any> {
    const result = await this.request('select', {
      columns: this.selectCols,
      eq: Object.keys(this.eqFilters).length > 0 ? this.eqFilters : undefined,
      order: this.orderBy,
      limit: this.limitBy,
      range: this.rangeFrom != null ? { from: this.rangeFrom, to: this.rangeTo } : undefined,
    })
    if (result.error) return reject ? reject(result.error) : result
    return resolve({ data: result.data, error: null })
  }

  async maybeSingle(): Promise<ExecResult> {
    const result = await this.request('select', {
      columns: this.selectCols,
      eq: Object.keys(this.eqFilters).length > 0 ? this.eqFilters : undefined,
    })
    if (result.error) return result
    const arr = result.data || []
    if (arr.length > 1) return { data: null, error: new Error('Multiple rows returned for maybeSingle') }
    return { data: arr[0] || null, error: null }
  }

  async single(): Promise<ExecResult> {
    const result = await this.request('select', {
      columns: this.selectCols,
      eq: Object.keys(this.eqFilters).length > 0 ? this.eqFilters : undefined,
    })
    if (result.error) return result
    const arr = result.data || []
    if (arr.length !== 1) return { data: null, error: new Error('Single row expected') }
    return { data: arr[0], error: null }
  }

  update(data: any) {
    return new ProxyMutationBuilder(this, 'update', data)
  }

  delete() {
    return new ProxyMutationBuilder(this, 'delete', null)
  }

  async insert(data: any): Promise<ExecResult> {
    return this.request('insert', { data })
  }
}

export function proxyQuery(table: string): ProxyQueryBuilder {
  return new ProxyQueryBuilder(table)
}
