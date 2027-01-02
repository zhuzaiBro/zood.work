'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Button, Result } from 'antd';
import { platformBrowser, PlatformError } from '@/lib/platform/client';
import ListLoading from './loading';
import CourseLoading from './[courseId]/loading';

type Access = 'checking' | 'allowed' | 'denied' | 'unavailable';

export default function VideoManageLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <VideoAccess key={pathname} path={pathname}>{children}</VideoAccess>;
}

function VideoAccess({ path, children }: { path: string; children: ReactNode }) {
  const router = useRouter();
  const [access, setAccess] = useState<Access>('checking');

  useEffect(() => {
    if (access !== 'checking') return;
    let cancelled = false;
    async function checkAccess() {
      try {
        const { profile } = await platformBrowser<{ profile: { is_admin?: boolean } | null }>(
          '/api/platform/me/profile',
        );
        if (cancelled) return;
        if (typeof profile?.is_admin !== 'boolean') return setAccess('unavailable');
        setAccess(profile.is_admin ? 'allowed' : 'denied');
      } catch (error) {
        if (cancelled) return;
        const status = error instanceof PlatformError ? error.status : null;
        if (status === 401) {
          router.replace('/login?redirect=' + encodeURIComponent(path));
          return;
        }
        setAccess(status === 403 ? 'denied' : 'unavailable');
      }
    }
    void checkAccess();
    return () => { cancelled = true; };
  }, [access, path, router]);

  if (access === 'checking') return path === '/admin/videoManage' ? <ListLoading /> : <CourseLoading />;
  if (access === 'allowed') return children;
  const denied = access === 'denied';
  return (
    <Result
      status={denied ? '403' : 'warning'}
      title={denied ? '无权访问' : '暂时无法验证管理员权限'}
      subTitle={denied ? '此页面仅限管理员访问。' : '服务暂时不可用，请稍后重试。'}
      extra={denied ? (
        <Button type="primary" onClick={() => router.push('/')}>返回首页</Button>
      ) : (
        <Button type="primary" onClick={() => setAccess('checking')}>重新验证</Button>
      )}
    />
  );
}
