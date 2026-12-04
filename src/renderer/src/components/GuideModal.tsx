import { useState } from 'react'
import { Globe, ListOrdered, Cookie, Tv, Settings, Keyboard, type LucideIcon } from 'lucide-react'

const STEPS: { icon: LucideIcon; title: string; body: React.ReactNode }[] = [
  {
    icon: Globe,
    title: 'Find a video in the Browser',
    body: (
      <>
        Open a site in the <b>Browser</b> tab and log in once — the login is kept. Press play: the
        streams the page loads appear in <b>Detected streams</b> on the right. <b>Free</b> /{' '}
        <b>AES-128</b> can be downloaded; <b>DRM</b> cannot (no app can do that legitimately).
      </>
    )
  },
  {
    icon: ListOrdered,
    title: 'Add to the queue',
    body: (
      <>
        Click <b>Add</b> (or press <b>Ctrl+D</b>) to queue the best stream. The sliders icon lets
        you pick quality, container, subtitles or audio-only for that item. On a series page,{' '}
        <b>Capture episodes</b> queues the whole season. YouTube and other supported links can also
        be pasted directly in <b>Queue</b>.
      </>
    )
  },
  {
    icon: ListOrdered,
    title: 'Start the queue',
    body: (
      <>
        Nothing downloads until you press <b>Start queue</b> (or the scheduled window begins). Drag
        cards to reorder, edit series/season/episode with the pencil, and use <b>View log</b> if
        something fails. Finished files go to <b>History</b>, organized as{' '}
        <code>Series/Season 01/Series - S01E01 - Title.mkv</code>, ready for Plex.
      </>
    )
  },
  {
    icon: Cookie,
    title: 'Use your Edge login (optional)',
    body: (
      <>
        In <b>Settings → Browser cookies</b>: import from Edge (Edge must be closed), or install the
        small Edge extension and send cookies with one click while Edge is open.
      </>
    )
  },
  {
    icon: Tv,
    title: 'Follow YouTube channels',
    body: (
      <>
        In <b>Channels</b>, subscribe to a channel and new uploads are queued automatically. Filters
        skip Shorts or short videos.
      </>
    )
  },
  {
    icon: Settings,
    title: 'Tune it',
    body: (
      <>
        <b>Settings</b> has the download folder, default preset (subtitles default to <i>all</i>, as
        switchable tracks), pacing between downloads to avoid blocks, a nightly schedule and tray
        behavior. Closing the window keeps the app running in the tray.
      </>
    )
  },
  {
    icon: Keyboard,
    title: 'Shortcuts',
    body: (
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <b>Ctrl+D</b> — add the best stream of the current page
        </li>
        <li>
          <b>F12</b> — developer tools (for bug reports)
        </li>
        <li>
          The <b>?</b> button in the sidebar opens this guide again
        </li>
      </ul>
    )
  }
]

export default function GuideModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [i, setI] = useState(0)
  const step = STEPS[i]
  const Icon = step.icon
  const last = i === STEPS.length - 1
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[34rem] rounded-2xl border border-line bg-panel p-6"
      >
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-accent/15 p-2.5 text-accent">
            <Icon size={22} />
          </div>
          <div>
            <div className="text-xs text-muted">
              How to use · {i + 1}/{STEPS.length}
            </div>
            <div className="text-lg font-semibold">{step.title}</div>
          </div>
        </div>
        <div className="mt-4 min-h-28 text-sm leading-relaxed text-[#c9c9d4]">{step.body}</div>
        <div className="mt-6 flex items-center gap-1.5">
          {STEPS.map((_, n) => (
            <button
              key={n}
              onClick={() => setI(n)}
              className={`h-1.5 rounded-full transition-all ${n === i ? 'w-6 bg-accent' : 'w-1.5 bg-line'}`}
              aria-label={`Step ${n + 1}`}
            />
          ))}
          <div className="ml-auto flex gap-2">
            {i > 0 && (
              <button
                onClick={() => setI(i - 1)}
                className="rounded-md px-3 py-1.5 text-sm text-muted hover:text-white"
              >
                Back
              </button>
            )}
            <button
              onClick={() => (last ? onClose() : setI(i + 1))}
              className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium hover:bg-accent-hover"
            >
              {last ? 'Got it' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
