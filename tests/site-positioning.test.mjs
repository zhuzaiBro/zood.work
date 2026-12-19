import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  alternateName, homeDescription, pageMetadata, siteKeywords, siteName, siteShareTitle, siteUrl,
} from '../lib/site-positioning.ts'

test('TAVA is the site name and TAWA is the search alias', () => {
  assert.equal(siteName, 'TAVA社区')
  assert.equal(alternateName, 'TAWA社区')
  assert.deepEqual(siteKeywords, ['TAVA社区', 'TAWA社区', '增长运营', 'AI出海'])
  for (const term of siteKeywords) assert.ok(homeDescription.includes(term))
  const home = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8')
  assert.match(home, /application\/ld\+json/)
  assert.match(home, /'@type': 'WebSite'/)
  assert.match(home, /alternateName: \[alternateName,/)
})

test('homepage and link previews share the TAVA title and poster', () => {
  const metadata = pageMetadata({ path: '/', title: siteShareTitle, description: homeDescription })
  assert.equal(metadata.title.absolute, 'TAVA社区｜AI出海与增长运营实战')
  for (const share of [metadata.openGraph, metadata.twitter]) {
    assert.equal(share.title, metadata.title.absolute)
    assert.equal(share.description, homeDescription)
  }
  assert.equal(metadata.openGraph.siteName, siteName)
  assert.equal(metadata.openGraph.images[0].url, '/brand/tava-community.png')
  assert.deepEqual(metadata.twitter.images, ['/brand/tava-community.png'])
  assert.equal(new URL(metadata.alternates.canonical, siteUrl).href, 'https://www.zood.work/')
})

test('page titles, canonical URLs and article images stay specific to the current page', () => {
  const page = { title: '跨境运营', description: '海外买家反馈' }
  assert.equal(pageMetadata(page).alternates, undefined)
  const image = { url: '/article.png' }
  const metadata = pageMetadata({ ...page, image, path: '/posts/operations' })
  assert.equal(metadata.title.absolute, '跨境运营 | TAVA社区')
  assert.equal(metadata.alternates.canonical, '/posts/operations')
  assert.equal(metadata.openGraph.url, metadata.alternates.canonical)
  assert.deepEqual(metadata.openGraph.images, [image])
  assert.deepEqual(metadata.twitter.images, [image.url])
  assert.deepEqual(metadata.keywords, siteKeywords)
})
