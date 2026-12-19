import assert from 'node:assert/strict'
import test from 'node:test'
import rows from '../lib/globe-land.json' with { type: 'json' }

test('land texture rows contain ordered, non-overlapping spans within a 2:1 map', () => {
  const width = rows.length * 2
  assert.ok(rows.length > 0)
  for (const spans of rows) {
    assert.equal(spans.length % 2, 0)
    for (const [i, value] of spans.entries()) {
      assert.ok(Number.isInteger(value) && value >= 0 && value <= width)
      if (i) assert.ok(value > spans[i - 1])
    }
  }
})

test('the map matches the longitude and latitude orientation of the globe', () => {
  function onLand(lon, lat) {
    const spans = rows[Math.floor((lat + 90) * rows.length / 180)]
    const x = (lon + 180) * rows.length / 180
    return spans.some((start, i) => i % 2 === 0 && start <= x && x < spans[i + 1])
  }
  assert.equal(onLand(104, 30), true) // Sichuan
  assert.equal(onLand(-60, -10), true) // Brazil
  assert.equal(onLand(135, -23), true) // Australia
  assert.equal(onLand(-145, 0), false) // Pacific
  assert.equal(onLand(75, -20), false) // Indian Ocean
})
