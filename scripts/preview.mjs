/**
 * Composes assets/duck/*.png into one image per state, exactly the way the
 * renderer stacks them.
 *
 * Lets you check a part's position without launching the app, and — unlike
 * gen-assets.mjs — it reads whatever art is actually there, so it works for real
 * art and placeholders alike. It only reads; nothing here can clobber your art.
 *
 * Run with: pnpm preview
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'
import { canvas, encodePng, px } from './lib/png.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DUCK = join(ROOT, 'assets', 'duck')

const art = JSON.parse(readFileSync(join(ROOT, 'src', 'shared', 'duck-art.json'), 'utf8'))
const { artWidth: W, artHeight: H, parts, eyes } = art

const load = (name) => {
  const file = join(DUCK, name)
  if (!existsSync(file)) return null
  const png = PNG.sync.read(readFileSync(file))
  return { w: png.width, h: png.height, data: png.data }
}

const mirrorRect = (r) => ({ ...r, x: W - r.x - r.w })

/** Draws a part at a rect, optionally mirrored — matching the renderer. */
function place(dst, img, rect, mirrored = false) {
  if (!img) return
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const i = (y * img.w + x) * 4
      if (img.data[i + 3] === 0) continue
      const dx = mirrored ? rect.x + rect.w - 1 - x : rect.x + x
      px(dst, dx, rect.y + y, [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]])
    }
  }
}

const body = load('body.png')
const keyboard = load('keyboard.png')
const wingUp = load('wing-up.png')
const wingDown = load('wing-down.png')
const pupil = load('pupil.png')
const eyelid = load('eyelid.png')
const fx = {
  spark: load('fx-spark.png'),
  zzz: load('fx-zzz.png'),
  question: load('fx-question.png')
}

/** One state, stacked in the renderer's z-order. */
function compose(state) {
  const c = canvas(W, H)
  place(c, body, parts.body)

  const asleep = state === 'sleep'
  if (!asleep) {
    // Pupils looking straight ahead; gaze offsets are a runtime thing.
    for (const eye of [eyes.left, eyes.right]) {
      place(c, pupil, {
        x: eye.x - eyes.pupilSize / 2,
        y: eye.y - eyes.pupilSize / 2,
        w: eyes.pupilSize,
        h: eyes.pupilSize
      })
    }
  } else {
    place(c, eyelid, parts.eyelid)
  }

  place(c, keyboard, parts.keyboard)

  // 'typing' shows one wing down so both poses can be judged side by side.
  place(
    c,
    state === 'typing' ? wingDown : wingUp,
    state === 'typing' ? parts.wingDown : parts.wingUp
  )
  place(c, wingUp, mirrorRect(parts.wingUp), true)

  if (state === 'flow') {
    place(c, fx.spark, parts.fxSpark)
    place(c, fx.spark, mirrorRect(parts.fxSpark), true)
  }
  if (state === 'confused') place(c, fx.question, parts.fxQuestion)
  if (asleep) place(c, fx.zzz, parts.fxZzz)

  return c
}

const STATES = ['idle', 'typing', 'flow', 'confused', 'sleep']

// A contact sheet: every state side by side, on a grey field so transparent
// areas are obvious.
const GAP = 2
const sheet = canvas(W * STATES.length + GAP * (STATES.length - 1), H)
STATES.forEach((state, n) => {
  const c = compose(state)
  const ox = n * (W + GAP)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      if (c.data[i + 3] === 0) continue
      px(sheet, ox + x, y, [c.data[i], c.data[i + 1], c.data[i + 2], c.data[i + 3]])
    }
  }
})

const out = join(DUCK, 'preview.png')
writeFileSync(out, encodePng(sheet.w, sheet.h, sheet.data))
console.log(`assets/duck/preview.png  ${sheet.w}x${sheet.h}  (${STATES.join(', ')})`)
