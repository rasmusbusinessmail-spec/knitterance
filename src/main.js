import '@fontsource-variable/bricolage-grotesque'
import './style.css'
import { encode, decode, toHex, fromHex, trimSilence, SR, MAX_SECONDS } from './codec.js'
import { toChart, rowText, WIDTH } from './chart.js'
import { drawBand, drawKnit, drawPrint, finishedSize } from './draw.js'
import { toSamples, play, stop, record } from './audio.js'
import * as db from './backend.js'

const $ = id => document.getElementById(id)
const COLOURS = ['#f3f1ea', '#e0382c']
const say = (id, text) => { $(id).textContent = text }
const guard = (id, work) => async event => {
  event?.preventDefault?.()
  try { await work(event) } catch (error) { say(id, error.message) }
}

// --- The piece on screen -------------------------------------------------------------------

let piece // { title, words, cells, colours, row_done, id?, share_id?, recording? }
let chart
const blank = { title: '', words: '', colours: COLOURS, row_done: 0 }

function show(next) {
  stop()
  piece = { ...blank, ...next }
  chart = toChart(piece.cells)
  $('title').value = piece.title; $('words').value = piece.words
  $('colour-a').value = piece.colours[0]; $('colour-b').value = piece.colours[1]
  $('original').hidden = !piece.recording
  say('revealed', ''); say('save-status', '')
  paint(); showRow(); showSharing()
}

function paint() {
  const size = Math.max(9, Math.ceil(2 * innerWidth / chart.length))
  drawBand($('band'), chart, piece.colours, size)
  $('band-box').style.aspectRatio = `${$('band').width} / ${$('band').height}`
  $('band-box').style.minWidth = `${chart.length * 5}px`
  const { width, length } = finishedSize(chart)
  say('facts', `${WIDTH} stitches, ${chart.length} rows. Knitted, that is about ${width} by ${length} cm.`)
}

function progress(at) { // 0..1 while playing, null when done
  const ahead = $('ahead')
  ahead.hidden = at === null
  if (at === null) return
  ahead.style.left = `${100 * (1 + at * (chart.length - 2)) / chart.length}%`
  const wrap = document.querySelector('.band-wrap'), spare = wrap.scrollWidth - wrap.clientWidth
  if (spare > 0) wrap.scrollLeft = spare * at
}

$('play').onclick = guard('revealed', () => play(decode(piece.cells), progress))
$('original').onclick = guard('revealed', () => play(piece.recording, progress))
$('reveal').onclick = () => say('revealed', `“${piece.words}”`)
for (const [i, id] of ['colour-a', 'colour-b'].entries()) {
  $(id).oninput = () => { piece.colours = piece.colours.with(i, $(id).value); paint() }
}
$('title').oninput = () => { piece.title = $('title').value }
$('words').oninput = () => { piece.words = $('words').value }

// --- Row counter ---------------------------------------------------------------------------

function showRow() {
  const next = Math.min(piece.row_done, chart.length - 1)
  const finished = piece.row_done >= chart.length
  say('row-number', next + 1); say('row-total', chart.length)
  say('row-text', finished ? 'Every row is done. Bind off, then let it speak.' : rowText(chart[next], next + 1))
  $('next-row').disabled = finished
  $('previous-row').disabled = piece.row_done === 0
}
const step = by => guard('save-status', async () => {
  const mine = piece
  mine.row_done += by; showRow()
  if (!mine.id) return
  // One save at a time, always with the newest count, so quick clicks cannot overtake each other.
  mine.saving = (mine.saving ?? Promise.resolve()).catch(() => {}).then(() => db.changePiece(mine.id, { row_done: mine.row_done }))
  await mine.saving
})
$('next-row').onclick = step(1)
$('previous-row').onclick = step(-1)

// --- Making one ----------------------------------------------------------------------------

async function make(arrayBuffer, details = {}) {
  const raw = await toSamples(arrayBuffer).catch(() => { throw new Error('That file could not be read as sound. Try an mp3, m4a or wav file.') })
  const recording = trimSilence(raw)
  const cells = encode(recording)
  if (!cells) throw new Error('There was no voice to hear in that. Try again, closer to the microphone.')
  show({ ...details, cells, recording })
  if (recording.length >= MAX_SECONDS * SR) say('status', `Only the first ${MAX_SECONDS} seconds fit in one chart.`)
}

const example = async () => make(await (await fetch('/example.wav')).arrayBuffer(),
  { title: 'Proud of you', words: 'We are so proud of you today.' })

$('example').onclick = guard('status', async () => { say('status', ''); await example() })
$('file').onchange = guard('status', async () => {
  const [file] = $('file').files
  if (!file) return
  say('status', ''); $('file').value = ''
  await make(await file.arrayBuffer())
})

let finish
$('record').onclick = guard('status', async () => {
  if (finish) return finish()
  stop()
  finish = () => {}
  try {
    finish = await record(guard('status', async sound => {
      finish = undefined
      $('record').textContent = 'Record a sentence'
      say('status', '')
      await make(sound)
    }))
  } catch {
    finish = undefined
    throw new Error('The microphone is blocked. Allow it in your browser, or use a sound file instead.')
  }
  $('record').textContent = 'Stop recording'
  say('status', `Speak now. You have ${MAX_SECONDS} seconds.`)
})

$('print-button').onclick = () => { drawPrint($('print'), { ...piece, title: piece.title || 'A knitted voice' }, chart); print() }

// --- Saving and sharing --------------------------------------------------------------------

const toRow = p => ({ title: p.title, words: p.words, bits: toHex(p.cells), colour_a: p.colours[0], colour_b: p.colours[1], row_done: p.row_done })
const fromRow = ({ bits, colour_a, colour_b, ...rest }) => ({ ...rest, cells: fromHex(bits), colours: [colour_a, colour_b] })

$('details').onsubmit = guard('save-status', async () => {
  const mine = piece
  if (!await db.user()) {
    waiting = mine
    location.hash = '#/pieces'
    return
  }
  await save(mine)
  if (piece === mine) { showSharing(); say('save-status', 'Saved.') }
})
let waiting // a piece made before signing in, saved as soon as there is an account

async function save(p) {
  const row = p.id ? await db.changePiece(p.id, toRow(p)) : await db.addPiece(toRow(p))
  p.id = row.id
}

const shareLink = id => `${location.origin}/#/p/${id}`
function showSharing() {
  $('share').hidden = !piece.id
  $('share').textContent = piece.share_id ? 'Stop sharing' : 'Share a link'
}
$('share').onclick = guard('save-status', async () => {
  const mine = piece, share_id = mine.share_id ? null : crypto.randomUUID()
  await db.changePiece(mine.id, { share_id })
  mine.share_id = share_id
  if (piece !== mine) return
  showSharing()
  if (!share_id) return say('save-status', 'The link no longer works.')
  const copied = await navigator.clipboard?.writeText(shareLink(share_id)).then(() => true, () => false)
  say('save-status', `${copied ? 'Link copied' : 'Send this link'}: ${shareLink(share_id)}`)
})

// --- My pieces -----------------------------------------------------------------------------

const element = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...children)
  return el
}

const resetToken = () => new URLSearchParams(location.search).get('token')

function signInForm() {
  const status = element('p', { id: 'account-status' }); status.setAttribute('role', 'status')
  const email = element('input', { type: 'email', required: true, autocomplete: 'email' })
  const password = element('input', { type: 'password', required: true, minLength: 8, autocomplete: 'current-password' })
  const enter = call => guard('account-status', async () => {
    if (!form.reportValidity()) return
    await call(email.value, password.value)
    if (waiting) { await save(waiting); waiting = undefined }
    await showPieces()
  })
  const form = element('form', { onsubmit: enter(db.signIn) },
    element('p', { textContent: waiting ? 'Sign in or make an account, and your piece is saved.' : 'Sign in to see the voices you have saved, on any device.' }),
    element('label', { textContent: 'Email ' }, email),
    element('label', { textContent: 'Password, at least 8 characters ' }, password),
    element('div', { className: 'actions' },
      element('button', { textContent: 'Sign in', className: 'main-action' }),
      element('button', { type: 'button', textContent: 'Make an account', onclick: enter(db.signUp) }),
      element('button', { type: 'button', textContent: 'Forgot the password', onclick: guard('account-status', async () => {
        if (!email.reportValidity()) return
        await db.forgotPassword(email.value)
        say('account-status', 'If that email has an account, a link is on its way.')
      }) })),
    status)
  return form
}

function newPasswordForm() {
  const status = element('p', { id: 'account-status' }); status.setAttribute('role', 'status')
  const password = element('input', { type: 'password', required: true, minLength: 8, autocomplete: 'new-password' })
  return element('form', { onsubmit: guard('account-status', async () => {
    await db.resetPassword(resetToken(), password.value)
    history.replaceState(null, '', '/#/pieces')
    await showPieces()
    say('account-status', 'Your new password is set. Sign in with it.')
  }) },
  element('label', { textContent: 'New password, at least 8 characters ' }, password),
  element('div', { className: 'actions' }, element('button', { textContent: 'Set the password', className: 'main-action' })), status)
}

async function showPieces() {
  $('piece-list').replaceChildren()
  if (resetToken()) return $('account').replaceChildren(newPasswordForm())
  const who = await db.user()
  if (!who) return $('account').replaceChildren(signInForm())
  const status = element('p', { id: 'account-status' }); status.setAttribute('role', 'status')
  $('account').replaceChildren(
    element('p', { textContent: `Signed in as ${who.email}.` }),
    element('button', { textContent: 'Sign out', onclick: guard('account-status', async () => { await db.signOut(); await showPieces() }) }), status)
  const rows = await db.listPieces()
  if (!rows.length) say('account-status', 'Nothing saved yet. Make a piece, then press Save to my pieces.')
  $('piece-list').replaceChildren(...rows.map(row => {
    const saved = fromRow(row), grid = toChart(saved.cells), canvas = element('canvas')
    drawBand(canvas, grid, saved.colours, 5)
    canvas.setAttribute('aria-hidden', 'true')
    const remove = element('button', { textContent: 'Delete' })
    remove.onclick = guard('account-status', async () => {
      if (remove.dataset.sure) { await db.deletePiece(row.id); return showPieces() }
      remove.dataset.sure = 'yes'; remove.textContent = 'Delete for good?'
    })
    return element('li', {},
      element('button', { className: 'open', onclick: () => { opened = saved; location.hash = '#/' } },
        canvas, element('strong', { textContent: saved.title }),
        element('span', { textContent: `Row ${saved.row_done} of ${grid.length} done` })),
      remove)
  }))
}
let opened // a saved piece on its way to the Make page

// --- Listening to a photo ------------------------------------------------------------------

let photo, corners, reader
const HANDLES = ['First corner', 'Second corner', 'Third corner', 'Fourth corner']

function loadPhoto(source, width, height, marks = [[0.15, 0.85], [0.85, 0.85], [0.85, 0.15], [0.15, 0.15]]) {
  const scale = Math.min(1, 1400 / Math.max(width, height)), canvas = $('photo-canvas')
  canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale)
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  photo = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
  corners = marks.map(([x, y]) => [x * canvas.width, y * canvas.height])
  $('photo-area').hidden = $('read').hidden = false
  $('read').classList.add('main-action'); $('photo').parentElement.classList.remove('main-action')
  $('piece').hidden = true
  say('photo-status', 'Drag the dots to the corners of the chart, then read the stitches.')
  placeHandles()
}

function placeHandles() {
  $('photo-area').querySelectorAll('button, svg').forEach(el => el.remove())
  const { width, height } = photo
  const outline = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  outline.setAttribute('viewBox', `0 0 ${width} ${height}`)
  const line = document.createElementNS(outline.namespaceURI, 'polygon')
  outline.append(line)
  const update = () => {
    line.setAttribute('points', corners.join(' '))
    dots.forEach((dot, i) => { dot.style.left = `${100 * corners[i][0] / width}%`; dot.style.top = `${100 * corners[i][1] / height}%` })
  }
  const move = (i, x, y) => { corners[i] = [Math.min(width, Math.max(0, x)), Math.min(height, Math.max(0, y))]; update() }
  const dots = corners.map((_, i) => {
    const dot = element('button', { className: 'dot', ariaLabel: `${HANDLES[i]}, move with the arrow keys` })
    dot.onpointerdown = e => dot.setPointerCapture(e.pointerId)
    dot.onpointermove = e => {
      if (!dot.hasPointerCapture(e.pointerId)) return
      const box = $('photo-canvas').getBoundingClientRect()
      move(i, (e.clientX - box.left) / box.width * width, (e.clientY - box.top) / box.height * height)
    }
    dot.onkeydown = e => {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      if (!by) return
      e.preventDefault()
      const far = e.shiftKey ? 1 : 6
      move(i, corners[i][0] + by[0] * far, corners[i][1] + by[1] * far)
    }
    return dot
  })
  $('photo-area').append(outline, ...dots)
  update()
}

$('photo').onchange = guard('photo-status', async () => {
  const [file] = $('photo').files
  if (!file) return
  $('photo').value = ''
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That picture could not be opened. Try a jpg or png.') })
  loadPhoto(bitmap, bitmap.width, bitmap.height)
})

$('example-photo').onclick = guard('photo-status', async () => {
  const picture = new Image(); picture.src = '/example-photo.jpg'
  await picture.decode()
  loadPhoto(picture, picture.naturalWidth, picture.naturalHeight, [[0.225, 0.905], [0.735, 0.915], [0.715, 0.078], [0.29, 0.075]])
  say('photo-status', 'This picture is drawn, not a real photo, and its dots are already close. Read the stitches.')
})

$('read').onclick = guard('photo-status', async () => {
  say('photo-status', 'Counting stitches…')
  $('read').disabled = true
  reader ??= new Worker(new URL('./photo-worker.js', import.meta.url), { type: 'module' })
  try {
    const found = await new Promise((resolve, reject) => {
      reader.onmessage = e => resolve(e.data)
      reader.onerror = () => reject(new Error('The photo could not be read. Reload the page and try again.'))
      reader.postMessage({ image: { data: photo.data, width: photo.width, height: photo.height }, corners })
    })
    if (!found) throw new Error('The frame could not be found. Put the dots on the corners of the chequered frame, or take a sharper photo from straight above.')
    corners = found.corners; placeHandles()
    show({ cells: found.cells })
    $('piece').hidden = false; $('maker').hidden = true; $('reveal').hidden = true
    // Above 6% the simulated photos started to come back with audible mistakes (tools/photos.js).
    say('photo-status', `Read ${chart.length} rows.` + (found.unsure > 0.06 || found.frameMatch < 0.98
      ? ' Some stitches were hard to tell apart, so the sound may be rough. Flatten the piece, or take the photo in even light.' : ''))
    $('play').focus()
  } finally { $('read').disabled = false }
})

// --- Pages ---------------------------------------------------------------------------------

async function route() {
  stop()
  const [, page = '', share] = location.hash.split('/')
  const shared = page === 'p'
  for (const id of ['intro', 'listen', 'pieces']) $(id).hidden = id !== (page || 'intro')
  $('piece').hidden = Boolean(page) // a shared piece is shown once it has loaded
  $('maker').hidden = shared
  $('shared-title').hidden = $('reveal').hidden = !shared
  document.querySelectorAll('nav a').forEach(a => a.toggleAttribute('aria-current', a.hash === (location.hash || '#/')))
  if (page === 'pieces') { $('account').replaceChildren(element('p', { id: 'account-status', textContent: 'Checking sign-in…' })); await guard('account-status', showPieces)() }
  if (!page) {
    if (opened) { show(opened); opened = undefined }
    else if (!piece || $('intro').dataset.fresh !== 'no') await guard('status', example)()
    $('intro').dataset.fresh = 'no'
  }
  if (shared) {
    const here = location.hash
    try {
      const row = await db.sharedPiece(share)
      if (location.hash !== here) return
      if (!row) throw new Error('This voice is no longer shared.')
      show(fromRow(row))
      say('shared-title', piece.title)
      $('reveal').hidden = !piece.words
      $('piece').hidden = false
      $('intro').dataset.fresh = 'yes'
    } catch (error) { if (location.hash !== here) return; $('pieces').hidden = false; $('account').replaceChildren(element('p', { textContent: error.message })) }
  }
}
addEventListener('hashchange', route)
addEventListener('resize', () => { if (!$('piece').hidden) paint() })
if (resetToken()) location.hash = '#/pieces'
route()
