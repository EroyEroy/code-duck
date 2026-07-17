import type { BrowserWindow } from 'electron'
import { app, ipcMain } from 'electron'
import { createOverlayWindow } from './windows/overlay'
import { createTray } from './windows/tray'
import { startInputHook } from './input/hook'
import { startPointerControl } from './input/pointer'
import { IPC } from '@shared/ipc'

// A second copy would install a second global keyboard hook and double every
// count, so refuse to start and surface the existing duck instead.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  let overlay: BrowserWindow | null = null

  app.on('second-instance', () => {
    overlay?.show()
    overlay?.focus()
  })

  // The overlay is the whole app; there is no dock/taskbar presence to return to.
  app.on('window-all-closed', () => app.quit())

  let stopInputHook: (() => void) | null = null
  let stopPointerControl: (() => void) | null = null

  // The hook runs on its own thread and will keep the process alive after the
  // windows are gone if it is never stopped.
  app.on('will-quit', () => {
    stopPointerControl?.()
    stopPointerControl = null
    stopInputHook?.()
    stopInputHook = null
  })

  void app.whenReady().then(() => {
    overlay = createOverlayWindow()
    const tray = createTray(overlay)

    // The menu's only live element is the "Show duck" checkbox, and a context
    // menu can only be replaced wholesale, so refresh it on a slow timer rather
    // than rebuilding it whenever the window is toggled.
    const trayTimer = setInterval(() => tray.update(), 10_000)
    app.on('will-quit', () => clearInterval(trayTimer))

    stopInputHook = startInputHook((batch) => {
      // Batches carry category counts only — see input/classifier.ts. Nothing
      // counts or persists them: they drive the duck's mood and are then gone.
      if (overlay && !overlay.isDestroyed()) {
        overlay.webContents.send(IPC.InputBatch, batch)
      }
    })

    // Click-through, dragging and gaze all come off the same global pointer
    // stream. Only a direction reaches the renderer, never a cursor position.
    stopPointerControl = startPointerControl(overlay, (gaze) => {
      if (overlay && !overlay.isDestroyed()) {
        overlay.webContents.send(IPC.Gaze, gaze)
      }
    })

    ipcMain.on(IPC.Quit, () => app.quit())
  })
}
