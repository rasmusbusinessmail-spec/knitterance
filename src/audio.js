import { SR, MAX_SECONDS } from './codec.js'

let context, playing
const ctx = () => (context ??= new AudioContext())

// Any recording or sound file -> one channel at 16 kHz.
export async function toSamples(arrayBuffer) {
  const sound = await ctx().decodeAudioData(arrayBuffer)
  const offline = new OfflineAudioContext(1, Math.ceil(Math.min(sound.duration, 60) * SR), SR)
  const node = new AudioBufferSourceNode(offline, { buffer: sound })
  node.connect(offline.destination); node.start()
  return (await offline.startRendering()).getChannelData(0)
}

export function stop() { playing?.stop(); playing = undefined }

// Calls onFrame with 0..1 while playing, then with null.
export async function play(samples, onFrame = () => {}) {
  stop()
  await ctx().resume()
  const buffer = ctx().createBuffer(1, samples.length, SR)
  buffer.copyToChannel(samples, 0)
  const node = new AudioBufferSourceNode(ctx(), { buffer })
  node.connect(ctx().destination)
  const start = ctx().currentTime
  let live = true
  node.onended = () => { live = false; onFrame(null) }
  const tick = () => {
    if (!live) return
    onFrame(Math.min(1, (ctx().currentTime - start) / buffer.duration))
    requestAnimationFrame(tick)
  }
  node.start(); playing = node; tick()
}

// Returns a function that ends the recording; done receives the encoded sound.
export async function record(done) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const recorder = new MediaRecorder(stream), parts = []
  recorder.ondataavailable = e => parts.push(e.data)
  recorder.onstop = async () => {
    clearTimeout(limit)
    stream.getTracks().forEach(t => t.stop())
    done(await new Blob(parts).arrayBuffer())
  }
  recorder.start()
  // A little longer than a chart can hold, because the quiet start is trimmed away.
  const limit = setTimeout(() => recorder.stop(), (MAX_SECONDS + 2) * 1000)
  return () => { if (recorder.state === 'recording') recorder.stop() }
}
