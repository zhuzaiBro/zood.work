import CoursePlayer from '@/components/CoursePlayer'
import { getPublishedCoursesWithStats } from '@/lib/courses/getPublishedCoursesWithStats'
import { pageMetadata } from '@/lib/site-positioning'

type PageProps = { searchParams: Promise<{ courseId?: string | string[] }> }

async function readCourseId({ searchParams }: PageProps) {
  const { courseId } = await searchParams
  return (Array.isArray(courseId) ? courseId[0] : courseId) || undefined
}

export async function generateMetadata(props: PageProps) {
  const id = await readCourseId(props)
  const courses = id ? await getPublishedCoursesWithStats().catch(() => []) : []
  const course = courses.find(item => item.id === id)
  if (!course) return { title: '课程学习', robots: { index: false } }

  return pageMetadata({
    path: `/learn?courseId=${encodeURIComponent(course.id)}`,
    title: course.title,
    description: course.description?.trim().slice(0, 140) || `学习《${course.title}》，查看课程目录和实战内容。`,
  })
}

export default async function LearnPage(props: PageProps) {
  return <CoursePlayer courseId={await readCourseId(props)} />
}
