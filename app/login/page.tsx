import { createClient } from '@/lib/supabase/server'
import { authDestination } from '@/lib/auth/redirect'
import { redirect } from 'next/navigation'
import LoginForm from '@/components/LoginForm'

export const metadata = {
  title: '登录',
  robots: { index: false, follow: false },
  description: '登录 TAVA社区，继续学习与练习。',
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; notice?: string; reset?: string }>
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { redirect: target, notice, reset } = await searchParams
  const next = authDestination(target)
  if (user) redirect(next)

  return <LoginForm next={next} notice={notice} passwordUpdated={reset === 'success'} />
}
