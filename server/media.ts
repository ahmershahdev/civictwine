import { connect } from 'node:net'
import sharp from 'sharp'
import { check, Failure } from './db'
import { encodedPhotoLimit, photoLimit } from '../shared/content'
let pending = 0

function matchesContainer(bytes: Buffer, format: string) {
  if (bytes.length < 16) return false
  if (format === 'jpeg')
    return bytes.readUIntBE(0, 3) === 0xffd8ff && bytes.readUInt16BE(bytes.length - 2) === 0xffd9
  if (format === 'png')
    return (
      bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
      bytes.subarray(-12).toString('hex') === '0000000049454e44ae426082'
    )
  return (
    bytes.toString('latin1', 0, 4) === 'RIFF' &&
    bytes.toString('latin1', 8, 12) === 'WEBP' &&
    bytes.readUInt32LE(4) === bytes.length - 8
  )
}
export async function screen(data: string, port = 3310) {
  check(pending < 2, 429, 'Image processing is busy. Try again.')
  pending++
  try {
    const sizeError = 'Choose a photo no larger than 2 MB.'
    check(data.length <= encodedPhotoLimit + 23, 413, sizeError)
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data)
    check(match, 400, 'Choose a JPEG, PNG or WebP image.')
    const bytes = Buffer.from(match[2], 'base64')
    check(bytes.length <= photoLimit, 413, sizeError)
    check(
      bytes.toString('base64') === match[2] && matchesContainer(bytes, match[1]),
      400,
      'Unsupported or damaged image.',
    )
    await new Promise<void>((resolve, reject) => {
      const sock = connect({ host: process.env.CLAM_HOST, port })
      const stop = () => {
        sock.destroy()
        reject(new Failure(503, 'Image scanner is unavailable. Try again without a photo.'))
      }
      const deadline = setTimeout(stop, 8000)
      sock
        .once('close', () => clearTimeout(deadline))
        .once('error', stop)
        .once('end', stop)
      sock.once('connect', () => {
        const size = Buffer.alloc(4)
        size.writeUInt32BE(bytes.length)
        sock.end(Buffer.concat([Buffer.from('zINSTREAM\0'), size, bytes, Buffer.alloc(4)]))
      })
      let response = ''
      sock.on('data', (chunk) => {
        response += chunk.toString()
        if (response.length > 1024) return stop()
        if (response.includes('\0')) {
          sock.destroy()
          if (response === 'stream: OK\0') resolve()
          else if (response.endsWith(' FOUND\0'))
            reject(new Failure(400, 'Image rejected by scanner.'))
          else stop()
        }
      })
    })
    try {
      const image = sharp(bytes, { limitInputPixels: 16000000, failOn: 'warning' })
      const meta = await image.metadata()
      check(meta.format === match[1] && (!meta.pages || meta.pages === 1), 400)
      const output = await image
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 83 })
        .toBuffer()
      check(output.length <= photoLimit, 413, sizeError)
      return output
    } catch (error) {
      if (error instanceof Failure && error.statusCode === 413) throw error
      throw new Failure(400, 'Unsupported or damaged image.')
    }
  } finally {
    pending--
  }
}
