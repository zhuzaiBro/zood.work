import assert from 'node:assert/strict'
import test from 'node:test'
import { playbackWatchdog, preferNativeHls } from '../lib/learn/playback.ts'

test('mobile WebKit uses controlled loading first, then native HLS when available', () => {
  assert.equal(preferNativeHls(true, true, false, false), false)
  assert.equal(preferNativeHls(true, true, false, true), true)
  assert.equal(preferNativeHls(true, false, false, false), true)
  assert.equal(preferNativeHls(true, true, true, false), true)
  assert.equal(preferNativeHls(false, true, false, true), false)
})

test('a silent opening times out once even with repeated waiting events', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let stalled = 0
  const watch = playbackWatchdog(new AbortController().signal, false, () => 0, () => stalled++)
  watch.start()
  t.mock.timers.tick(5900)
  watch.start()
  assert.equal(stalled, 0)
  t.mock.timers.tick(100)
  assert.equal(stalled, 1)
  t.mock.timers.tick(60000)
  assert.equal(stalled, 1)
})

test('allow an active transfer to finish and cancel pending recovery on ready, pause or lesson change', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let bytes = 0
  const controller = new AbortController()
  const watch = playbackWatchdog(controller.signal, false, () => bytes, () => assert.fail('stale retry'))
  watch.start()
  bytes = 4096
  t.mock.timers.tick(6000)
  watch.stop()
  t.mock.timers.tick(6000)
  watch.start()
  controller.abort()
  watch.start()
  t.mock.timers.tick(60000)
})

test('the original stream has a longer but bounded wait', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let stalled = 0
  const watch = playbackWatchdog(new AbortController().signal, true, () => 0, () => stalled++)
  watch.start()
  t.mock.timers.tick(14999)
  assert.equal(stalled, 0)
  t.mock.timers.tick(1)
  assert.equal(stalled, 1)
})

test('a parsed trial with no media request switches early, a started request gets its full budget', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let stalls = 0
  const watch = playbackWatchdog(new AbortController().signal, false, () => 0, () => stalls++)
  watch.start(true)
  t.mock.timers.tick(1999)
  assert.equal(stalls, 0)
  t.mock.timers.tick(1)
  assert.equal(stalls, 1)
  watch.start(true)
  t.mock.timers.tick(500)
  watch.stop()
  watch.start()
  t.mock.timers.tick(5999)
  assert.equal(stalls, 1)
  t.mock.timers.tick(1)
  assert.equal(stalls, 2)
})
