import { BrowserWindow } from 'electron'
import { execFile } from 'child_process'
import { randomUUID } from 'crypto'
import { promisify } from 'util'
import type { Subscription } from '../shared/types'
import { loadKV, saveKV } from './db'
import { addItem } from './queue'
import { getSettings } from './settings'
import { tool, toolsReady } from './tools'

const exec = promisify(execFile)
const KEY = 'subscriptions'
const FETCH_LATEST = 30

let subs: Subscription[] = []
let win: BrowserWindow | null = null
let checking = false

const emit = (): void => {
  if (win && !win.isDestroyed()) win.webContents.send('subs:update', subs)
}
const persist = (): void => {
  saveKV(KEY, subs)
  emit()
}

/** A bare channel URL lists tabs, not videos; point it at the Videos tab. */
function normalize(url: string): string {
  const u = url.trim().replace(/\/+$/, '')
  if (/youtube\.com\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)$/i.test(u)) return `${u}/videos`
  return u
}

interface Entry {
  id: string
  url?: string
  title?: string
  duration?: number
}

function wanted(sub: Subscription, e: Entry): boolean {
  if (
    sub.skipShorts &&
    (/\/shorts\//.test(e.url ?? '') || (e.duration !== undefined && e.duration <= 60))
  )
    return false
  if (sub.minMinutes && e.duration !== undefined && e.duration < sub.minMinutes * 60) return false
  return true
}

async function latest(url: string): Promise<{ name: string; entries: Entry[] }> {
  await toolsReady()
  const { stdout } = await exec(
    tool('yt-dlp'),
    ['-J', '--flat-playlist', '--playlist-end', String(FETCH_LATEST), url],
    { maxBuffer: 64 * 1024 * 1024, windowsHide: true, timeout: 180_000 }
  )
  const info = JSON.parse(stdout) as {
    title?: string
    channel?: string
    uploader?: string
    entries?: Entry[]
  }
  const name = (info.channel || info.uploader || info.title || 'Channel').replace(
    /\s*-\s*Videos$/i,
    ''
  )
  return { name, entries: (info.entries ?? []).filter((e) => e.id) }
}

export const listSubs = (): Subscription[] => subs

/** Subscribes and marks what is already published as seen; optionally queues the newest `backfill` videos. */
export async function addSub(rawUrl: string, backfill = 0): Promise<Subscription> {
  const url = normalize(rawUrl)
  if (subs.some((s) => s.url === url)) throw new Error('Already subscribed')
  const { name, entries } = await latest(url)
  const sub: Subscription = {
    id: randomUUID(),
    url,
    name,
    addedAt: Date.now(),
    lastChecked: Date.now(),
    seenIds: entries.map((e) => e.id),
    enabled: true
  }
  entries
    .filter((e) => wanted(sub, e))
    .slice(0, backfill)
    .reverse()
    .forEach((e) => queueEntry(sub, e))
  subs.push(sub)
  persist()
  return sub
}

function queueEntry(sub: Subscription, e: Entry): void {
  addItem({
    source: 'url',
    url: e.url?.startsWith('http') ? e.url : `https://www.youtube.com/watch?v=${e.id}`,
    pageUrl: sub.url,
    pageTitle: e.title ?? e.id,
    playlist: sub.name
  })
}

export function updateSub(id: string, patch: Partial<Subscription>): void {
  const s = subs.find((x) => x.id === id)
  if (!s) return
  Object.assign(s, patch)
  persist()
}

export function removeSub(id: string): void {
  subs = subs.filter((s) => s.id !== id)
  persist()
}

/** Checks every enabled subscription and queues videos that were not seen before. Returns how many were queued. */
export async function checkAll(): Promise<number> {
  if (checking) return 0
  checking = true
  let queued = 0
  try {
    for (const sub of subs.filter((s) => s.enabled)) {
      try {
        const { entries } = await latest(sub.url)
        const seen = new Set(sub.seenIds)
        const fresh = entries.filter((e) => !seen.has(e.id))
        const keep = fresh.filter((e) => wanted(sub, e))
        keep.reverse().forEach((e) => queueEntry(sub, e))
        queued += keep.length
        // Keep the seen list bounded but well beyond what one check fetches.
        sub.seenIds = [...fresh.map((e) => e.id), ...sub.seenIds].slice(0, 500)
        sub.lastError = undefined
      } catch (e) {
        sub.lastError =
          (e as Error).message.split('\n').find((l) => /ERROR/.test(l)) ?? 'Check failed'
      }
      sub.lastChecked = Date.now()
      persist()
    }
  } finally {
    checking = false
  }
  return queued
}

export function initMonitor(w: BrowserWindow): void {
  win = w
  subs = loadKV<Subscription[]>(KEY, [])
  // Check once shortly after start, then whenever the configured interval has elapsed.
  setInterval(() => {
    const every = getSettings().monitorIntervalHours * 3_600_000
    const due = subs.some((s) => s.enabled && Date.now() - (s.lastChecked ?? 0) >= every)
    if (due) void checkAll()
  }, 60_000)
}
