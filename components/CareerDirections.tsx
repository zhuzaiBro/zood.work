import Image from 'next/image';
import Link from 'next/link';
import { careerDirections } from '@/lib/career-directions';

export default function CareerDirections() {
  return (
    <section id="career-directions" aria-labelledby="directions-title" className="scroll-mt-[var(--site-header-height)] bg-[#f5f8fc] text-slate-900">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
        <h2 id="directions-title" className="text-2xl font-bold tracking-tight sm:text-3xl">选一个出海方向</h2>
        <ul className="mt-5 grid gap-3 md:grid-cols-3 lg:gap-4">
          {careerDirections.map(direction => (
            <li key={direction.slug}>
              <Link href={'/directions/' + direction.slug} prefetch={false}
                className="group flex h-full items-center gap-4 overflow-hidden rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-blue-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:flex-col md:items-stretch md:gap-0 md:p-0 xl:flex-row xl:items-center xl:gap-4 xl:p-3">
                <Image src={direction.scene} alt={direction.sceneAlt} width={720} height={480}
                  sizes="(min-width: 1280px) 112px, (min-width: 768px) 31vw, 92px"
                  className="h-[88px] w-[92px] shrink-0 rounded-lg object-cover md:aspect-[2.2/1] md:h-auto md:w-full md:rounded-none xl:aspect-auto xl:h-28 xl:w-28 xl:rounded-lg" />
                <div className="min-w-0 flex-1 md:p-4 xl:p-0">
                  <h3 className="flex items-center justify-between gap-1 text-lg font-bold text-slate-950">
                    {direction.role}
                    <span aria-hidden="true" className="pr-1 font-medium text-blue-700 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5">→</span>
                  </h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600">{direction.intro}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
