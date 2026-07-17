import type { InputBatch } from '../ipc'

/**
 * The duck's mood, derived purely from typing rhythm.
 *
 * This module is deliberately free of Electron, React and timers: it is a
 * reducer over (state, event). That makes every transition testable without
 * booting the app or waiting in real time, which matters for rules like "asleep
 * after 90 seconds".
 */
export type CompanionState = 'idle' | 'typing' | 'flow' | 'confused' | 'sleep'

export const TUNING = {
  /** Silence before the duck dozes off. */
  sleepAfterMs: 90_000,
  /** How long a keystroke keeps the duck in the typing animation. */
  typingWindowMs: 1_200,
  /** Sustained keys-per-second that counts as being in the zone. */
  flowRate: 4,
  /** How long that rate must hold before flow kicks in. */
  flowSustainMs: 5_000,
  /** Window used to measure the typing rate. */
  rateWindowMs: 1_000,
  /** Consecutive deletes that read as "something is wrong". */
  confusedDeleteRun: 6,
  /** Confusion fades this long after the last keystroke. */
  confusedHoldMs: 2_500
} as const

interface Stroke {
  at: number
  n: number
}

export interface CompanionMachineState {
  readonly state: CompanionState
  readonly lastInputAt: number
  /** Consecutive deletes with no real typing in between. */
  readonly deleteRun: number
  /** Recent productive keystrokes, used to measure rate. */
  readonly strokes: readonly Stroke[]
  /** When the rate first crossed flowRate, or null if it is not above it. */
  readonly fastSince: number | null
  /**
   * Increments once per batch that contains real typing. Its parity picks which
   * wing taps next, which is what makes the duck alternate wings in time with
   * the keyboard instead of looping on a timer. Commands do not bump it: Ctrl+S
   * should not play a keystroke animation.
   */
  readonly wingFlip: number
}

export type CompanionEvent = { type: 'input'; batch: InputBatch } | { type: 'tick'; now: number }

export function initialState(now: number): CompanionMachineState {
  return {
    state: 'idle',
    // Pretend the duck just saw input, so a freshly launched app shows an awake
    // duck rather than one that boots asleep.
    lastInputAt: now,
    deleteRun: 0,
    strokes: [],
    fastSince: null,
    wingFlip: 0
  }
}

/** Productive keystrokes: what a human would call "writing", excluding commands. */
const productive = (batch: InputBatch): number => batch.counts.type + batch.counts.newline

function ratePerSecond(strokes: readonly Stroke[], now: number): number {
  const since = now - TUNING.rateWindowMs
  const n = strokes.reduce((sum, s) => (s.at > since ? sum + s.n : sum), 0)
  return (n / TUNING.rateWindowMs) * 1000
}

/**
 * Picks the mood from the current facts. Order is the priority order: a long
 * silence beats everything, and confusion outranks flow — if you are deleting
 * that much, you are not in the zone regardless of how fast you are going.
 */
function deriveState(s: Omit<CompanionMachineState, 'state'>, now: number): CompanionState {
  const sinceInput = now - s.lastInputAt

  if (sinceInput >= TUNING.sleepAfterMs) return 'sleep'
  if (s.deleteRun >= TUNING.confusedDeleteRun && sinceInput <= TUNING.confusedHoldMs) {
    return 'confused'
  }
  if (
    s.fastSince !== null &&
    now - s.fastSince >= TUNING.flowSustainMs &&
    sinceInput <= TUNING.typingWindowMs
  ) {
    return 'flow'
  }
  if (sinceInput <= TUNING.typingWindowMs) return 'typing'
  return 'idle'
}

function onInput(s: CompanionMachineState, batch: InputBatch): CompanionMachineState {
  const written = productive(batch)

  // A run of deletes only counts while nothing is being written. Modifier and
  // nav keys are ignored either way — reaching for Ctrl does not mean you
  // stopped deleting.
  let deleteRun = s.deleteRun
  if (written > 0) {
    deleteRun = 0
  } else if (batch.counts.delete > 0) {
    deleteRun += batch.counts.delete
  }

  const strokes = [
    ...s.strokes.filter((stroke) => stroke.at > batch.at - TUNING.rateWindowMs),
    ...(written > 0 ? [{ at: batch.at, n: written }] : [])
  ]

  const fast = ratePerSecond(strokes, batch.at) >= TUNING.flowRate
  const fastSince = fast ? (s.fastSince ?? batch.at) : null

  const next = {
    // Any key at all wakes the duck, including Ctrl+S.
    lastInputAt: batch.at,
    deleteRun,
    strokes,
    fastSince,
    wingFlip: written > 0 ? s.wingFlip + 1 : s.wingFlip
  }

  return { ...next, state: deriveState(next, batch.at) }
}

function onTick(s: CompanionMachineState, now: number): CompanionMachineState {
  const strokes = s.strokes.filter((stroke) => stroke.at > now - TUNING.rateWindowMs)
  const fast = ratePerSecond(strokes, now) >= TUNING.flowRate
  const next = {
    lastInputAt: s.lastInputAt,
    deleteRun: s.deleteRun,
    strokes,
    fastSince: fast ? s.fastSince : null,
    wingFlip: s.wingFlip
  }
  return { ...next, state: deriveState(next, now) }
}

export function reduce(s: CompanionMachineState, event: CompanionEvent): CompanionMachineState {
  return event.type === 'input' ? onInput(s, event.batch) : onTick(s, event.now)
}
