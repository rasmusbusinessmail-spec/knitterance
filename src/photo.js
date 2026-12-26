// A photo of the finished piece -> cells. The four corners only need to be roughly right:
// the frame's known stitches are used to find the row count, the direction and the exact grid.
import { BANDS, MAX_SECONDS, ROWS_PER_SEC, fft } from './codec.js'
import { WIDTH, frameCell } from './chart.js'

const MAX_HEIGHT = MAX_SECONDS * ROWS_PER_SEC + 2

// Unit square -> quad (corners in order: bottom-left, bottom-right, top-right, top-left).
export function project([a, b, c, d]) {
  const sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1]
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1]
  const det = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det
  return (u, v) => {
    const w = g * u + h * v + 1
    return [
      ((b[0] - a[0] + g * b[0]) * u + (d[0] - a[0] + h * d[0]) * v + a[0]) / w,
      ((b[1] - a[1] + g * b[1]) * u + (d[1] - a[1] + h * d[1]) * v + a[1]) / w
    ]
  }
}

function sample({ data, width, height }, map, u, v, du, dv) {
  let r = 0, g = 0, b = 0
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const [x, y] = map(u + i * du, v + j * dv)
    const p = 4 * (Math.min(height - 1, Math.max(0, Math.round(y))) * width + Math.min(width - 1, Math.max(0, Math.round(x))))
    r += data[p]; g += data[p + 1]; b += data[p + 2]
  }
  return [r / 9, g / 9, b / 9]
}

const cellAt = (image, map, r, c, height) =>
  sample(image, map, (c + 0.5) / WIDTH, (r + 0.5) / height, 0.25 / WIDTH, 0.25 / height)

// How clearly the two checkered edges alternate. Comparing each stitch only with its neighbours
// cancels shadows; a wrong row count or direction makes the alternation cancel itself out.
function frameScore(image, quad, height) {
  const map = project(quad), diffs = [[], []], sum = [[0, 0, 0], [0, 0, 0]], count = [0, 0]
  const edges = [
    Array.from({ length: height }, (_, r) => [r, WIDTH - 1]),
    Array.from({ length: WIDTH }, (_, c) => [height - 1, c])
  ]
  edges.forEach((edge, side) => {
    const seen = edge.map(([r, c]) => cellAt(image, map, r, c, height))
    seen.forEach((p, i) => {
      const colour = i % 2 ? 0 : 1
      count[colour]++
      p.forEach((v, k) => { sum[colour][k] += v })
      if (i && i < seen.length - 1) diffs[side].push(p.map((v, k) => (colour ? 1 : -1) * (v - (seen[i - 1][k] + seen[i + 1][k]) / 2)))
    })
  })
  const average = list => [0, 1, 2].map(k => list.reduce((a, d) => a + d[k], 0) / list.length)
  const axis = average(diffs.map(average)), power = axis.reduce((a, v) => a + v * v, 0)
  // Judged by the worse of the two edges, so a long side cannot outvote a misplaced short one.
  const alternation = Math.min(...diffs.map(list => {
    const along = average(list).reduce((a, v, k) => a + v * axis[k], 0) / Math.sqrt(power + 1)
    const spread = list.reduce((a, d) => a + d.reduce((q, v, k) => q + (v - axis[k]) ** 2, 0), 0) / list.length
    return Math.max(0, along) ** 2 / (spread + 30)
  }))
  const mean = sum.map((s, i) => s.map(v => v / count[i]))
  // The two solid edges must lie on solid stitches; this is what pins the bottom-left corner.
  const edgeColour = (r, c) => {
    const t = cellAt(image, map, r, c, height).reduce((a, v, k) => a + (v - mean[0][k]) * axis[k], 0) / (power + 1)
    return Math.min(1, Math.max(0, t))
  }
  let left = 0, bottom = 0
  for (let r = 0; r < height; r++) left += edgeColour(r, 0) / height
  for (let c = 0; c < WIDTH; c++) bottom += edgeColour(0, c) / WIDTH
  return { score: alternation * Math.min(left, bottom) ** 2, mean }
}

// Nudge single corners, whole sides and the whole grid for as long as the frame fits better.
const GROUPS = [[0, 1, 2, 3], [0, 1], [1, 2], [2, 3], [3, 0], [0], [1], [2], [3]]
function refine(image, quad, height) {
  let best = frameScore(image, quad, height).score
  quad = quad.map(p => [...p])
  const cell = Math.min(Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]) / WIDTH,
    Math.hypot(quad[1][0] - quad[2][0], quad[1][1] - quad[2][1]) / height)
  for (let step = cell / 2; step > cell * 0.05; step /= 2) {
    for (let moved = true, n = 0; moved && n < 5; n++) {
      moved = false
      for (const group of GROUPS) for (const k of [0, 1]) for (const d of [step, -step]) {
        for (const i of group) quad[i][k] += d
        const { score } = frameScore(image, quad, height)
        if (score > best) { best = score; moved = true } else for (const i of group) quad[i][k] -= d
      }
    }
  }
  return { quad, height, score: best }
}

// The frame alone can still fit while the bottom-left corner slides along an edge, because nothing
// chequered touches it. A grid that is off cuts through stitches, so the samples inside a cell disagree.
function blurriness(image, quad, height, axis) {
  const map = project(quad)
  let total = 0
  for (let r = 0; r < height; r++) for (let c = 0; c < WIDTH; c++) {
    let sum = 0, squares = 0
    for (const i of [0.2, 0.5, 0.8]) for (const j of [0.2, 0.5, 0.8]) {
      const v = sample(image, map, (c + i) / WIDTH, (r + j) / height, 0, 0).reduce((a, q, k) => a + q * axis[k], 0)
      sum += v; squares += v * v
    }
    total += squares - sum * sum / 9
  }
  return total
}

function settle(image, { quad, height, score }) {
  const { mean } = frameScore(image, quad, height), axis = mean[1].map((v, k) => v - mean[0][k])
  const up = quad[3].map((v, k) => (v - quad[0][k]) / height), along = quad[1].map((v, k) => (v - quad[0][k]) / WIDTH)
  let best = { quad, height, score, blur: blurriness(image, quad, height, axis) }
  const consider = next => {
    const fit = frameScore(image, next, height).score
    if (fit < score * 0.6) return
    const blur = blurriness(image, next, height, axis)
    if (blur < best.blur) best = { quad: next, height, score: fit, blur }
  }
  for (let j = -4; j <= 4; j += 0.5) for (let i = -1; i <= 1; i += 0.5) {
    consider([quad[0].map((v, k) => v + up[k] * j + along[k] * i), ...quad.slice(1)])
  }
  for (const step of [0.25, 0.12]) for (const corner of [0, 1, 2, 3]) for (const way of [up, along]) for (const d of [step, -step]) {
    consider(best.quad.map((p, i) => i === corner ? p.map((v, k) => v + way[k] * d) : p))
  }
  return best
}

// Along one side of the roughly marked piece, find the strongest regular alternation.
// side(s, o) gives the point at fraction s along the side, o sideways. Going through the marked
// corners' perspective keeps the stitches evenly spaced even when the photo is taken at an angle.
const POINTS = 1024, PADDED = 4096
function findTrack(image, map, side, sideways, axis, [fewest, most]) {
  let best = { power: 0 }
  // Badly marked corners also bend the spacing a little: s is stretched by bend * s * (1 - s).
  const follow = (a, b, bend) => {
    const line = s => side(s + bend * s * (1 - s), (a + (b - a) * s) * sideways)
    const re = new Float64Array(PADDED), im = new Float64Array(PADDED)
    let mean = 0, energy = 0
    for (let i = 0; i < POINTS; i++) {
      re[i] = sample(image, map, ...line((i + 0.5) / POINTS), 0, 0).reduce((t, v, k) => t + v * axis[k], 0)
      mean += re[i] / POINTS
    }
    for (let i = 0; i < POINTS; i++) { re[i] -= mean; energy += re[i] ** 2 }
    fft(re, im)
    // half a cycle per stitch
    const bin = stitches => Math.round(stitches / 2 * PADDED / POINTS)
    for (let i = bin(fewest); i <= bin(most); i++) {
      const power = (re[i] ** 2 + im[i] ** 2) / (energy + 50 * POINTS) // share of all the variation there
      if (power > best.power) best = { power, line, a, b, bend, cycles: i * POINTS / PADDED, phase: Math.atan2(im[i], re[i]) }
    }
  }
  for (let a = -2; a <= 2.5; a += 0.5) for (let b = -2; b <= 2.5; b += 0.5) follow(a, b, 0)
  if (!best.power) return null
  for (let round = 0; round < 2; round++) {
    const { a, b } = best
    for (let bend = -0.09; bend < 0.1; bend += 0.015) follow(a, b, bend)
    const { bend } = best
    for (const i of [-0.5, 0, 0.5]) for (const j of [-0.5, 0, 0.5]) follow(best.a + i, best.b + j, bend)
  }
  const pitch = 0.5 / best.cycles
  const zero = -best.phase / (2 * Math.PI * best.cycles) + 0.5 / POINTS // the centre of some stitch
  // stitch edges close to the given end of the side
  const near = (s, reach) => {
    const k = Math.round((s - zero) / pitch - 0.5)
    return Array.from({ length: 2 * reach + 1 }, (_, i) => (k + i - reach + 0.5) * pitch + zero)
  }
  return { line: best.line, near, pitch, power: best.power }
}

// The colour direction in which the marked area varies most.
function colourAxis(image, map) {
  const px = []
  for (let u = 0.02; u < 1; u += 0.024) for (let v = 0.02; v < 1; v += 0.012) px.push(sample(image, map, u, v, 0, 0))
  const mean = [0, 1, 2].map(k => px.reduce((a, p) => a + p[k], 0) / px.length)
  let axis = [1, 0.9, 1.1]
  for (let i = 0; i < 20; i++) {
    const next = [0, 0, 0]
    for (const p of px) {
      const d = p.reduce((a, v, k) => a + (v - mean[k]) * axis[k], 0)
      p.forEach((v, k) => { next[k] += d * (v - mean[k]) })
    }
    const len = Math.hypot(...next) || 1
    axis = next.map(v => v / len)
  }
  return axis
}

// The two checkered edges for one orientation of the marked corners, and how regular they look.
function findTracks(image, rough) {
  const map = project(rough), axis = colourAxis(image, map)
  // A row is between 0.45 and 1.6 times as tall as a stitch is wide, whatever the craft.
  const long = Math.hypot(rough[2][0] - rough[1][0], rough[2][1] - rough[1][1]) + Math.hypot(rough[3][0] - rough[0][0], rough[3][1] - rough[0][1])
  const wide = Math.hypot(rough[1][0] - rough[0][0], rough[1][1] - rough[0][1]) + Math.hypot(rough[2][0] - rough[3][0], rough[2][1] - rough[3][1])
  const rows = WIDTH * long / wide
  const right = rows / 0.45 > 12 && findTrack(image, map, (s, o) => [1 - o, s], 1 / WIDTH, axis, [Math.max(10, rows / 1.6), Math.min(MAX_HEIGHT + 8, rows / 0.45)])
  const top = right && findTrack(image, map, (s, o) => [s, 1 - o], right.pitch, axis, [WIDTH - 6, WIDTH + 6])
  return { map, right, top, power: top ? right.power * top.power : 0 }
}

// Grids worth trying: the tracks fix three corners up to a whole number of stitches.
// The bottom-left corner touches neither track, so it is searched around where it was marked.
function candidates(image, { map, right, top }) {
  const found = []
  for (const low of right.near(0, 3)) for (const high of right.near(1, 3)) {
    const height = Math.round((high - low) / right.pitch)
    if (height % 2 || height < 12 || height > MAX_HEIGHT) continue
    for (const start of top.near(0, 2)) {
      const end = start + WIDTH * top.pitch
      if (Math.abs(end - 1) > 0.12) continue
      // The tracks run through stitch centres; the corners sit half a stitch further out.
      const topRight = [(top.line(end)[0] + right.line(high)[0] + top.pitch / 2) / 2, (right.line(high)[1] + top.line(end)[1] + right.pitch / 2) / 2]
      const others = [[right.line(low)[0] + top.pitch / 2, right.line(low)[1]], topRight, [top.line(start)[0], top.line(start)[1] + right.pitch / 2]].map(p => map(...p))
      for (let i = -2; i <= 2; i++) for (let j = -3; j <= 3; j++) {
        const quad = [map(i * top.pitch, j * right.pitch), ...others]
        found.push({ quad, height, score: frameScore(image, quad, height).score })
      }
    }
  }
  return found
}

// Light falls off across a photo, so each colour gets its own smooth surface (1, u, v, uv, u², v²).
const basis = (u, v) => [1, u, v, u * v, u * u, v * v]
function fitSurface(points) {
  const n = 6, m = Array.from({ length: n }, () => new Float64Array(n + 1))
  for (const [u, v, z] of points) {
    const q = basis(u, v)
    for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) m[i][j] += q[i] * q[j]; m[i][n] += q[i] * z }
  }
  for (let i = 0; i < n; i++) m[i][i] += 1e-3
  for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) {
    const f = m[k][i] / m[i][i]
    for (let j = i; j <= n; j++) m[k][j] -= f * m[i][j]
  }
  const w = new Float64Array(n)
  for (let i = n - 1; i >= 0; i--) {
    w[i] = m[i][n]
    for (let j = i + 1; j < n; j++) w[i] -= m[i][j] * w[j]
    w[i] /= m[i][i]
  }
  return (u, v) => basis(u, v).reduce((a, q, i) => a + q * w[i], 0)
}

// image: {data (RGBA), width, height}; corners: four [x, y] in order around the piece, any start.
export function readPhoto(image, corners) {
  const area = corners.reduce((a, p, i) => a + p[0] * corners[(i + 1) % 4][1] - corners[(i + 1) % 4][0] * p[1], 0)
  const around = area < 0 ? corners : [...corners].reverse() // counter-clockwise on screen = bottom-left first
  const tries = [0, 1, 2, 3].map(turn => findTracks(image, around.map((_, i) => around[(i + turn) % 4])))
    .filter(t => t.power).sort((a, b) => b.power - a.power).slice(0, 2).flatMap(t => candidates(image, t))
  if (!tries.length) return null
  tries.sort((a, b) => b.score - a.score)
  // Unrefined scores are rough, so give every row count near the top a fair chance.
  const perHeight = new Map()
  const shortlist = tries.filter(t => {
    const n = perHeight.get(t.height) ?? 0
    perHeight.set(t.height, n + 1)
    return n < 3
  }).slice(0, 24)
  // The best fit for each row count; when several suit the frame, the one that reads it back without mistakes wins.
  const fitted = new Map()
  for (const t of shortlist) {
    const fit = refine(image, t.quad, t.height)
    if (fit.score > (fitted.get(fit.height)?.score ?? 0)) fitted.set(fit.height, fit)
  }
  const finalists = [...fitted.values()].sort((a, b) => b.score - a.score).filter((f, i, all) => i < 3 && f.score > all[0].score * 0.2)
  if (!finalists.length || finalists[0].score < 1) return null
  const best = finalists.map(f => readGrid(image, settle(image, f))).reduce((a, b) => b.frameMatch > a.frameMatch ? b : a)
  return best.frameMatch < 0.8 ? null : best
}

// The two colours on a fitted grid, and how well the known frame came through.
function readGrid(image, { quad, height }) {
  const map = project(quad), { mean } = frameScore(image, quad, height)
  const axis = mean[1].map((v, k) => v - mean[0][k]), len = axis.reduce((a, v) => a + v * v, 0)
  const z = Array.from({ length: height }, (_, r) => Float64Array.from({ length: WIDTH }, (_, c) =>
    cellAt(image, map, r, c, height).reduce((a, v, k) => a + (v - mean[0][k]) * axis[k], 0) / len))
  let unsure = 0, bits = z.map(row => row.map(v => v > 0.5 ? 1 : 0))
  for (let pass = 0; pass < 6; pass++) {
    const surfaces = [0, 1].map(colour => fitSurface(z.flatMap((row, r) => [...row].flatMap((v, c) =>
      (frameCell(r, c, height) ?? bits[r][c]) === colour ? [[c / WIDTH, r / height, v]] : []))))
    unsure = 0
    bits = z.map((row, r) => row.map((v, c) => {
      const low = surfaces[0](c / WIDTH, r / height), high = surfaces[1](c / WIDTH, r / height), t = (v - low) / (high - low)
      if (t > 0.25 && t < 0.75) unsure++
      return t > 0.5 ? 1 : 0
    }))
  }
  let wrong = 0, known = 0
  for (let r = 0; r < height; r++) for (let c = 0; c < WIDTH; c++) {
    const f = frameCell(r, c, height)
    if (f !== undefined) { known++; wrong += f !== bits[r][c] }
  }
  return {
    cells: Array.from({ length: BANDS }, (_, b) => Uint8Array.from({ length: height - 2 }, (_, t) => bits[t + 1][b + 1])),
    corners: quad, frameMatch: 1 - wrong / known, unsure: unsure / (height * WIDTH)
  }
}
