import { WIDTH, rowText } from './chart.js'

// One knit stitch: two leaves meeting at the bottom. (x, y) is the top left of its cell.
function stitch(g, x, y, w, h) {
  const lean = w * 0.42
  g.beginPath()
  for (const side of [-1, 1]) {
    const cx = x + w / 2, top = y - h * 0.25, low = y + h * 0.95
    g.moveTo(cx, low)
    g.quadraticCurveTo(cx + side * lean * 0.1, y + h * 0.2, cx + side * lean, top)
    g.quadraticCurveTo(cx + side * lean * 1.25, y + h * 0.5, cx, low)
  }
  g.fill()
}

const darker = (hex, f) => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * f)).join()})`

export function drawKnit(canvas, chart, colours, w, h) {
  canvas.width = chart[0].length * w; canvas.height = chart.length * h
  const g = canvas.getContext('2d')
  g.fillStyle = darker(colours[0], 0.62)
  g.fillRect(0, 0, canvas.width, canvas.height)
  chart.forEach((row, r) => row.forEach((v, c) => {
    g.fillStyle = darker(colours[v], 0.92 + 0.08 * ((r * 7 + c * 13) % 5) / 4)
    stitch(g, c * w, (chart.length - 1 - r) * h, w, h)
  }))
}

// The same fabric on its side, so time runs left to right.
export function drawBand(canvas, chart, colours, size) {
  const upright = document.createElement('canvas')
  drawKnit(upright, chart, colours, size * 1.2, size)
  canvas.width = upright.height; canvas.height = upright.width
  const g = canvas.getContext('2d')
  // Row 0 (bottom) goes to the left edge, the lowest pitch (left) to the bottom.
  g.setTransform(0, -1, -1, 0, canvas.width, canvas.height)
  g.drawImage(upright, 0, 0)
}

const ROWS_PER_PAGE = 50

export function drawPrint(target, { title, words, colours }, chart) {
  target.replaceChildren()
  const add = (tag, text, parent = target) => {
    const el = document.createElement(tag); el.textContent = text; parent.append(el); return el
  }
  add('h1', title)
  if (words) add('p', `It says: “${words}”`)
  const size = finishedSize(chart)
  add('p', `${WIDTH} stitches and ${chart.length} rows. About ${size.width} × ${size.length} cm in yarn that gives 22 stitches and 28 rows to 10 cm.`)
  add('p', `A is the background yarn (${colours[0]}). B is the voice (${colours[1]}). Pick two yarns that look clearly different in a black and white photo.`)
  add('p', 'Work in stocking stitch. Odd rows are right-side rows and are read right to left; even rows are wrong-side rows and are read left to right. Add at least two edge stitches in A on both sides, and two rows of A before and after, so the frame stands clear. Some stretches of one colour are long: catch the yarn behind every four or five stitches, or work the chart in double knitting.')
  add('p', 'Keep the frame exactly as drawn. The solid left and bottom edges and the chequered right and top edges are how a photo is read back into sound.')
  for (let from = 0; from < chart.length; from += ROWS_PER_PAGE) {
    const part = chart.slice(from, from + ROWS_PER_PAGE), cell = 26, pad = 60
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d')
    canvas.width = WIDTH * cell + 2 * pad; canvas.height = part.length * cell * 0.8 + 10
    g.font = '18px sans-serif'; g.textBaseline = 'middle'; g.strokeStyle = '#999'
    part.forEach((row, r) => {
      const y = (part.length - 1 - r) * cell * 0.8 + 5, number = from + r + 1
      row.forEach((v, c) => {
        g.fillStyle = v ? '#222' : '#fff'
        g.fillRect(pad + c * cell, y, cell, cell * 0.8); g.strokeRect(pad + c * cell, y, cell, cell * 0.8)
      })
      g.fillStyle = '#000'
      g.textAlign = number % 2 ? 'left' : 'right'
      g.fillText(number, number % 2 ? pad + WIDTH * cell + 8 : pad - 8, y + cell * 0.4)
    })
    target.append(canvas)
  }
  add('h2', 'Written rows')
  const list = add('ol', '')
  chart.forEach((row, r) => add('li', rowText(row, r + 1), list))
}

export const finishedSize = chart => ({ width: Math.round(WIDTH / 2.2), length: Math.round(chart.length / 2.8) })
