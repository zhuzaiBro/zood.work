import Image from 'next/image'
import Link from 'next/link'
import { siteName } from '@/lib/site-positioning'
import GlobeMotion from './GlobeMotion'
import styles from './CommunityHero.module.css'

export default function CommunityHero() {
  return (
    <section className={styles.hero} aria-labelledby="home-heading">
      <div className={styles.content}>
        <p className={styles.signature} lang="en">TAVA COMMUNITY</p>
        <h1 id="home-heading" className={styles.title}>
          AI出海<span aria-hidden /><span className="sr-only">与</span>增长运营
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-balance text-[15px] leading-7 text-zinc-300 sm:text-lg">
          在 {siteName}，按岗位选课、练面试，<br className="sm:hidden" />找到适合你的出海方向。
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3 sm:mt-8 sm:gap-4">
          <Link href="#career-directions" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand-600 px-3 text-sm font-semibold text-white transition hover:bg-brand-700 sm:px-7 sm:text-base">
            探索职业方向 <span aria-hidden className="text-lg">↓</span>
          </Link>
          <Link href="/jobs" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/35 bg-black/30 px-3 text-sm font-semibold text-white transition hover:border-white/70 hover:bg-white/10 sm:px-7 sm:text-base">
            查看出海岗位 <span aria-hidden className="text-lg">→</span>
          </Link>
        </div>
      </div>
      <GlobeMotion />
      <div className={styles.artwork} aria-hidden>
        <Image src="/brand/tava-community.png" alt="" fill preload sizes="(max-width: 840px) 840px, 100vw" />
        {/* 3D 场景就绪后只保留海报上沿和前景飘带。 */}
        <svg width="0" height="0" className="absolute">
          <defs>
            <clipPath id="tava-ribbons" clipPathUnits="objectBoundingBox">
              <path d="M0 0H1V.24H0Z M0 .623 C.1667 .674 .3333 .893 .5 .938 C.6667 .986 .8333 .854 1 .714 V1 H0Z" />
            </clipPath>
          </defs>
        </svg>
      </div>
    </section>
  )
}
