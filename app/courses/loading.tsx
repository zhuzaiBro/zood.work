import Skeleton from '@/components/ui/Skeleton'
import { LoadingFrame } from '@/components/ui/LoadingLayout'

export default function CatalogLoading() {
  return (
    <LoadingFrame label="正在加载课程" className="min-h-screen bg-gradient-to-b from-[#f8fbff] to-[#f7f9fc] pb-16">
      <div className="border-b border-slate-200/70 bg-white/65">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Skeleton className="h-11 w-full lg:max-w-md" /><Skeleton className="h-[46px] w-full lg:w-96" />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-slate-200/70 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {['w-14', 'w-20', 'w-24', 'w-20', 'w-16', 'w-16'].map((width, i) => <Skeleton key={i} className={`h-9 ${width}`} />)}
            </div>
            <Skeleton className="h-9 w-36" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Skeleton className="mb-4 h-5 w-64" />
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map(item => (
            <div key={item} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <Skeleton className="aspect-video rounded-none" />
              <div className="p-5">
                <Skeleton className="mb-2 h-3.5 w-16" /><Skeleton className="h-7 w-3/4" />
                <div className="mt-2 flex min-h-12 flex-col justify-around"><Skeleton className="h-4" /><Skeleton className="h-4 w-2/3" /></div>
                <div className="mt-3 flex gap-1.5"><Skeleton className="h-6 w-16" /><Skeleton className="h-6 w-20" /></div>
                <Skeleton className="mt-4 h-4 w-28" />
                <div className="mt-5 border-t border-slate-100 pt-4"><Skeleton className="h-5 w-24" /></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </LoadingFrame>
  )
}
