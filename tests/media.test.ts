import { createServer } from 'node:net'
import { readFile } from 'node:fs/promises'
import { test, expect } from 'vitest'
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
    response = 'stream: OK\0'
    await expect(screen('data:image/jpeg;base64,AAAA', address.port)).rejects.toMatchObject({
      statusCode: 400,
    })
    await expect(screen(data.replace('webp', 'png'), address.port)).rejects.toMatchObject({
      statusCode: 400,
    })
    const clean = await screen(data, address.port)
    expect((await sharp(clean).metadata()).format).toBe('webp')
  } finally {
    await new Promise<void>((resolve) => stub.close(() => resolve()))
    process.env.CLAM_HOST = previous
  }
  await expect(screen(data, address.port)).rejects.toMatchObject({ statusCode: 503 })
})
