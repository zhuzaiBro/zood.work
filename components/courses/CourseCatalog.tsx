'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { PublishedCourseWithStats } from '@/lib/courses/getPublishedCoursesWithStats';

type CourseCatalogProps = {
  courses: PublishedCourseWithStats[];
};

type CourseFilter = 'all' | 'free' | 'paid' | 'ready';

const filters: Array<{ value: CourseFilter; label: string }> = [
  { value: 'all', label: '全部课程' },
  { value: 'ready', label: '立即可学' },
  { value: 'free', label: '免费课程' },
  { value: 'paid', label: '付费课程' },
];

function formatLearningTime(seconds: number) {
  if (seconds <= 0) return null;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.max(1, Math.round((seconds % 3600) / 60));
  if (hours > 0) return `${hours} 小时 ${minutes} 分`;
  return `${minutes} 分钟`;
}

export default function CourseCatalog({ courses }: CourseCatalogProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CourseFilter>('all');
  const [category, setCategory] = useState('');
  const [tag, setTag] = useState('');
  const normalizedQuery = query.trim().toLowerCase();
  const categories = [...new Set(courses.flatMap(course => course.category ? [course.category] : []))];
  const categoryCourses = category ? courses.filter(course => course.category === category) : courses;
  const tags = [...new Set(categoryCourses.flatMap(course => course.tags))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const filtered = Boolean(normalizedQuery || category || tag || filter !== 'all');

  const visibleCourses = useMemo(() => {
    return courses.filter((course) => {
      const matchesQuery =
        !normalizedQuery ||
        [course.title, course.description, course.category, ...course.tags].join(' ').toLowerCase().includes(normalizedQuery);
      const matchesFilter =
        filter === 'all' ||
        (filter === 'free' && course.is_free) ||
        (filter === 'paid' && !course.is_free) ||
        (filter === 'ready' && course.lessonCount > 0);
      return matchesQuery && matchesFilter && (!category || course.category === category) && (!tag || course.tags.includes(tag));
    });
  }, [courses, filter, normalizedQuery, category, tag]);

  const readyCount = courses.filter((course) => course.lessonCount > 0).length;
  const lessonCount = courses.reduce((sum, course) => sum + course.lessonCount, 0);

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#f8fbff_0%,#f1f6fb_34%,#f7f9fc_100%)] pb-16">
      <section className="border-b border-slate-200/70 bg-white/65">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <h1 className="sr-only">学习与实战</h1>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-md">
              <svg aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35m2.35-5.15a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0z" />
              </svg>
              <input
                type="search"
                aria-label="搜索课程、分类或标签"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索课程、分类或标签"
                className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </div>
            <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1 lg:flex" role="group" aria-label="课程状态与价格">
              {filters.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setFilter(item.value)}
                  aria-pressed={filter === item.value}
                  className={`h-9 whitespace-nowrap rounded-md px-1.5 text-xs font-semibold transition sm:px-4 sm:text-sm ${
                    filter === item.value
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-slate-200/70 pt-3">
            <div role="group" aria-label="课程分类" className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="mr-1 text-sm font-semibold text-slate-600">课程分类</span>
              {['', ...categories].map(name => (
                <button key={name} type="button" aria-pressed={category === name}
                  onClick={() => {
                    setCategory(name);
                    if (tag && name && !courses.some(course => course.category === name && course.tags.includes(tag))) setTag('');
                  }}
                  className={`min-h-9 rounded-md px-3 text-sm font-medium focus-visible:outline-blue-600 ${category === name ? 'bg-sky-100 text-sky-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
                  {name || '全部分类'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
              <label htmlFor="course-skill-tag">技能标签</label>
              <select id="course-skill-tag" value={tag} onChange={event => setTag(event.target.value)}
                className="h-9 max-w-52 rounded-md border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 focus-visible:outline-blue-600">
                <option value="">全部标签</option>
                {tags.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-center justify-between">
          <p role="status" className="text-sm font-medium text-slate-500">
            {filtered ? `找到 ${visibleCourses.length} 门课程` : `${courses.length} 门课程 · ${readyCount} 门可立即学习 · ${lessonCount} 节课时`}
          </p>
          {(filtered || query) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setFilter('all');
                setCategory('');
                setTag('');
              }}
              className="text-sm font-semibold text-sky-700 hover:text-sky-900"
            >
              清除筛选
            </button>
          )}
        </div>

        {visibleCourses.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visibleCourses.map((course) => {
              const learningTime = formatLearningTime(course.totalDuration);
              const available = course.lessonCount > 0;
              return (
                <article key={course.id} className="group relative flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.05)] transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-[0_16px_34px_rgba(15,23,42,0.09)] focus-within:ring-2 focus-within:ring-sky-500">
                    <div className="relative aspect-[16/9] overflow-hidden bg-slate-100">
                      {course.cover_image_url ? (
                        <Image src={course.cover_image_url} alt={course.title} fill unoptimized sizes="(min-width: 1280px) 33vw, (min-width: 768px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-[1.03]" />
                      ) : (
                        <div className="flex h-full items-center justify-center bg-[linear-gradient(135deg,#e0f2fe,#dbeafe_52%,#ecfeff)] text-sky-700">
                          <svg className="h-12 w-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                          </svg>
                        </div>
                      )}
                      <span className={`absolute left-3 top-3 rounded-md px-2.5 py-1 text-xs font-bold shadow-sm ${course.is_free ? 'bg-emerald-500 text-white' : 'bg-white text-slate-950'}`}>
                        {course.is_free ? '免费学习' : `¥${course.price}`}
                      </span>
                      {!available && (
                        <span className="absolute right-3 top-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">即将开课</span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      {course.category && <p className="mb-1 text-xs font-semibold text-sky-700">{course.category}</p>}
                      <h2 className="text-xl font-black leading-7 text-slate-950 transition group-hover:text-sky-700">
                        <Link href={`/learn?courseId=${course.id}`} className="after:absolute after:inset-0 focus-visible:outline-blue-600">{course.title}</Link>
                      </h2>
                      {course.description && <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">{course.description}</p>}
                      {course.tags.length > 0 && (
                        <div className="mb-1 mt-3 flex flex-wrap gap-1.5" role="group" aria-label="课程技能标签">
                          {course.tags.map(name => (
                            <button key={name} type="button" aria-label={`筛选标签 ${name}`} aria-pressed={tag === name}
                              onClick={() => setTag(tag === name ? '' : name)}
                              className={`relative z-10 rounded-md border px-2 py-1 text-xs font-medium focus-visible:outline-blue-600 ${tag === name ? 'border-sky-300 bg-sky-50 text-sky-800' : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300 hover:text-sky-700'}`}>
                              {name}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="mt-auto flex flex-wrap gap-2 pt-4 text-xs text-slate-500">
                        <span>{course.lessonCount} 节课</span>
                        {learningTime && <span>· 约 {learningTime}</span>}
                      </div>
                      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                        <span className="text-xs text-slate-400">{new Date(course.created_at).toLocaleDateString('zh-CN', { year: 'numeric', month: 'short' })}</span>
                        <span className={`inline-flex items-center gap-1.5 text-sm font-bold ${available ? 'text-sky-700' : 'text-slate-500'}`}>
                          {available ? '开始学习' : '查看课程'}
                          <svg className="h-4 w-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                        </span>
                      </div>
                    </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <p className="text-lg font-bold text-slate-900">没有找到匹配的课程</p>
            <p className="mt-2 text-sm text-slate-500">换个关键词，或者清除当前筛选条件。</p>
          </div>
        )}
      </section>
    </div>
  );
}
