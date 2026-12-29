import assert from 'node:assert/strict'
import test from 'node:test'
import { readBookmark, resumePosition } from '../lib/learn/courseProgress.ts'

const bookmark = id => ({ lesson_id: String(id), current_seconds: 10 + id })

test('a single course history covers switching across 120 lessons, including unwatched lessons', async () => {
  const rows = [bookmark(15), bookmark(82), bookmark(114)]
  const snapshot = Promise.resolve({ progress: rows[0], progresses: rows })
  const unexpected = () => assert.fail('unnecessary per-lesson request')
  assert.equal(await readBookmark(snapshot, undefined, unexpected), rows[0])
  for (let id = 1; id <= 120; id++) {
    const saved = await readBookmark(snapshot, String(id), unexpected)
    assert.equal(saved, rows.find(item => item.lesson_id === String(id)) ?? null)
  }
})

test('an incomplete or unavailable history can still restore an older lesson by id', async () => {
  const rows = Array.from({ length: 200 }, (_, i) => bookmark(i))
  const older = bookmark(250)
  for (const data of [null, { progress: rows[0], progresses: rows }]) {
    assert.equal(await readBookmark(Promise.resolve(data), '250', async id => {
      assert.equal(id, '250')
      return { progress: older }
    }), older)
    assert.equal(await readBookmark(Promise.resolve(data), '250', async () => ({ progress: rows[0] })), null)
  }
})

test('resume only within the useful part of the video', () => {
  assert.equal(resumePosition(87, 390), 87)
  assert.equal(resumePosition(87), 87)
  for (const value of [NaN, Infinity, -1, 0, 5, 385, 392]) {
    assert.equal(resumePosition(value, 390), 0)
  }
})
