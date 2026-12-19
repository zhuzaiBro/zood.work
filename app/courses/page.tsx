import { pageMetadata } from '@/lib/site-positioning';
import CourseCatalog from '@/components/courses/CourseCatalog';
import { getPublishedCoursesWithStats, type PublishedCourseWithStats } from '@/lib/courses/getPublishedCoursesWithStats';

export const metadata = pageMetadata({
  path: '/courses',
  title: '学习与实战课程',
  description: '从 Python、Rust 入门到大模型应用开发，按方向和技能标签选课，为 AI出海产品开发和增长运营补齐技术基础。',
});

export const revalidate = 60;

export default async function CoursesPage() {
  let courses: PublishedCourseWithStats[] = [];

  try {
    courses = await getPublishedCoursesWithStats();
  } catch (error) {
    console.error('获取课程统计失败:', error);
  }

  return <CourseCatalog courses={courses} />;
}
