import test from 'node:test'
import assert from 'node:assert/strict'
import { SR, BANDS, encode, decode, toHex, fromHex, trimSilence, fft } from '../src/codec.js'
import { toChart, rowText, WIDTH } from '../src/chart.js'

const tone = (f, seconds) => Float32Array.from({ length: SR * seconds }, (_, i) => 0.5 * Math.sin(2 * Math.PI * f * i / SR))
const power = (y, lo, hi) => {
  const re = Float64Array.from({ length: 8192 }, (_, i) => y[i + 2000]), im = new Float64Array(8192)
  fft(re, im)
  let s = 0
  for (let i = Math.round(lo * 8192 / SR); i < hi * 8192 / SR; i++) s += re[i] ** 2 + im[i] ** 2
  return s
}

test('a tone comes back in its own pitch region', () => {
  const y = decode(encode(tone(1000, 1)))
  assert.equal(y.length, SR)
  assert.ok(power(y, 700, 1400) > 10 * power(y, 2500, 6000))
})

test('chart storage round-trips, including the top band', () => {
  const cells = encode(tone(6500, 1))
  assert.ok(cells[BANDS - 1].length === 50)
  assert.deepEqual(fromHex(toHex(cells)), cells)
  assert.throws(() => fromHex('zz'))
})

test('silence is trimmed, long pauses shrink, and too little sound is refused', () => {
  const x = new Float32Array(SR * 3); x.set(tone(500, 1), SR)
  const cut = trimSilence(x)
  assert.ok(cut.length > SR && cut.length < 1.2 * SR)
  const twoWords = new Float32Array(SR * 4); twoWords.set(tone(500, 1), 0); twoWords.set(tone(500, 1), SR * 3)
  assert.ok(Math.abs(trimSilence(twoWords).length / SR - 2.25) < 0.03) // the 2 s gap shrinks to 0.25 s
  assert.equal(trimSilence(new Float32Array(SR)).length, 0)
  assert.equal(encode(new Float32Array(100)), null)
})

test('written rows add up to the full width and follow knitting direction', () => {
  const chart = toChart(encode(tone(1000, 1)))
  chart.forEach((row, i) => {
    const total = rowText(row, i + 1).match(/\d+/g).reduce((a, b) => a + +b, 0)
    assert.equal(total, WIDTH)
  })
  assert.match(rowText(chart[1], 2), /^1B|^\d+B/) // row 2 starts at the solid left edge
})
