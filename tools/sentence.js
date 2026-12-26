import { readFileSync } from 'node:fs'

// One of the test sentences (16 kHz, 16-bit mono wav) as samples from -1 to 1.
export function sentence(i) {
  const b = readFileSync(new URL(`sentences/${i}.wav`, import.meta.url)), start = b.indexOf('data') + 8
  return Float32Array.from({ length: (b.length - start) >> 1 }, (_, k) => b.readInt16LE(start + 2 * k) / 32768)
}
