import { app, session } from 'electron'
import { createServer, type Server } from 'http'
import { execFile } from 'child_process'
import { randomBytes } from 'crypto'
import { existsSync, readFileSync, rmSync } from 'fs'
import { join } from 'path'
import { BROWSER_PARTITION } from '../shared/types'
import { tool, toolsReady, binDir } from './tools'
import { getSettings, setSettings } from './settings'

export const COOKIE_PORT = 47831

export interface PlainCookie {
  domain: string
  name: string
  value: string
  path?: string
  secure?: boolean
  httpOnly?: boolean
  expirationDate?: number
}

/** Writes cookies into the in-app browser profile; returns how many were accepted. */
export async function importCookies(cookies: PlainCookie[]): Promise<number> {
  const ses = session.fromPartition(BROWSER_PARTITION)
  let ok = 0
  for (const c of cookies) {
    const host = c.domain.replace(/^\./, '')
    if (!host || !c.name) continue
    try {
      await ses.cookies.set({
        url: `${c.secure ? 'https' : 'http'}://${host}${c.path || '/'}`,
        name: c.name,
        value: c.value,
        domain: c.domain.startsWith('.') ? c.domain : undefined,
        path: c.path || '/',
        secure: c.secure,
        httpOnly: c.httpOnly,
        expirationDate: c.expirationDate && c.expirationDate > 0 ? c.expirationDate : undefined
      })
      ok++
    } catch {
      // Some cookies (e.g. __Host- with odd attributes) are refused; skip them.
    }
  }
  await ses.cookies.flushStore()
  return ok
}

function parseNetscape(text: string): PlainCookie[] {
  const out: PlainCookie[] = []
  for (let line of text.split(/\r?\n/)) {
    let httpOnly = false
    if (line.startsWith('#HttpOnly_')) {
      httpOnly = true
      line = line.slice('#HttpOnly_'.length)
    } else if (line.startsWith('#') || !line.trim()) continue
    const f = line.split('\t')
    if (f.length < 7) continue
    out.push({
      domain: f[0],
      path: f[2],
      secure: f[3] === 'TRUE',
      expirationDate: Number(f[4]) || undefined,
      name: f[5],
      value: f[6],
      httpOnly
    })
  }
  return out
}

/** Reads Edge's cookies through yt-dlp. Edge locks its cookie file while running, so it must be closed. */
export async function importFromEdge(): Promise<number> {
  await toolsReady()
  const file = join(binDir(), 'edge-cookies.txt')
  rmSync(file, { force: true })
  const output = await new Promise<string>((resolve) => {
    execFile(
      tool('yt-dlp'),
      [
        '--cookies-from-browser',
        'edge',
        '--cookies',
        file,
        '--skip-download',
        '--simulate',
        '--no-warnings',
        'https://www.youtube.com/watch?v=jNQXAC9IVRw'
      ],
      { windowsHide: true, timeout: 120_000 },
      (_e, stdout, stderr) => resolve(`${stdout}\n${stderr}`)
    )
  })
  try {
    if (/Could not copy .*cookie database/i.test(output))
      throw new Error(
        'Edge is still running. Close every Edge window (and Edge in the system tray), then try again — or use the extension.'
      )
    if (/Failed to decrypt|App.?Bound|DPAPI/i.test(output))
      throw new Error(
        "Edge's cookie encryption can't be read by other apps on this version. Use the extension instead."
      )
    if (!existsSync(file))
      throw new Error(output.split('\n').find((l) => /ERROR/.test(l)) ?? 'Import failed')
    return await importCookies(parseNetscape(readFileSync(file, 'utf8')))
  } finally {
    rmSync(file, { force: true })
  }
}

export function cookieToken(): string {
  const s = getSettings()
  if (s.cookieToken) return s.cookieToken
  return setSettings({ cookieToken: randomBytes(9).toString('base64url') }).cookieToken!
}

let server: Server | null = null
let onImported: (n: number) => void = () => undefined

/** Local endpoint the companion extension posts cookies to. Only accepts requests carrying the pairing token. */
export function startCookieServer(notify: (n: number) => void): void {
  onImported = notify
  if (server) return
  server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'content-type, x-s2l-token')
    if (req.method === 'OPTIONS') return void res.writeHead(204).end()
    if (req.method === 'GET' && req.url === '/ping')
      return void res.writeHead(200).end('stream2local')
    if (req.method !== 'POST' || req.url !== '/cookies') return void res.writeHead(404).end()
    if (req.headers['x-s2l-token'] !== cookieToken())
      return void res.writeHead(401).end('Bad token')
    let body = ''
    req.on('data', (c) => {
      body += c
      if (body.length > 20_000_000) req.destroy()
    })
    req.on('end', async () => {
      try {
        const n = await importCookies(JSON.parse(body) as PlainCookie[])
        onImported(n)
        res
          .writeHead(200, { 'content-type': 'application/json' })
          .end(JSON.stringify({ imported: n }))
      } catch (e) {
        res.writeHead(400).end((e as Error).message)
      }
    })
  })
  server.on('error', () => (server = null))
  server.listen(COOKIE_PORT, '127.0.0.1')
}

export const extensionDir = (): string =>
  app.isPackaged ? join(process.resourcesPath, 'extension') : join(app.getAppPath(), 'extension')
