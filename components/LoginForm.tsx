'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { emailCallbackUrl } from '@/lib/auth/redirect'
import { signInOrRegister } from '@/lib/auth/password'
import { useUserStore } from '@/store/userStore'

type Step = 'login' | 'verify' | 'recovery' | 'reset-sent'
type Props = { next: string; notice?: string; passwordUpdated?: boolean; recovery?: boolean }

const notices: Record<string, string> = {
  expired: '链接已失效。如果邮箱已验证，请直接使用密码登录。',
  continue: '请使用邮箱和密码登录。如果还没有设置密码，请点击「忘记密码」。',
  github: 'GitHub 登录未完成，请重试。',
}

function authMessage(error: { code?: string; status?: number }) {
  if (error.status === 429) return '操作过于频繁，请稍后再试。'
  switch (error.code) {
    case 'invalid_credentials': return '邮箱或密码有误，请重试或点击「忘记密码」。'
    case 'weak_password': return '密码强度不足，请使用更长的密码，搭配字母和数字。'
    case 'email_address_invalid': return '邮箱地址无效，请检查后再试。'
    default: return '暂时无法完成操作，请稍后重试。'
  }
}

export default function LoginForm({ next, notice, passwordUpdated, recovery }: Props) {
  const router = useRouter()
  const initialize = useUserStore(state => state.initialize)
  const [step, setStep] = useState<Step>(recovery ? 'recovery' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState<'submit' | 'github' | null>(null)
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [message, setMessage] = useState(
    passwordUpdated ? '密码已更新，请用新密码登录。'
      : notice && Object.hasOwn(notices, notice) ? notices[notice] : '',
  )
  const verifying = step === 'verify'
  const sent = verifying || step === 'reset-sent'
  const disabled = !ready || busy !== null
  const link = 'text-sm font-medium text-brand-700 hover:underline disabled:opacity-50'
  const input = 'h-12 w-full rounded-lg border border-zinc-300 px-3 text-base outline-brand-600 placeholder:text-zinc-400'

  // Never allow a native form submission before React takes over the page.
  useEffect(() => { setReady(true) }, [])

  useEffect(() => {
    if (seconds <= 0) return
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000)
    return () => clearTimeout(timer)
  }, [seconds])

  function changeStep(value: Step) {
    setStep(value)
    setError('')
    setMessage('')
    setPassword('')
    setSeconds(0)
  }

  async function handleGithubLogin() {
    setBusy('github')
    setError('')
    try {
      const callback = new URL('/auth/callback', window.location.origin)
      callback.searchParams.set('next', next)
      callback.searchParams.set('flow', 'github')
      const { error } = await createClient().auth.signInWithOAuth({
        provider: 'github', options: { redirectTo: callback.href },
      })
      if (error) throw error
    } catch {
      setError(notices.github)
      setBusy(null)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled || (sent && seconds > 0)) return
    setError('')
    setMessage('')
    setBusy('submit')
    try {
      const { auth } = createClient()
      const address = email.trim()
      const origin = window.location.origin
      const emailRedirectTo = emailCallbackUrl(origin, next)
      if (step === 'login') {
        const result = await signInOrRegister(auth, { email: address, password }, emailRedirectTo)
        if (typeof result !== 'string') return setError(authMessage(result))
        if (result === 'failed') return setError('登录未完成，请重试。')
        if (result === 'signed-in') {
          await initialize()
          router.replace(next)
          router.refresh()
          return
        }
        changeStep('verify')
        if (result === 'verification-sent') setSeconds(60)
        return
      }

      const { error } = verifying
        ? await auth.resend({ type: 'signup', email: address, options: { emailRedirectTo } })
        : await auth.resetPasswordForEmail(address, { redirectTo: origin + '/auth/callback?next=/reset-password' })
      if (error) return setError(authMessage(error))
      setStep(verifying ? 'verify' : 'reset-sent')
      setSeconds(60)
    } catch {
      setError('连接失败，请检查网络后重试。')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 py-8 sm:py-14">
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-950 shadow-sm sm:p-8">
        <h1 className="text-2xl font-bold">
          {verifying ? '验证邮箱' : sent ? '请查收邮件' : step === 'recovery' ? '找回密码' : '登录 TAVA 社区'}
        </h1>
        <div role="status" className="mt-2 space-y-2 text-sm leading-6 text-zinc-600">
          {step === 'login' && <p>新邮箱自动注册，仅首次需要验证。</p>}
          {step === 'recovery' && <p>输入账号邮箱，获取密码重置链接。</p>}
          {verifying && (
            <p>请查收 <strong className="break-all text-zinc-950">{email.trim()}</strong> 的验证邮件。只需验证一次，之后可直接用密码登录。</p>
          )}
          {step === 'reset-sent' && (
            <p>如果该邮箱已注册，密码重置邮件会发至 <strong className="break-all text-zinc-950">{email.trim()}</strong>。请在当前浏览器打开邮件中的链接。</p>
          )}
        </div>
        {message && <p role="status" className="mt-4 rounded-lg bg-zinc-50 p-3 text-sm leading-6 text-zinc-700">{message}</p>}

        <form method="post" onSubmit={handleSubmit} className="mt-6 space-y-4">
          {!sent && (
            <label className="block" htmlFor="email">
              <span className="mb-2 block text-sm font-medium">邮箱</span>
              <input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none"
                placeholder="name@example.com" required disabled={disabled} className={input}
                value={email} onChange={e => setEmail(e.target.value)} />
            </label>
          )}
          {step === 'login' && (
            <div className="relative">
              <label htmlFor="password" className="mb-2 block text-sm font-medium">密码</label>
              <input id="password" name="password" type="password" autoComplete="current-password"
                placeholder="请输入密码，至少 6 位" required minLength={6} disabled={disabled} className={input}
                value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" className={`absolute right-0 top-0 ${link}`} disabled={disabled} onClick={() => changeStep('recovery')}>忘记密码？</button>
            </div>
          )}
          {error && <p role="alert" className="text-sm leading-6 text-red-700">{error}</p>}
          <button type="submit" disabled={disabled || (sent && seconds > 0)}
            className="h-12 w-full rounded-lg bg-brand-600 font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
            {busy === 'submit' ? '处理中…' : sent ? (seconds ? `重新发送（${seconds} 秒）` : '重新发送')
              : step === 'recovery' ? '发送重置邮件' : '登录'}
          </button>
        </form>

        {step !== 'login' && (
          <div className="mt-4 flex items-center justify-between gap-3">
            {sent && <button type="button" className={link} disabled={disabled} onClick={() => {
              changeStep(verifying ? 'login' : 'recovery')
              setEmail('')
            }}>更换邮箱</button>}
            {recovery ? <Link className={link} href="/login">返回登录</Link>
              : <button type="button" className={link} disabled={disabled} onClick={() => changeStep('login')}>返回登录</button>}
          </div>
        )}

        {step === 'login' && (
          <div className="mt-6 border-t border-zinc-200 pt-5">
            <button type="button" onClick={handleGithubLogin} disabled={disabled}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 text-sm font-medium hover:bg-zinc-50 disabled:opacity-50">
              <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" />
              </svg>
              {busy === 'github' ? '正在前往 GitHub…' : '使用 GitHub 登录'}
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
