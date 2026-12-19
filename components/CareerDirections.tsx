import Image from 'next/image'
import Link from 'next/link'
import { careerDirections } from '@/lib/career-directions'

export default function CareerDirections() {
  return (
    <section id="career-directions" aria-labelledby="directions-title" className="scroll-mt-[var(--site-header-height)]">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:py-14">
        <h2 id="directions-title" className="text-2xl font-bold tracking-tight sm:text-3xl">选择你的出海方向</h2>
        <ul className="mt-6 grid gap-5 md:grid-cols-3 lg:gap-6">
          {careerDirections.map(direction => (
            <li key={direction.slug}>
              <Link href={'/directions/' + direction.slug} prefetch={false}
                className="group block h-full overflow-hidden rounded-2xl border border-zinc-200 bg-white transition hover:border-zinc-300 hover:shadow-md focus-visible:outline-offset-4 focus-visible:outline-brand-600">
                <div className="aspect-[2.1] overflow-hidden bg-zinc-100">
                  <Image src={direction.scene} alt={direction.sceneAlt} width={720} height={480}
                    sizes="(min-width: 1280px) 390px, (min-width: 768px) 31vw, 92vw"
                    className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105" />
                </div>
                <div className="p-5">
                  <h3 className="flex items-center justify-between gap-1 text-xl font-bold">
                    {direction.role}
                    <span aria-hidden className="text-brand-600">↗</span>
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-zinc-600">{direction.intro}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
