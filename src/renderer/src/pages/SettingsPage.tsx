import { useEffect, useState } from 'react'
import { FolderOpen, Plus, Trash2, Copy, Download } from 'lucide-react'
import type { Settings, SiteOverride } from '../../../shared/types'

const input = 'rounded-md bg-bg px-2 py-1.5 text-sm outline-none ring-accent focus:ring-1'

function Row({
  label,
  hint,
  children
}: {
  label: string
  hint?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex items-center gap-6 py-3">
      <div className="w-64 shrink-0">
        <div className="text-sm">{label}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      <div className="flex flex-1 items-center gap-2">{children}</div>
    </div>
  )
}

function Num(props: {
  value: number
  min?: number
  onChange: (n: number) => void
  suffix?: string
}): React.JSX.Element {
  return (
    <>
      <input
        type="number"
        min={props.min ?? 0}
        value={props.value}
        onChange={(e) => props.onChange(Math.max(props.min ?? 0, Number(e.target.value) || 0))}
        className={`${input} w-24`}
      />
      {props.suffix && <span className="text-xs text-muted">{props.suffix}</span>}
    </>
  )
}

function Section({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="rounded-xl border border-line bg-panel px-5 py-2">
      <h2 className="pt-3 text-xs font-semibold tracking-wider text-accent uppercase">{title}</h2>
      <div className="divide-y divide-line">{children}</div>
    </section>
  )
}

const list = (v: string): string[] =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

export default function SettingsPage(): React.JSX.Element {
  const [s, setS] = useState<Settings | null>(null)
  const [newSite, setNewSite] = useState('')
  const [cookie, setCookie] = useState<{
    token: string
    port: number
    extensionDir: string
  } | null>(null)
  const [cookieMsg, setCookieMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    void window.api.cookieInfo().then(setCookie)
    return window.api.onCookiesImported((n) =>
      setCookieMsg({ ok: true, text: `Extension sent ${n} cookies ✓` })
    )
  }, [])

  useEffect(() => {
    void window.api.getSettings().then(setS)
  }, [])

  if (!s) return <div className="p-8 text-sm text-muted">Loading…</div>

  const save = (patch: Partial<Settings>): void => {
    setS({ ...s, ...patch })
    void window.api.setSettings(patch)
  }
  const savePreset = (patch: Partial<Settings['preset']>): void =>
    save({ preset: { ...s.preset, ...patch } })
  const saveSite = (site: string, o: SiteOverride | null): void => {
    const next = { ...s.siteOverrides }
    if (o) next[site] = o
    else delete next[site]
    save({ siteOverrides: next })
  }

  return (
    <div className="h-full overflow-y-auto px-8 py-6">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <div className="mt-6 max-w-4xl space-y-6 pb-10">
        <Section title="Library">
          <Row label="Download folder" hint="Series go into Series/Season NN inside it">
            <input readOnly value={s.rootDir} className={`${input} flex-1`} />
            <button
              onClick={() => void window.api.pickFolder().then((d) => d && save({ rootDir: d }))}
              className="rounded-md bg-panel-2 p-2 text-muted hover:text-white"
            >
              <FolderOpen size={16} />
            </button>
          </Row>
        </Section>

        <Section title="Folders">
          <Row
            label="Season folder"
            hint="Files are always named Series - S01E02 - Title, which Plex/Jellyfin match"
          >
            <select
              value={s.seasonFolder}
              onChange={(e) => save({ seasonFolder: e.target.value })}
              className={input}
            >
              <option value="Temporada {n}">Temporada 1</option>
              <option value="Temporada {nn}">Temporada 01</option>
              <option value="Season {n}">Season 1</option>
              <option value="Season {nn}">Season 01</option>
            </select>
          </Row>
        </Section>

        <Section title="Default preset">
          <Row label="Quality" hint="Closest available at or below">
            <select
              value={s.preset.quality}
              onChange={(e) =>
                savePreset({ quality: e.target.value as Settings['preset']['quality'] })
              }
              className={input}
            >
              {['best', '2160', '1440', '1080', '720', '480'].map((q) => (
                <option key={q} value={q}>
                  {q === 'best' ? 'Best available' : `${q}p`}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Container" hint="MKV holds every track; MP4 plays everywhere">
            <select
              value={s.preset.container}
              onChange={(e) => savePreset({ container: e.target.value as 'mkv' | 'mp4' })}
              className={input}
            >
              <option value="mkv">MKV</option>
              <option value="mp4">MP4</option>
            </select>
          </Row>
          <Row label="Audio languages" hint="Comma-separated, e.g. original, pt-BR — or all">
            <input
              defaultValue={s.preset.audioLangs.join(', ')}
              onBlur={(e) => savePreset({ audioLangs: list(e.target.value) })}
              className={`${input} flex-1`}
            />
          </Row>
          <Row label="Subtitle languages" hint="Comma-separated, e.g. pt-BR, en � or all">
            <input
              defaultValue={s.preset.subLangs.join(', ')}
              onBlur={(e) => savePreset({ subLangs: list(e.target.value) })}
              className={`${input} flex-1`}
            />
          </Row>
          <Row label="Audio only" hint="For pasted URLs (podcasts, music)">
            <select
              value={s.preset.audioOnly ?? 'off'}
              onChange={(e) =>
                savePreset({ audioOnly: e.target.value as Settings['preset']['audioOnly'] })
              }
              className={input}
            >
              <option value="off">No — keep video</option>
              <option value="m4a">M4A</option>
              <option value="mp3">MP3</option>
            </select>
          </Row>
          <Row label="SponsorBlock" hint="YouTube sponsor, self-promo and interaction segments">
            <select
              value={s.sponsorBlock}
              onChange={(e) => save({ sponsorBlock: e.target.value as Settings['sponsorBlock'] })}
              className={input}
            >
              <option value="off">Off</option>
              <option value="mark">Mark as chapters</option>
              <option value="remove">Cut them out</option>
            </select>
          </Row>
          <Row label="Subtitles">
            <select
              value={s.preset.subMode}
              onChange={(e) =>
                savePreset({ subMode: e.target.value as Settings['preset']['subMode'] })
              }
              className={input}
            >
              <option value="soft">Embedded as tracks</option>
              <option value="separate">Separate .srt files</option>
              <option value="none">Don&apos;t download</option>
            </select>
          </Row>
        </Section>

        <Section title="Browser cookies">
          <Row label="Import from Edge" hint="Edge must be fully closed (also in the tray)">
            <button
              disabled={importing}
              onClick={() => {
                setImporting(true)
                setCookieMsg(null)
                window.api
                  .importEdgeCookies()
                  .then((n) =>
                    setCookieMsg({ ok: true, text: `Imported ${n} cookies from Edge ✓` })
                  )
                  .catch((e: Error) =>
                    setCookieMsg({
                      ok: false,
                      text: e.message.replace(
                        /^Error invoking remote method '[^']+': (Error: )?/,
                        ''
                      )
                    })
                  )
                  .finally(() => setImporting(false))
              }}
              className="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-sm hover:bg-accent-hover disabled:opacity-50"
            >
              <Download size={14} /> {importing ? 'Importing…' : 'Import now'}
            </button>
          </Row>
          <Row
            label="Edge extension"
            hint="Works with Edge open. Load it once via edge://extensions → Developer mode → Load unpacked"
          >
            <button
              onClick={() => void window.api.openExtensionDir()}
              className="rounded-md bg-panel-2 px-3 py-1.5 text-sm text-muted hover:text-white"
            >
              Open extension folder
            </button>
          </Row>
          <Row label="Pairing token" hint="Paste it in the extension popup">
            <input readOnly value={cookie?.token ?? ''} className={`${input} w-56 font-mono`} />
            <button
              title="Copy"
              onClick={() => cookie && void navigator.clipboard.writeText(cookie.token)}
              className="rounded-md bg-panel-2 p-2 text-muted hover:text-white"
            >
              <Copy size={14} />
            </button>
          </Row>
          {cookieMsg && (
            <p className={`py-3 text-xs ${cookieMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>
              {cookieMsg.text}
            </p>
          )}
        </Section>

        <Section title="Pacing">
          <Row label="Simultaneous downloads">
            <Num value={s.concurrency} min={1} onChange={(n) => save({ concurrency: n })} />
          </Row>
          <Row label="Wait between downloads" hint="Random within this range">
            <Num value={s.waitMin} onChange={(n) => save({ waitMin: n })} />
            <span className="text-xs text-muted">to</span>
            <Num value={s.waitMax} onChange={(n) => save({ waitMax: n })} suffix="seconds" />
          </Row>
          <Row label="Bandwidth limit" hint="0 = unlimited">
            <Num
              value={s.bandwidthLimitKBps}
              onChange={(n) => save({ bandwidthLimitKBps: n })}
              suffix="KB/s"
            />
          </Row>
          <Row label="Minimum free space" hint="The queue pauses below this. 0 = off">
            <Num value={s.minFreeGB} onChange={(n) => save({ minFreeGB: n })} suffix="GB" />
          </Row>
          <Row label="Notifications" hint="When a download finishes or fails">
            <input
              type="checkbox"
              checked={s.notify}
              onChange={(e) => save({ notify: e.target.checked })}
            />
          </Row>
          <Row label="Retries">
            <Num value={s.retries} onChange={(n) => save({ retries: n })} />
          </Row>
          <Row label="Pause site after HTTP 429">
            <Num
              value={s.rateLimitPauseMin}
              min={1}
              onChange={(n) => save({ rateLimitPauseMin: n })}
              suffix="minutes"
            />
          </Row>
        </Section>

        <Section title="Schedule">
          <Row
            label="Download window"
            hint="The queue starts by itself inside this window. Start queue still runs it anytime."
          >
            <input
              type="checkbox"
              checked={s.schedule.enabled}
              onChange={(e) => save({ schedule: { ...s.schedule, enabled: e.target.checked } })}
            />
            <input
              type="time"
              value={s.schedule.start}
              onChange={(e) => save({ schedule: { ...s.schedule, start: e.target.value } })}
              className={input}
            />
            <span className="text-xs text-muted">to</span>
            <input
              type="time"
              value={s.schedule.end}
              onChange={(e) => save({ schedule: { ...s.schedule, end: e.target.value } })}
              className={input}
            />
          </Row>
          <Row
            label="Keep running in the tray"
            hint="Closing the window hides it; quit from the tray icon"
          >
            <input
              type="checkbox"
              checked={s.closeToTray}
              onChange={(e) => save({ closeToTray: e.target.checked })}
            />
          </Row>
          <Row label="Start with Windows" hint="Starts hidden in the tray (installed app only)">
            <input
              type="checkbox"
              checked={s.launchAtLogin}
              onChange={(e) => save({ launchAtLogin: e.target.checked })}
            />
          </Row>
          <Row label="Check channels every">
            <Num
              value={s.monitorIntervalHours}
              min={1}
              onChange={(n) => save({ monitorIntervalHours: n })}
              suffix="hours"
            />
          </Row>
        </Section>

        <Section title="Per-site overrides">
          {Object.entries(s.siteOverrides).map(([site, o]) => (
            <Row key={site} label={site}>
              <span className="text-xs text-muted">parallel</span>
              <Num
                value={o.concurrency ?? s.concurrency}
                min={1}
                onChange={(n) => saveSite(site, { ...o, concurrency: n })}
              />
              <span className="text-xs text-muted">wait</span>
              <Num
                value={o.waitMin ?? s.waitMin}
                onChange={(n) => saveSite(site, { ...o, waitMin: n })}
              />
              <span className="text-xs text-muted">to</span>
              <Num
                value={o.waitMax ?? s.waitMax}
                onChange={(n) => saveSite(site, { ...o, waitMax: n })}
                suffix="s"
              />
              <button
                onClick={() => saveSite(site, null)}
                className="ml-auto rounded p-1.5 text-muted hover:text-red-400"
              >
                <Trash2 size={14} />
              </button>
            </Row>
          ))}
          <form
            className="flex items-center gap-2 py-3"
            onSubmit={(e) => {
              e.preventDefault()
              const site = newSite
                .trim()
                .replace(/^https?:\/\//, '')
                .replace(/^www\./, '')
                .split('/')[0]
              if (site) saveSite(site, {})
              setNewSite('')
            }}
          >
            <input
              value={newSite}
              onChange={(e) => setNewSite(e.target.value)}
              placeholder="youtube.com"
              className={`${input} w-64`}
            />
            <button className="flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-sm hover:bg-accent-hover">
              <Plus size={14} /> Add site
            </button>
          </form>
        </Section>
      </div>
    </div>
  )
}
