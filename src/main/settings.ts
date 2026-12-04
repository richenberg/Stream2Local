import { app } from 'electron'
import { join } from 'path'
import type { Settings } from '../shared/types'
import { loadSettings, saveSettings } from './db'
import { applyLaunchAtLogin } from './tray'

export const DEFAULT_SETTINGS = (): Settings => ({
  rootDir: join(app.getPath('downloads'), 'Stream2Local'),
  concurrency: 1,
  waitMin: 5,
  waitMax: 30,
  bandwidthLimitKBps: 0,
  retries: 3,
  rateLimitPauseMin: 15,
  siteOverrides: {},
  schedule: { enabled: false, start: '01:00', end: '07:00' },
  monitorIntervalHours: 6,
  closeToTray: true,
  notify: true,
  minFreeGB: 5,
  sponsorBlock: 'off',
  seasonFolder: 'Temporada {n}',
  launchAtLogin: false,
  preset: {
    quality: 'best',
    container: 'mkv',
    audioLangs: ['original', 'pt-BR'],
    subLangs: ['all'],
    subMode: 'soft'
  }
})

let current: Settings

export function getSettings(): Settings {
  if (!current) {
    const d = DEFAULT_SETTINGS()
    const saved = loadSettings()
    current = { ...d, ...saved, preset: { ...d.preset, ...saved.preset } }
  }
  return current
}

export function setSettings(patch: Partial<Settings>): Settings {
  current = { ...getSettings(), ...patch }
  if (patch.launchAtLogin !== undefined) applyLaunchAtLogin(patch.launchAtLogin)
  saveSettings(current)
  return current
}
