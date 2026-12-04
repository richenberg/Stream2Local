import { contextBridge, ipcRenderer } from 'electron'
import type {
  AddInput,
  DetectedStream,
  QueueItem,
  Settings,
  Stats,
  Subscription,
  CaptureProgress,
  Preset
} from '../shared/types'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  listStreams: (): Promise<DetectedStream[]> => ipcRenderer.invoke('streams:list'),
  clearStreams: (): Promise<void> => ipcRenderer.invoke('streams:clear'),
  onStreams: (cb: (s: DetectedStream[]) => void): (() => void) => {
    const h = (_: unknown, s: DetectedStream[]): void => cb(s)
    ipcRenderer.on('streams:update', h)
    return () => ipcRenderer.removeListener('streams:update', h)
  },
  listQueue: (): Promise<QueueItem[]> => ipcRenderer.invoke('queue:list'),
  addToQueue: (input: AddInput): Promise<QueueItem> => ipcRenderer.invoke('queue:add', input),
  updateItem: (id: string, patch: Partial<QueueItem>): Promise<void> =>
    ipcRenderer.invoke('queue:update', id, patch),
  removeItem: (id: string): Promise<void> => ipcRenderer.invoke('queue:remove', id),
  pauseItem: (id: string): Promise<void> => ipcRenderer.invoke('queue:pause', id),
  resumeItem: (id: string): Promise<void> => ipcRenderer.invoke('queue:resume', id),
  stopItem: (id: string): Promise<void> => ipcRenderer.invoke('queue:stop', id),
  clearQueue: (): Promise<void> => ipcRenderer.invoke('queue:clear'),
  isQueueRunning: (): Promise<boolean> => ipcRenderer.invoke('queue:isRunning'),
  setQueueRunning: (on: boolean): Promise<void> => ipcRenderer.invoke('queue:setRunning', on),
  onQueueRunning: (cb: (on: boolean) => void): (() => void) => {
    const h = (_: unknown, on: boolean): void => cb(on)
    ipcRenderer.on('queue:running', h)
    return () => ipcRenderer.removeListener('queue:running', h)
  },
  getLog: (id: string): Promise<string> => ipcRenderer.invoke('queue:log', id),
  onQueue: (cb: (q: QueueItem[]) => void): (() => void) => {
    const h = (_: unknown, q: QueueItem[]): void => cb(q)
    ipcRenderer.on('queue:update', h)
    return () => ipcRenderer.removeListener('queue:update', h)
  },
  addUrl: (url: string): Promise<number> => ipcRenderer.invoke('queue:addUrl', url),
  toolsStatus: (): Promise<{ state: string; message: string }> =>
    ipcRenderer.invoke('tools:status'),
  onToolsStatus: (cb: (s: { state: string; message: string }) => void): (() => void) => {
    const h = (_: unknown, s: { state: string; message: string }): void => cb(s)
    ipcRenderer.on('tools:status', h)
    return () => ipcRenderer.removeListener('tools:status', h)
  },
  showFile: (path: string): Promise<boolean> => ipcRenderer.invoke('file:show', path),
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:folder'),
  importEdgeCookies: (): Promise<number> => ipcRenderer.invoke('cookies:importEdge'),
  cookieInfo: (): Promise<{ token: string; port: number; extensionDir: string }> =>
    ipcRenderer.invoke('cookies:info'),
  openExtensionDir: (): Promise<string> => ipcRenderer.invoke('cookies:openExtensionDir'),
  onCookiesImported: (cb: (n: number) => void): (() => void) => {
    const h = (_: unknown, n: number): void => cb(n)
    ipcRenderer.on('cookies:imported', h)
    return () => ipcRenderer.removeListener('cookies:imported', h)
  },
  listSubs: (): Promise<Subscription[]> => ipcRenderer.invoke('subs:list'),
  addSub: (url: string, backfill: number): Promise<Subscription> =>
    ipcRenderer.invoke('subs:add', url, backfill),
  updateSub: (id: string, patch: Partial<Subscription>): Promise<void> =>
    ipcRenderer.invoke('subs:update', id, patch),
  removeSub: (id: string): Promise<void> => ipcRenderer.invoke('subs:remove', id),
  checkSubs: (): Promise<number> => ipcRenderer.invoke('subs:check'),
  onSubs: (cb: (s: Subscription[]) => void): (() => void) => {
    const h = (_: unknown, s: Subscription[]): void => cb(s)
    ipcRenderer.on('subs:update', h)
    return () => ipcRenderer.removeListener('subs:update', h)
  },
  queueBlocked: (): Promise<string | null> => ipcRenderer.invoke('queue:blocked'),
  onQueueBlocked: (cb: (r: string | null) => void): (() => void) => {
    const h = (_: unknown, r: string | null): void => cb(r)
    ipcRenderer.on('queue:blocked', h)
    return () => ipcRenderer.removeListener('queue:blocked', h)
  },
  inScheduleWindow: (): Promise<boolean> => ipcRenderer.invoke('queue:inWindow'),
  reorderQueue: (ids: string[]): Promise<void> => ipcRenderer.invoke('queue:reorder', ids),
  getStats: (): Promise<Stats> => ipcRenderer.invoke('stats:get'),
  onAddBest: (cb: () => void): (() => void) => {
    const h = (): void => cb()
    ipcRenderer.on('shortcut:addBest', h)
    return () => ipcRenderer.removeListener('shortcut:addBest', h)
  },
  refreshItem: (id: string): Promise<void> => ipcRenderer.invoke('queue:refresh', id),
  captureBatch: (pages: { url: string; title?: string }[], preset?: Preset): Promise<void> =>
    ipcRenderer.invoke('capture:batch', pages, preset),
  cancelCapture: (): Promise<void> => ipcRenderer.invoke('capture:cancel'),
  captureState: (): Promise<CaptureProgress> => ipcRenderer.invoke('capture:state'),
  onCaptureProgress: (cb: (p: CaptureProgress) => void): (() => void) => {
    const h = (_: unknown, p: CaptureProgress): void => cb(p)
    ipcRenderer.on('capture:progress', h)
    return () => ipcRenderer.removeListener('capture:progress', h)
  },
  getSettings: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
  setSettings: (patch: Partial<Settings>): Promise<Settings> =>
    ipcRenderer.invoke('settings:set', patch)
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
