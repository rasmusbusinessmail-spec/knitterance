import test from 'node:test'
import assert from 'node:assert/strict'
import { SR, encode } from '../src/codec.js'
import { toChart, WIDTH } from '../src/chart.js'
import { readPhoto, project } from '../src/photo.js'

// A stand-in for speech: a sweep with gaps, so every band and both colours are used.
const voice = Float32Array.from({ length: SR * 2 }, (_, i) => {
  const t = i / SR
  return Math.sin(2 * Math.PI * (200 * t + 700 * t * t)) * (Math.sin(9 * t) > -0.3 ? 0.5 : 0) + 0.2 * Math.sin(2 * Math.PI * 3000 * t * t)
})
export const cells = encode(voice)

// Photograph a chart: perspective, uneven light, stitch texture, bulging fabric, noise.
function photograph(chart, { quad, light = 0.4, noise = 25, bulge = 0, w = 900, h = 1300 }) {
  const H = chart.length, data = new Uint8ClampedArray(w * h * 4)
  let seed = 7
  const rnd = () => ((seed = seed * 48271 % 2147483647) / 2147483647) - 0.5
  const map = project(quad), e = 1e-5
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let u = 0.5, v = 0.5
    for (let k = 0; k < 8; k++) { // Newton: which point of the chart lands on this pixel?
      const p = map(u, v), pu = map(u + e, v), pv = map(u, v + e)
      const a = (pu[0] - p[0]) / e, b = (pu[1] - p[1]) / e, c = (pv[0] - p[0]) / e, d = (pv[1] - p[1]) / e
      const ex = x - p[0], ey = y - p[1], det = a * d - b * c
      u += (ex * d - ey * c) / det; v += (ey * a - ex * b) / det
    }
    u += bulge * Math.sin(Math.PI * v) * Math.sin(2 * Math.PI * u)
    const inside = u >= 0 && u < 1 && v >= 0 && v < 1
    const on = inside && chart[Math.floor(v * H)][Math.floor(u * WIDTH)]
    const stitch = inside ? 0.8 + 0.2 * Math.abs(Math.sin(Math.PI * u * WIDTH)) : 1
    const shade = (1 - light * (x / w * 0.6 + y / h * 0.4)) * stitch
    const rgb = !inside ? [140, 110, 90] : on ? [235, 230, 215] : [40, 60, 120]
    rgb.forEach((q, k) => { data[4 * (y * w + x) + k] = q * shade + rnd() * noise })
  }
  return { data, width: w, height: h }
}
const errors = found => {
  assert.ok(found, 'the photo was not readable')
  assert.equal(found.cells[0].length, cells[0].length)
  let wrong = 0
  cells.forEach((row, b) => row.forEach((v, t) => { wrong += v !== found.cells[b][t] }))
  return wrong / (cells.length * cells[0].length)
}
const quad = [[130, 1180], [720, 1230], [690, 120], [170, 90]]
const shot = photograph(toChart(cells), { quad })

test('reads a tilted, unevenly lit photo with corners that are a stitch off', () => {
  const sloppy = [[142, 1170], [708, 1240], [700, 131], [160, 98]]
  assert.ok(errors(readPhoto(shot, sloppy)) < 0.01)
})
test('corner order and starting point do not matter', () => {
  assert.ok(errors(readPhoto(shot, [quad[2], quad[3], quad[0], quad[1]])) < 0.01)
  assert.ok(errors(readPhoto(shot, [...quad].reverse())) < 0.01)
})
test('copes with fabric that bulges by a third of a stitch', () => {
  assert.ok(errors(readPhoto(photograph(toChart(cells), { quad, bulge: 0.01 }), quad)) < 0.03)
})
test('refuses a photo with no chart in it', () => {
  const blank = { width: 300, height: 300, data: new Uint8ClampedArray(360000).map((_, i) => (i * 7919) % 256) }
  assert.equal(readPhoto(blank, [[20, 280], [280, 280], [280, 20], [20, 20]]), null)
})
