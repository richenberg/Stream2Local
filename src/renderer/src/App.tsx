import { useState } from 'react'
import { Globe, ListOrdered, History, Settings, type LucideIcon } from 'lucide-react'
import BrowserPage from './pages/BrowserPage'
import QueuePage from './pages/QueuePage'
import HistoryPage from './pages/HistoryPage'
import SettingsPage from './pages/SettingsPage'

type PageId = 'browser' | 'queue' | 'history' | 'settings'

const NAV: { id: PageId; label: string; icon: LucideIcon }[] = [
  { id: 'browser', label: 'Browser', icon: Globe },
  { id: 'queue', label: 'Queue', icon: ListOrdered },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings }
]

function App(): React.JSX.Element {
  const [page, setPage] = useState<PageId>('browser')

  return (
    <div className="flex h-full">
      <aside className="flex w-56 flex-col border-r border-line bg-panel">
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="h-7 w-7 rounded-lg bg-accent" />
          <span className="text-lg font-semibold tracking-tight">Stream2Local</span>
        </div>
        <nav className="flex flex-col gap-1 px-3">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setPage(id)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                page === id
                  ? 'bg-accent/15 text-white'
                  : 'text-muted hover:bg-panel-2 hover:text-white'
              }`}
            >
              <Icon size={18} className={page === id ? 'text-accent' : ''} />
              {label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="flex-1 overflow-hidden">
        {page === 'browser' && <BrowserPage />}
        {page === 'queue' && <QueuePage />}
        {page === 'history' && <HistoryPage />}
        {page === 'settings' && <SettingsPage />}
      </main>
    </div>
  )
}

export default App
