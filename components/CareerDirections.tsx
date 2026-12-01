import Image from 'next/image';
import Link from 'next/link';
import { workSamples } from '@/lib/work-samples';

export default function CareerDirections() {
  return (
    <section id="career-directions" aria-labelledby="directions-title"
      className="scroll-mt-[var(--site-header-height)] border-b border-slate-200 bg-[#f5f8fc] text-slate-900">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:py-14">
        <h2 id="directions-title" className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">出海岗位作品集</h2>
        <p className="mt-2.5 text-sm leading-7 text-slate-600 sm:text-base">一只折叠咖啡滤杯，从上架、进店试售，到回答海外买家的问题。三份作品均为原创教学示例。</p>
        <div className="mt-6 grid gap-5 md:grid-cols-3 lg:mt-8 lg:gap-6">
          {workSamples.map(sample => (
            <article key={sample.slug} className="group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-shadow hover:shadow-md focus-within:ring-2 focus-within:ring-blue-600">
              <div className="aspect-[3/2] overflow-hidden bg-slate-100">
                <Image src={sample.image} alt={sample.alt} width={1080} height={720}
                  sizes="(min-width: 1280px) 390px, (min-width: 768px) 32vw, 100vw"
                  className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.025]" />
              </div>
              <div className="flex flex-1 flex-col px-5 pb-4 pt-5 lg:px-6 lg:pt-6">
                <p className="text-xs font-semibold text-slate-600">{sample.role}</p>
                <h3 className="mt-1.5 text-xl font-bold leading-snug tracking-tight text-slate-950 lg:text-[23px]">{sample.title}</h3>
                <p className="mb-5 mt-2 text-sm leading-6 text-slate-600">{sample.excerpt}</p>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-slate-100 pt-2.5">
                  <Link href={'/examples/' + sample.slug} aria-label={sample.action + '，' + sample.title}
                    className="inline-flex min-h-11 items-center gap-2 rounded text-sm font-semibold text-blue-700 after:absolute after:inset-0 hover:underline focus-visible:outline-2 focus-visible:outline-blue-700">
                    {sample.action}<span aria-hidden="true">→</span>
                  </Link>
                  <Link href={sample.practiceHref}
                    className="relative z-10 inline-flex min-h-11 items-center rounded text-sm text-slate-600 underline-offset-4 hover:text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-blue-700">
                    {sample.practice}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
