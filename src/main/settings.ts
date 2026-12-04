import { app } from 'electron'
import { join } from 'path'
import type { Settings } from '../shared/types'
import { loadSettings, saveSettings } from './db'

export const DEFAULT_SETTINGS = (): Settings => ({
  rootDir: join(app.getPath('downloads'), 'Stream2Local'),
  concurrency: 1,
  waitMin: 5,
  waitMax: 30,
  bandwidthLimitKBps: 0,
  retries: 3,
  rateLimitPauseMin: 15,
  siteOverrides: {},
  preset: {
    quality: 'best',
    container: 'mkv',
    audioLangs: ['original', 'pt-BR'],
    subLangs: ['pt-BR', 'en'],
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
  saveSettings(current)
  return current
}
