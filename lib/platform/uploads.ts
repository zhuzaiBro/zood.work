import { browserAccessToken } from '@/lib/auth/session'
import { coverUploadBody, verifyCoverUrl } from '@/lib/courses/courseCover'
import { platformBaseUrl } from '@/lib/platform/http'

export async function uploadPlatformFile(bucket: string, file: File) {
  const body = new FormData()
  body.set('bucket', bucket)
  body.set('file', file)
  const token = await browserAccessToken()
  const response = await fetch(`${platformBaseUrl()}/api/platform/uploads`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body,
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    return { error: payload.error || '上传失败' }
  }
  return {
    publicUrl: payload.publicUrl as string,
    path: payload.path as string,
    fileName: (payload.fileName as string) || file.name,
  }
}

// Send multipart directly to the authenticated platform, avoiding the Next.js body-size limit.
export async function uploadCourseCover(file: File, signal: AbortSignal) {
  const body = coverUploadBody(file)
  const token = await browserAccessToken()
  if (!token) throw new Error('登录已失效，请重新登录')
  const response = await fetch(`${platformBaseUrl()}/api/platform/admin/course-covers`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
    signal,
    redirect: 'error',
  })
  if (response.status === 413) throw new Error('图片超过上传限制，请压缩后重试')
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error || '上传失败，请检查腾讯云存储配置后重试')
  return verifyCoverUrl(payload?.publicUrl, signal)
}
