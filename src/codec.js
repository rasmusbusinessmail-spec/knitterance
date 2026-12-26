// Speech <-> a two-colour chart. Each stitch switches one pitch band on or off for 1/50 second.
export const SR = 16000, BANDS = 32, ROWS_PER_SEC = 50, MAX_SECONDS = 6
const HOP = SR / ROWS_PER_SEC, N = 512, LOW = 100, HIGH = 7000, RANGE_DB = 30
const TIME_BLUR = 0.8, BAND_BLUR = 0.4

const bark = f => 21.4 * Math.log10(1 + 0.00437 * f)
const unbark = e => (10 ** (e / 21.4) - 1) / 0.00437
const edges = Array.from({ length: BANDS + 1 }, (_, i) => unbark(bark(LOW) + (bark(HIGH) - bark(LOW)) * i / BANDS))
const centres = edges.slice(1).map((e, i) => (e + edges[i]) / 2)
const binHz = i => i * SR / N

function gauss(sigma, radius) {
  const k = Array.from({ length: 2 * radius + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)))
  const sum = k.reduce((a, b) => a + b)
  return k.map(v => v / sum)
}
const KT = gauss(TIME_BLUR, 3), KB = gauss(BAND_BLUR, 1)

// In-place radix-2 FFT. sign -1 = forward, +1 = inverse (unscaled).
export function fft(re, im, sign = -1) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len / 2
    for (let k = 0; k < half; k++) {
      const a = sign * 2 * Math.PI * k / len, wr = Math.cos(a), wi = Math.sin(a)
      for (let i = k; i < n; i += len) {
        const j = i + half, tr = re[j] * wr - im[j] * wi, ti = re[j] * wi + im[j] * wr
        re[j] = re[i] - tr; im[j] = im[i] - ti; re[i] += tr; im[i] += ti
      }
    }
  }
}

const hann = (i, n) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)

// Cut the quiet ends off, shorten long pauses (nobody wants to knit silence), keep MAX_SECONDS.
export function trimSilence(x) {
  const size = SR / 100, pause = 25 // 10 ms frames; the longest pause kept is 0.25 s
  const frames = Array.from({ length: Math.floor(x.length / size) }, (_, f) => x.subarray(f * size, (f + 1) * size))
  const level = frames.map(frame => Math.sqrt(frame.reduce((a, v) => a + v * v, 0) / size))
  const floor = level.reduce((a, v) => Math.max(a, v), 0) * 0.04
  if (!floor) return x.slice(0, 0)
  const kept = []
  let quiet = Infinity
  level.forEach((v, f) => {
    if (v > floor) {
      // the soft start of a sound sits just below the floor, so bring 40 ms of it back
      if (quiet > pause - 4) kept.push(...frames.slice(Math.max(0, f - Math.min(4, quiet - pause + 4)), f))
      quiet = 0
    } else quiet++
    if (quiet <= pause - 4) kept.push(frames[f])
  })
  kept.length -= Math.max(0, Math.min(quiet, pause - 4) - 8) // end 80 ms after the last sound
  const out = new Float32Array(Math.min(kept.length, MAX_SECONDS * 100) * size)
  kept.slice(0, MAX_SECONDS * 100).forEach((frame, i) => out.set(frame, i * size))
  return out
}

// How loud each band is in each row, 0..1 of the RANGE_DB below that band's own peak.
function levels(x, rows) {
  const db = Array.from({ length: BANDS }, () => new Float64Array(rows))
  const re = new Float64Array(N), im = new Float64Array(N)
  for (let t = 0; t < rows; t++) {
    for (let i = 0; i < N; i++) { re[i] = (x[t * HOP + i - N / 2] ?? 0) * hann(i, N); im[i] = 0 }
    fft(re, im)
    let b = 0, sum = 0
    for (let i = 0; i <= N / 2 && b < BANDS; i++) {
      if (binHz(i) < edges[0]) continue
      while (b < BANDS && binHz(i) >= edges[b + 1]) { db[b++][t] = 10 * Math.log10(sum + 1e-9); sum = 0 }
      sum += re[i] ** 2 + im[i] ** 2
    }
    if (b < BANDS) db[b][t] = 10 * Math.log10(sum + 1e-9)
  }
  const peaks = db.map(row => Float64Array.from(row).sort()[Math.round(0.97 * (rows - 1))])
  const top = Math.max(...peaks)
  return db.map((row, b) => row.map(v => Math.min(1, Math.max(0, (v - Math.max(peaks[b], top - 45)) / RANGE_DB + 1))))
}

const at = (grid, b, t) => grid[Math.min(BANDS - 1, Math.max(0, b))][t] ?? 0

// What the listener's decoder will reconstruct from the stitches: each one blurred into its neighbours.
function blur(cells) {
  const rows = cells[0].length
  return cells.map((_, b) => Float64Array.from({ length: rows }, (_, t) => {
    let s = 0
    for (let i = -1; i <= 1; i++) for (let j = -3; j <= 3; j++) s += KB[i + 1] * KT[j + 3] * at(cells, b + i, t + j)
    return s
  }))
}

// Speech at 16 kHz -> cells[band][row] of 0/1.
// A plain loud/quiet threshold loses too much, so we flip stitches one at a time
// for as long as a flip brings the *decoded* sound closer to the voice.
export function encode(x) {
  const rows = Math.floor(x.length / HOP / 2) * 2 // even, so the frame's checkered sides close
  if (rows < 10) return null
  const want = levels(x, rows)
  const cells = want.map(row => Uint8Array.from(row, v => v > 0.6 ? 1 : 0))
  const err = blur(cells).map((row, b) => row.map((v, t) => v - want[b][t]))
  for (let pass = 0, flips = 1; pass < 8 && flips; pass++) {
    flips = 0
    for (let b = 0; b < BANDS; b++) for (let t = 0; t < rows; t++) {
      const d = cells[b][t] ? -1 : 1
      let gain = 0
      for (let i = -1; i <= 1; i++) for (let j = -3; j <= 3; j++) {
        const e = err[b + i]?.[t + j]
        if (e === undefined) continue
        const k = KB[i + 1] * KT[j + 3]
        gain += 2 * d * e * k + k * k
      }
      if (gain >= -1e-9) continue
      cells[b][t] ^= 1; flips++
      for (let i = -1; i <= 1; i++) for (let j = -3; j <= 3; j++) {
        if (err[b + i]?.[t + j] !== undefined) err[b + i][t + j] += d * KB[i + 1] * KT[j + 3]
      }
    }
  }
  return cells
}

// cells -> sound: hiss, shaped by the stitches. No recording is involved.
export function decode(cells) {
  const rows = cells[0].length, n = rows * HOP, step = 80
  const level = blur(cells), out = new Float32Array(n + 2 * N)
  let seed = 1
  const random = () => ((seed = Math.imul(seed, 48271) % 2147483647) / 2147483647)
  const noise = Float64Array.from({ length: n + 2 * N }, random)
  const tilt = centres.map(f => f < 500 ? 1 : (f / 500) ** -0.7)
  const re = new Float64Array(N), im = new Float64Array(N)
  for (let s = 0; s < n; s += step) {
    const t = Math.floor(s / HOP)
    const amp = tilt.map((g, b) => level[b][t] > 0.03 ? g * 10 ** ((level[b][t] - 1) * RANGE_DB / 20) : 0)
    for (let i = 0; i < N; i++) { re[i] = noise[s + i] * Math.sqrt(hann(i, N)); im[i] = 0 }
    fft(re, im)
    for (let i = 0, b = 0; i <= N / 2; i++) {
      const f = binHz(i)
      while (b < BANDS - 1 && centres[b + 1] <= f) b++
      const next = Math.min(b + 1, BANDS - 1)
      const mix = next === b ? 0 : Math.max(0, (f - centres[b]) / (centres[next] - centres[b]))
      const g = f < edges[0] * 0.9 || f > HIGH ? 0 : amp[b] * (1 - mix) + amp[next] * mix
      re[i] *= g; im[i] *= g
      if (i && i < N / 2) { re[N - i] = re[i]; im[N - i] = -im[i] }
    }
    fft(re, im, 1)
    for (let i = 0; i < N; i++) out[s + i] += re[i] * Math.sqrt(hann(i, N))
  }
  const y = out.slice(N / 2, N / 2 + n)
  const peak = y.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9)
  return y.map(v => v * 0.8 / peak)
}

// cells <-> 8 hex digits per row, for storage.
export const toHex = cells => Array.from(cells[0], (_, t) =>
  cells.reduce((v, row, b) => v + row[t] * 2 ** b, 0).toString(16).padStart(8, '0')).join('')

export function fromHex(hex) {
  if (!/^([0-9a-f]{8})+$/.test(hex)) throw new Error('That pattern is damaged.')
  const words = hex.match(/.{8}/g).map(w => parseInt(w, 16))
  return Array.from({ length: BANDS }, (_, b) => Uint8Array.from(words, w => Math.floor(w / 2 ** b) % 2))
}
