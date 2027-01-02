import LoginForm from '@/components/LoginForm'

export const metadata = { title: '找回密码', robots: { index: false, follow: false } }

export default function ForgotPasswordPage() {
  return <LoginForm next="/" recovery />
}
