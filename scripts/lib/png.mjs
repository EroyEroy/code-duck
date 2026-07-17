/**
 * A minimal PNG encoder and a tiny pixel canvas.
 *
 * Used by preview.mjs, which composes the layers into one image per state. Kept
 * dependency-free: encoding RGBA with no filtering and no interlacing is about
 * sixty lines, and it is build tooling — it never ships.
 */
import { deflateSync } from 'node:zlib'

const CRC_TABLE = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()

function crc32(buf) {
  let c = -1
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

export function encodePng(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // colour type: RGBA
  const stride = w * 4
  const raw = Buffer.alloc(h * (stride + 1))
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0 // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

// ------------------------------------------------------------------ canvas

export const canvas = (w, h) => ({ w, h, data: Buffer.alloc(w * h * 4, 0) })

/**
 * Sets one pixel. Hard replace, not alpha blending — this is pixel art, where a
 * pixel is either a colour or nothing. Blending would produce the soft edges the
 * whole style is defined by not having.
 */
export function px(c, x, y, colour) {
  if (!colour) return
  x = Math.round(x)
  y = Math.round(y)
  if (x < 0 || y < 0 || x >= c.w || y >= c.h) return
  const i = (y * c.w + x) * 4
  c.data[i] = colour[0]
  c.data[i + 1] = colour[1]
  c.data[i + 2] = colour[2]
  c.data[i + 3] = colour[3] ?? 255
}
