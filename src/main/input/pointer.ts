import { screen, type BrowserWindow } from 'electron'
import { uIOhook } from 'uiohook-napi'
import { dockToTaskbar, saveWindowState } from '../windows/window-state'
import { containsPoint, duckRectInWindow, hitRectInWindow } from '@shared/duck-art'
import type { Gaze } from '@shared/ipc'

/**
 * Owns everything the pointer does to the overlay: click-through, dragging and
 * where the duck looks.
 *
 * All of it runs in main off the global hook rather than in the renderer, and
 * that is the fix for a real bug. The renderer used to hit-test forwarded
 * mousemove events and ask main to disable click-through, while the duck itself
 * was a -webkit-app-region: drag surface. Windows hit-tests a drag region as the
 * window caption and stops delivering mouse events to the page over it — so the
 * duck silently suppressed the exact events needed to make the duck draggable.
 * Click-through appeared to work only because it is the default state.
 *
 * The global hook sees the pointer everywhere, always, regardless of what the
 * window is doing. No drag regions, no event forwarding, no deadlock.
 */

/** Pupils only need to keep up with the eye, not the mouse driver. */
const GAZE_INTERVAL_MS = 50

/** Distance at which the duck is looking as far sideways as it can. */
const GAZE_REACH_PX = 80

interface Point {
  x: number
  y: number
}

/**
 * uiohook reports physical screen pixels; Electron's window bounds are DIPs.
 * They are the same only at 100% display scaling — without this conversion the
 * hit rectangle drifts away from the duck on any scaled display.
 */
function toDip(point: Point): Point {
  return typeof screen.screenToDipPoint === 'function' ? screen.screenToDipPoint(point) : point
}

export function startPointerControl(win: BrowserWindow, onGaze: (gaze: Gaze) => void): () => void {
  /** Offset from the window's origin to where the pointer grabbed it. */
  let dragOffset: Point | null = null
  let clickThrough = true
  let lastGazeAt = 0

  const setClickThrough = (next: boolean): void => {
    if (next === clickThrough) return
    clickThrough = next
    // No `forward` option: nothing in the renderer listens for mouse events any
    // more, so there is nothing to forward them to.
    win.setIgnoreMouseEvents(next)
  }

  const isOverDuck = (cursor: Point): boolean => {
    const bounds = win.getBounds()
    const hit = hitRectInWindow()
    return containsPoint(hit, cursor.x - bounds.x, cursor.y - bounds.y)
  }

  const emitGaze = (cursor: Point, at: number): void => {
    if (at - lastGazeAt < GAZE_INTERVAL_MS) return
    lastGazeAt = at

    const bounds = win.getBounds()
    const duck = duckRectInWindow()
    const centreX = bounds.x + duck.x + duck.w / 2
    const centreY = bounds.y + duck.y + duck.h / 2

    const dx = cursor.x - centreX
    const dy = cursor.y - centreY
    const distance = Math.hypot(dx, dy)

    if (distance < 1) {
      onGaze({ x: 0, y: 0 })
      return
    }

    // Direction, with magnitude ramping to 1 over GAZE_REACH_PX. Normalising by
    // distance alone would slam the pupils to full deflection from a one-pixel
    // twitch when the cursor sits on top of the duck.
    const magnitude = Math.min(1, distance / GAZE_REACH_PX)
    onGaze({ x: (dx / distance) * magnitude, y: (dy / distance) * magnitude })
  }

  const onMouseMove = (event: { x: number; y: number }): void => {
    if (!win.isVisible() || win.isDestroyed()) return
    const cursor = toDip(event)

    if (dragOffset) {
      // The duck is docked to the taskbar: it slides along it and nothing else.
      // Y comes from the display it is over, so dragging onto a second monitor
      // hands it to that monitor's taskbar rather than leaving it at the first
      // one's height.
      const { width, height } = win.getBounds()
      const docked = dockToTaskbar(
        { x: cursor.x - dragOffset.x, y: cursor.y - dragOffset.y },
        width,
        height
      )
      win.setPosition(docked.x, docked.y)
      return
    }

    setClickThrough(!isOverDuck(cursor))
    emitGaze(cursor, Date.now())
  }

  const onMouseDown = (event: { x: number; y: number }): void => {
    if (!win.isVisible() || win.isDestroyed()) return
    const cursor = toDip(event)
    if (!isOverDuck(cursor)) return

    const bounds = win.getBounds()
    dragOffset = { x: cursor.x - bounds.x, y: cursor.y - bounds.y }
  }

  const onMouseUp = (): void => {
    if (!dragOffset) return
    dragOffset = null

    // Save here rather than from the window's own 'moved' event: on Windows that
    // fires off WM_EXITSIZEMOVE, which only happens when the user drags the
    // window by its caption. This drag is setPosition calls, so 'moved' never
    // arrives and the duck would silently forget where it was put.
    if (!win.isDestroyed()) {
      const { x, y } = win.getBounds()
      saveWindowState({ x, y })
    }
  }

  uIOhook.on('mousemove', onMouseMove)
  uIOhook.on('mousedown', onMouseDown)
  // Listening globally rather than to the window: a drag very often ends with
  // the pointer somewhere the overlay will never hear about.
  uIOhook.on('mouseup', onMouseUp)

  return () => {
    uIOhook.off('mousemove', onMouseMove)
    uIOhook.off('mousedown', onMouseDown)
    uIOhook.off('mouseup', onMouseUp)
  }
}
