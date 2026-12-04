import { contextBridge, ipcRenderer } from 'electron'
import type { DetectedStream } from '../shared/types'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  listStreams: (): Promise<DetectedStream[]> => ipcRenderer.invoke('streams:list'),
  clearStreams: (): Promise<void> => ipcRenderer.invoke('streams:clear'),
  onStreams: (cb: (s: DetectedStream[]) => void): (() => void) => {
    const h = (_: unknown, s: DetectedStream[]): void => cb(s)
    ipcRenderer.on('streams:update', h)
    return () => ipcRenderer.removeListener('streams:update', h)
  }
}

export type Api = typeof api

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
