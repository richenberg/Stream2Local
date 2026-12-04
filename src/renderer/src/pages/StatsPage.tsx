import { useEffect, useState } from 'react'
import type { Stats } from '../../../shared/types'

const fmt = (b: number): string =>
  b >= 1024 ** 4
    ? `${(b / 1024 ** 4).toFixed(2)} TB`
    : b >= 1024 ** 3
      ? `${(b / 1024 ** 3).toFixed(1)} GB`
      : `${(b / 1024 ** 2).toFixed(0)} MB`

function Tile({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  )
}

function Bars({
  rows
}: {
  rows: { label: string; files: number; bytes: number }[]
}): React.JSX.Element {
  const max = Math.max(1, ...rows.map((r) => r.bytes))
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[14rem_1fr_7rem] items-center gap-3 text-sm">
          <span className="truncate" title={r.label}>
            {r.label}
          </span>
          <div className="h-2 rounded-full bg-bg">
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${(r.bytes / max) * 100}%` }}
            />
          </div>
          <span className="text-right text-xs text-muted tabular-nums">
            {fmt(r.bytes)} · {r.files}
          </span>
        </div>
      ))}
    </div>
  )
}

export default function StatsPage(): React.JSX.Element {
  const [s, setS] = useState<Stats | null>(null)
  useEffect(() => {
    void window.api.getStats().then(setS)
  }, [])
  if (!s) return <div className="p-8 text-sm text-muted">Loading…</div>
  return (
    <div className="h-full overflow-y-auto px-8 py-6">
      <h1 className="text-2xl font-semibold">Stats</h1>
      <div className="mt-6 grid max-w-4xl grid-cols-3 gap-4">
        <Tile label="Downloaded files" value={String(s.totalFiles)} />
        <Tile label="Space used" value={fmt(s.totalBytes)} />
        <Tile label="Free on drive" value={s.freeBytes === null ? '—' : fmt(s.freeBytes)} />
      </div>
      {s.missingFiles > 0 && (
        <p className="mt-3 text-xs text-muted">
          {s.missingFiles} file(s) in History were moved or deleted and are not counted.
        </p>
      )}
      <section className="mt-8 max-w-4xl">
        <h2 className="mb-3 text-xs font-semibold tracking-wider text-accent uppercase">
          By series / channel / site
        </h2>
        {s.byGroup.length === 0 ? (
          <p className="text-sm text-muted">Nothing downloaded yet.</p>
        ) : (
          <Bars rows={s.byGroup.map((g) => ({ label: g.name, files: g.files, bytes: g.bytes }))} />
        )}
      </section>
      <section className="mt-8 max-w-4xl pb-10">
        <h2 className="mb-3 text-xs font-semibold tracking-wider text-accent uppercase">
          By month
        </h2>
        <Bars rows={s.byMonth.map((m) => ({ label: m.month, files: m.files, bytes: m.bytes }))} />
      </section>
    </div>
  )
}
