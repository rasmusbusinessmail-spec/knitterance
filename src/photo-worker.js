import { readPhoto } from './photo.js'
onmessage = ({ data: { image, corners } }) => postMessage(readPhoto(image, corners))
