import { useEffect, useState } from 'react'
import { RefreshCw, Trash2, Plus } from 'lucide-react'
import type { Subscription } from '../../../shared/types'

const errText = (e: Error): string =>
  e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

export default function ChannelsPage(): React.JSX.Element {
  const [subs, setSubs] = useState<Subscription[]>([])
  const [url, setUrl] = useState('')
  const [backfill, setBackfill] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    void window.api.listSubs().then(setSubs)
    return window.api.onSubs(setSubs)
  }, [])

  const add = (): void => {
    if (!/^https?:\/\//i.test(url.trim())) return
    setBusy(true)
    setMsg(null)
    window.api
      .addSub(url.trim(), backfill)
      .then((s) => {
        setUrl('')
        setMsg({
          ok: true,
          text: `Subscribed to ${s.name}${backfill ? ` — ${backfill} latest queued` : ''}`
        })
      })
      .catch((e: Error) => setMsg({ ok: false, text: errText(e) }))
      .finally(() => setBusy(false))
  }

  const check = (): void => {
    setBusy(true)
    setMsg(null)
    window.api
      .checkSubs()
      .then((n) => setMsg({ ok: true, text: n ? `${n} new video(s) queued` : 'No new videos' }))
      .catch((e: Error) => setMsg({ ok: false, text: errText(e) }))
      .finally(() => setBusy(false))
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line px-8 py-6">
        <div className="flex items-center">
          <h1 className="text-2xl font-semibold">Channels</h1>
          <button
            disabled={busy || subs.length === 0}
            onClick={check}
            className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted hover:bg-panel-2 hover:text-white disabled:opacity-30"
          >
            <RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> Check now
          </button>
        </div>
        <p className="mt-1 text-xs text-muted">
          New uploads are added to the queue automatically. Only videos published after you
          subscribe are downloaded, unless you also queue the latest ones.
        </p>
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            add()
          }}
        >
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/@channel"
            className="flex-1 rounded-lg bg-panel-2 px-3 py-2 text-sm outline-none ring-accent focus:ring-1"
          />
          <select
            value={backfill}
            onChange={(e) => setBackfill(Number(e.target.value))}
            className="rounded-lg bg-panel-2 px-2 text-sm outline-none"
            title="Also queue the latest videos now"
          >
            <option value={0}>Only new</option>
            <option value={1}>+ latest 1</option>
            <option value={5}>+ latest 5</option>
            <option value={10}>+ latest 10</option>
          </select>
          <button
            disabled={busy}
            className="flex items-center gap-1 rounded-lg bg-accent px-4 text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
          >
            <Plus size={14} /> {busy ? 'Reading…' : 'Subscribe'}
          </button>
        </form>
        {msg && (
          <p className={`mt-2 text-xs ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>
            {msg.text}
          </p>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-8 py-4">
        {subs.length === 0 && <p className="text-sm text-muted">No channels yet.</p>}
        {subs.map((s) => (
          <div key={s.id} className="flex items-center gap-3 border-b border-line py-3">
            <input
              type="checkbox"
              checked={s.enabled}
              onChange={(e) => void window.api.updateSub(s.id, { enabled: e.target.checked })}
              title="Monitor this channel"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm">{s.name}</div>
              <div className="truncate text-xs text-muted">
                {s.url} · checked{' '}
                {s.lastChecked ? new Date(s.lastChecked).toLocaleString() : 'never'}
                {s.lastError && <span className="ml-2 text-red-400">{s.lastError}</span>}
              </div>
            </div>
            <label
              className="flex items-center gap-1 text-xs text-muted"
              title="Skip Shorts (60 s or less)"
            >
              <input
                type="checkbox"
                checked={!!s.skipShorts}
                onChange={(e) => void window.api.updateSub(s.id, { skipShorts: e.target.checked })}
              />
              No Shorts
            </label>
            <label
              className="flex items-center gap-1 text-xs text-muted"
              title="Skip videos shorter than this"
            >
              min
              <input
                type="number"
                min={0}
                value={s.minMinutes ?? 0}
                onChange={(e) =>
                  void window.api.updateSub(s.id, { minMinutes: Number(e.target.value) || 0 })
                }
                className="w-12 rounded bg-bg px-1 py-0.5 text-xs outline-none"
              />
            </label>
            <button
              title="Unsubscribe"
              onClick={() => void window.api.removeSub(s.id)}
              className="rounded p-1.5 text-muted hover:bg-panel-2 hover:text-red-400"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
