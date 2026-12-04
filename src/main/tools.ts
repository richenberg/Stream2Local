import { app, BrowserWindow } from 'electron'
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'fs'
import { join } from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'

const run = promisify(execFile)

export const binDir = (): string => join(app.getPath('userData'), 'bin')
export const tool = (name: 'yt-dlp' | 'ffmpeg' | 'ffprobe' | 'N_m3u8DL-RE'): string =>
  join(binDir(), `${name}.exe`)

export type ToolsStatus = { state: 'checking' | 'downloading' | 'ready' | 'error'; message: string }
let status: ToolsStatus = { state: 'checking', message: 'Checking tools…' }
let win: BrowserWindow | null = null
let ready: Promise<void> | null = null

export const getToolsStatus = (): ToolsStatus => status
function setStatus(s: ToolsStatus): void {
  console.log('[tools]', s.state, s.message)
  status = s
  if (win && !win.isDestroyed()) win.webContents.send('tools:status', s)
}

async function download(url: string, dest: string): Promise<void> {
  const res = await fetch(url, { headers: { 'user-agent': 'Stream2Local' } })
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`)
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()))
}

/** Extracts a zip and moves each file named in `exes` found inside to the bin folder. */
async function installFromZip(url: string, exes: string[]): Promise<void> {
  const tmp = join(binDir(), `tmp-${Date.now()}`)
  mkdirSync(tmp, { recursive: true })
  try {
    const zip = join(tmp, 'pkg.zip')
    await download(url, zip)
    // Use Windows' bsdtar (handles .zip); a GNU tar from Git on PATH cannot.
    await run(join(process.env.SystemRoot ?? 'C:/Windows', 'System32', 'tar.exe'), [
      '-xf',
      zip,
      '-C',
      tmp
    ])
    const find = (dir: string, exe: string): string | undefined => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f)
        if (statSync(p).isDirectory()) {
          const r = find(p, exe)
          if (r) return r
        } else if (f.toLowerCase() === exe.toLowerCase()) return p
      }
      return undefined
    }
    for (const exe of exes) {
      const found = find(tmp, exe)
      if (!found) throw new Error(`${exe} not found in archive`)
      rmSync(join(binDir(), exe), { force: true })
      renameSync(found, join(binDir(), exe))
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

async function latestAsset(repo: string, match: RegExp): Promise<string> {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { 'user-agent': 'Stream2Local', accept: 'application/vnd.github+json' }
  })
  if (!res.ok) throw new Error(`GitHub API ${res.status} for ${repo}`)
  const rel = (await res.json()) as { assets: { name: string; browser_download_url: string }[] }
  const a = rel.assets.find((x) => match.test(x.name))
  if (!a) throw new Error(`No matching asset in ${repo}`)
  return a.browser_download_url
}

async function ensure(): Promise<void> {
  mkdirSync(binDir(), { recursive: true })
  if (!existsSync(tool('yt-dlp'))) {
    setStatus({ state: 'downloading', message: 'Downloading yt-dlp…' })
    await download(
      'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe',
      tool('yt-dlp')
    )
  } else {
    setStatus({ state: 'checking', message: 'Updating yt-dlp…' })
    await run(tool('yt-dlp'), ['-U']).catch(() => undefined)
  }
  // yt-dlp's post-processors need ffprobe as well as ffmpeg.
  if (!existsSync(tool('ffmpeg')) || !existsSync(tool('ffprobe'))) {
    setStatus({ state: 'downloading', message: 'Downloading ffmpeg (~100 MB)…' })
    await installFromZip(
      'https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip',
      ['ffmpeg.exe', 'ffprobe.exe']
    )
  }
  if (!existsSync(tool('N_m3u8DL-RE'))) {
    setStatus({ state: 'downloading', message: 'Downloading N_m3u8DL-RE…' })
    await installFromZip(await latestAsset('nilaoda/N_m3u8DL-RE', /win-x64.*\.zip$/i), [
      'N_m3u8DL-RE.exe'
    ])
  }
  setStatus({ state: 'ready', message: 'Tools ready' })
}

export function initTools(w: BrowserWindow): Promise<void> {
  win = w
  ready ??= ensure().catch((e: Error) => {
    console.error('[tools]', e.message)
    setStatus({ state: 'error', message: e.message })
    ready = null
    throw e
  })
  return ready
}

export function toolsReady(): Promise<void> {
  return ready ?? (win ? initTools(win) : Promise.reject(new Error('Tools not initialized')))
}
