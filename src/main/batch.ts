import { BrowserWindow } from 'electron'
import { addItem } from './queue'
import { captureStream } from './capture'

import type { CaptureProgress, Preset } from '../shared/types'

export type BatchProgress = CaptureProgress

let state: BatchProgress = { running: false, done: 0, total: 0, added: 0, failed: [] }
let cancel = false

export const batchState = (): BatchProgress => state
export const cancelBatch = (): void => {
  cancel = true
}

/** Captures each page one at a time (with a pause between them) and queues what it finds. */
const PARALLEL = 3

export async function captureBatch(
  win: BrowserWindow,
  pages: { url: string; title?: string }[],
  preset?: Preset
): Promise<void> {
  if (state.running) throw new Error('A capture is already running')
  cancel = false
  state = { running: true, done: 0, total: pages.length, added: 0, failed: [] }
  const emit = (): void => {
    if (!win.isDestroyed()) win.webContents.send('capture:progress', state)
  }
  emit()
  // A few pages at a time: capturing only loads the player, so this is light on the site.
  const todo = [...pages]
  const worker = async (): Promise<void> => {
    for (let p = todo.shift(); p && !cancel; p = todo.shift()) {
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
          variants: s.variants,
          preset
        })
        state.added++
      } catch (e) {
        state.failed.push({ url: p.url, reason: (e as Error).message })
      }
      state.done++
      emit()
      await new Promise((r) => setTimeout(r, 500 + Math.random() * 1500))
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, pages.length) }, worker))
  state.running = false
  state.current = undefined
  emit()
}
