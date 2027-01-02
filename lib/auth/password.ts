import type { SupabaseClient } from '@supabase/supabase-js'

type PasswordAuth = Pick<SupabaseClient['auth'], 'signInWithPassword' | 'signUp'>

export async function signInOrRegister(
  auth: PasswordAuth,
  credentials: { email: string; password: string },
  emailRedirectTo: string,
) {
  const login = await auth.signInWithPassword(credentials)
  if (!login.error) return login.data.session ? 'signed-in' : 'failed'
  if (login.error.code === 'email_not_confirmed') return 'unconfirmed'

  // Supabase uses invalid_credentials for both unknown emails and wrong passwords.
  // Only the provider can create a new account. Never change an existing password here.
  if (login.error.code !== 'invalid_credentials' || login.error.status !== 400) {
    return login.error
  }
  const { data, error } = await auth.signUp({
    ...credentials,
    options: { emailRedirectTo },
  })
  if (error) {
    if (error.code === 'user_already_exists' || error.code === 'email_exists') return login.error
    return error
  }
  if (data.session) return 'signed-in'
  // A duplicate signup can return a placeholder user instead of an error.
  if (!data.user?.identities?.length) return login.error
  return 'verification-sent'
}
