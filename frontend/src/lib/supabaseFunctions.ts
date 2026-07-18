function getProjectRef(): string {
  const url = localStorage.getItem('app_supabase_url') || ''
  const match = url.match(/https:\/\/([^.]+)\.supabase\.co/)
  return match ? match[1] : ''
}

function getAccessToken(): string | null {
  try {
    const saved = localStorage.getItem('ql_nhatro_session')
    if (saved) {
      const session = JSON.parse(saved)
      return session.access_token || null
    }
  } catch {}
  return null
}

export async function callAdminFunction(functionName: string, body: Record<string, any>): Promise<any> {
  const ref = getProjectRef()
  if (!ref) {
    throw new Error('Không tìm thấy Supabase project reference!')
  }

  const token = getAccessToken()
  if (!token) {
    throw new Error('Bạn cần đăng nhập để thực hiện thao tác này!')
  }

  const url = `https://${ref}.supabase.co/functions/v1/${functionName}`

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })

  const json = await res.json()

  if (!res.ok) {
    throw new Error(json.error || `Lỗi máy chủ (${res.status})`)
  }

  return json
}
