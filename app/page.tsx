import Link from 'next/link'
import { Suspense } from 'react'
import { platformPublic } from '@/lib/platform/client'
import { LoadingFrame, TextLines } from '@/components/ui/LoadingLayout'
import PostCard, { type Post } from '@/components/PostCard'
import CareerDirections from '@/components/CareerDirections'
import CommunityHero from '@/components/CommunityHero'
import {
  alternateName, homeDescription, pageMetadata, siteKeywords, siteName, siteShareTitle, siteUrl,
} from '@/lib/site-positioning'

export const revalidate = 60

export const metadata = pageMetadata({ path: '/', title: siteShareTitle, description: homeDescription })

const website = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: siteName,
  alternateName: [alternateName, 'TAVA Community'],
  url: siteUrl,
  description: homeDescription,
  inLanguage: 'zh-CN',
  keywords: siteKeywords,
  publisher: {
    '@type': 'Organization',
    name: siteName,
    alternateName,
    url: siteUrl,
    logo: `${siteUrl}/brand/tava.png`,
  },
  hasPart: [
    ['学习与实战', '/courses'],
    ['面试题库', '/interview'],
    ['岗位广场', '/jobs'],
    ['简历优化', '/resume-agent'],
  ].map(([name, path]) => ({ '@type': 'WebPage', name, url: siteUrl + path })),
}

export default function Home() {
  return (
    <div className="-mt-20 bg-white text-zinc-950">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website) }} />
      <CommunityHero />
      <CareerDirections />
      <section aria-labelledby="notes-title" className="border-t border-zinc-200 bg-zinc-50">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:py-14">
          <h2 id="notes-title" className="mb-6 text-2xl font-bold tracking-tight sm:text-3xl">社区笔记</h2>
          <Suspense fallback={<LoadingFrame label="正在加载社区笔记"><TextLines count={4} /></LoadingFrame>}>
            <HomeFeed />
          </Suspense>
        </div>
      </section>
    </div>
  )
}

type Category = { id: string; slug: string; name: string }

async function HomeFeed() {
  let posts: Post[] = []
  let categories: Category[] = []
  let error: { message: string } | null = null

  try {
    const [postsResult, categoriesResult] = await Promise.all([
      platformPublic<{ posts: Post[]; count: number }>('/api/platform/posts?limit=10'),
      platformPublic<{ categories: Category[] }>('/api/platform/categories'),
    ])
    posts = postsResult.posts ?? []
    categories = [...(categoriesResult.categories ?? [])].sort((a, b) =>
      String(a.name ?? '').localeCompare(String(b.name ?? ''), 'zh'),
    )
  } catch (loadError) {
    console.error('Error fetching posts:', loadError)
    error = { message: loadError instanceof Error ? loadError.message : '加载文章失败' }
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="space-y-5">
        {error ? (
          <p role="alert" className="text-brand-700">加载文章失败</p>
        ) : posts.length ? (
          posts.map(post => <PostCard key={post.id} post={post} />)
        ) : (
          <p className="text-sm text-zinc-500">还没有公开笔记</p>
        )}
      </div>
      <aside className="space-y-5">
        {categories.length > 0 && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-5">
            <h3 className="mb-4 font-bold">知识专题</h3>
            <ul className="flex flex-wrap gap-2">
              {categories.map(category => (
                <li key={category.id}>
                  <Link href={`/categories/${category.slug}`} className="inline-block rounded-md bg-zinc-100 px-3 py-1.5 text-sm text-zinc-700 hover:bg-brand-50 hover:text-brand-700">
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <h3 className="font-bold">求职准备</h3>
          <ul className="mt-2 divide-y divide-zinc-100 text-sm text-zinc-700">
            {[
              ['对照岗位选课程', '/courses'],
              ['按岗位练面试题', '/interview'],
              ['浏览出海岗位', '/jobs'],
              ['用 AI 优化简历', '/resume-agent'],
            ].map(([label, href]) => (
              <li key={href}>
                <Link href={href} className="flex items-center justify-between py-3 hover:text-brand-700">
                  {label}<span aria-hidden>→</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  )
}
