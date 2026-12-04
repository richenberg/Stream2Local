import { BrowserWindow } from 'electron'
import { BROWSER_PARTITION, type DetectedStream } from '../shared/types'
import { captureHooks } from './detector'

const TIMEOUT_MS = 25_000
const SETTLE_MS = 4_000

/** Nudges common players to start: play() on any <video> and click a visible play button. */
const KICK_PLAYER = `(() => {
  document.querySelectorAll('video').forEach((v) => { v.muted = true; v.play().catch(() => {}) });
  const btn = [...document.querySelectorAll('button,[role=button]')].find((b) =>
    /play|assistir|reproduzir/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')));
  if (btn) btn.click();
})()`

const rank = (s: DetectedStream): number =>
  Math.max(0, ...s.variants.map((v) => Number(v.resolution?.split('x')[1]) || 0)) +
  (s.variants.length ? 10_000 : 0)

/**
 * Opens a page in a hidden window that shares the in-app login, lets the player start,
 * and returns the best downloadable stream it requests (or throws if only DRM / nothing appeared).
 */
export async function captureStream(pageUrl: string): Promise<DetectedStream> {
  // Players often refuse to start in a hidden page (document.hidden), and Chromium throttles hidden
  // windows. So the window is really shown, but transparent, off-screen and out of the taskbar.
  const win = new BrowserWindow({
    show: false,
    x: -32000,
    y: -32000,
    width: 1280,
    height: 720,
    frame: false,
    skipTaskbar: true,
    focusable: false,
    webPreferences: {
      partition: BROWSER_PARTITION,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false
    }
  })
  win.setOpacity(0)
  win.showInactive()
  win.webContents.setAudioMuted(true)
  const found: DetectedStream[] = []
  let kick: NodeJS.Timeout | undefined
  try {
    return await new Promise<DetectedStream>((resolve, reject) => {
      let settle: NodeJS.Timeout | null = null
      const finish = (): void => {
        const ok = found.filter((s) => s.protection === 'free' || s.protection === 'aes128')
        if (ok.length) return resolve(ok.sort((a, b) => rank(b) - rank(a))[0])
        if (found.some((s) => s.protection === 'drm')) return reject(new Error('Protected by DRM'))
        reject(new Error('No stream found on the page'))
      }
      captureHooks.set(win.webContents.id, (s) => {
        found.push(s)
        // A master playlist with variants is what we want; finish soon after the first one.
        if (s.variants.length && (s.protection === 'free' || s.protection === 'aes128')) {
          if (settle) clearTimeout(settle)
          settle = setTimeout(finish, 1500)
        } else if (!settle) settle = setTimeout(finish, SETTLE_MS)
      })
      kick = setInterval(() => {
        if (!win.isDestroyed())
          win.webContents.executeJavaScript(KICK_PLAYER).catch(() => undefined)
      }, 3000)
      setTimeout(() => {
        clearInterval(kick)
        finish()
      }, TIMEOUT_MS)
      win
        .loadURL(pageUrl)
        .catch((e: Error) => reject(new Error(`Page failed to load: ${e.message}`)))
    })
  } finally {
    clearInterval(kick)
    captureHooks.delete(win.webContents.id)
    win.destroy()
  }
}
