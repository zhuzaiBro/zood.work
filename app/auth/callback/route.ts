import { createClient } from '@/lib/supabase/server'
import { platformServer } from '@/lib/platform/server'
import { authDestination, callbackCredentials, loginAfterCallback } from '@/lib/auth/redirect'
import {
  INTERVIEW_REFERRAL_COLLECTION_COOKIE,
  INTERVIEW_REFERRAL_URL_COOKIE,
  INTERVIEW_REFERRER_COOKIE,
} from '@/lib/interview-referral-cookies'
import { NextResponse, type NextRequest } from 'next/server'

function redirectTo(path: string) {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: path, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  })
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams
  const next = authDestination(query.get('next'))
  const recovery = next === '/reset-password' || query.get('type') === 'recovery'
  const fallback = () => redirectTo(recovery ? '/reset-password?expired=1' : loginAfterCallback(query))

  // GoTrue confirms the email before issuing a PKCE code. Opening the email in
  // another browser can leave the account confirmed without a local session.
  const credentials = callbackCredentials(query, request.cookies.getAll())
  if (!credentials) return fallback()
  const supabase = await createClient()
  const result = typeof credentials === 'string'
    ? await supabase.auth.exchangeCodeForSession(credentials)
    : await supabase.auth.verifyOtp(credentials)

  if (result.error || !result.data.session) return fallback()
  if (recovery || ('redirectType' in result.data && result.data.redirectType === 'PASSWORD_RECOVERY')) {
    return redirectTo('/reset-password')
  }

  const referrerUserId = request.cookies.get(INTERVIEW_REFERRER_COOKIE)?.value
  if (referrerUserId) {
    try {
      await platformServer('/api/platform/me/referrals/claim', {
        method: 'POST',
        body: {
          referrerUserId,
          sourceCollectionId: request.cookies.get(INTERVIEW_REFERRAL_COLLECTION_COOKIE)?.value ?? null,
          sourceUrl: request.cookies.get(INTERVIEW_REFERRAL_URL_COOKIE)?.value ?? null,
        },
      })
    } catch (rewardError) {
      console.error('Failed to claim interview referral reward:', rewardError)
    }
  }

  const response = redirectTo(next)
  response.cookies.delete(INTERVIEW_REFERRER_COOKIE)
  response.cookies.delete(INTERVIEW_REFERRAL_COLLECTION_COOKIE)
  response.cookies.delete(INTERVIEW_REFERRAL_URL_COOKIE)
  return response
}
