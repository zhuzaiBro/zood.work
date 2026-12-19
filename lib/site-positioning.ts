import type { Metadata } from 'next'

export const siteUrl = 'https://www.zood.work'
export const siteName = 'TAVA社区'
export const alternateName = 'TAWA社区'
export const siteKeywords = [siteName, alternateName, '增长运营', 'AI出海']
export const siteShareTitle = `${siteName}｜AI出海与增长运营实战`
export const homeDescription =
  `${siteName}（${alternateName}）聚焦 AI出海与增长运营。从跨境电商、海外商务和 AI 应用开发三个方向了解岗位要求，选实战课程、练面试题、优化简历。`

const shareImage = {
  url: '/brand/tava-community.png',
  width: 1672,
  height: 941,
  alt: 'TAVA Community',
}

type PageInfo = {
  path?: string
  title: string
  description: string
  image?: { url: string; width?: number; height?: number; alt?: string }
}

export function pageMetadata({ path, title, description, image = shareImage }: PageInfo): Metadata {
  const fullTitle = title === siteShareTitle ? title : `${title} | ${siteName}`

  return {
    title: { absolute: fullTitle },
    description,
    keywords: siteKeywords,
    alternates: path ? { canonical: path } : undefined,
    openGraph: {
      siteName,
      title: fullTitle,
      description,
      url: path,
      locale: 'zh_CN',
      type: 'website',
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      creator: '@zood_shuizhu',
      images: [image.url],
    },
  }
}
