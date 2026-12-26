import { BANDS } from './codec.js'

// The frame makes the piece readable from a photo: a solid left edge and bottom row show which way
// is up, and the alternating right edge and top row let the reader count rows and stitches.
export const WIDTH = BANDS + 2

export function frameCell(r, c, height) {
  if (c === 0 || r === 0) return 1
  if (c === WIDTH - 1) return r % 2 ? 0 : 1
  if (r === height - 1) return c % 2 ? 0 : 1
}

// Full chart, row 0 at the bottom (the first row you knit), stitch 0 at the left.
export function toChart(cells) {
  const height = cells[0].length + 2
  return Array.from({ length: height }, (_, r) =>
    Uint8Array.from({ length: WIDTH }, (_, c) => frameCell(r, c, height) ?? cells[c - 1][r - 1]))
}

// One written row. Right-side rows (odd numbers) are worked right to left.
export function rowText(row, number) {
  const line = number % 2 ? [...row].reverse() : [...row]
  const runs = []
  for (const v of line) {
    if (runs.length && runs.at(-1)[0] === v) runs.at(-1)[1]++
    else runs.push([v, 1])
  }
  return runs.map(([v, n]) => `${n}${v ? 'B' : 'A'}`).join(' ')
}
