import { screen } from 'electron'
import Store from 'electron-store'

export interface WindowState {
  x: number
  y: number
}

const store = new Store<{ overlay?: WindowState }>({ name: 'window-state' })

/** Bottom-right of the primary display, for a duck that has never been moved. */
function defaultPosition(width: number, height: number): WindowState {
  const { workArea } = screen.getPrimaryDisplay()
  return {
    x: workArea.x + workArea.width - width,
    y: workArea.y + workArea.height - height
  }
}

/**
 * Sits the window on the taskbar of whichever display it is nearest, and keeps it
 * on that display horizontally.
 *
 * The duck is docked, not free-floating: Y is always derived, never carried over
 * from wherever it happened to be. `workArea` already excludes the taskbar, so
 * aligning the window's bottom edge to it parks the duck directly on top.
 *
 * `desired.y` only picks the display; it never survives. getDisplayNearestPoint
 * also gives the off-screen case for free — a position saved on a monitor that
 * has since been unplugged snaps back onto a real one instead of stranding the
 * duck somewhere invisible.
 */
export function dockToTaskbar(desired: WindowState, width: number, height: number): WindowState {
  const centre = {
    x: desired.x + Math.round(width / 2),
    y: desired.y + Math.round(height / 2)
  }
  const { workArea } = screen.getDisplayNearestPoint(centre)

  const minX = workArea.x
  const maxX = workArea.x + workArea.width - width

  return {
    x: Math.round(Math.min(Math.max(desired.x, minX), maxX)),
    y: workArea.y + workArea.height - height
  }
}

/** The docked position to open at: the saved column, or the default corner. */
export function loadWindowState(width: number, height: number): WindowState {
  const saved = store.get('overlay')
  return dockToTaskbar(saved ?? defaultPosition(width, height), width, height)
}

export function saveWindowState(state: WindowState): void {
  store.set('overlay', state)
}

/** Forgets where the duck was put, so the next load returns the default corner. */
export function clearWindowState(): void {
  store.delete('overlay')
}
