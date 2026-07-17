/**
 * The single source of truth for what main and renderer may say to each other.
 *
 * Note what is absent: there is no channel carrying a keycode, a character, or
 * anything else that could reconstruct what was typed. See KeyCategory.
 */

/**
 * The only thing the renderer ever learns about a keystroke.
 *
 * The raw keycode is reduced to one of these in the main process and discarded
 * immediately. Five buckets is enough to drive every reaction the duck has, and
 * far too coarse to recover text.
 */
export type KeyCategory = 'type' | 'newline' | 'delete' | 'nav' | 'modifier'

export const KEY_CATEGORIES = ['type', 'newline', 'delete', 'nav', 'modifier'] as const

/** Keystroke counts per category, coalesced over one batch window. */
export type CategoryCounts = Record<KeyCategory, number>

export interface InputBatch {
  /** Wall-clock ms at flush time. */
  at: number
  counts: CategoryCounts
  /** Total keystrokes in this batch, i.e. the sum over counts. */
  total: number
}

/**
 * Where the duck should look, as a direction only.
 *
 * Deliberately not the cursor position. Main knows where the pointer is; it
 * sends a unit-ish vector from the duck's centre instead, so the renderer can
 * aim the pupils without ever learning where the mouse actually is. Same
 * principle as KeyCategory: send the least that does the job.
 *
 * Components are clamped to -1..1. (0, 0) means "look straight ahead".
 */
export interface Gaze {
  x: number
  y: number
}

export const IPC = {
  /** main -> renderer: a coalesced batch of keystroke categories. */
  InputBatch: 'input:batch',
  /** main -> renderer: which way to point the pupils. */
  Gaze: 'overlay:gaze',
  /** renderer -> main: quit the app. */
  Quit: 'app:quit'
} as const

export const emptyCounts = (): CategoryCounts => ({
  type: 0,
  newline: 0,
  delete: 0,
  nav: 0,
  modifier: 0
})
