// How well are charts read from photos? Simulated photos, so every misread stitch can be counted.
// node tools/photos.js [photos] [seed]
import { encode, trimSilence } from '../src/codec.js'
import { toChart, WIDTH } from '../src/chart.js'
import { readPhoto } from '../src/photo.js'
import { photograph } from './photograph.js'
import { sentence } from './sentence.js'

const [count = 57, seed = 1] = process.argv.slice(2).map(Number)
let state = seed
const random = () => { // mulberry32
  state = state + 0x6D2B79F5 | 0
  let t = Math.imul(state ^ state >>> 15, 1 | state)
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
  return ((t ^ t >>> 14) >>> 0) / 4294967296
}
const between = (a, b) => a + (b - a) * random()

const charts = Array.from({ length: 12 }, (_, i) => encode(trimSilence(sentence(i))))

const results = []
for (let n = 0; n < count; n++) {
  const cells = charts[n % 12], chart = toChart(cells), w = 1000, h = 1400
  const long = 1100, wide = Math.min(800, long * WIDTH / chart.length * 1.2), x = (w - wide) / 2, y = 150
  const quad = [[x, y + long], [x + wide, y + long], [x + wide, y], [x, y]].map(p => p.map(v => v + between(-35, 35)))
  const conditions = { light: between(0, 0.5), noise: between(5, 40), bulge: between(0, 0.008), phase: between(0, 6) }
  const marked = quad.map(p => p.map(v => v + between(-1, 1) * wide / WIDTH))
  const found = readPhoto(photograph(chart, { quad, w, h, seed: n + 1, ...conditions }), marked)
  let wrong = 1
  if (found?.cells[0].length === cells[0].length) {
    wrong = cells.reduce((a, row, b) => a + row.reduce((q, v, t) => q + (v !== found.cells[b][t]), 0), 0) / (32 * cells[0].length)
  }
  results.push({ rows: chart.length, wrong, frame: found?.frameMatch ?? null, unsure: found?.unsure ?? 1, bulge: conditions.bulge })
}
const under = results.filter(r => r.wrong < 0.05).length
console.log(`${under} of ${count} photos read with under 5% of stitches wrong`)
for (const r of results.filter(r => r.wrong >= 0.05)) {
  console.log(`  ${r.rows} rows, ${r.wrong === 1 ? 'not read' : (100 * r.wrong).toFixed(1) + '% wrong'}, frame match ${r.frame === null ? 'none' : (100 * r.frame).toFixed(1) + '%'}, unsure ${(100 * r.unsure).toFixed(1)}%, bulge ${(r.bulge * WIDTH).toFixed(2)} stitches`)
}
console.log(`most unsure among good reads: ${(100 * Math.max(...results.filter(r => r.wrong < 0.05).map(r => r.unsure))).toFixed(1)}%`)
