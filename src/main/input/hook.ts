import { uIOhook } from 'uiohook-napi'
import { classify } from './classifier'
import { emptyCounts, type InputBatch } from '@shared/ipc'

/**
 * Keystrokes are coalesced over this window before being sent on. Holding a key
 * on repeat can fire well over 30 events a second; batching keeps that off the
 * IPC channel without costing any noticeable latency in the animation.
 */
const BATCH_MS = 50

/**
 * Installs the global keyboard hook and reports coalesced category counts.
 *
 * This is a system-wide hook — that is the whole point, since the duck reacts to
 * typing in your editor, not in its own window. See classifier.ts for what is
 * done with the keycode (it is reduced to a category and dropped immediately).
 *
 * Returns a stop function; call it before quitting or the hook thread keeps the
 * process alive.
 */
export function startInputHook(onBatch: (batch: InputBatch) => void): () => void {
  let counts = emptyCounts()
  let total = 0
  let timer: NodeJS.Timeout | null = null

  const flush = (): void => {
    timer = null
    if (total === 0) return
    onBatch({ at: Date.now(), counts, total })
    counts = emptyCounts()
    total = 0
  }

  const onKeyDown = (event: {
    keycode: number
    ctrlKey: boolean
    altKey: boolean
    metaKey: boolean
    shiftKey: boolean
  }): void => {
    // The keycode's entire lifetime is this one line.
    const category = classify(event)

    counts[category] += 1
    total += 1
    timer ??= setTimeout(flush, BATCH_MS)
  }

  uIOhook.on('keydown', onKeyDown)
  uIOhook.start()

  return () => {
    if (timer) clearTimeout(timer)
    uIOhook.off('keydown', onKeyDown)
    uIOhook.stop()
  }
}
