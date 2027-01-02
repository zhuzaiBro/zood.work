import assert from 'node:assert/strict'
import test from 'node:test'
import { authDestination, callbackCredentials, emailCallbackUrl, loginAfterCallback } from '../lib/auth/redirect.ts'

const params = s => new URLSearchParams(s)
const verifier = [{ name: 'sb-test-auth-token-code-verifier', value: 'verifier' }]

test('signup verification preserves the requested lesson but never puts the password or email in the callback', () => {
  const next = '/learn?courseId=example&lesson=2#notes'
  const callback = new URL(emailCallbackUrl('https://www.zood.work', next))
  assert.equal(callback.pathname, '/auth/callback')
  assert.deepEqual(Object.fromEntries(callback.searchParams), { next, flow: 'signup' })
  callback.searchParams.set('code', 'one-use')
  const login = new URL(loginAfterCallback(callback.searchParams), callback.origin)
  assert.equal(login.pathname, '/login')
  assert.deepEqual(Object.fromEntries(login.searchParams), { notice: 'continue', redirect: next })
  assert.ok(login.hash)
})

test('same-browser codes are exchanged, missing or empty verifier cookies are never submitted', () => {
  const query = params('code=one-use&next=%2Fjobs')
  assert.equal(callbackCredentials(query, verifier), 'one-use')
  assert.equal(callbackCredentials(query, []), null)
  assert.equal(callbackCredentials(query, [{ name: verifier[0].name, value: '' }]), null)
  assert.equal(callbackCredentials(query, [{ name: 'sb-test-auth-token', value: 'session' }]), null)
  assert.equal(loginAfterCallback(query), '/login?notice=continue&redirect=%2Fjobs#_')
})

test('repeat clicks, resent emails without a code and GitHub failures have distinct handling', () => {
  const expired = params('error_code=otp_expired&code=one-use&error_description=private')
  assert.equal(callbackCredentials(expired, verifier), null)
  assert.equal(loginAfterCallback(expired), '/login?notice=expired#_')
  assert.equal(callbackCredentials(params('flow=signup'), verifier), null)
  assert.equal(loginAfterCallback(params('flow=signup')), '/login?notice=continue#_')
  assert.equal(loginAfterCallback(params('flow=github&error=denied')), '/login?notice=github#_')
})

test('email hashes go to OTP verification, never into redirect URLs', () => {
  for (const type of ['signup', 'magiclink', 'email', 'recovery']) {
    const query = params('type=' + type + '&token_hash=secret')
    assert.deepEqual(callbackCredentials(query, []), { type, token_hash: 'secret' })
    assert.ok(!loginAfterCallback(query).includes('secret'))
  }
  assert.equal(callbackCredentials(params('type=invite&token_hash=secret'), []), null)
})

test('auth redirects reject off-site paths even after path normalization', () => {
  for (const value of [undefined, ['//other.test'], 'https://other.test', '//other.test', '/\\other.test', '/a/..//other.test', '/%2e%2e//other.test', '/\t/other.test', 'javascript:alert(1)']) {
    assert.equal(authDestination(value), '/')
  }
  assert.equal(authDestination('/interview?role=crypto-bd'), '/interview?role=crypto-bd')
})

test('a signup email opened outside the original browser returns to password login for the same lesson', () => {
  const next = '/learn?courseId=sample&lessonId=first'
  const url = new URL(emailCallbackUrl('https://www.zood.work', next))
  url.searchParams.set('code', 'private')
  assert.equal(callbackCredentials(url.searchParams, []), null)
  const fallback = new URL(loginAfterCallback(url.searchParams), url.origin)
  assert.equal(fallback.searchParams.get('redirect'), next)
  assert.equal(fallback.searchParams.get('notice'), 'continue')
  assert.ok(!fallback.href.includes('private'))
})
