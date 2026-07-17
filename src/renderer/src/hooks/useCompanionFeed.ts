import { useEffect } from 'react'
import { useCompanionStore } from '../store/companion'

/**
 * Ticks the machine even when nothing is typed. Without this the duck could
 * never notice silence, so it would keep the last mood forever instead of
 * calming down and falling asleep.
 */
const TICK_MS = 500

/** Wires main's keystroke batches into the store. */
export function useCompanionFeed(): void {
  useEffect(() => {
    const { applyBatch, tick } = useCompanionStore.getState()

    const offInput = window.companion.onInput(applyBatch)

    const timer = setInterval(() => tick(Date.now()), TICK_MS)

    return () => {
      offInput()
      clearInterval(timer)
    }
  }, [])
}
