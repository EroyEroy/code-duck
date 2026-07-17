import { useEffect, useState } from 'react'
import type { Gaze } from '@shared/ipc'

/**
 * Which way the duck should look.
 *
 * Main does the maths and sends a direction; the renderer never learns where the
 * cursor actually is. See Gaze in shared/ipc.ts.
 */
export function useGaze(): Gaze {
  const [gaze, setGaze] = useState<Gaze>({ x: 0, y: 0 })
  useEffect(() => window.companion.onGaze(setGaze), [])
  return gaze
}
