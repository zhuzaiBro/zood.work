import { pageMetadata } from '@/lib/site-positioning';
import { platformPublic } from '@/lib/platform/client'
import Link from 'next/link'

export const metadata = pageMetadata({
  path: '/categories',
  title: '社区笔记分类',
  description: '按专题浏览 TAVA社区的技术和业务笔记，学习 AI 应用开发、出海实践和增长运营。',
});

export const revalidate = 60

export default async function CategoriesPage() {
  let categories: any[] | null = null

  try {
    const result = await platformPublic<{ categories: any[] }>('/api/platform/categories')
    categories = [...(result.categories ?? [])].sort((a, b) =>
      String(a.name ?? '').localeCompare(String(b.name ?? ''), 'zh'),
    )
  } catch (error) {
    console.error('Error fetching categories:', error)
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold mb-8">所有分类</h1>

        {categories && categories.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {categories.map((category) => {
              const postCount = category.post_cate_relations?.length || 0

              return (
                <Link
                  key={category.id}
                  href={`/categories/${category.slug}`}
                  className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow"
                >
                  <h2 className="text-xl font-bold mb-2 text-brand-600 dark:text-brand-400">
                    {category.name}
                  </h2>
                  {category.description && (
                    <p className="text-gray-600 dark:text-gray-400 mb-3 line-clamp-2">
                      {category.description}
                    </p>
                  )}
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {postCount} 篇文章
                  </p>
                </Link>
              )
            })}
          </div>
        ) : (
          <div className="text-center py-12">
            <p className="text-gray-500">暂无分类</p>
          </div>
        )}
      </div>
    </div>
  )
}
