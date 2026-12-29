import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { platformErrorResponse, platformServer, proxyPlatform } from '@/lib/platform/proxy';

type Params = { params: Promise<{ courseId: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { courseId } = await params;
  // The course outline contains per-enrollment lesson notes and attachment access.
  try {
    const course = await platformServer(`/api/platform/courses/${encodeURIComponent(courseId)}`, {
      cache: 'no-store',
    });
    return NextResponse.json(course, {
      headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' },
    });
  } catch (error) {
    return platformErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const { courseId } = await params;
  const response = await proxyPlatform(request, `/api/platform/courses/${courseId}`);
  if (response.ok) revalidatePath('/courses');
  return response;
}
