import { useEffect, useState } from 'react'
import {
  Globe,
  ListOrdered,
  History,
  Settings,
  Tv,
  BarChart3,
  HelpCircle,
  type LucideIcon
} from 'lucide-react'
import logo from './assets/icon.svg'
import BrowserPage from './pages/BrowserPage'
import QueuePage from './pages/QueuePage'
import HistoryPage from './pages/HistoryPage'
import SettingsPage from './pages/SettingsPage'
import ChannelsPage from './pages/ChannelsPage'
import StatsPage from './pages/StatsPage'
import GuideModal from './components/GuideModal'

type PageId = 'browser' | 'queue' | 'history' | 'channels' | 'stats' | 'settings'

const NAV: { id: PageId; label: string; icon: LucideIcon }[] = [
  { id: 'browser', label: 'Browser', icon: Globe },
  { id: 'queue', label: 'Queue', icon: ListOrdered },
  { id: 'history', label: 'History', icon: History },
  { id: 'channels', label: 'Channels', icon: Tv },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings }
]

function App(): React.JSX.Element {
  const [page, setPage] = useState<PageId>('browser')
  const [pending, setPending] = useState(0)
  // Show the guide automatically the first time the app opens.
  const [guide, setGuide] = useState(() => !localStorage.getItem('s2l.guideSeen'))
  const closeGuide = (): void => {
    localStorage.setItem('s2l.guideSeen', '1')
    setGuide(false)
  }

  useEffect(() => {
    const count = (q: { status: string }[]): void =>
      setPending(q.filter((i) => i.status !== 'done').length)
    void window.api.listQueue().then(count)
    return window.api.onQueue(count)
  }, [])

  return (
    <div className="flex h-full">
      <aside className="flex w-56 flex-col border-r border-line bg-panel">
        <div className="flex items-center gap-2 px-5 py-5">
          <img src={logo} alt="" className="h-7 w-7" />
          <span className="text-lg font-semibold tracking-tight">Stream2Local</span>
        </div>
        <nav className="flex flex-col gap-1 px-3">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              data-nav={id}
              onClick={() => setPage(id)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                page === id
                  ? 'bg-accent/15 text-white'
                  : 'text-muted hover:bg-panel-2 hover:text-white'
              }`}
            >
              <Icon size={18} className={page === id ? 'text-accent' : ''} />
              {label}
              {id === 'queue' && pending > 0 && (
                <span className="ml-auto rounded-full bg-accent px-1.5 text-[10px] font-semibold text-white">
                  {pending}
                </span>
              )}
            </button>
          ))}
        </nav>
        <button
          onClick={() => setGuide(true)}
          className="mx-3 mt-auto mb-4 flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-panel-2 hover:text-white"
        >
          <HelpCircle size={18} />
          How to use
        </button>
      </aside>
      {guide && <GuideModal onClose={closeGuide} />}
      <main className="flex-1 overflow-hidden">
        {/* Pages stay mounted so the browser keeps its tabs and the pages keep their state. */}
        {/* A webview inside display:none can be torn down, so the browser is only made invisible. */}
        <div className={page === 'browser' ? 'h-full' : 'invisible fixed inset-0 -z-10'}>
          <BrowserPage />
        </div>
        <div className={page === 'queue' ? 'h-full' : 'hidden'}>
          <QueuePage />
        </div>
        <div className={page === 'history' ? 'h-full' : 'hidden'}>
          <HistoryPage />
        </div>
        {page === 'channels' && <ChannelsPage />}
        {page === 'stats' && <StatsPage />}
        {page === 'settings' && <SettingsPage />}
      </main>
    </div>
  )
}

export default App
