import { session } from 'electron'
import { spawn, execFile } from 'child_process'
import { mkdirSync, writeFileSync, existsSync, readdirSync, statSync } from 'fs'
import { join, dirname, basename } from 'path'
import { promisify } from 'util'
import { BROWSER_PARTITION, type AddInput, type QueueItem } from '../shared/types'
import { relativeOutput } from '../shared/naming'
import { RateLimitError, type RunContext } from './queue'
import { binDir, tool, toolsReady } from './tools'
import { getSettings } from './settings'

const exec = promisify(execFile)

/** Writes every cookie of the in-app browser profile to a Netscape cookies.txt for yt-dlp. */
async function exportCookies(): Promise<string> {
  const cookies = await session.fromPartition(BROWSER_PARTITION).cookies.get({})
  const lines = ['# Netscape HTTP Cookie File']
  for (const c of cookies) {
    const domain = c.domain ?? ''
    lines.push(
      [
        domain,
        domain.startsWith('.') ? 'TRUE' : 'FALSE',
        c.path ?? '/',
        c.secure ? 'TRUE' : 'FALSE',
        Math.floor(c.expirationDate ?? 0),
        c.name,
        c.value
      ].join('\t')
    )
  }
  const file = join(binDir(), 'cookies.txt')
  writeFileSync(file, lines.join('\n') + '\n')
  return file
}

function killTree(pid?: number): void {
  if (pid) execFile('taskkill', ['/pid', String(pid), '/T', '/F'], () => undefined)
}

function spawnTool(
  exe: string,
  args: string[],
  ctx: RunContext,
  onLine: (line: string) => void
): Promise<{ code: number; output: string }> {
  return new Promise((resolve, reject) => {
    ctx.log(`> ${basename(exe)} ${args.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`)
    const p = spawn(exe, args, { windowsHide: true })
    let output = ''
    const handle = (buf: Buffer): void => {
      for (const raw of buf.toString().split(/[\r\n]+/)) {
        // eslint-disable-next-line no-control-regex
        const line = raw.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').trim()
        if (!line) continue
        output = (output + '\n' + line).slice(-20000)
        ctx.log(line)
        onLine(line)
      }
    }
    p.stdout.on('data', handle)
    p.stderr.on('data', handle)
    const onAbort = (): void => killTree(p.pid)
    ctx.signal.addEventListener('abort', onAbort, { once: true })
    p.on('error', reject)
    p.on('close', (code) => {
      ctx.signal.removeEventListener('abort', onAbort)
      resolve({ code: code ?? -1, output })
    })
  })
}

function checkRateLimit(output: string): void {
  if (/HTTP Error 429|429 Too Many|status code 429|confirm you.re not a bot/i.test(output))
    throw new RateLimitError('Rate limited (HTTP 429)')
}

const lastError = (output: string): string =>
  output
    .split('\n')
    .reverse()
    .find((l) => /error|fail/i.test(l))
    ?.slice(0, 300) ?? 'Download failed'

function outputBase(item: QueueItem): string {
  return join(getSettings().rootDir, ...relativeOutput(item, getSettings().seasonFolder))
}

const SUB_LANG = (l: string): string => l.split('-')[0].toLowerCase()

async function runYtDlp(item: QueueItem, ctx: RunContext): Promise<string> {
  const s = getSettings()
  const p = item.preset
  const base = outputBase(item)
  mkdirSync(dirname(base), { recursive: true })
  const allAudio = p.audioLangs.some((l) => l.toLowerCase() === 'all')
  const wantsPt = p.audioLangs.some((l) => l.toLowerCase().startsWith('pt'))
  const args = [
    item.url,
    '--no-playlist',
    '--newline',
    '--ffmpeg-location',
    tool('ffmpeg'),
    '--cookies',
    await exportCookies(),
    '-f',
    allAudio
      ? 'bv*+mergeall[vcodec=none]/bv*+ba/b'
      : wantsPt
        ? 'bv*+ba[language^=pt]+ba/bv*+ba/b'
        : 'bv*+ba/b',
    '--audio-multistreams',
    '--merge-output-format',
    p.container,
    '--embed-metadata',
    '--embed-chapters',
    '-o',
    `${base}.%(ext)s`,
    '--progress-template',
    'download:S2L %(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s'
  ]
  const audio = p.audioOnly && p.audioOnly !== 'off' ? p.audioOnly : null
  if (audio) {
    // Replace the video format selection with best audio and convert it.
    const f = args.indexOf('-f')
    args.splice(f, 2, '-f', 'ba/b')
    const m = args.indexOf('--merge-output-format')
    args.splice(m, 2)
    args.push('-x', '--audio-format', audio, '--embed-thumbnail')
  }
  if (p.quality !== 'best' && !audio) args.push('-S', `res:${p.quality}`)
  if (s.bandwidthLimitKBps > 0) args.push('-r', `${s.bandwidthLimitKBps}K`)
  if (s.sponsorBlock !== 'off' && /youtube\.com|youtu\.be/i.test(item.url)) {
    const cats = 'sponsor,selfpromo,interaction'
    args.push(s.sponsorBlock === 'remove' ? '--sponsorblock-remove' : '--sponsorblock-mark', cats)
  }
  if (p.subMode !== 'none' && !audio) {
    const all = p.subLangs.some((l) => l.toLowerCase() === 'all')
    const langs = all
      ? 'all,-live_chat'
      : [...new Set(p.subLangs.flatMap((l) => [l, `${SUB_LANG(l)}.*`]))].join(',')
    args.push('--write-subs', '--sub-langs', langs)
    if (p.subMode === 'soft') args.push('--embed-subs')
    else args.push('--convert-subs', 'srt')
  }
  if (item.headers['referer'] || item.headers['Referer'])
    args.push('--referer', item.headers['referer'] ?? item.headers['Referer'])

  const { code, output } = await spawnTool(tool('yt-dlp'), args, ctx, (line) => {
    const m = line.match(/^S2L\s+([\d.]+)%\|([^|]*)\|(.*)$/)
    if (m) ctx.progress({ percent: Number(m[1]), speed: m[2].trim(), eta: m[3].trim() })
  })
  if (ctx.signal.aborted) throw new Error('Stopped')
  checkRateLimit(output)
  if (code !== 0) throw new Error(lastError(output))
  return `${base}.${audio ?? p.container}`
}

function pickVariant(item: QueueItem): string {
  const q = item.preset.quality
  const heights = (item.variants ?? [])
    .map((v) => v.resolution)
    .filter((r): r is string => !!r)
    .map((r) => ({ r, h: Number(r.split('x')[1]) }))
    .sort((a, b) => b.h - a.h)
  if (q === 'best' || heights.length === 0) return 'for=best'
  const pick = heights.find((x) => x.h <= Number(q)) ?? heights[heights.length - 1]
  return `res="${pick.r.replace('x', '\\*')}":for=best`
}

async function runNm3u8(item: QueueItem, ctx: RunContext): Promise<string> {
  const s = getSettings()
  const p = item.preset
  const base = outputBase(item)
  const dir = dirname(base)
  const name = basename(base)
  mkdirSync(dir, { recursive: true })
  const args = [
    item.url,
    '--save-dir',
    dir,
    '--save-name',
    name,
    '--tmp-dir',
    join(dir, '.s2l-tmp'),
    '--ffmpeg-binary-path',
    tool('ffmpeg'),
    '--no-log',
    '--auto-select',
    'false',
    '-sv',
    pickVariant(item),
    '-sa',
    'all',
    '-M',
    `format=${p.container}:muxer=ffmpeg${p.subMode === 'soft' ? '' : ':skip_sub=true'}`
  ]
  if (p.subMode !== 'none') {
    if (p.subLangs.some((l) => l.toLowerCase() === 'all')) args.push('-ss', 'all')
    else {
      const re = [...new Set(p.subLangs.map(SUB_LANG))].join('|')
      args.push('-ss', `lang="(${re}).*":for=all`)
    }
    args.push('--sub-format', 'SRT')
  }
  for (const [k, v] of Object.entries(item.headers)) args.push('-H', `${k}: ${v}`)
  if (s.bandwidthLimitKBps > 0)
    args.push('-R', `${Math.max(1, Math.round(s.bandwidthLimitKBps / 1024))}M`)
  if (item.isLive) args.push('--live-real-time-merge', '--live-pipe-mux')

  const { code, output } = await spawnTool(tool('N_m3u8DL-RE'), args, ctx, (line) => {
    if (!/^Vid/i.test(line)) return
    const pct = line.match(/([\d.]+)%/)
    const speed = line.match(/([\d.]+\s?[KMG]?Bps)/i)
    const eta = line.match(/(\d{2}:\d{2}:\d{2})\s*$/)
    if (pct) ctx.progress({ percent: Number(pct[1]), speed: speed?.[1], eta: eta?.[1] })
  })
  const stoppedLive = item.isLive && ctx.signal.reason === 'stop'
  if (ctx.signal.aborted && !stoppedLive) throw new Error('Stopped')
  checkRateLimit(output)
  const produced = readdirSync(dir).find((f) => f.startsWith(name) && /\.(mkv|mp4|ts)$/i.test(f))
  if (produced) return join(dir, produced)
  if (code !== 0) throw new Error(lastError(output))
  if (existsSync(`${base}.${p.container}`)) return `${base}.${p.container}`
  throw new Error('Download finished but no output file was found')
}

/** Sanity-checks the output: it exists, is not tiny, and ffmpeg can read a positive duration. */
async function verify(file: string, ctx: RunContext): Promise<void> {
  if (!existsSync(file)) throw new Error(`Output missing: ${file}`)
  if (statSync(file).size < 100 * 1024) throw new Error('Output is suspiciously small (<100 KB)')
  const out = await new Promise<string>((resolve) =>
    execFile(
      tool('ffmpeg'),
      ['-hide_banner', '-i', file],
      { windowsHide: true },
      (_e, _o, stderr) => resolve(stderr)
    )
  )
  const m = out.match(/Duration:\s*(\d+):(\d+):([\d.]+)/)
  const seconds = m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0
  if (!seconds) throw new Error('Verification failed: ffmpeg could not read the file duration')
  ctx.log(
    `Verified: ${Math.round(seconds / 60)} min, ${(statSync(file).size / 1024 ** 2).toFixed(0)} MB`
  )
}

export async function runDownload(item: QueueItem, ctx: RunContext): Promise<string> {
  await toolsReady()
  const file =
    item.source === 'stream' && item.kind ? await runNm3u8(item, ctx) : await runYtDlp(item, ctx)
  await verify(file, ctx)
  return file
}

/** Expands a pasted URL into one or more queue inputs, reading titles and playlists via yt-dlp. */
export async function resolveUrl(url: string): Promise<AddInput[]> {
  await toolsReady()
  const { stdout } = await exec(
    tool('yt-dlp'),
    ['-J', '--flat-playlist', '--cookies', await exportCookies(), url],
    { maxBuffer: 64 * 1024 * 1024, windowsHide: true }
  )
  const info = JSON.parse(stdout) as {
    _type?: string
    title?: string
    entries?: { url?: string; webpage_url?: string; title?: string }[]
  }
  if (info._type === 'playlist' && info.entries?.length) {
    return info.entries.map((e, i) => ({
      source: 'url',
      url: e.webpage_url ?? e.url ?? url,
      pageUrl: url,
      pageTitle: e.title ?? `Item ${i + 1}`,
      playlist: info.title ?? 'Playlist',
      playlistIndex: i + 1
    }))
  }
  return [{ source: 'url', url, pageUrl: url, pageTitle: info.title ?? url }]
}
