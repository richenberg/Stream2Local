import { useEffect, useMemo, useState } from 'react'
import type { CaptureProgress, Preset } from '../../../shared/types'
import PresetEditor from './PresetEditor'

export interface PageLink {
  href: string
  text: string
}

/** Same "shape" = same path with digits masked, e.g. /v/12605383/ and /v/12629783/. */
const shape = (href: string): string => {
  try {
    const u = new URL(href)
    return u.host + u.pathname.replace(/\d+/g, '#')
  } catch {
    return href
  }
}

export default function CaptureDialog({
  links,
  currentUrl,
  onClose
}: {
  links: PageLink[]
  currentUrl: string
  onClose: () => void
}): React.JSX.Element {
  // Group links by URL shape and preselect the group that looks like the page being watched.
  const groups = useMemo(() => {
    const m = new Map<string, PageLink[]>()
    for (const l of links) {
      const k = shape(l.href)
      if (!m.has(k)) m.set(k, [])
      const list = m.get(k)!
      const prev = list.find((x) => x.href === l.href)
      // The same episode is linked several times (thumbnail, title, button); keep the longest text.
      if (!prev) list.push(l)
      else if (l.text.length > prev.text.length) prev.text = l.text
    }
    return [...m].filter(([, v]) => v.length >= 2).sort((a, b) => b[1].length - a[1].length)
  }, [links])
  const defaultGroup = groups.find(([k]) => k === shape(currentUrl))?.[0] ?? groups[0]?.[0] ?? ''
  const [group, setGroup] = useState(defaultGroup)
  const items = groups.find(([k]) => k === group)?.[1] ?? []
  const [picked, setPicked] = useState<Set<string>>(() => new Set(items.map((i) => i.href)))
  const [progress, setProgress] = useState<CaptureProgress | null>(null)
  const [preset, setPreset] = useState<Preset | null>(null)
  const [showOptions, setShowOptions] = useState(false)

  useEffect(() => {
    void window.api.getSettings().then((s) => setPreset(structuredClone(s.preset)))
  }, [])

  useEffect(() => {
    void window.api.captureState().then((p) => p.running && setProgress(p))
    return window.api.onCaptureProgress(setProgress)
  }, [])

  const choose = (k: string): void => {
    setGroup(k)
    setPicked(new Set(groups.find(([g]) => g === k)?.[1].map((i) => i.href) ?? []))
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[80vh] w-[36rem] flex-col rounded-xl border border-line bg-panel p-5"
      >
        <div className="text-sm font-semibold">Capture episodes</div>
        <p className="mt-1 text-xs text-muted">
          Each page is opened in the background with your login, the player is started, and the best
          stream is queued. Pages are processed one at a time with a short pause.
        </p>

        {progress?.running || (progress && progress.done > 0) ? (
          <div className="mt-4 space-y-2 text-sm">
            <div className="h-2 overflow-hidden rounded-full bg-bg">
              <div
                className="h-full bg-accent transition-all"
                style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }}
              />
            </div>
            <div className="text-xs text-muted">
              {progress.done}/{progress.total} · {progress.added} queued
              {progress.current && progress.running ? ` · ${progress.current}` : ''}
            </div>
            {progress.failed.length > 0 && (
              <div className="max-h-32 overflow-y-auto text-xs text-red-400">
                {progress.failed.map((f) => (
                  <div key={f.url} className="truncate" title={f.url}>
                    {f.reason} — {f.url}
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              {progress.running && (
                <button
                  onClick={() => void window.api.cancelCapture()}
                  className="rounded-md px-3 py-1.5 text-sm text-muted hover:text-white"
                >
                  Stop after current
                </button>
              )}
              <button
                onClick={onClose}
                className="rounded-md bg-panel-2 px-3 py-1.5 text-sm hover:bg-line"
              >
                {progress.running ? 'Run in background' : 'Close'}
              </button>
            </div>
          </div>
        ) : groups.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            No episode-like links found on this page. Open the series page and try again.
          </p>
        ) : (
          <>
            <select
              value={group}
              onChange={(e) => choose(e.target.value)}
              className="mt-4 rounded-md bg-bg px-2 py-1.5 text-sm outline-none"
            >
              {groups.map(([k, v]) => (
                <option key={k} value={k}>
                  {k} ({v.length})
                </option>
              ))}
            </select>
            <div className="mt-3 flex-1 space-y-1 overflow-y-auto">
              {items.map((l) => (
                <label
                  key={l.href}
                  className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-panel-2"
                >
                  <input
                    type="checkbox"
                    checked={picked.has(l.href)}
                    onChange={(e) => {
                      const n = new Set(picked)
                      if (e.target.checked) n.add(l.href)
                      else n.delete(l.href)
                      setPicked(n)
                    }}
                  />
                  <span className="truncate">{l.text || l.href}</span>
                </label>
              ))}
            </div>
            <button
              onClick={() => setShowOptions(!showOptions)}
              className="mt-3 self-start text-xs text-accent hover:underline"
            >
              {showOptions ? 'Hide download options' : 'Download options (quality, subtitles…)'}
            </button>
            {showOptions && preset && (
              <div className="mt-3 rounded-lg border border-line p-3">
                <PresetEditor value={preset} onChange={setPreset} />
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={onClose}
                className="rounded-md px-3 py-1.5 text-sm text-muted hover:text-white"
              >
                Cancel
              </button>
              <button
                disabled={picked.size === 0}
                onClick={() =>
                  void window.api.captureBatch(
                    items
                      .filter((l) => picked.has(l.href))
                      .map((l) => ({ url: l.href, title: l.text })),
                    preset ?? undefined
                  )
                }
                className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium hover:bg-accent-hover disabled:opacity-40"
              >
                Capture {picked.size}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
