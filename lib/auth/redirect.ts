// Keep both the server redirect and the browser router on this site.
export function authDestination(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(value)) return '/'
  const base = 'https://local.invalid'
  try {
    const url = new URL(value, base)
    if (url.origin !== base || value.startsWith('//') || url.pathname.startsWith('//')) return '/'
    return url.pathname + url.search + url.hash
  } catch {
    return '/'
  }
}

export function emailCallbackUrl(origin: string, next: string) {
  const url = new URL('/auth/callback', origin)
  url.searchParams.set('next', authDestination(next))
  url.searchParams.set('flow', 'signup')
  return url.href
}

export function callbackCredentials(query: URLSearchParams, cookies: { name: string; value: string }[]) {
  if (query.has('error') || query.has('error_code')) return null
  const type = query.get('type')
  const tokenHash = query.get('token_hash')
  if (tokenHash && (type === 'signup' || type === 'magiclink' || type === 'email' || type === 'recovery')) {
    return { type, token_hash: tokenHash } as const
  }

  // Supabase SSR stores this short-lived cookie in the browser that started PKCE.
  // Its presence only determines whether to attempt the exchange. Supabase validates it.
  const code = query.get('code')
  if (!code || !cookies.some(({ name, value }) => name.endsWith('-code-verifier') && value)) return null
  return code
}

export function loginAfterCallback(query: URLSearchParams) {
  const next = authDestination(query.get('next'))
  const notice = query.get('flow') === 'github' ? 'github'
    : query.get('error_code') === 'otp_expired' ? 'expired'
    : 'continue'
  const params = new URLSearchParams({ notice })
  if (next !== '/') params.set('redirect', next)
  // Resent links can include a session in the fragment. Do not inherit it on /login.
  return '/login?' + params + '#_'
}
