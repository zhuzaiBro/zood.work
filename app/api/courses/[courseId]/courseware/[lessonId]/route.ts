import { NextResponse } from 'next/server'
import { platformErrorResponse, platformServer } from '@/lib/platform/proxy'

type Params = { params: Promise<{ courseId: string; lessonId: string }> }
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i

// Keep the lesson URL stable. The platform checks the current session on every download.
export async function GET(_request: Request, { params }: Params) {
  const { courseId, lessonId } = await params
  if (!uuid.test(courseId) || !uuid.test(lessonId)) {
    return NextResponse.json({ error: '课件地址无效' }, { status: 400 })
  }
  try {
    const { url } = await platformServer<{ url: string }>(
      `/api/platform/courses/${courseId}/courseware/${lessonId}`,
      { cache: 'no-store' },
    )
    if (!url?.startsWith('https://')) {
      return NextResponse.json({ error: '课件暂时不可用' }, { status: 502 })
    }
    return NextResponse.redirect(url, {
      status: 307,
      headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
    })
  } catch (error) {
    return platformErrorResponse(error)
  }
}
