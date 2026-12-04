import { useEffect, useMemo, useState } from 'react'
import { FolderOpen, Search, Trash2 } from 'lucide-react'
import type { QueueItem } from '../../../shared/types'

export default function HistoryPage(): React.JSX.Element {
  const [items, setItems] = useState<QueueItem[]>([])
  const [q, setQ] = useState('')
  const [missing, setMissing] = useState<string | null>(null)

  useEffect(() => {
    void window.api.listQueue().then(setItems)
    return window.api.onQueue(setItems)
  }, [])

  const done = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return items
      .filter((i) => i.status === 'done')
      .filter(
        (i) =>
          !needle ||
          [i.title, i.series, i.site, i.playlist, i.outputFile].some((f) =>
            f?.toLowerCase().includes(needle)
          )
      )
      .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
  }, [items, q])

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line px-8 py-6">
        <h1 className="text-2xl font-semibold">History</h1>
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-panel-2 px-3">
          <Search size={14} className="text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search title, series, site…"
            className="flex-1 bg-transparent py-2 text-sm outline-none"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-8 py-4">
        {done.length === 0 && <p className="text-sm text-muted">No finished downloads yet.</p>}
        {done.map((it) => (
          <div key={it.id} className="flex items-center gap-3 border-b border-line py-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm">
                {it.series ? `${it.series} · S${it.season}E${it.episode} · ` : ''}
                {it.title}
              </div>
              <div className="mt-0.5 truncate text-xs text-muted" title={it.outputFile}>
                {it.site} · {it.finishedAt ? new Date(it.finishedAt).toLocaleString() : ''}
                {missing === it.id && <span className="ml-2 text-amber-400">File not found</span>}
              </div>
            </div>
            <button
              title="Show in folder"
              onClick={() =>
                it.outputFile &&
                void window.api.showFile(it.outputFile).then((ok) => setMissing(ok ? null : it.id))
              }
              className="rounded p-1.5 text-muted hover:bg-panel-2 hover:text-white"
            >
              <FolderOpen size={16} />
            </button>
            <button
              title="Remove from history (keeps the file)"
              onClick={() => void window.api.removeItem(it.id)}
              className="rounded p-1.5 text-muted hover:bg-panel-2 hover:text-white"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
