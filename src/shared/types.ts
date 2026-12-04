export type StreamKind = 'hls' | 'dash'
export type Protection = 'pending' | 'free' | 'aes128' | 'drm' | 'error'

export interface Variant {
  resolution?: string
  bandwidth?: number
  codecs?: string
}

export interface DetectedStream {
  id: string
  url: string
  kind: StreamKind
  pageUrl: string
  pageTitle: string
  headers: Record<string, string>
  detectedAt: number
  protection: Protection
  protectionDetail?: string
  isLive?: boolean
  variants: Variant[]
}

export const BROWSER_PARTITION = 'persist:browser'

export type ItemStatus = 'queued' | 'downloading' | 'paused' | 'done' | 'error' | 'canceled'
export type SubtitleMode = 'soft' | 'separate' | 'none'
export type Container = 'mkv' | 'mp4'
export type Quality = 'best' | '2160' | '1440' | '1080' | '720' | '480'

export interface Preset {
  quality: Quality
  container: Container
  audioLangs: string[]
  subLangs: string[]
  subMode: SubtitleMode
  /** Extract audio only (pasted URLs / YouTube); 'off' keeps video. */
  audioOnly?: 'off' | 'm4a' | 'mp3'
}

export interface QueueItem {
  id: string
  source: 'stream' | 'url'
  url: string
  kind?: StreamKind
  headers: Record<string, string>
  pageUrl?: string
  site: string
  isLive?: boolean
  variants?: Variant[]
  title: string
  series?: string
  season?: number
  episode?: number
  playlist?: string
  playlistIndex?: number
  preset: Preset
  status: ItemStatus
  progress?: { percent: number; speed?: string; eta?: string }
  attempts: number
  notBefore?: number
  error?: string
  outputFile?: string
  /** Why this looks like something already downloaded or queued. */
  duplicate?: string
  /** Manual position in the queue; falls back to creation time. */
  order?: number
  /** Last time the stream URL was re-captured from its page. */
  refreshedAt?: number
  createdAt: number
  finishedAt?: number
}

export interface SiteOverride {
  concurrency?: number
  waitMin?: number
  waitMax?: number
}

export interface Settings {
  rootDir: string
  concurrency: number
  waitMin: number
  waitMax: number
  bandwidthLimitKBps: number
  retries: number
  rateLimitPauseMin: number
  siteOverrides: Record<string, SiteOverride>
  preset: Preset
  cookieToken?: string
  schedule: { enabled: boolean; start: string; end: string }
  monitorIntervalHours: number
  closeToTray: boolean
  launchAtLogin: boolean
  trayHintShown?: boolean
  notify: boolean
  minFreeGB: number
  sponsorBlock: 'off' | 'mark' | 'remove'
  /** Season folder name; {n} = 1, {nn} = 01. */
  seasonFolder: string
}

export interface Subscription {
  id: string
  url: string
  name: string
  addedAt: number
  lastChecked?: number
  lastError?: string
  seenIds: string[]
  enabled: boolean
  minMinutes?: number
  skipShorts?: boolean
}

export interface AddInput {
  source: 'stream' | 'url'
  url: string
  kind?: StreamKind
  headers?: Record<string, string>
  pageUrl?: string
  pageTitle?: string
  isLive?: boolean
  variants?: Variant[]
  playlist?: string
  playlistIndex?: number
  preset?: Preset
}

export interface Stats {
  totalFiles: number
  totalBytes: number
  missingFiles: number
  byGroup: { name: string; files: number; bytes: number }[]
  byMonth: { month: string; files: number; bytes: number }[]
  freeBytes: number | null
}

export interface CaptureProgress {
  running: boolean
  done: number
  total: number
  current?: string
  added: number
  failed: { url: string; reason: string }[]
}
