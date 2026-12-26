import test from 'node:test'
import assert from 'node:assert/strict'
import { SR, encode } from '../src/codec.js'
import { toChart } from '../src/chart.js'
import { readPhoto } from '../src/photo.js'
import { photograph } from '../tools/photograph.js'

// A stand-in for speech: a sweep with gaps, so every band and both colours are used.
const voice = Float32Array.from({ length: SR * 2 }, (_, i) => {
  const t = i / SR
  return Math.sin(2 * Math.PI * (200 * t + 700 * t * t)) * (Math.sin(9 * t) > -0.3 ? 0.5 : 0) + 0.2 * Math.sin(2 * Math.PI * 3000 * t * t)
})
export const cells = encode(voice)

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
