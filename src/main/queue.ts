import { BrowserWindow, Notification } from 'electron'
import { existsSync, statfsSync } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import type { AddInput, QueueItem } from '../shared/types'
import { parseTitle, relativeOutput, siteOf } from '../shared/naming'
import { deleteItem, loadItems, saveItem } from './db'
import { getSettings } from './settings'

export class RateLimitError extends Error {}

export interface RunContext {
  signal: AbortSignal
  progress: (p: QueueItem['progress']) => void
  log: (line: string) => void
}

/** Implemented by the download layer; resolves with the final output file. */
export type Runner = (item: QueueItem, ctx: RunContext) => Promise<string>

let runner: Runner = async () => {
  throw new Error('Downloader not available yet')
}
/** Re-captures a fresh stream URL from the item's page (signed URLs expire). */
export type Refresher = (item: QueueItem) => Promise<Partial<QueueItem>>
let refresher: Refresher | null = null
export const setRefresher = (r: Refresher): void => {
  refresher = r
}

const looksExpired = (msg: string): boolean =>
  /\b(401|403|404|410)\b|forbidden|expired|unauthori[sz]ed/i.test(msg)

/** Gets a new URL for a detected stream and puts it back in line. */
export async function refreshItem(id: string): Promise<void> {
  const it = items.get(id)
  if (!it || !refresher || it.source !== 'stream' || !it.pageUrl) return
  it.status = 'queued'
  it.notBefore = Date.now() + 10 * 60_000 // hold while refreshing
  it.error = 'Refreshing link from the page…'
  persist(it)
  try {
    Object.assign(it, await refresher(it), {
      refreshedAt: Date.now(),
      error: undefined,
      notBefore: undefined
    })
  } catch (e) {
    it.status = 'error'
    it.notBefore = undefined
    it.error = `Link expired and refresh failed: ${(e as Error).message}`
  }
  if (items.has(id)) persist(it)
}

export const setRunner = (r: Runner): void => {
  runner = r
}

const items = new Map<string, QueueItem>()
const running = new Map<string, AbortController>()
const siteNextStart = new Map<string, number>()
const sitePausedUntil = new Map<string, number>()
const logs = new Map<string, string[]>()
let win: BrowserWindow | null = null
let timer: NodeJS.Timeout | null = null
/** The queue only starts new downloads after the user presses Start. */
let queueRunning = false
/** Set once a download starts in this run, so an empty queue does not instantly "finish". */
let didWork = false
/** Why the queue is not starting new downloads right now (shown in the UI). */
let blocked: string | null = null
export const blockedReason = (): string | null => blocked

function notify(title: string, body: string): void {
  if (getSettings().notify && Notification.isSupported()) new Notification({ title, body }).show()
}

const label = (it: QueueItem): string =>
  it.series
    ? `${it.series} S${String(it.season).padStart(2, '0')}E${String(it.episode).padStart(2, '0')} — ${it.title}`
    : it.title

/** Flags items whose output file already exists, or that match another item in the queue. */
function findDuplicate(it: QueueItem): string | undefined {
  const fmt = getSettings().seasonFolder
  const base = join(getSettings().rootDir, ...relativeOutput(it, fmt))
  for (const ext of ['mkv', 'mp4', 'webm', 'm4a', 'mp3'])
    if (existsSync(`${base}.${ext}`)) return `Already downloaded: ${base}.${ext}`
  const same = [...items.values()].find(
    (o) =>
      o.id !== it.id &&
      o.status !== 'canceled' &&
      (o.url.split('?')[0] === it.url.split('?')[0] ||
        relativeOutput(o, fmt).join('/') === relativeOutput(it, fmt).join('/'))
  )
  if (same) return same.status === 'done' ? 'Already in History' : 'Already in the queue'
  return undefined
}

function freeGB(dir: string): number | null {
  try {
    // The root folder may not exist yet; measure the drive it will be created on.
    let d = dir
    while (!existsSync(d) && d !== join(d, '..')) d = join(d, '..')
    const st = statfsSync(d)
    return (st.bavail * st.bsize) / 1024 ** 3
  } catch {
    return null
  }
}

export const isRunning = (): boolean => queueRunning

const minutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** True while the clock is inside the configured download window (which may cross midnight). */
export function inScheduleWindow(d = new Date()): boolean {
  const { schedule } = getSettings()
  if (!schedule.enabled) return false
  const now = d.getHours() * 60 + d.getMinutes()
  const a = minutes(schedule.start)
  const b = minutes(schedule.end)
  return a <= b ? now >= a && now < b : now >= a || now < b
}
export function setRunning(on: boolean): void {
  queueRunning = on
  if (on) didWork = false
  emit()
}

/** Removes everything that is not downloading or finished (finished items live in History). */
export function clearQueue(): void {
  for (const it of [...items.values()]) {
    if (it.status === 'downloading' || it.status === 'done') continue
    items.delete(it.id)
    deleteItem(it.id)
  }
  emit()
}

function emit(): void {
  if (win && !win.isDestroyed()) {
    win.webContents.send('queue:update', listItems())
    win.webContents.send('queue:running', queueRunning)
    win.webContents.send('queue:blocked', blocked)
  }
}

function persist(item: QueueItem): void {
  saveItem(item)
  emit()
}

export function listItems(): QueueItem[] {
  return [...items.values()].sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt))
}

/** Applies a new order for the given ids; others keep their relative place after them. */
export function reorder(ids: string[]): void {
  const base = Math.min(...[...items.values()].map((i) => i.order ?? i.createdAt))
  ids.forEach((id, idx) => {
    const it = items.get(id)
    if (!it) return
    it.order = base + idx
    saveItem(it)
  })
  emit()
}

export function getLog(id: string): string {
  return (logs.get(id) ?? []).join('\n')
}

export function initQueue(w: BrowserWindow): void {
  win = w
  for (const it of loadItems()) {
    // Anything that was mid-download when the app closed starts again.
    if (it.status === 'downloading') it.status = 'queued'
    // Items added before a title format was understood get a second chance.
    if (it.status !== 'done' && !it.series) {
      const p = parseTitle(it.title)
      if (p.series) Object.assign(it, p)
    }
    items.set(it.id, it)
  }
  timer ??= setInterval(tick, 1000)
}

export function addItem(input: AddInput): QueueItem {
  const parsed = parseTitle(input.pageTitle ?? '')
  const item: QueueItem = {
    id: randomUUID(),
    source: input.source,
    url: input.url,
    kind: input.kind,
    headers: input.headers ?? {},
    pageUrl: input.pageUrl,
    site: siteOf(input.pageUrl || input.url),
    isLive: input.isLive,
    variants: input.variants,
    playlist: input.playlist,
    playlistIndex: input.playlistIndex,
    title: parsed.title,
    series: parsed.series,
    season: parsed.season,
    episode: parsed.episode,
    preset: structuredClone(input.preset ?? getSettings().preset),
    status: 'queued',
    attempts: 0,
    createdAt: Date.now()
  }
  item.duplicate = findDuplicate(item)
  items.set(item.id, item)
  persist(item)
  return item
}

export function updateItem(id: string, patch: Partial<QueueItem>): void {
  const it = items.get(id)
  if (!it) return
  Object.assign(it, patch)
  if (it.status !== 'done') it.duplicate = findDuplicate(it)
  persist(it)
}

export function removeItem(id: string): void {
  running.get(id)?.abort()
  items.delete(id)
  deleteItem(id)
  emit()
}

export function pauseItem(id: string): void {
  const it = items.get(id)
  if (!it || !['queued', 'downloading'].includes(it.status)) return
  running.get(id)?.abort()
  it.status = 'paused'
  persist(it)
}

export function resumeItem(id: string): void {
  const it = items.get(id)
  if (!it || !['paused', 'error', 'canceled'].includes(it.status)) return
  if (it.status !== 'paused') it.attempts = 0
  it.status = 'queued'
  it.error = undefined
  it.notBefore = undefined
  persist(it)
}

/** Stops a live recording; the runner treats the abort as "finish and save". */
export function stopItem(id: string): void {
  const ctl = running.get(id)
  if (ctl) ctl.abort('stop')
}

const rand = (min: number, max: number): number => min + Math.random() * Math.max(0, max - min)

function limitsFor(site: string): { concurrency: number; waitMin: number; waitMax: number } {
  const s = getSettings()
  const o = s.siteOverrides[site] ?? {}
  return {
    concurrency: o.concurrency ?? s.concurrency,
    waitMin: o.waitMin ?? s.waitMin,
    waitMax: o.waitMax ?? s.waitMax
  }
}

function tick(): void {
  // Start button runs the queue now; the schedule window runs it automatically.
  if (!queueRunning && !inScheduleWindow()) return
  const now = Date.now()
  const s = getSettings()
  const free = s.minFreeGB > 0 ? freeGB(s.rootDir) : null
  const nextBlocked =
    free !== null && free < s.minFreeGB
      ? `Paused: only ${free.toFixed(1)} GB free (minimum ${s.minFreeGB} GB)`
      : null
  if (nextBlocked !== blocked) {
    if (nextBlocked) notify('Stream2Local paused', nextBlocked)
    blocked = nextBlocked
    emit()
  }
  if (blocked) return
  // Everything finished: tell the user and stop the queue.
  const pending = [...items.values()].some((i) => i.status === 'queued' || i.status === 'downloading')
  if (!pending && running.size === 0) {
    if (queueRunning && didWork) {
      const failed = [...items.values()].filter((i) => i.status === 'error').length
      notify(
        'All downloads finished',
        failed ? `Queue stopped — ${failed} failed` : 'Queue stopped — nothing left to download'
      )
      queueRunning = false
      didWork = false
      emit()
    }
    return
  }
  for (const it of listItems()) {
    if (it.status !== 'queued' || running.has(it.id)) continue
    if ((it.notBefore ?? 0) > now) continue
    if ((sitePausedUntil.get(it.site) ?? 0) > now) continue
    if ((siteNextStart.get(it.site) ?? 0) > now) continue
    const lim = limitsFor(it.site)
    const activeOnSite = [...running.keys()].filter((id) => items.get(id)?.site === it.site).length
    if (activeOnSite >= lim.concurrency || running.size >= Math.max(s.concurrency, lim.concurrency))
      continue
    start(it)
  }
}

function start(it: QueueItem): void {
  const ctl = new AbortController()
  running.set(it.id, ctl)
  didWork = true
  it.status = 'downloading'
  it.progress = { percent: 0 }
  it.attempts++
  logs.set(it.id, [])
  persist(it)

  let lastEmit = 0
  const ctx: RunContext = {
    signal: ctl.signal,
    progress: (p) => {
      it.progress = p
      if (Date.now() - lastEmit > 500) {
        lastEmit = Date.now()
        emit()
      }
    },
    log: (line) => {
      const l = logs.get(it.id)!
      l.push(line)
      if (l.length > 2000) l.shift()
    }
  }

  runner(it, ctx)
    .then((file) => {
      it.status = 'done'
      it.outputFile = file
      it.finishedAt = Date.now()
      it.progress = { percent: 100 }
      notify('Download finished', label(it))
    })
    .catch((e: Error) => {
      if (!items.has(it.id)) return
      if (ctl.signal.aborted && it.status === 'paused') return
      const s = getSettings()
      if (e instanceof RateLimitError) {
        sitePausedUntil.set(it.site, Date.now() + s.rateLimitPauseMin * 60_000)
        it.attempts--
        it.status = 'queued'
        it.error = `Rate limited — ${it.site} paused for ${s.rateLimitPauseMin} min`
        return
      }
      it.error = e.message
      const recent = it.refreshedAt && Date.now() - it.refreshedAt < 10 * 60_000
      if (it.source === 'stream' && it.pageUrl && refresher && looksExpired(e.message) && !recent) {
        it.attempts = Math.max(0, it.attempts - 1)
        queueMicrotask(() => void refreshItem(it.id))
        return
      }
      if (it.attempts <= s.retries) {
        it.status = 'queued'
        it.notBefore = Date.now() + 30_000 * 2 ** (it.attempts - 1)
      } else {
        it.status = 'error'
        notify('Download failed', `${label(it)}\n${e.message.slice(0, 120)}`)
      }
    })
    .finally(() => {
      running.delete(it.id)
      const lim = limitsFor(it.site)
      siteNextStart.set(it.site, Date.now() + rand(lim.waitMin, lim.waitMax) * 1000)
      if (items.has(it.id)) persist(it)
    })
}
