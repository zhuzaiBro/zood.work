// Run manually with node scripts/prepare-globe-land.mjs ne_50m_land.geojson
// Natural Earth 1:50m land polygons, https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_land.geojson
import { readFileSync, writeFileSync } from 'node:fs'

const { features } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const rows = 360
const width = rows * 2
const pixels = Array.from({ length: rows }, () => new Uint8Array(width))
const column = lon => Math.ceil((lon + 180) * width / 360 - 0.5)

// Scan the polygons once offline. Even/odd intersections also preserve inland holes.
for (const { geometry } of features) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  for (const polygon of polygons) {
    const intersections = new Map()
    for (const ring of polygon) {
      for (let i = 1; i < ring.length; i++) {
        const [x0, y0] = ring[i - 1]
        const [x1, y1] = ring[i]
        const first = Math.ceil((Math.min(y0, y1) + 90) * rows / 180 - 0.5)
        for (let row = first; row < rows; row++) {
          const lat = (row + 0.5) * 180 / rows - 90
          if (lat >= Math.max(y0, y1)) break
          if (!intersections.has(row)) intersections.set(row, [])
          intersections.get(row).push(x0 + (x1 - x0) * (lat - y0) / (y1 - y0))
        }
      }
    }
    for (const [row, xs] of intersections) {
      xs.sort((a, b) => a - b)
      for (let i = 0; i < xs.length; i += 2) {
        pixels[row].fill(1, column(xs[i]), column(xs[i + 1]))
      }
    }
  }
}

// A row stores only start/end pairs of continuous land, west to east.
const runs = pixels.map(row => {
  const spans = []
  for (let i = 0; i <= width; i++) {
    if ((row[i] || 0) !== (row[i - 1] || 0)) spans.push(i)
  }
  return JSON.stringify(spans)
})
writeFileSync(new URL('../lib/globe-land.json', import.meta.url), '[\n' + runs.join(',\n') + '\n]\n')
