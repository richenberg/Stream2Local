import { useEffect, useState } from 'react'
import {
  Pause,
  Play,
  Square,
  Trash2,
  RotateCcw,
  FileText,
  Pencil,
  Link,
  RefreshCw
} from 'lucide-react'
import type { Preset, QueueItem } from '../../../shared/types'
import { parseTitle, relativeOutput } from '../../../shared/naming'
import PresetEditor from '../components/PresetEditor'

const STATUS: Record<QueueItem['status'], string> = {
  queued: 'text-muted',
  downloading: 'text-accent',
  paused: 'text-amber-400',
  done: 'text-emerald-400',
  error: 'text-red-400',
  canceled: 'text-muted'
}

function Btn(props: {
  title: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      title={props.title}
      onClick={props.onClick}
      className="rounded p-1.5 text-muted hover:bg-bg hover:text-white"
    >
      {props.children}
    </button>
  )
}

function Editor({
  item,
  seasonFolder,
  onClose
}: {
  item: QueueItem
  seasonFolder: string
  onClose: () => void
}): React.JSX.Element {
  // Prefill series/season/episode from the title when they are still empty.
  const guess = item.series ? null : parseTitle(item.title)
  const [d, setD] = useState({
    title: guess?.series ? guess.title : item.title,
    series: item.series ?? guess?.series ?? '',
    season: (item.season ?? guess?.season)?.toString() ?? '',
    episode: (item.episode ?? guess?.episode)?.toString() ?? ''
  })
  const [preset, setPreset] = useState<Preset>(structuredClone(item.preset))
  const num = (v: string): number | undefined => (v.trim() === '' ? undefined : Number(v))
  const patch = {
    title: d.title,
    series: d.series || undefined,
    season: num(d.season),
    episode: num(d.episode),
    preset
  }
  const input = 'rounded-md bg-bg px-2 py-1.5 text-sm outline-none ring-accent focus:ring-1'
  const ext = preset.audioOnly && preset.audioOnly !== 'off' ? preset.audioOnly : preset.container
  return (
    <div className="mt-4 space-y-4 border-t border-line pt-4">
      <div className="grid grid-cols-[1fr_1fr_4rem_4rem] gap-2">
        <label className="text-xs text-muted">Title</label>
        <label className="text-xs text-muted">Series</label>
        <label className="text-xs text-muted">Season</label>
        <label className="text-xs text-muted">Episode</label>
        <input
          className={input}
          value={d.title}
          onChange={(e) => setD({ ...d, title: e.target.value })}
        />
        <input
          className={input}
          placeholder="(not a series)"
          value={d.series}
          onChange={(e) => setD({ ...d, series: e.target.value })}
        />
        <input
          className={input}
          value={d.season}
          onChange={(e) => setD({ ...d, season: e.target.value })}
        />
        <input
          className={input}
          value={d.episode}
          onChange={(e) => setD({ ...d, episode: e.target.value })}
        />
      </div>
      <PresetEditor value={preset} onChange={setPreset} variants={item.variants} />
      <div className="rounded-md bg-bg px-3 py-2 text-xs text-muted">
        Saves as:{' '}
        <span className="text-white">
          {relativeOutput({ ...item, ...patch }, seasonFolder).join(' \\ ')}.{ext}
        </span>
      </div>
      <div className="flex justify-end gap-2">
        <button
          onClick={onClose}
          className="rounded-md px-4 py-1.5 text-sm text-muted hover:bg-panel-2 hover:text-white"
        >
          Cancel
        </button>
        <button
          onClick={() => void window.api.updateItem(item.id, patch).then(onClose)}
          className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium hover:bg-accent-hover"
        >
          Save
        </button>
      </div>
    </div>
  )
}

export default function QueuePage(): React.JSX.Element {
  const [items, setItems] = useState<QueueItem[]>([])
  const [url, setUrl] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [log, setLog] = useState<{ id: string; text: string } | null>(null)
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')
  const [tools, setTools] = useState({ state: 'checking', message: '' })
  const [running, setRunning] = useState(false)
  const [blocked, setBlocked] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)

  const drop = (targetId: string): void => {
    if (!dragId || dragId === targetId) return
    const ids = active.map((i) => i.id).filter((id) => id !== dragId)
    ids.splice(ids.indexOf(targetId), 0, dragId)
    void window.api.reorderQueue(ids)
  }

  useEffect(() => {
    void window.api.queueBlocked().then(setBlocked)
    return window.api.onQueueBlocked(setBlocked)
  }, [])
  const [seasonFolder, setSeasonFolder] = useState('Temporada {n}')
  const [schedule, setSchedule] = useState<{ enabled: boolean; start: string; end: string } | null>(
    null
  )

  useEffect(() => {
    // Settings can change on another page; refresh the hint whenever the queue changes.
    const load = (): void =>
      void window.api.getSettings().then((st) => {
        setSchedule(st.schedule)
        setSeasonFolder(st.seasonFolder)
      })
    load()
    return window.api.onQueue(load)
  }, [])

  useEffect(() => {
    void window.api.isQueueRunning().then(setRunning)
    return window.api.onQueueRunning(setRunning)
  }, [])

  useEffect(() => {
    void window.api.toolsStatus().then(setTools)
    return window.api.onToolsStatus(setTools)
  }, [])

  useEffect(() => {
    void window.api.listQueue().then(setItems)
    return window.api.onQueue(setItems)
  }, [])

  const active = items.filter((i) => i.status !== 'done')
  const remaining = items.filter((i) => ['queued', 'downloading'].includes(i.status)).length
  const doing = items.filter((i) => i.status === 'downloading')
  const failed = items.filter((i) => i.status === 'error').length

  const addUrl = (): void => {
    const u = url.trim()
    if (!/^https?:\/\//i.test(u)) return
    setAdding(true)
    setAddError('')
    window.api
      .addUrl(u)
      .then(() => setUrl(''))
      .catch((e: Error) =>
        setAddError(e.message.replace(/^Error invoking remote method '[^']+': /, ''))
      )
      .finally(() => setAdding(false))
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line px-8 py-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold">Queue</h1>
          <span className={`text-xs ${running ? 'text-accent' : 'text-muted'}`}>
            {running ? 'Running' : 'Stopped'}
          </span>
          {schedule?.enabled && (
            <span className="text-xs text-muted">
              · auto {schedule.start}–{schedule.end}
            </span>
          )}
          <button
            onClick={() => void window.api.clearQueue()}
            disabled={active.every((i) => i.status === 'downloading')}
            className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted hover:bg-panel-2 hover:text-white disabled:opacity-30"
            title="Remove everything that is not downloading"
          >
            <Trash2 size={14} /> Clear
          </button>
          <button
            onClick={() => void window.api.setQueueRunning(!running)}
            className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium ${
              running ? 'bg-panel-2 hover:bg-line' : 'bg-accent hover:bg-accent-hover'
            }`}
          >
            {running ? <Pause size={14} /> : <Play size={14} />}
            {running ? 'Pause queue' : 'Start queue'}
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 text-sm">
          <span className="font-medium">
            {remaining === 0 ? 'Nothing left to download' : `${remaining} left`}
          </span>
          {failed > 0 && <span className="text-red-400">{failed} failed</span>}
          {doing.length > 0 ? (
            <span className="min-w-0 flex-1 truncate text-muted">
              Downloading:{' '}
              {doing
                .map(
                  (i) =>
                    `${i.series ? `${i.series} S${String(i.season).padStart(2, '0')}E${String(i.episode).padStart(2, '0')}` : i.title} (${Math.round(i.progress?.percent ?? 0)}%)`
                )
                .join(' · ')}
            </span>
          ) : (
            running && remaining > 0 && <span className="text-muted">Waiting for next download…</span>
          )}
        </div>
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            addUrl()
          }}
        >
          <div className="flex flex-1 items-center gap-2 rounded-lg bg-panel-2 px-3">
            <Link size={14} className="text-muted" />
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Paste a video or playlist URL (YouTube, …)"
              className="flex-1 bg-transparent py-2 text-sm outline-none"
            />
          </div>
          <button
            disabled={adding}
            className="rounded-lg bg-accent px-4 text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
          >
            {adding ? 'Reading�' : 'Add'}
          </button>
        </form>
        {blocked && <p className="mt-2 text-xs text-amber-400">{blocked}</p>}
        {addError && <p className="mt-2 text-xs text-red-400">{addError.slice(0, 300)}</p>}
        {tools.state !== 'ready' && (
          <p className={`mt-2 text-xs ${tools.state === 'error' ? 'text-red-400' : 'text-muted'}`}>
            {tools.message}
          </p>
        )}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-8 py-4">
        {active.length === 0 && <p className="text-sm text-muted">Nothing queued.</p>}
        {active.map((it) => (
          <div
            key={it.id}
            draggable={it.status !== 'downloading'}
            onDragStart={() => setDragId(it.id)}
            onDragEnd={() => {
              setDragId(null)
              setOverId(null)
            }}
            onDragOver={(e) => {
              e.preventDefault()
              setOverId(it.id)
            }}
            onDrop={() => drop(it.id)}
            className={`rounded-xl border bg-panel p-4 ${
              overId === it.id && dragId && dragId !== it.id ? 'border-accent' : 'border-line'
            } ${dragId === it.id ? 'opacity-40' : ''} ${it.status !== 'downloading' ? 'cursor-grab' : ''}`}
          >
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">
                  {it.series ? `${it.series} · S${it.season}E${it.episode} · ` : ''}
                  {it.title}
                </div>
                <div className="mt-0.5 flex gap-3 text-xs text-muted">
                  <span>{it.site}</span>
                  <span className={STATUS[it.status]}>{it.status}</span>
                  {it.progress?.speed && it.status === 'downloading' && (
                    <span>{it.progress.speed}</span>
                  )}
                  {it.progress?.eta && it.status === 'downloading' && (
                    <span>ETA {it.progress.eta}</span>
                  )}
                  {it.notBefore && it.status === 'queued' && (
                    <span>retry at {new Date(it.notBefore).toLocaleTimeString()}</span>
                  )}
                </div>
              </div>
              <Btn
                title="Edit name, series and download options"
                onClick={() => setEditing(editing === it.id ? null : it.id)}
              >
                <Pencil size={14} />
              </Btn>
              {it.status === 'downloading' && it.isLive && (
                <Btn title="Stop & save" onClick={() => void window.api.stopItem(it.id)}>
                  <Square size={14} />
                </Btn>
              )}
              {(it.status === 'queued' || it.status === 'downloading') && (
                <Btn title="Pause" onClick={() => void window.api.pauseItem(it.id)}>
                  <Pause size={14} />
                </Btn>
              )}
              {it.status === 'paused' && (
                <Btn title="Resume" onClick={() => void window.api.resumeItem(it.id)}>
                  <Play size={14} />
                </Btn>
              )}
              {(it.status === 'error' || it.status === 'canceled') && (
                <Btn title="Retry" onClick={() => void window.api.resumeItem(it.id)}>
                  <RotateCcw size={14} />
                </Btn>
              )}
              {it.status === 'error' && it.source === 'stream' && it.pageUrl && (
                <Btn
                  title="Refresh link from the page"
                  onClick={() => void window.api.refreshItem(it.id)}
                >
                  <RefreshCw size={14} />
                </Btn>
              )}
              <Btn
                title="View log"
                onClick={() =>
                  void window.api.getLog(it.id).then((text) => setLog({ id: it.id, text }))
                }
              >
                <FileText size={14} />
              </Btn>
              <Btn title="Remove" onClick={() => void window.api.removeItem(it.id)}>
                <Trash2 size={14} />
              </Btn>
            </div>
            {it.status === 'downloading' && (
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-bg">
                <div
                  className="h-full bg-accent transition-all"
                  style={{ width: `${it.progress?.percent ?? 0}%` }}
                />
              </div>
            )}
            {it.duplicate && <div className="mt-2 text-xs text-amber-400">⚠ {it.duplicate}</div>}
            {it.error && <div className="mt-2 text-xs text-red-400">{it.error}</div>}
            {editing === it.id && (
              <Editor item={it} seasonFolder={seasonFolder} onClose={() => setEditing(null)} />
            )}
          </div>
        ))}
      </div>

      {log && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-10"
          onClick={() => setLog(null)}
        >
          <pre
            onClick={(e) => e.stopPropagation()}
            className="max-h-full w-full max-w-4xl overflow-auto rounded-xl border border-line bg-panel p-4 text-xs whitespace-pre-wrap select-text"
          >
            {log.text || 'No output yet.'}
          </pre>
        </div>
      )}
    </div>
  )
}
