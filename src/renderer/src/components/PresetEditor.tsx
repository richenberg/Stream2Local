import type { Preset, Variant } from '../../../shared/types'

const input = 'rounded-md bg-bg px-2 py-1.5 text-sm outline-none ring-accent focus:ring-1'
const list = (v: string): string[] =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

export default function PresetEditor({
  value,
  onChange,
  variants
}: {
  value: Preset
  onChange: (p: Preset) => void
  variants?: Variant[]
}): React.JSX.Element {
  const set = (patch: Partial<Preset>): void => onChange({ ...value, ...patch })
  const heights = [
    ...new Set((variants ?? []).map((v) => Number(v.resolution?.split('x')[1])).filter(Boolean))
  ].sort((a, b) => b - a)
  // Without a variant list (single-rendition playlist) we cannot promise any resolution.
  const known = variants !== undefined
  const qualities = known ? heights.map(String) : ['2160', '1440', '1080', '720', '480']
  return (
    <div className="grid grid-cols-[8rem_1fr] items-center gap-x-4 gap-y-3 text-sm">
      <label className="text-muted">Quality</label>
      <select
        value={value.quality}
        onChange={(e) => set({ quality: e.target.value as Preset['quality'] })}
        className={input}
      >
        <option value="best">Best available</option>
        {qualities.map((q) => (
          <option key={q} value={q}>
            {q}p
          </option>
        ))}
      </select>
      {known && (
        <p className="col-start-2 -mt-2 text-xs text-muted">
          {heights.length === 0
            ? 'Single quality stream � resolution is fixed.'
            : heights[0] < 2160
              ? `Max available without DRM: ${heights[0]}p. Higher resolutions the site advertises (e.g. 4K) are usually DRM-only.`
              : `Up to ${heights[0]}p available.`}
        </p>
      )}
      <label className="text-muted">Audio only</label>
      <select
        value={value.audioOnly ?? 'off'}
        onChange={(e) => set({ audioOnly: e.target.value as Preset['audioOnly'] })}
        className={input}
        title="Applies to pasted URLs (YouTube etc.)"
      >
        <option value="off">No — keep video</option>
        <option value="m4a">Yes — M4A</option>
        <option value="mp3">Yes — MP3</option>
      </select>
      <label className="text-muted">Container</label>
      <select
        value={value.container}
        onChange={(e) => set({ container: e.target.value as Preset['container'] })}
        className={input}
      >
        <option value="mkv">MKV</option>
        <option value="mp4">MP4</option>
      </select>
      <label className="text-muted">Subtitles</label>
      <select
        value={value.subMode}
        onChange={(e) => set({ subMode: e.target.value as Preset['subMode'] })}
        className={input}
      >
        <option value="soft">Embedded as tracks</option>
        <option value="separate">Separate .srt files</option>
        <option value="none">Don&apos;t download</option>
      </select>
      <label className="text-muted">Subtitle langs</label>
      <input
        placeholder="pt-BR, en � or all"
        defaultValue={value.subLangs.join(', ')}
        onBlur={(e) => set({ subLangs: list(e.target.value) })}
        className={input}
      />
      <label className="text-muted">Audio langs</label>
      <input
        defaultValue={value.audioLangs.join(', ')}
        onBlur={(e) => set({ audioLangs: list(e.target.value) })}
        className={input}
        placeholder="all"
        title="Comma-separated, e.g. original, pt-BR — or all"
      />
    </div>
  )
}
