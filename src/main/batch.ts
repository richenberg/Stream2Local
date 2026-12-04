import { BrowserWindow } from 'electron'
import { addItem } from './queue'
import { captureStream } from './capture'

import type { CaptureProgress } from '../shared/types'

export type BatchProgress = CaptureProgress

let state: BatchProgress = { running: false, done: 0, total: 0, added: 0, failed: [] }
let cancel = false

export const batchState = (): BatchProgress => state
export const cancelBatch = (): void => {
  cancel = true
}

/** Captures each page one at a time (with a pause between them) and queues what it finds. */
export async function captureBatch(
  win: BrowserWindow,
  pages: { url: string; title?: string }[]
): Promise<void> {
  if (state.running) throw new Error('A capture is already running')
  cancel = false
  state = { running: true, done: 0, total: pages.length, added: 0, failed: [] }
  const emit = (): void => {
    if (!win.isDestroyed()) win.webContents.send('capture:progress', state)
  }
  emit()
  for (const p of pages) {
    if (cancel) break
    state.current = p.title || p.url
    emit()
    try {
      const s = await captureStream(p.url)
      addItem({
        source: 'stream',
        url: s.url,
        kind: s.kind,
        headers: s.headers,
        pageUrl: p.url,
        pageTitle: s.pageTitle || p.title,
        isLive: s.isLive,
        variants: s.variants
      })
      state.added++
    } catch (e) {
      state.failed.push({ url: p.url, reason: (e as Error).message })
    }
    state.done++
    emit()
    await new Promise((r) => setTimeout(r, 3000 + Math.random() * 5000))
  }
  state.running = false
  state.current = undefined
  emit()
}
