import CoursePlayer from '@/components/CoursePlayer'
import { getPublishedCoursesWithStats } from '@/lib/courses/getPublishedCoursesWithStats'
import { pageMetadata } from '@/lib/site-positioning'
import { VIDEO_API_BASE_URL } from '@/lib/videoApi'

type PageProps = { searchParams: Promise<{ courseId?: string | string[]; lessonId?: string; tab?: string }> }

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
  const courseId = await readCourseId(props)
  const { lessonId, tab } = await props.searchParams
  return (
    <>
      <link rel="preconnect" href={VIDEO_API_BASE_URL} crossOrigin="anonymous" />
      <link rel="preconnect" href="https://workspace.zood.work" crossOrigin="anonymous" />
      <CoursePlayer key={`${courseId}:${lessonId}:${tab}`} courseId={courseId} requestedLessonId={lessonId} openNotes={tab === 'notes'} />
    </>
  )
}
