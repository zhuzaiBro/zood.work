import assert from 'node:assert/strict'
import test from 'node:test'
import { signInOrRegister } from '../lib/auth/password.ts'

const credentials = { email: 'sample@example.test', password: ' test pass ' }
const redirect = 'https://www.zood.work/auth/callback?next=%2Fprofile&flow=signup'
const invalid = { status: 400, code: 'invalid_credentials' }

function attempt(login, signup) {
  return signInOrRegister({
    async signInWithPassword(input) {
      assert.deepEqual(input, credentials)
      return login
    },
    async signUp(input) {
      assert.ok(signup, 'unexpected registration attempt')
      assert.deepEqual(input, { ...credentials, options: { emailRedirectTo: redirect } })
      return signup
    },
  }, credentials, redirect)
}

test('password sign-in needs no email and requires a real session', async () => {
  assert.equal(await attempt({ data: { session: {} } }), 'signed-in')
  assert.equal(await attempt({ data: { session: null } }), 'failed')
})

test('new users register with the supplied password and can verify once', async () => {
  const user = { identities: [{ provider: 'email' }] }
  assert.equal(await attempt({ error: invalid }, { data: { user } }), 'verification-sent')
  assert.equal(await attempt({ error: invalid }, { data: { session: {}, user } }), 'signed-in')
})

test('an existing account with the wrong password never looks like a new account', async () => {
  for (const signup of [
    { error: { code: 'user_already_exists' } },
    { error: { code: 'email_exists' } },
    { data: { user: { identities: [] } } },
    { data: { user: null } },
  ]) assert.equal(await attempt({ error: invalid }, signup), invalid)
})

test('unverified, blocked, throttled and unavailable logins do not trigger signup', async () => {
  assert.equal(await attempt({ error: { code: 'email_not_confirmed', status: 400 } }), 'unconfirmed')
  for (const error of [
    { status: 429, code: 'over_request_rate_limit' },
    { status: 503, code: 'invalid_credentials' },
    { status: 400, code: 'captcha_failed' },
    { status: 403, code: 'user_banned' },
    { status: 0 },
  ]) assert.equal(await attempt({ error }), error)
})

test('signup reports password validation and mail delivery errors', async () => {
  for (const code of ['weak_password', 'over_email_send_rate_limit', 'signup_disabled']) {
    const error = { code }
    assert.equal(await attempt({ error: invalid }, { error }), error)
  }
})
