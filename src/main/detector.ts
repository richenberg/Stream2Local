import { BrowserWindow, session, webContents } from 'electron'
import { randomUUID } from 'crypto'
import { BROWSER_PARTITION, type DetectedStream, type Variant } from '../shared/types'

const PROBE_HEADER = 'x-s2l-probe'
const KEEP_HEADERS = ['cookie', 'referer', 'origin', 'user-agent', 'authorization']

export const streams = new Map<string, DetectedStream>()

/** Hidden capture windows register here; their streams go to the hook instead of the visible panel. */
export const captureHooks = new Map<number, (s: DetectedStream) => void>()

function kindOf(url: string): DetectedStream['kind'] | null {
  const path = url.split(/[?#]/)[0].toLowerCase()
  if (path.endsWith('.m3u8')) return 'hls'
  if (path.endsWith('.mpd')) return 'dash'
  return null
}

function attr(line: string, name: string): string | undefined {
  const m = line.match(new RegExp(`${name}=("([^"]*)"|[^,]*)`))
  return m ? (m[2] ?? m[1]) : undefined
}

const DRM_KEYFORMAT = /widevine|playready|fairplay|streamingkeydelivery|edef8ba9|9a04f079/i

function hlsKeyProtection(text: string): { p: DetectedStream['protection']; d?: string } | null {
  for (const line of text.split('\n')) {
    if (!line.startsWith('#EXT-X-KEY') && !line.startsWith('#EXT-X-SESSION-KEY')) continue
    const method = attr(line, 'METHOD') ?? ''
    const fmt = attr(line, 'KEYFORMAT') ?? ''
    if (method === 'NONE') continue
    if (method.startsWith('SAMPLE-AES') || DRM_KEYFORMAT.test(fmt))
      return { p: 'drm', d: fmt || method }
    if (method === 'AES-128') return { p: 'aes128' }
  }
  return null
}

async function probe(s: DetectedStream, notify: () => void): Promise<void> {
  const ses = session.fromPartition(BROWSER_PARTITION)
  // Try the browser session first (same network stack as the page), then plain Node fetch,
  // which accepts every header as-is. Keep both errors so the UI can explain a failure.
  const get = async (url: string): Promise<string> => {
    const errors: string[] = []
    try {
      const res = await ses.fetch(url, { headers: { ...s.headers, [PROBE_HEADER]: '1' } })
      if (res.ok) return await res.text()
      errors.push(`session: HTTP ${res.status}`)
    } catch (e) {
      errors.push(`session: ${(e as Error).message}`)
    }
    try {
      const res = await fetch(url, { headers: s.headers })
      if (res.ok) return await res.text()
      errors.push(`direct: HTTP ${res.status}`)
    } catch (e) {
      errors.push(`direct: ${(e as Error).message}`)
    }
    throw new Error(errors.join(' � '))
  }
  try {
    const text = await get(s.url)
    if (s.kind === 'dash') {
      const cps = [...text.matchAll(/<ContentProtection[^>]*schemeIdUri="([^"]+)"/gi)].map(
        (m) => m[1]
      )
      const drm = cps.find((u) => !/mp4protection/i.test(u))
      s.protection = drm || cps.length ? 'drm' : 'free'
      s.protectionDetail = drm
      s.isLive = /type="dynamic"/i.test(text)
      s.variants = [...text.matchAll(/<Representation[^>]*>/gi)]
        .map((m): Variant => {
          const w = m[0].match(/width="(\d+)"/)?.[1]
          const h = m[0].match(/height="(\d+)"/)?.[1]
          return {
            resolution: w && h ? `${w}x${h}` : undefined,
            bandwidth: Number(m[0].match(/bandwidth="(\d+)"/)?.[1]) || undefined,
            codecs: m[0].match(/codecs="([^"]+)"/)?.[1]
          }
        })
        .filter((v) => v.resolution)
    } else {
      const lines = text.split('\n').map((l) => l.trim())
      const variants: Variant[] = []
      let firstMedia: string | undefined
      lines.forEach((l, i) => {
        if (l.startsWith('#EXT-X-STREAM-INF')) {
          variants.push({
            resolution: attr(l, 'RESOLUTION'),
            bandwidth: Number(attr(l, 'BANDWIDTH')) || undefined,
            codecs: attr(l, 'CODECS')
          })
          firstMedia ??= lines[i + 1]
        }
      })
      s.variants = variants
      let key = hlsKeyProtection(text)
      let media = text
      if (!key && firstMedia) {
        media = await get(new URL(firstMedia, s.url).toString())
        key = hlsKeyProtection(media)
      }
      s.protection = key?.p ?? 'free'
      s.protectionDetail = key?.d
      s.isLive = media.includes('#EXTINF') && !media.includes('#EXT-X-ENDLIST')
    }
  } catch (e) {
    s.protection = 'error'
    s.protectionDetail = (e as Error).message
  }
  notify()
}

export function setupDetector(win: BrowserWindow): void {
  const ses = session.fromPartition(BROWSER_PARTITION)
  const send = (): void => {
    if (!win.isDestroyed()) win.webContents.send('streams:update', [...streams.values()])
  }

  ses.webRequest.onBeforeSendHeaders((details, cb) => {
    cb({ requestHeaders: details.requestHeaders })
    if (details.requestHeaders[PROBE_HEADER]) return
    const kind = kindOf(details.url)
    const hook = details.webContentsId ? captureHooks.get(details.webContentsId) : undefined
    // The same playlist is often requested again with a fresh token in the query string.
    const path = details.url.split(/[?#]/)[0]
    if (!kind) return
    if (!hook && [...streams.values()].some((s) => s.url.split(/[?#]/)[0] === path)) return

    const wc = details.webContentsId ? webContents.fromId(details.webContentsId) : undefined
    const pageUrl = wc?.getURL() ?? ''
    const headers: Record<string, string> = {}
    for (const [k, v] of Object.entries(details.requestHeaders))
      if (KEEP_HEADERS.includes(k.toLowerCase())) headers[k] = v

    const s: DetectedStream = {
      id: randomUUID(),
      url: details.url,
      kind,
      pageUrl,
      pageTitle: wc?.getTitle() ?? '',
      headers,
      detectedAt: Date.now(),
      protection: 'pending',
      variants: []
    }
    if (hook) {
      void probe(s, () => undefined).then(() => {
        if (wc && !wc.isDestroyed()) s.pageTitle = wc.getTitle() || s.pageTitle
        hook(s)
      })
      return
    }
    streams.set(s.id, s)
    send()
    void probe(s, send).then(() => {
      // The page title is often still empty when the first request fires; read it again now.
      if (!s.pageTitle && wc && !wc.isDestroyed()) {
        s.pageTitle = wc.getTitle()
        send()
      }
      // A media playlist with no variants on a page that has a master is noise (often an ad
      // or a single rendition). Prune both ways: the master may be detected after it.
      let pruned = false
      for (const o of [...streams.values()])
        if (
          o.kind === 'hls' &&
          o.protection !== 'pending' &&
          o.variants.length === 0 &&
          [...streams.values()].some(
            (m) =>
              m.variants.length > 0 &&
              // Same page, or the same CDN host (SPAs change the URL while the player loads).
              (m.pageUrl === o.pageUrl || new URL(m.url).host === new URL(o.url).host)
          )
        ) {
          streams.delete(o.id)
          pruned = true
        }
      if (pruned) send()
    })
  })
}

export function clearStreams(): void {
  streams.clear()
}
