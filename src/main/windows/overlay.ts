import { join } from 'node:path'
import { BrowserWindow } from 'electron'
import { loadWindowState } from './window-state'
import { OVERLAY_HEIGHT, OVERLAY_WIDTH } from '@shared/duck-art'

export function createOverlayWindow(): BrowserWindow {
  const { x, y } = loadWindowState(OVERLAY_WIDTH, OVERLAY_HEIGHT)

  const win = new BrowserWindow({
    width: OVERLAY_WIDTH,
    height: OVERLAY_HEIGHT,
    x,
    y,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: true,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    acceptFirstMouse: true,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  // 'screen-saver' is the level that actually floats above the Windows taskbar;
  // plain alwaysOnTop sits below it.
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

  // Start click-through; input/pointer.ts turns it off while the pointer is over
  // the duck. No `forward` option — nothing in the renderer listens for mouse
  // events, because main does the hit-testing off the global hook.
  win.setIgnoreMouseEvents(true)

  // The position is saved by input/pointer.ts when a drag ends, not from a
  // 'moved' listener here: on Windows that event comes off WM_EXITSIZEMOVE,
  // which only fires when the user drags a window by its caption. Ours moves via
  // setPosition, so 'moved' never arrives.

  win.once('ready-to-show', () => win.show())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }

  return win
}
