import { describe, expect, it } from 'vitest'
import { initialState, reduce, TUNING, type CompanionMachineState } from './machine'
import { emptyCounts, type CategoryCounts, type InputBatch } from '../ipc'

const batch = (at: number, counts: Partial<CategoryCounts>): InputBatch => {
  const full = { ...emptyCounts(), ...counts }
  const total = Object.values(full).reduce((a, b) => a + b, 0)
  return { at, counts: full, total }
}

const type = (at: number, n = 1): InputBatch => batch(at, { type: n })
const del = (at: number, n = 1): InputBatch => batch(at, { delete: n })

const input = (s: CompanionMachineState, b: InputBatch): CompanionMachineState =>
  reduce(s, { type: 'input', batch: b })
const tick = (s: CompanionMachineState, now: number): CompanionMachineState =>
  reduce(s, { type: 'tick', now })

/**
 * Types at 10 keys/s from `start` until the duck reaches flow, and reports when.
 *
 * Note this cannot be "start + flowSustainMs": the measured rate needs a moment
 * to climb past the threshold before the sustain clock even begins, so flow
 * always lands somewhat later than the raw sustain window.
 */
function typeUntilFlow(start: number): { s: CompanionMachineState; at: number } {
  let s = initialState(0)
  for (let at = start; at <= start + 30_000; at += 100) {
    s = input(s, type(at, 1))
    if (s.state === 'flow') return { s, at }
  }
  throw new Error('never reached flow while typing at 10 keys/s')
}

describe('companion machine', () => {
  it('starts awake rather than asleep', () => {
    // A freshly launched app showing a sleeping duck would look broken.
    expect(initialState(0).state).toBe('idle')
  })

  it('types on input and settles back to idle', () => {
    let s = initialState(0)
    s = input(s, type(1_000))
    expect(s.state).toBe('typing')

    s = tick(s, 1_000 + TUNING.typingWindowMs + 1)
    expect(s.state).toBe('idle')
  })

  it('falls asleep after the silence threshold and wakes on any key', () => {
    let s = initialState(0)
    s = input(s, type(1_000))

    s = tick(s, 1_000 + TUNING.sleepAfterMs - 1)
    expect(s.state).toBe('idle')

    s = tick(s, 1_000 + TUNING.sleepAfterMs)
    expect(s.state).toBe('sleep')

    // Ctrl+S is not typing, but it still means someone is there.
    s = input(s, batch(200_000, { modifier: 1 }))
    expect(s.state).toBe('typing')
  })

  it('enters flow only once a fast rate is sustained', () => {
    const start = 1_000
    const { at } = typeUntilFlow(start)

    // The point of the rule: flow is never instant, however fast you start.
    expect(at - start).toBeGreaterThanOrEqual(TUNING.flowSustainMs)
  })

  it('stays merely typing until the sustain window has elapsed', () => {
    let s = initialState(0)
    const start = 1_000
    for (let at = start; at < start + TUNING.flowSustainMs; at += 100) {
      s = input(s, type(at, 1))
      expect(s.state).toBe('typing')
    }
  })

  it('does not enter flow from slow typing', () => {
    let s = initialState(0)
    for (let at = 1_000; at < 30_000; at += 1_000) {
      s = input(s, type(at, 1)) // 1 key/s
    }
    expect(s.state).toBe('typing')
  })

  it('drops out of flow when typing stops', () => {
    const { s: flowing, at } = typeUntilFlow(1_000)
    const s = tick(flowing, at + TUNING.typingWindowMs + 1)
    expect(s.state).toBe('idle')
  })

  it('gets confused by a run of deletes', () => {
    let s = initialState(0)
    let at = 1_000
    for (let i = 0; i < TUNING.confusedDeleteRun; i++, at += 100) {
      s = input(s, del(at, 1))
    }
    expect(s.state).toBe('confused')
  })

  it('recovers from confusion as soon as real typing resumes', () => {
    let s = initialState(0)
    let at = 1_000
    for (let i = 0; i < TUNING.confusedDeleteRun; i++, at += 100) s = input(s, del(at, 1))
    expect(s.state).toBe('confused')

    s = input(s, type(at + 100))
    expect(s.state).toBe('typing')
    expect(s.deleteRun).toBe(0)
  })

  it('lets confusion fade if the user just stops', () => {
    // Otherwise the duck stays worried for the next 90 seconds until it sleeps.
    let s = initialState(0)
    let at = 1_000
    for (let i = 0; i < TUNING.confusedDeleteRun; i++, at += 100) s = input(s, del(at, 1))
    expect(s.state).toBe('confused')

    s = tick(s, at + TUNING.confusedHoldMs + 1)
    expect(s.state).toBe('idle')
  })

  it('outranks flow with confusion', () => {
    // Deleting that much means you are not in the zone, however fast you go.
    const { s: flowing, at: flowAt } = typeUntilFlow(1_000)
    let s = flowing
    let at = flowAt
    for (let i = 0; i < TUNING.confusedDeleteRun; i++) {
      at += 100
      s = input(s, del(at, 1))
    }
    expect(s.state).toBe('confused')
  })

  it('does not count shortcuts toward the flow rate', () => {
    // Holding Ctrl+Tab through a tab switcher should not look like inspiration.
    let s = initialState(0)
    for (let at = 1_000; at <= 1_000 + TUNING.flowSustainMs + 1_000; at += 50) {
      s = input(s, batch(at, { nav: 1 }))
    }
    expect(s.state).toBe('typing')
  })

  describe('wing tap', () => {
    it('alternates on every batch of real typing', () => {
      // Parity is what makes the wings tap left/right in time with the keyboard
      // rather than looping on a timer.
      let s = initialState(0)
      const parity: number[] = []
      for (let at = 1_000; at <= 1_400; at += 100) {
        s = input(s, type(at, 1))
        parity.push(s.wingFlip % 2)
      }
      expect(parity).toEqual([1, 0, 1, 0, 1])
    })

    it('does not tap for shortcuts or navigation', () => {
      // Ctrl+S should not play a keystroke animation.
      let s = initialState(0)
      s = input(s, batch(1_000, { nav: 1, modifier: 1 }))
      expect(s.wingFlip).toBe(0)
    })

    it('does not tap for deletes', () => {
      let s = initialState(0)
      s = input(s, del(1_000, 3))
      expect(s.wingFlip).toBe(0)
    })

    it('holds still while no keys arrive', () => {
      let s = initialState(0)
      s = input(s, type(1_000))
      const flip = s.wingFlip
      s = tick(s, 5_000)
      expect(s.wingFlip).toBe(flip)
    })
  })

  it('prunes old strokes instead of growing without bound', () => {
    let s = initialState(0)
    for (let at = 1_000; at < 60_000; at += 100) s = input(s, type(at, 1))
    // Only the rate window's worth is retained.
    expect(s.strokes.length).toBeLessThanOrEqual(TUNING.rateWindowMs / 100 + 1)
  })
})
