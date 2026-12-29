import { createServer } from 'node:net'
import { readFile } from 'node:fs/promises'
import { test, expect, vi } from 'vitest'
import { screen } from '../server/media'
import sharp from 'sharp'

test('invalid formats and oversize payloads fail before decoding', async () => {
  await expect(screen('data:image/svg+xml;base64,AAAA')).rejects.toMatchObject({ statusCode: 400 })
  await expect(screen('data:image/jpeg;base64,' + 'A'.repeat(2700000))).rejects.toMatchObject({
    statusCode: 413,
  })
})
test('rejects scans that fail or return threats and re-encodes clean images', async () => {
  let response = 'stream: test FOUND\0'
  const stub = createServer((socket) => {
    socket.on('data', () => {})
    socket.once('end', () => socket.end(response))
  })
  await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', resolve))
  const address = stub.address()
  if (!address || typeof address === 'string') throw Error('Scanner stub failed')
  const data =
    'data:image/webp;base64,' + (await readFile('public/neighbor0.webp')).toString('base64')
  const previous = process.env.CLAM_HOST
  process.env.CLAM_HOST = '127.0.0.1'
  try {
    await expect(screen(data, address.port)).rejects.toMatchObject({ statusCode: 400 })
    response = 'scan unavailable ERROR\0'
    await expect(screen(data, address.port)).rejects.toMatchObject({ statusCode: 503 })
    for (response of ['x'.repeat(1025), 'stream: OK', 'stream: OK\0invalid']) {
      await expect(screen(data, address.port)).rejects.toMatchObject({ statusCode: 503 })
    }
    response = 'stream: OK\0'
    const first = screen(data, address.port)
    const second = screen(data, address.port)
    await expect(screen(data, address.port)).rejects.toMatchObject({ statusCode: 429 })
    await Promise.all([first, second])
    await expect(screen(data, address.port)).resolves.toBeInstanceOf(Buffer)
    await expect(screen('data:image/jpeg;base64,AAAA', address.port)).rejects.toMatchObject({
      statusCode: 400,
    })
    await expect(screen(data.replace('webp', 'png'), address.port)).rejects.toMatchObject({
      statusCode: 400,
    })
    const png = await sharp({
      create: { width: 1850, height: 18, channels: 3, background: 'blue' },
    })
      .png()
      .withMetadata()
      .toBuffer()
    const upload = (bytes: Buffer) =>
      screen('data:image/png;base64,' + bytes.toString('base64'), address.port)
    const compressed = await upload(png)
    const meta = await sharp(compressed).metadata()
    expect(meta.width).toBe(1600)
    expect(meta.exif).toBeUndefined()
    expect(compressed.length).toBeLessThan(2000000)
    await expect(upload(Buffer.concat([png, Buffer.from('extra')]))).rejects.toMatchObject({
      statusCode: 400,
    })
    await expect(
      upload(Buffer.concat([png.subarray(0, 12), png.subarray(-12)])),
    ).rejects.toMatchObject({ statusCode: 400 })
    const jpeg = await sharp(png).jpeg().toBuffer()
    await screen('data:image/jpeg;base64,' + jpeg.toString('base64'), address.port)
    await expect(screen(data + '=', address.port)).rejects.toMatchObject({ statusCode: 400 })
    const animated = await sharp(Buffer.from([255, 0, 0, 0, 255, 0]), {
      raw: { width: 1, height: 2, channels: 3, pageHeight: 1 },
    })
      .webp({ delay: [50, 50] })
      .toBuffer()
    expect((await sharp(animated).metadata()).pages).toBe(2)
    await expect(
      screen('data:image/webp;base64,' + animated.toString('base64'), address.port),
    ).rejects.toMatchObject({ statusCode: 400 })
    const encoder = vi
      .spyOn(sharp.prototype, 'toBuffer')
      .mockResolvedValueOnce(Buffer.alloc(2000001))
    try {
      await expect(screen(data, address.port)).rejects.toMatchObject({ statusCode: 413 })
    } finally {
      encoder.mockRestore()
    }
    const clean = await screen(data, address.port)
    expect((await sharp(clean).metadata()).format).toBe('webp')
  } finally {
    await new Promise<void>((resolve) => stub.close(() => resolve()))
    if (previous === undefined) delete process.env.CLAM_HOST
    else process.env.CLAM_HOST = previous
  }
  await expect(screen(data, address.port)).rejects.toMatchObject({ statusCode: 503 })
})
