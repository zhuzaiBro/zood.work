'use client'

import { useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { emailCallbackUrl } from '@/lib/auth/redirect'
import { useUserStore } from '@/store/userStore'

function authMessage(error: { code?: string; status?: number }) {
  if (error.status === 429) return '操作过于频繁，请稍后再试。'
  switch (error.code) {
    case 'invalid_credentials': return '邮箱或密码不正确，请检查后再试。'
    case 'email_not_confirmed': return '邮箱还未验证，请点击最新验证邮件中的链接。'
    case 'weak_password': return '密码强度不足，请使用更长的密码，搭配字母和数字。'
    case 'email_address_invalid': return '邮箱地址无效，请检查后再试。'
    case 'user_already_exists':
    case 'email_exists': return '请尝试直接登录，或通过「忘记密码」找回账号。'
    default: return '暂时无法完成操作，请稍后重试。'
  }
}

type Props = { next: string; notice?: string; passwordUpdated: boolean }

export default function LoginForm({ next, notice, passwordUpdated }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSignUp, setIsSignUp] = useState(false)
  const [busy, setBusy] = useState<'submit' | 'resend' | 'github' | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState(
    passwordUpdated ? '密码已更新，请用新密码登录。'
      : notice === 'expired' ? '验证链接已使用或已过期。如果已经验证过，请直接登录。'
      : notice === 'continue' ? '未能自动登录。请用注册时的邮箱和密码登录，无需重新注册。'
      : notice === 'github' ? 'GitHub 登录未完成，请重试。' : '',
  )
  const [canResend, setCanResend] = useState(notice === 'continue' || notice === 'expired')
  const emailField = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const initialize = useUserStore(state => state.initialize)
  const isLoading = busy !== null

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
      setError('GitHub 登录未完成，请重试。')
      setBusy(null)
    }
  }

  async function resend() {
    if (isLoading || !emailField.current?.reportValidity()) return
    setBusy('resend')
    setError('')
    setMessage('')
    try {
      const { error } = await createClient().auth.resend({
        type: 'signup', email: email.trim(),
        options: { emailRedirectTo: emailCallbackUrl(window.location.origin, next) },
      })
      if (error) setError(authMessage(error))
      else setMessage('如果该邮箱仍需验证，你会收到一封新邮件。请使用最新链接，再回来登录。')
    } catch {
      setError('邮件发送失败，请检查网络后重试。')
    } finally {
      setBusy(null)
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (isLoading) return
    setError('')
    setMessage('')
    setBusy('submit')
    try {
      const { auth } = createClient()
      const credentials = { email: email.trim(), password }
      const { data, error } = isSignUp
        ? await auth.signUp({
            ...credentials,
            options: { emailRedirectTo: emailCallbackUrl(window.location.origin, next) },
          })
        : await auth.signInWithPassword(credentials)

      if (error) {
        if (error.code === 'email_not_confirmed') setCanResend(true)
        setError(authMessage(error))
      } else if (data.session) {
        await initialize()
        router.replace(next)
        router.refresh()
      } else if (isSignUp) {
        setPassword('')
        setIsSignUp(false)
        setCanResend(true)
        setMessage('请查收验证邮件，点击邮件中的链接。如果在其他浏览器打开，验证后可回到这里登录。')
      }
    } catch {
      setError('连接失败，请检查网络后重试。')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-center text-2xl font-bold">{isSignUp ? '邮箱注册' : '登录'}</h1>
      {message && (
        <p role="status" className="rounded-lg bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700 dark:bg-gray-900 dark:text-gray-200">
          {message}
        </p>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="mb-2 block text-sm font-medium">邮箱</label>
          <input
            ref={emailField}
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="h-11 w-full rounded-lg border border-gray-300 px-3 text-base outline-brand-500 dark:border-gray-600 dark:bg-gray-700"
            required
            disabled={isLoading}
          />
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <label htmlFor="password" className="text-sm font-medium">密码</label>
            {!isSignUp && <Link href="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">忘记密码？</Link>}
          </div>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="h-11 w-full rounded-lg border border-gray-300 px-3 text-base outline-brand-500 dark:border-gray-600 dark:bg-gray-700"
            required
            disabled={isLoading}
            minLength={6}
          />
        </div>

        {error && <p role="alert" className="text-sm leading-6 text-red-700 dark:text-red-300">{error}</p>}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full rounded-lg bg-brand-600 py-3 font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {busy === 'submit' ? '处理中…' : isSignUp ? '注册' : '登录'}
        </button>

        {canResend && !isSignUp && (
          <button type="button" onClick={resend} disabled={isLoading} className="w-full rounded-lg border border-slate-200 py-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-700">
            {busy === 'resend' ? '发送中…' : '重新发送验证邮件'}
          </button>
        )}

        <div className="text-center">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              setIsSignUp(!isSignUp)
              setError('')
              setMessage('')
              setPassword('')
            }}
            className="text-sm text-brand-600 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300"
          >
            {isSignUp ? '已有账户？点击登录' : '没有账户？点击注册'}
          </button>
        </div>
      </form>
      {/* 分隔线 */}
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-300 dark:border-gray-600"></div>
        </div>
        <div className="relative flex justify-center text-sm">
          <span className="px-2 bg-white dark:bg-gray-800 text-gray-500">或使用其他方式登录</span>
        </div>
      </div>

      <div className="space-y-4">
        {/* GitHub 登录 */}
        <button
          type="button"
          onClick={handleGithubLogin}
          disabled={isLoading}
          className="flex items-center justify-center w-full px-4 py-3 bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors"
        >
          <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" />
          </svg>
          使用 GitHub 登录
        </button>
      </div>
    </div>
  )
}
