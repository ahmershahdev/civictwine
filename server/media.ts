import { connect } from 'node:net'
import sharp from 'sharp'
import { check, Failure } from './db'
let pending = 0
export async function screen(data: string, port = 3310) {
  check(pending < 2, 429, 'Image processing is busy. Try again.')
  pending++
  try {
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(data)
    check(match, 400, 'Choose a JPEG, PNG or WebP image.')
    const bytes = Buffer.from(match[2], 'base64')
    check(bytes.length <= 2000000, 413, 'Choose a photo under 2 MB.')
    await new Promise<void>((resolve, reject) => {
      const sock = connect({ host: process.env.CLAM_HOST, port })
      const stop = () => {
        sock.destroy()
        reject(new Failure(503, 'Image scanner is unavailable. Try again without a photo.'))
      }
      sock.setTimeout(8000, stop).on('error', stop).on('end', stop)
      sock.once('connect', () => {
        const size = Buffer.alloc(4)
        size.writeUInt32BE(bytes.length)
        sock.end(Buffer.concat([Buffer.from('zINSTREAM\0'), size, bytes, Buffer.alloc(4)]))
      })
      let response = ''
      sock.on('data', (chunk) => {
        response += chunk.toString()
        if (response.includes('\0')) {
          sock.destroy()
          if (response === 'stream: OK\0') resolve()
          else reject(new Failure(400, 'Image rejected by scanner.'))
        }
      })
    })
    try {
      const image = sharp(bytes, { limitInputPixels: 16000000, failOn: 'warning' })
      const meta = await image.metadata()
      check(meta.format === match[1] && (!meta.pages || meta.pages === 1), 400)
      return await image
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 83 })
        .toBuffer()
    } catch {
      throw new Failure(400, 'Unsupported or damaged image.')
    }
  } finally {
    pending--
  }
}
