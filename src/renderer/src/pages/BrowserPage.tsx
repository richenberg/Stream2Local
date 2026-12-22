import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Plus,
  X,
  Lock,
  ShieldAlert,
  Loader2,
  Radio,
  Trash2,
  SlidersHorizontal,
  Check
} from 'lucide-react'
import PresetEditor from '../components/PresetEditor'
import CaptureDialog, { type PageLink } from '../components/CaptureDialog'
import { flyToQueue } from '../fly'
import { BROWSER_PARTITION, type DetectedStream, type Preset } from '../../../shared/types'

interface Tab {
  id: number
  /** URL the webview was created with; never changes, so React never re-sets src. */
  initialUrl: string
  url: string
  title: string
}

type WebviewEl = HTMLElement & {
  loadURL(url: string): Promise<void>
  goBack(): void
  goForward(): void
  reload(): void
  getURL(): string
  getTitle(): string
  executeJavaScript(code: string): Promise<unknown>
}

let nextId = 1
const HOME = 'https://www.youtube.com'

function normalize(input: string): string {
  const t = input.trim()
  if (/^https?:\/\//i.test(t)) return t
  if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(t)) return `https://${t}`
  return `https://www.google.com/search?q=${encodeURIComponent(t)}`
}

function BrowserView({
  tab,
  active,
  onNav
}: {
  tab: Tab
  active: boolean
  onNav: (t: Partial<Tab>) => void
}): React.JSX.Element {
  const ref = useRef<WebviewEl>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const nav = (): void => onNav({ url: el.getURL() })
    const title = (): void => onNav({ title: el.getTitle() })
    el.addEventListener('did-navigate', nav)
    el.addEventListener('did-navigate-in-page', nav)
    el.addEventListener('page-title-updated', title)
    return () => {
      el.removeEventListener('did-navigate', nav)
      el.removeEventListener('did-navigate-in-page', nav)
      el.removeEventListener('page-title-updated', title)
    }
  }, [onNav])
  return (
    <webview
      ref={ref as React.Ref<HTMLElement>}
      data-tab={tab.id}
      src={tab.initialUrl}
      // eslint-disable-next-line react/no-unknown-property
      partition={BROWSER_PARTITION}
      className={`absolute inset-0 ${active ? '' : 'invisible'}`}
    />
  )
}

function ProtectionBadge({ s }: { s: DetectedStream }): React.JSX.Element {
  const map = {
    pending: ['text-muted', <Loader2 key="i" size={12} className="animate-spin" />, 'Checking'],
    free: ['text-emerald-400', null, 'No DRM'],
    aes128: ['text-emerald-400', <Lock key="i" size={12} />, 'AES-128'],
    drm: ['text-red-400', <ShieldAlert key="i" size={12} />, 'DRM'],
    error: ['text-amber-400', null, 'Unreachable']
  } as const
  const [cls, icon, label] = map[s.protection]
  return (
    <span className={`flex items-center gap-1 text-xs ${cls}`} title={s.protectionDetail}>
      {icon}
      {label}
    </span>
  )
}

function bestRes(s: DetectedStream): string | undefined {
  const r = s.variants
    .map((v) => Number(v.resolution?.split('x')[1]))
    .filter(Boolean)
    .sort((a, b) => b - a)[0]
  return r ? `${r}p` : undefined
}

export default function BrowserPage(): React.JSX.Element {
  const [tabs, setTabs] = useState<Tab[]>([
    { id: nextId++, initialUrl: HOME, url: HOME, title: 'New tab' }
  ])
  const [active, setActive] = useState(tabs[0].id)
  const [address, setAddress] = useState(HOME)
  const [streams, setStreams] = useState<DetectedStream[]>([])
  const [panelW, setPanelW] = useState(() => Number(localStorage.getItem('streamsPanelW')) || 320)
  const [resizing, setResizing] = useState(false)
  useEffect(() => localStorage.setItem('streamsPanelW', String(panelW)), [panelW])
  const [added, setAdded] = useState<Set<string>>(new Set())
  const [customizing, setCustomizing] = useState<{
    s: DetectedStream
    preset: Preset
    asDefault: boolean
  } | null>(null)

  const add = (s: DetectedStream, el: HTMLElement | null, preset?: Preset): void => {
    void window.api.addToQueue({
      source: 'stream',
      url: s.url,
      kind: s.kind,
      headers: s.headers,
      pageUrl: s.pageUrl,
      pageTitle: s.pageTitle,
      isLive: s.isLive,
      variants: s.variants,
      preset
    })
    if (el) flyToQueue(el)
    setAdded((a) => new Set(a).add(s.id))
    setTimeout(
      () =>
        setAdded((a) => {
          const n = new Set(a)
          n.delete(s.id)
          return n
        }),
      1500
    )
  }

  useEffect(() => {
    void window.api.listStreams().then(setStreams)
    return window.api.onStreams(setStreams)
  }, [])

  const current = tabs.find((t) => t.id === active)!
  const [capture, setCapture] = useState<PageLink[] | null>(null)

  const openCapture = (): void => {
    const el = document.querySelector<WebviewEl>(`webview[data-tab="${active}"]`)
    if (!el) return
    // Read every same-site link with its visible text from the page.
    void el
      .executeJavaScript(
        `(() => {
          const clean = (t) => (t || '').trim().replace(/\\s+/g, ' ')
          // Link text is often just a badge ("33 min", "Assista"); look for a real title in the card around it.
          const weak = (t) => !t || t.length < 4 || /^\\d+\\s*(min|h)/i.test(t) || /^(assista|assistir|watch|play)$/i.test(t)
          const titleFor = (a) => {
            const own = clean(a.getAttribute('aria-label') || a.title || a.querySelector('img')?.alt || '')
            if (!weak(own)) return own
            let el = a
            for (let i = 0; i < 5 && el; i++, el = el.parentElement) {
              const h = el.querySelector('h1,h2,h3,h4,[class*=title i]')
              const t = clean(h?.innerText)
              if (!weak(t)) return t
            }
            return clean(a.innerText)
          }
          return [...document.querySelectorAll('a[href]')]
            .filter((a) => a.href.startsWith(location.origin))
            .map((a) => ({ href: a.href.split('#')[0], text: titleFor(a).slice(0, 120) }))
        })()`
      )
      .then((links) => setCapture(links as PageLink[]))
  }

  // Ctrl+D: add the highest-resolution downloadable stream detected on the current page.
  useEffect(
    () =>
      window.api.onAddBest(() => {
        const page = current.url.split('#')[0]
        const candidates = streams.filter(
          (s) =>
            (s.protection === 'free' || s.protection === 'aes128') &&
            s.pageUrl.split('#')[0] === page
        )
        const pool = candidates.length
          ? candidates
          : streams.filter((s) => s.protection === 'free' || s.protection === 'aes128')
        const best = [...pool].sort(
          (a, b) => Number(bestRes(b)?.slice(0, -1) ?? 0) - Number(bestRes(a)?.slice(0, -1) ?? 0)
        )[0]
        if (!best) return
        add(best, document.querySelector<HTMLElement>(`[data-stream="${best.id}"]`))
      }),

    [current.url, streams]
  )
  const view = (): WebviewEl | null => document.querySelector(`webview[data-tab="${active}"]`)

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setAddress(current.url), [current.url])

  const update = (id: number) => (p: Partial<Tab>) =>
    setTabs((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)))

  const addTab = (): void => {
    const t = { id: nextId++, initialUrl: HOME, url: HOME, title: 'New tab' }
    setTabs((ts) => [...ts, t])
    setActive(t.id)
  }
  const closeTab = (id: number): void => {
    const rest = tabs.filter((t) => t.id !== id)
    if (rest.length === 0) return
    setTabs(rest)
    if (id === active) setActive(rest[rest.length - 1].id)
  }

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-end gap-1 border-b border-line bg-panel px-2 pt-2">
          {tabs.map((t) => (
            <div
              key={t.id}
              onClick={() => setActive(t.id)}
              className={`group flex max-w-52 cursor-pointer items-center gap-2 rounded-t-lg px-3 py-1.5 text-xs ${
                t.id === active ? 'bg-panel-2 text-white' : 'text-muted hover:bg-panel-2/50'
              }`}
            >
              <span className="truncate">{t.title || t.url}</span>
              <X
                size={12}
                className="shrink-0 opacity-0 group-hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation()
                  closeTab(t.id)
                }}
              />
            </div>
          ))}
          <button onClick={addTab} className="mb-1 rounded p-1 text-muted hover:text-white">
            <Plus size={14} />
          </button>
        </div>
        <div className="flex items-center gap-2 border-b border-line bg-panel-2 px-3 py-2">
          <button onClick={() => view()?.goBack()} className="text-muted hover:text-white">
            <ArrowLeft size={16} />
          </button>
          <button onClick={() => view()?.goForward()} className="text-muted hover:text-white">
            <ArrowRight size={16} />
          </button>
          <button onClick={() => view()?.reload()} className="text-muted hover:text-white">
            <RotateCw size={16} />
          </button>
          <form
            className="flex-1"
            onSubmit={(e) => {
              e.preventDefault()
              void view()?.loadURL(normalize(address))
            }}
          >
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg bg-bg px-3 py-1.5 text-sm outline-none ring-accent focus:ring-1"
            />
          </form>
        </div>
        <div className="relative flex-1">
          {tabs.map((t) => (
            <BrowserView key={t.id} tab={t} active={t.id === active} onNav={update(t.id)} />
          ))}
        </div>
      </div>

      <div
        onPointerDown={(e) => {
          e.preventDefault()
          setResizing(true)
          const startX = e.clientX
          const startW = panelW
          const move = (ev: PointerEvent): void =>
            setPanelW(Math.min(800, Math.max(240, startW + startX - ev.clientX)))
          const up = (): void => {
            setResizing(false)
            window.removeEventListener('pointermove', move)
            window.removeEventListener('pointerup', up)
          }
          window.addEventListener('pointermove', move)
          window.addEventListener('pointerup', up)
        }}
        onDoubleClick={() => setPanelW(320)}
        className="w-1 shrink-0 cursor-col-resize bg-line hover:bg-accent"
        title="Drag to resize (double-click to reset)"
      />
      {/* Webviews swallow mouse events; cover them while dragging. */}
      {resizing && <div className="fixed inset-0 z-50 cursor-col-resize" />}
      <aside style={{ width: panelW }} className="flex shrink-0 flex-col bg-panel">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm font-semibold">Detected streams</span>
          <button
            onClick={openCapture}
            className="ml-auto mr-2 rounded-md bg-panel-2 px-2 py-1 text-xs text-muted hover:text-white"
            title="Queue every episode linked on this page"
          >
            Capture episodes
          </button>
          <button
            onClick={(e) => {
              const el = e.currentTarget
              streams.forEach((s) => add(s, null))
              flyToQueue(el)
            }}
            disabled={streams.length === 0}
            className="mr-3 rounded-md bg-panel-2 px-2 py-1 text-xs text-muted hover:text-white disabled:opacity-30"
            title="Add every detected stream to the queue"
          >
            Add all
          </button>
          <button
            onClick={() => void window.api.clearStreams().then(() => setStreams([]))}
            className="text-muted hover:text-white"
            title="Clear"
          >
            <Trash2 size={14} />
          </button>
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-3">
          {streams.length === 0 && (
            <p className="px-1 text-xs text-muted">
              Play a video and its streams will show up here. Ctrl+D adds the best one.
            </p>
          )}
          {[...streams].reverse().map((s) => (
            <div
              key={s.id}
              data-stream={s.id}
              className="rounded-lg border border-line bg-panel-2 p-3"
            >
              <div className="truncate text-sm" title={s.pageTitle}>
                {s.pageTitle || 'Untitled'}
              </div>
              {s.protection === 'error' && s.protectionDetail && (
                <div className="mt-1 text-xs break-words text-amber-400/80 select-text">
                  {s.protectionDetail}
                </div>
              )}
              <div className="mt-1 truncate text-xs text-muted" title={s.url}>
                {s.url}
              </div>
              <div className="mt-2 flex items-center gap-3">
                <span className="rounded bg-bg px-1.5 py-0.5 text-[10px] uppercase text-muted">
                  {s.kind}
                </span>
                {bestRes(s) && <span className="text-xs">{bestRes(s)}</span>}
                {!bestRes(s) && (s.protection === 'free' || s.protection === 'aes128') && (
                  <span
                    className="text-xs text-muted"
                    title="A single-rendition playlist, often a sub-stream or a preview"
                  >
                    single quality
                  </span>
                )}
                {s.isLive && (
                  <span className="flex items-center gap-1 text-xs text-red-400">
                    <Radio size={12} />
                    Live
                  </span>
                )}
                <ProtectionBadge s={s} />
                <button
                  title="Customize preset"
                  disabled={s.protection === 'drm'}
                  onClick={() =>
                    void window.api
                      .getSettings()
                      .then((st) =>
                        setCustomizing({ s, preset: structuredClone(st.preset), asDefault: false })
                      )
                  }
                  className="ml-auto rounded-md p-1 text-muted hover:bg-bg hover:text-white disabled:opacity-30"
                >
                  <SlidersHorizontal size={14} />
                </button>
                <button
                  disabled={s.protection === 'drm' || s.protection === 'pending'}
                  onClick={(e) => add(s, e.currentTarget)}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                    added.has(s.id) ? 'bg-emerald-500' : 'bg-accent hover:bg-accent-hover'
                  }`}
                >
                  {added.has(s.id) ? (
                    <>
                      <Check size={12} /> Added
                    </>
                  ) : (
                    'Add'
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </aside>

      {capture && (
        <CaptureDialog links={capture} currentUrl={current.url} onClose={() => setCapture(null)} />
      )}

      {customizing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
          onClick={() => setCustomizing(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[28rem] rounded-xl border border-line bg-panel p-5"
          >
            <div className="mb-1 text-sm font-semibold">Download options</div>
            <div className="mb-4 truncate text-xs text-muted">{customizing.s.pageTitle}</div>
            <PresetEditor
              value={customizing.preset}
              variants={customizing.s.variants}
              onChange={(preset) => setCustomizing({ ...customizing, preset })}
            />
            <label className="mt-4 flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={customizing.asDefault}
                onChange={(e) => setCustomizing({ ...customizing, asDefault: e.target.checked })}
              />
              Save as default preset
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setCustomizing(null)}
                className="rounded-md px-3 py-1.5 text-sm text-muted hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={(e) => {
                  const { s, preset, asDefault } = customizing
                  if (asDefault) void window.api.setSettings({ preset })
                  add(s, e.currentTarget, preset)
                  setCustomizing(null)
                }}
                className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium hover:bg-accent-hover"
              >
                Add to queue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
