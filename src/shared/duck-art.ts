import art from './duck-art.json'

/**
 * Typed view over duck-art.json, plus the screen-space maths derived from it.
 *
 * The data lives in JSON rather than here so the asset scripts (plain .mjs) can
 * read the very same numbers. Geometry that the generator and the app each
 * defined for themselves would drift the first time anything moved.
 *
 * All raw coordinates are ART PIXELS. Multiply by SCALE for screen pixels.
 *
 * Why integers everywhere: this is pixel art. Fractional offsets and rotation
 * resample the grid and turn crisp edges to mush, so every layer is positioned
 * and animated on whole art pixels. Mirroring with scaleX(-1) is fine — it is an
 * exact flip.
 */

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Point {
  x: number
  y: number
}

/** Integer upscale factor: art is drawn small and blown up with no smoothing. */
export const SCALE = art.scale
export const ART_WIDTH = art.artWidth
export const ART_HEIGHT = art.artHeight

/**
 * Where the duck's body actually is inside the canvas.
 *
 * Used for hit-testing, so it is deliberately tighter than the full canvas: the
 * overlay stops being click-through only over this rectangle, and anything
 * bigger would eat clicks meant for the window underneath.
 */
export const HIT: Rect = art.hit

/**
 * Eye sockets are drawn empty in body.png; pupils are composited at runtime so
 * they can follow the cursor. This is why the head must sit at exactly these
 * coordinates — there is no per-state head offset to compensate with.
 */
export const EYES = art.eyes

export const PALETTE = art.palette

/**
 * Every drawable part.
 *
 * The wing rects describe the duck's RIGHT side, and the left wing is the same
 * image mirrored. That handedness is a convention the art has to match: a wing
 * drawn for the wrong side ends up with its tip pointing across the duck's chest
 * instead of out towards the keys, which reads as inside-out.
 *
 * Up and down get separate rects because they are genuinely different shapes — a
 * wing pressed onto the keys spreads wider and flatter than a raised one.
 */
export const PARTS: Record<keyof typeof art.parts, Rect> = art.parts

/** Mirrors a rect across the canvas centre — the left wing and the second spark. */
export const mirrorX = (r: Rect): Rect => ({ ...r, x: ART_WIDTH - r.x - r.w })

// ---------------------------------------------------------------- screen space

export const DUCK_WIDTH = ART_WIDTH * SCALE
export const DUCK_HEIGHT = ART_HEIGHT * SCALE

/**
 * The overlay window, which is deliberately larger than the duck: the effects
 * (sparks, zzz) need room to sit outside its outline, and the margin keeps the
 * duck off the very edge of the work area once docked.
 */
export const OVERLAY_WIDTH = art.overlay.width
export const OVERLAY_HEIGHT = art.overlay.height

/**
 * The duck's rectangle in window coordinates. The renderer lays the duck out to
 * match (bottom-centre) and main hit-tests against it — one definition, so a
 * layout tweak cannot silently move the clickable area elsewhere.
 */
export const duckRectInWindow = (): Rect => ({
  x: Math.round((OVERLAY_WIDTH - DUCK_WIDTH) / 2),
  y: OVERLAY_HEIGHT - DUCK_HEIGHT,
  w: DUCK_WIDTH,
  h: DUCK_HEIGHT
})

/** The clickable rectangle in window coordinates. */
export function hitRectInWindow(): Rect {
  const duck = duckRectInWindow()
  return {
    x: duck.x + HIT.x * SCALE,
    y: duck.y + HIT.y * SCALE,
    w: HIT.w * SCALE,
    h: HIT.h * SCALE
  }
}

export const containsPoint = (r: Rect, px: number, py: number): boolean =>
  px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h
