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
  Trash2
} from 'lucide-react'
import { BROWSER_PARTITION, type DetectedStream } from '../../../shared/types'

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
    free: ['text-emerald-400', null, 'Free'],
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

  useEffect(() => {
    void window.api.listStreams().then(setStreams)
    return window.api.onStreams(setStreams)
  }, [])

  const current = tabs.find((t) => t.id === active)!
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

      <aside className="flex w-80 flex-col border-l border-line bg-panel">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm font-semibold">Detected streams</span>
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
              Play a video and its streams will show up here.
            </p>
          )}
          {[...streams].reverse().map((s) => (
            <div key={s.id} className="rounded-lg border border-line bg-panel-2 p-3">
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
                {s.isLive && (
                  <span className="flex items-center gap-1 text-xs text-red-400">
                    <Radio size={12} />
                    Live
                  </span>
                )}
                <ProtectionBadge s={s} />
                <button
                  disabled={s.protection === 'drm' || s.protection === 'pending'}
                  onClick={() =>
                    void window.api.addToQueue({
                      source: 'stream',
                      url: s.url,
                      kind: s.kind,
                      headers: s.headers,
                      pageUrl: s.pageUrl,
                      pageTitle: s.pageTitle,
                      isLive: s.isLive,
                      variants: s.variants
                    })
                  }
                  className="ml-auto rounded-md bg-accent px-2 py-1 text-xs font-medium hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-30"
                >
                  Add
                </button>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  )
}
