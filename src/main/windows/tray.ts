import { join } from 'node:path'
import { app, Menu, nativeImage, Tray, type BrowserWindow } from 'electron'
import { clearWindowState, loadWindowState, saveWindowState } from './window-state'
import { OVERLAY_HEIGHT, OVERLAY_WIDTH } from '@shared/duck-art'

/**
 * The tray icon: its own drawing, not a crop of the duck.
 *
 * It used to be cut out of body.png, which meant it inherited whatever framing
 * the body sprite happened to have. A 16px tray slot wants a face drawn for a
 * 16px tray slot, so duck-ico.png is authored separately.
 */
function trayIcon(): Electron.NativeImage {
  const icon = nativeImage.createFromPath(join(app.getAppPath(), 'assets', 'duck', 'duck-ico.png'))
  if (icon.isEmpty()) return icon

  return icon.resize({ width: 16, height: 16 })
}

export function createTray(win: BrowserWindow): {
  tray: Tray
  update: () => void
} {
  const tray = new Tray(trayIcon())
  tray.setToolTip('CodeDuck')

  const render = (): void => {
    const menu = Menu.buildFromTemplate([
      {
        label: 'Show duck',
        type: 'checkbox',
        checked: win.isVisible(),
        click: (item) => (item.checked ? win.show() : win.hide())
      },
      {
        // The duck docks itself to a real taskbar now, so this is less of a
        // recovery hatch than a "put it back in the corner" button.
        label: 'Reset position',
        click: () => {
          clearWindowState()
          const { x, y } = loadWindowState(OVERLAY_WIDTH, OVERLAY_HEIGHT)
          win.setPosition(x, y)
          saveWindowState({ x, y })
          win.show()
        }
      },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ])
    tray.setContextMenu(menu)
  }

  render()
  tray.on('click', () => (win.isVisible() ? win.hide() : win.show()))

  return { tray, update: render }
}
