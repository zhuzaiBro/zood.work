import Skeleton from '@/components/ui/Skeleton'
import { LoadingFrame } from '@/components/ui/LoadingLayout'
import styles from './player.module.css'

export default function PlayerLoading() {
  return (
    <LoadingFrame label="正在加载课程播放器" className={styles.page}>
      <div className={styles.toolbar}>
        <Skeleton className="hidden h-4 w-20 sm:block" />
        <Skeleton className="h-5 w-44 max-w-[60%]" />
        <Skeleton className="ml-auto h-7 w-20" />
      </div>
      <div className={styles.layout}>
        <div className={`${styles.stage} rounded-[14px] bg-white ring-1 ring-slate-200`}>
          <Skeleton className="aspect-video rounded-t-[14px]" />
          <div className={styles.caption}>
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-40 max-w-full" />
              <Skeleton className="h-3 w-32 max-w-full" />
            </div>
            <Skeleton className="h-10 w-10 sm:h-9 sm:w-20" />
            <Skeleton className="h-10 w-10 sm:h-9 sm:w-20" />
          </div>
        </div>
        <div className={styles.sidebar}>
          <div className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-100 px-4">
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-4 w-14" />
          </div>
          <div className="flex h-[52px] shrink-0 items-center justify-between px-4">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-3 w-20" />
          </div>
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="flex h-11 shrink-0 items-center justify-between border-t border-slate-100 px-4">
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-3 w-9" />
            </div>
          ))}
        </div>
      </div>
    </LoadingFrame>
  )
}
