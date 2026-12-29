import assert from 'node:assert/strict'
import test from 'node:test'
import { coverStorageStatus, coverUploadBody, verifyCoverUrl } from '../lib/courses/courseCover.ts'

test('only display-safe storage fields are retained, including an unconfigured server', () => {
  for (const source of ['server', 'admin', 'none']) {
    const summary = {
      source, configured: source !== 'none',
      bucket: source === 'none' ? '' : 'covers-1234567890',
      region: source === 'none' ? '' : 'ap-shanghai',
    }
    assert.deepEqual(coverStorageStatus.parse({
      ...summary, secretIdHint: 'hint', secretId: 'unused', secretKey: 'unused',
    }), summary)
  }
  assert.equal(coverStorageStatus.safeParse({}).success, false)
  assert.equal(coverStorageStatus.safeParse({
    configured: true, source: 'admin', bucket: '', region: '',
  }).success, false)
})

test('cover form submits only file, up to and including 5 MiB', () => {
  for (const type of ['image/png', 'image/webp', 'image/jpeg']) {
    const file = new File(['x'], 'cover', { type })
    const form = coverUploadBody(file)
    assert.deepEqual([...form.keys()], ['file'])
    assert.equal(form.get('file'), file)
  }
  const create = size => new File([new Uint8Array(size)], 'cover.jpg', { type: 'image/jpeg' })
  assert.doesNotThrow(() => coverUploadBody(create(5 * 1024 * 1024)))
  assert.throws(() => coverUploadBody(create(5 * 1024 * 1024 + 1)), /5 MB/)
  assert.throws(() => coverUploadBody(create(0)))
  assert.throws(() => coverUploadBody(new File(['x'], 'cover.svg', { type: 'image/svg+xml' })))
})

test('temporary and non-HTTPS URLs are rejected before preview', async () => {
  const { signal } = new AbortController()
  for (const url of [undefined, '', 'data:image/png,abc', 'http://example.org/a', 'https://a:b@example.org/',
    '/a', 'https://example.org/a?signature=test', 'https://example.org/a#test']) {
    await assert.rejects(verifyCoverUrl(url, signal), /有效的永久封面地址/)
  }
})

test('only decodable, nonempty images from an active upload reach the form', async t => {
  const url = 'https://covers-1234567890.cos.ap-shanghai.myqcloud.com/cover.jpg'
  const controller = new AbortController()
  const { signal } = controller
  const previous = globalThis.Image
  t.after(() => {
    if (previous) globalThis.Image = previous
    else delete globalThis.Image
  })
  globalThis.Image = class {
    naturalWidth = 256
    naturalHeight = 128
    async decode() {}
    removeAttribute() {}
  }
  assert.equal(await verifyCoverUrl(url, signal), url)
  globalThis.Image.prototype.decode = async function () { this.naturalWidth = 0 }
  await assert.rejects(verifyCoverUrl(url, signal), /无法加载/)
  globalThis.Image.prototype.decode = async () => { throw new Error('decode failed') }
  await assert.rejects(verifyCoverUrl(url, signal), /无法加载/)
  globalThis.Image.prototype.decode = async () => controller.abort()
  await assert.rejects(verifyCoverUrl(url, signal))
})
