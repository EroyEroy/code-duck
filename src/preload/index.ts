import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type Gaze, type InputBatch } from '@shared/ipc'

/**
 * The renderer gets this object and nothing else — no ipcRenderer, no require.
 * Every method is a named capability, so the surface the renderer can reach is
 * exactly what is listed here.
 */
const api = {
  /** Subscribe to coalesced keystroke batches. Returns an unsubscribe function. */
  onInput(listener: (batch: InputBatch) => void): () => void {
    const handler = (_event: Electron.IpcRendererEvent, batch: InputBatch): void => listener(batch)
    ipcRenderer.on(IPC.InputBatch, handler)
    return () => ipcRenderer.off(IPC.InputBatch, handler)
  },

  /**
   * Subscribe to which way the duck should look. A direction, never a cursor
   * position — see Gaze. Returns an unsubscribe function.
   */
  onGaze(listener: (gaze: Gaze) => void): () => void {
    const handler = (_event: Electron.IpcRendererEvent, gaze: Gaze): void => listener(gaze)
    ipcRenderer.on(IPC.Gaze, handler)
    return () => ipcRenderer.off(IPC.Gaze, handler)
  },

  quit(): void {
    ipcRenderer.send(IPC.Quit)
  }
}

export type CompanionApi = typeof api

contextBridge.exposeInMainWorld('companion', api)
