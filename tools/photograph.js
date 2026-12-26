import { WIDTH } from '../src/chart.js'
import { project } from '../src/photo.js'

// Photograph a chart: perspective, uneven light, stitch texture, bulging fabric, noise.
export function photograph(chart, { quad, light = 0.4, noise = 25, bulge = 0, phase = 0, seed = 7, w = 900, h = 1300 }) {
  const H = chart.length, data = new Uint8ClampedArray(w * h * 4)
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
    u += bulge * Math.sin(Math.PI * v) * Math.sin(2 * Math.PI * u + phase)
    const inside = u >= 0 && u < 1 && v >= 0 && v < 1
    const on = inside && chart[Math.floor(v * H)][Math.floor(u * WIDTH)]
    const stitch = inside ? 0.8 + 0.2 * Math.abs(Math.sin(Math.PI * u * WIDTH)) : 1
    const shade = (1 - light * (x / w * 0.6 + y / h * 0.4)) * stitch
    const rgb = !inside ? [140, 110, 90] : on ? [224, 56, 44] : [243, 241, 234]
    rgb.forEach((q, k) => { data[4 * (y * w + x) + k] = q * shade + rnd() * noise })
  }
  return { data, width: w, height: h }
}
