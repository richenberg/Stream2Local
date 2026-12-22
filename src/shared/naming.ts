import type { QueueItem } from './types'

export interface ParsedTitle {
  title: string
  series?: string
  season?: number
  episode?: number
}

const SITE_SUFFIX =
  /\s*[|\-–—]\s*(youtube|globoplay|crunchyroll|max|hbo max|disney\+|netflix|prime video|assistir.*|watch.*|online no globoplay)\s*$/i

export function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return 'unknown'
  }
}

export function parseTitle(raw: string): ParsedTitle {
  const clean = raw
    .replace(SITE_SUFFIX, '')
    // "… online no Globoplay" / "Assistir … online" have no separator before the site name.
    .replace(/\s+(online\s+)?(no|na|on)\s+(globoplay|youtube|crunchyroll|netflix)\s*$/i, '')
    .replace(/\s+online$/i, '')
    .replace(/^\(\d+\)\s*/, '')
    .trim()
  const patterns: RegExp[] = [
    // Globoplay: "T1:E8 - Episódio 8 - O Jogo Que Mudou A História"
    /^T(?<s>\d{1,2}):E(?<e>\d{1,3})\s*[-–]\s*(?<title>.+?)\s*[-–]\s*(?<series>.+)$/i,
    /^(?<series>.+?)[\s._-]+S(?<s>\d{1,2})[\s._]*E(?<e>\d{1,3})(?:[\s._:-]+(?<title>.+))?$/i,
    /^(?<series>.+?)[\s._-]+(?<s>\d{1,2})x(?<e>\d{1,3})(?:[\s._:-]+(?<title>.+))?$/i,
    /^(?<series>.+?)[\s,:-]+(?:temporada|season)\s*(?<s>\d{1,2})[\s,:-]+(?:epis[óo]dio|episode|ep\.?)\s*(?<e>\d{1,3})(?:[\s:-]+(?<title>.+))?$/i
  ]
  for (const p of patterns) {
    const m = clean.match(p)
    if (m?.groups) {
      let series = m.groups.series.trim()
      let season = Number(m.groups.s)
      // Globoplay splits some shows into "Parte I - Carcereiros", "Parte II - Carcereiros"…
      const part = series.match(/^(?:parte|part|temporada|season)\s+([IVXLC]+|\d+)\s*[-–:]\s*(.+)$/i)
      if (part) {
        series = part[2].trim()
        season = /^\d+$/.test(part[1]) ? Number(part[1]) : romanToInt(part[1])
      }
      return {
        series,
        season,
        episode: Number(m.groups.e),
        title: m.groups.title?.trim() || `Episode ${Number(m.groups.e)}`
      }
    }
  }
  return { title: clean || 'Untitled' }
}

function romanToInt(r: string): number {
  const v: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 }
  const s = r.toUpperCase()
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const cur = v[s[i]]
    n += cur < (v[s[i + 1]] ?? 0) ? -cur : cur
  }
  return n
}

export function sanitize(name: string): string {
  return (
    name
      // eslint-disable-next-line no-control-regex
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/[. ]+$/, '')
      .trim()
      .slice(0, 150) || 'Untitled'
  )
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** Path relative to the root folder, without extension. */
export function relativeOutput(
  item: Pick<
    QueueItem,
    'title' | 'series' | 'season' | 'episode' | 'site' | 'playlist' | 'playlistIndex'
  >,
  seasonFolder = 'Season {nn}'
): string[] {
  if (item.series && item.season != null && item.episode != null) {
    const s = sanitize(item.series)
    return [
      s,
      sanitize(seasonFolder.replace('{nn}', pad(item.season)).replace('{n}', String(item.season))),
      `${s} - S${pad(item.season)}E${pad(item.episode)} - ${sanitize(item.title)}`
    ]
  }
  if (item.playlist) {
    const idx = item.playlistIndex != null ? `${pad(item.playlistIndex)} - ` : ''
    return [sanitize(item.site), sanitize(item.playlist), `${idx}${sanitize(item.title)}`]
  }
  return [sanitize(item.site), sanitize(item.title)]
}
