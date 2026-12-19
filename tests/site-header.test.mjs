import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  normalizeSitePathname,
  siteHeaderAccountSlot,
  siteHeaderSurface,
  siteHeaderWordmarkTone,
} from '../lib/layout.ts'

test('the static homepage pathname /index uses the same hero chrome as /', () => {
  assert.equal(normalizeSitePathname('/index'), '/')
  assert.equal(normalizeSitePathname('/'), '/')
  assert.equal(normalizeSitePathname(''), '/')
  assert.equal(normalizeSitePathname(null), '/')
  assert.equal(siteHeaderSurface('/index', true), 'hero')
  assert.equal(siteHeaderSurface('/', true), 'hero')
  assert.equal(siteHeaderWordmarkTone('/index'), 'on-dark')
  assert.equal(siteHeaderWordmarkTone('/'), 'on-dark')
})

test('a scrolled immersive page keeps a dark bar and a white wordmark', () => {
  assert.equal(siteHeaderSurface('/', false), 'dark')
  assert.equal(siteHeaderWordmarkTone('/'), 'on-dark')
  // `/learn` is a prefix of this path, so the existing light-page rule still wins.
  assert.equal(siteHeaderSurface('/learning-test', true), 'light')
})

test('light content pages keep a light bar and a dark wordmark', () => {
  for (const path of ['/learn', '/courses', '/posts/hello', '/profile', '/resume-agent', '/jobs', '/jobs/42', '/jobs/agent']) {
    assert.equal(siteHeaderSurface(path, true), 'light', path)
    assert.equal(siteHeaderSurface(path, false), 'light', path)
    assert.equal(siteHeaderWordmarkTone(path), 'on-light', path)
  }
  assert.equal(siteHeaderSurface('/interview', true), 'light')
})

test('the header does not show login while the session check is unresolved', () => {
  assert.equal(
    siteHeaderAccountSlot({ isAuthenticated: false, authResolved: false }),
    'pending',
  )
  assert.equal(
    siteHeaderAccountSlot({ isAuthenticated: true, authResolved: false }),
    'account',
  )
  assert.equal(
    siteHeaderAccountSlot({ isAuthenticated: false, authResolved: true }),
    'login',
  )
})

test('the decorative full-screen dot grid is gone and header colors are real CSS', () => {
  const sources = [
    'components/CommunityHero.tsx',
    'app/jobs/page.tsx',
    'app/jobs/[id]/page.tsx',
    'components/jobs/JobAgentClient.tsx',
    'app/resume-agent/page.tsx',
  ]
  for (const file of sources) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.equal(/transparent(?:\s|_)1px/.test(text), false, file)
  }
  const hero = readFileSync(new URL('../components/CommunityHero.tsx', import.meta.url), 'utf8')
  assert.match(hero, /\/brand\/tava-community\.png/)
  assert.match(hero, /<h1[\s\S]*AI出海[\s\S]*增长运营/)
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8')
  assert.match(css, /\.site-header-light[\s\S]*255 255 255 \/ 0\.96/)
  assert.match(css, /\.site-header-dark[\s\S]*12 9 10 \/ 0\.95/)
  assert.match(css, /\.site-header-hero[\s\S]*background-color: transparent/)
})
