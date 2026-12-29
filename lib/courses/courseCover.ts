import { z } from 'zod'

// Pick only display fields. Never copy credentials from a response into the form.
export const coverStorageStatus = z.object({
  configured: z.boolean(),
  source: z.enum(['server', 'admin', 'none']),
  bucket: z.string(),
  region: z.string(),
}).refine(({ configured, source, bucket, region }) =>
  configured ? source !== 'none' && !!bucket && !!region : source === 'none',
)

export const coverImageTypes = ['image/jpeg', 'image/png', 'image/webp']

export function coverUploadBody(file: File) {
  if (!coverImageTypes.includes(file.type)) throw new Error('请使用 JPG、PNG 或 WebP 图片')
  if (file.size === 0 || file.size > 5 * 1024 * 1024) throw new Error('请选择不超过 5 MB 的非空图片')
  const body = new FormData()
  body.set('file', file)
  return body
}

// A signed URL may load now but expire after saving the course.
export async function verifyCoverUrl(value: unknown, signal: AbortSignal): Promise<string> {
  const url = typeof value === 'string' && URL.canParse(value) ? new URL(value) : null
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('未获取到有效的永久封面地址，请检查腾讯云存储配置')
  }

  signal.throwIfAborted()
  const image = new Image()
  image.referrerPolicy = 'no-referrer'
  const abort = () => image.removeAttribute('src')
  signal.addEventListener('abort', abort, { once: true })
  try {
    image.src = url.href
    await image.decode()
    signal.throwIfAborted()
    if (!image.naturalWidth || !image.naturalHeight) throw new Error()
  } catch {
    throw new Error('浏览器无法加载新封面，请检查图片或存储桶的访问设置')
  } finally {
    signal.removeEventListener('abort', abort)
  }
  return url.href
}
