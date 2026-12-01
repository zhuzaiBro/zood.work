import type { Metadata } from 'next';
import CourseCatalog from '@/components/courses/CourseCatalog';
import { getPublishedCoursesWithStats, type PublishedCourseWithStats } from '@/lib/courses/getPublishedCoursesWithStats';

export const metadata: Metadata = {
  title: 'Web3学习课程 - Agent学习路线与 CEX 项目实战',
  description: '油条TV 课程覆盖 web3学习、agent学习路线、AI 应用开发、CEX项目和交易所业务实战，适合想系统转型的开发者。',
  keywords: ['web3学习', 'agent学习路线', 'cex项目', '交易所攻略', '油条TV', 'AI应用开发', 'Web3课程'],
  alternates: { canonical: '/courses' },
};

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
