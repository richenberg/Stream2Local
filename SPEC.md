# Stream2Local — Spec (v1)

Personal-use desktop app to detect and download video streams, organized for media libraries.

## Stack
- Electron + React + TypeScript + Vite + Tailwind (electron-vite layout: main / preload / renderer)
- SQLite for queue/history persistence
- UI in English (i18n-ready), Rive-inspired dark layout, accent violet `#8B5CF6`

## Input
- **Embedded browser**: multiple tabs, persistent profile (user logs in once per site). Right-side fixed "Detected streams" panel; manual "Add to queue".
- **Paste URL**: for yt-dlp-supported sites.
- Every detected manifest is probed:
  - ✅ Free (no encryption or AES-128) → downloadable
  - 🔒 DRM (Widevine/PlayReady/FairPlay, `SAMPLE-AES`, `ContentProtection`) → warning, button disabled
- Live streams: record until "Stop & save".

## Cookies
- v1: in-app login profile, cookies shared with yt-dlp.
- v2: "Import from Edge" + optional mini-extension to send cookies.

## Engines
- yt-dlp: YouTube and supported sites (fallback for others)
- N_m3u8DL-RE: manifests detected in the browser
- ffmpeg: muxing
- Auto-downloaded on first run; yt-dlp auto-updated.

## Queue
- Items added with the default preset; "Customize" opens quality/audio/subtitles/format/name/folder.
- Default preset: best quality, prefer H.265/AV1 without re-encoding, MKV, audio original + PT-BR, soft subtitles PT-BR/EN.
- Pacing: 1 concurrent, random 5–30 s wait between downloads, optional bandwidth limit, per-site overrides, auto-pause a site on HTTP 429.
- 3 retries with backoff; persisted and resumed on app start.
- Short error text + "View log" + "Retry" with alternative options.

## Organization
- Series: `{root}/{Series}/Season {SS}/{Series} - S{SS}E{EE} - {Title}.mkv` (auto-extracted from tab title, editable)
- Single: `{root}/{site}/{title}.mkv`
- YouTube playlist: folder with numbered items.

## Screens (v1)
Browser · Queue · History (search + open folder) · Settings

## v2
TMDB / .nfo / posters, full Library, Edge cookie import + extension, channel monitoring, burned-in subtitles, scheduling.

## Out of scope
Bypassing DRM in any form.
