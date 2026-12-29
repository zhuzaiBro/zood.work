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

  return (
    <div className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm sm:p-8 dark:border-gray-700 dark:bg-gray-800 dark:text-white">
        <LoginForm next={next} notice={notice} passwordUpdated={reset === 'success'} />
      </section>
    </div>
  )
}
