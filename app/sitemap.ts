import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site-positioning'
import { interviewJobs } from '@/lib/interview-jobs'
import { careerDirections } from '@/lib/career-directions'
import { platformPublic } from '@/lib/platform/client'

export const revalidate = 86400

type SitemapEntry = MetadataRoute.Sitemap[number]

type PostSitemapRow = { slug: string; updated_at: string | null }
type CategorySitemapRow = { slug: string; created_at: string | null }
type CourseSitemapRow = { id: string; updated_at: string }
type CollectionSitemapRow = { id: string; updated_at: string }
type QuestionSitemapRow = { id: string; updated_at: string }
type TagSitemapRow = { slug: string; created_at: string }
type JobSitemapRow = { id: string; updated_at: string | null; last_synced_at: string | null }

function toLastModified(value: string | null | undefined) {
  return value ? new Date(value) : new Date()
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: SitemapEntry[] = [
    ...interviewJobs.filter(job => job.slug !== 'programmer').map(job => ({ url: `${siteUrl}/interview?role=${job.slug}` })),
    ...careerDirections.map(({ slug }) => ({ url: `${siteUrl}/directions/${slug}` })),
    {
      url: `${siteUrl}/`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${siteUrl}/interview`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/courses`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/jobs`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/jobs/agent`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.82,
    },
    {
      url: `${siteUrl}/resume-agent`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.82,
    },
    {
      url: `${siteUrl}/categories`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/mock-interview`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
  ]

  try {
    const data = await platformPublic<{
      posts: PostSitemapRow[]
      categories: CategorySitemapRow[]
      courses: CourseSitemapRow[]
      collections: Array<{ id: string; created_at: string | null }>
      questions: QuestionSitemapRow[]
      tags: TagSitemapRow[]
      jobs: JobSitemapRow[]
    }>('/api/platform/sitemap')
    const posts = data.posts ?? []
    const categories = data.categories ?? []
    const courses = data.courses ?? []
    const collections = (data.collections ?? []).map((collection) => ({
      id: collection.id,
      updated_at: collection.created_at ?? '',
    }))
    const questions = data.questions ?? []
    const tags = data.tags ?? []
    const jobs = data.jobs ?? []

    const postPages: SitemapEntry[] = posts.map((post) => ({
      url: `${siteUrl}/posts/${encodeURIComponent(post.slug)}`,
      lastModified: toLastModified(post.updated_at),
      changeFrequency: 'weekly',
      priority: 0.9,
    }))

    const categoryPages: SitemapEntry[] = categories.map((category) => ({
      url: `${siteUrl}/categories/${encodeURIComponent(category.slug)}`,
      lastModified: toLastModified(category.created_at),
      changeFrequency: 'weekly',
      priority: 0.75,
    }))

    const coursePages: SitemapEntry[] = courses.map((course) => ({
      url: `${siteUrl}/learn?courseId=${course.id}`,
      lastModified: toLastModified(course.updated_at),
      changeFrequency: 'weekly',
      priority: 0.85,
    }))

    const collectionPages: SitemapEntry[] = collections.map((collection) => ({
      url: `${siteUrl}/interview/${collection.id}`,
      lastModified: toLastModified(collection.updated_at),
      changeFrequency: 'weekly',
      priority: 0.85,
    }))

    const questionPages: SitemapEntry[] = questions.map((question) => ({
      url: `${siteUrl}/question/${question.id}`,
      lastModified: toLastModified(question.updated_at),
      changeFrequency: 'weekly',
      priority: 0.8,
    }))

    const tagPages: SitemapEntry[] = tags.map((tag) => ({
      url: `${siteUrl}/interview?tag=${encodeURIComponent(tag.slug)}`,
      lastModified: toLastModified(tag.created_at),
      changeFrequency: 'weekly',
      priority: 0.75,
    }))

    const jobPages: SitemapEntry[] = jobs.map((job) => ({
      url: `${siteUrl}/jobs/${job.id}`,
      lastModified: toLastModified(job.updated_at ?? job.last_synced_at),
      changeFrequency: 'weekly',
      priority: 0.75,
    }))

    return [
      ...staticPages,
      ...postPages,
      ...coursePages,
      ...jobPages,
      ...collectionPages,
      ...questionPages,
      ...tagPages,
      ...categoryPages,
    ]
  } catch (error) {
    console.error('Error generating sitemap:', error)
    return staticPages
  }
}
