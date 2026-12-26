// Sends every test sentence through a chart and back. Writes 32-bit float samples for listen.py.
// node tools/decode-all.js <folder>
import { writeFileSync, mkdirSync } from 'node:fs'
import { encode, decode, trimSilence } from '../src/codec.js'
import { sentence } from './sentence.js'

const folder = process.argv[2]
mkdirSync(folder, { recursive: true })
for (let i = 0; i < 24; i++) writeFileSync(`${folder}/${i}.f32`, decode(encode(trimSilence(sentence(i)))))
