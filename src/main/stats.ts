import { existsSync, statSync, statfsSync } from 'fs'
import type { Stats } from '../shared/types'
import { listItems } from './queue'
import { getSettings } from './settings'

/** Aggregates finished downloads by series/channel/site and by month, using real file sizes on disk. */
export function stats(): Stats {
  const groups = new Map<string, { files: number; bytes: number }>()
  const months = new Map<string, { files: number; bytes: number }>()
  let totalFiles = 0
  let totalBytes = 0
  let missingFiles = 0
  for (const it of listItems()) {
    if (it.status !== 'done' || !it.outputFile) continue
    if (!existsSync(it.outputFile)) {
      missingFiles++
      continue
    }
    const bytes = statSync(it.outputFile).size
    totalFiles++
    totalBytes += bytes
    const g = it.series ?? it.playlist ?? it.site
    const gv = groups.get(g) ?? { files: 0, bytes: 0 }
    groups.set(g, { files: gv.files + 1, bytes: gv.bytes + bytes })
    const d = new Date(it.finishedAt ?? it.createdAt)
    const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const mv = months.get(m) ?? { files: 0, bytes: 0 }
    months.set(m, { files: mv.files + 1, bytes: mv.bytes + bytes })
  }
  let freeBytes: number | null
  try {
    const st = statfsSync(existsSync(getSettings().rootDir) ? getSettings().rootDir : '.')
    freeBytes = st.bavail * st.bsize
  } catch {
    freeBytes = null
  }
  return {
    totalFiles,
    totalBytes,
    missingFiles,
    byGroup: [...groups].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.bytes - a.bytes),
    byMonth: [...months]
      .map(([month, v]) => ({ month, ...v }))
      .sort((a, b) => b.month.localeCompare(a.month)),
    freeBytes
  }
}
