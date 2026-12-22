<div align="center">

<img src="build/icon.png" alt="" width="128">

# Stream2Local

### Watch it anywhere, keep it on your own disk

A Windows desktop app that **spots video streams while you browse**, queues them,
and files them away as a tidy **Plex / Jellyfin-ready library**.

[![License: MIT](https://img.shields.io/badge/License-MIT-a78bfa?style=flat-square)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011-6d28d9?style=flat-square)](#install)
[![Built with Electron](https://img.shields.io/badge/Built%20with-Electron%20%2B%20React-8b5cf6?style=flat-square)](https://www.electronjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-c4b5fd?style=flat-square)](https://www.typescriptlang.org/)

**[Download](https://github.com/richenberg/Stream2Local/releases/latest)**&nbsp; ·&nbsp;
**[What it does](#what-it-does)**&nbsp; ·&nbsp;
**[Install](#install)**&nbsp; ·&nbsp;
**[Build it yourself](#development)**&nbsp; ·&nbsp;
**[Discord](https://discord.gg/y8JbC4UEYw)**

</div>

> **Only download what you have the right to keep**, and respect each site's
> terms of service. Stream2Local does not bypass DRM, and never will.

---

## What it does

- **Built-in browser with stream detection.** Browse and press play; HLS (`.m3u8`) and DASH (`.mpd`)
  manifests the page loads are listed with their resolutions. Each one is probed and marked
  **Free**, **AES-128** or **DRM**.
- **Paste a URL.** YouTube and the [many sites yt-dlp supports](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md)
  work directly, including playlists.
- **Download queue.** Start/pause, drag to reorder, retries with backoff, random pauses between
  downloads, per-site limits, automatic pause on HTTP 429, a nightly download window and a low-disk guard.
- **Library layout.** `Series/Season 01/Series - S01E01 - Title.mkv`, with series/season/episode
  parsed from the page title (editable).
- **Tracks.** MKV or MP4. Subtitles as switchable tracks (all languages by default) or separate `.srt`.
  Audio-only (M4A/MP3) for podcasts and music.
- **Season capture.** On a series page, pick the episode links and the app opens each one in the
  background, finds its stream and queues it.
- **Expired links.** Signed stream URLs that expire are re-captured from their page automatically.
- **YouTube channels.** Subscribe and new uploads are queued (filters for Shorts and minimum length).
  Optional SponsorBlock.
- **Your Edge login.** Import cookies from Edge, or use the small companion extension in
  [`extension/`](extension/) to send them with one click.
- **Runs in the tray**, with notifications when downloads finish or fail. Includes stats, history,
  duplicate warnings and a post-download check of every file.

## What it does not do

Stream2Local **does not bypass DRM** (Widevine, PlayReady, FairPlay) and never will. Protected
streams are detected and reported, not downloaded. This is why, for example, a service may show
4K in your browser while only 1080p can be saved: the higher tiers are usually DRM-only.

Only download content you have the right to keep, and respect each site's terms of service.

<!-- Screenshots go here. Four PNGs in docs/shots/ (browser with streams
     detected, the queue mid-download, the library naming screen, settings),
     then uncomment:

## How it looks

| Detecting a stream | The queue |
|---|---|
| <img src="docs/shots/browser.png" width="420"> | <img src="docs/shots/queue.png" width="420"> |
| **Naming the library** | **Settings** |
| <img src="docs/shots/naming.png" width="420"> | <img src="docs/shots/settings.png" width="420"> |

-->

## Install

Download `Stream2Local-x.y.z-setup.exe` from the Releases page and run it. On first launch the app
downloads its tools ([yt-dlp](https://github.com/yt-dlp/yt-dlp), [ffmpeg](https://ffmpeg.org/) and
[N_m3u8DL-RE](https://github.com/nilaoda/N_m3u8DL-RE), about 130 MB) into its data folder and keeps
yt-dlp up to date.

The installer is not code-signed, so Windows SmartScreen may warn the first time.

## Quick start

1. **Browser** → open a site, log in once, press play.
2. Click **Add** on a detected stream (or press **Ctrl+D**). The sliders icon lets you change quality,
   subtitles or audio-only for that item.
3. **Queue** → **Start queue**.
4. Finished files are listed in **History**.

The **How to use** button in the sidebar walks through everything.

### Using your Edge login

- **Settings → Browser cookies → Import now** reads Edge's cookies. Edge must be fully closed,
  including its tray icon.
- Or load [`extension/`](extension/) in Edge (`edge://extensions` → Developer mode → *Load unpacked*),
  paste the pairing token from Settings, and click **Send cookies for this site**. This works with Edge open.
  The extension only talks to the app on `127.0.0.1`, and the app rejects requests without the token.

## Development

Requires Node.js 22+ and Windows.

```bash
npm install
npm run dev        # run with hot reload
npm run lint
npm run typecheck
npm run build:win  # installer in dist/
npm run icons      # regenerate PNG/ICO from resources/icon.svg
```

### Project layout

```
src/
  main/        Electron main process
    detector.ts    stream detection + DRM probing for the embedded browser
    capture.ts     hidden-window capture (season capture, link refresh)
    queue.ts       scheduler, pacing, retries, persistence
    downloader.ts  yt-dlp / N_m3u8DL-RE / ffmpeg runners
    tools.ts       downloads and updates the external tools
    monitor.ts     YouTube channel subscriptions
    cookies.ts     Edge import + extension endpoint
    tray.ts, stats.ts, batch.ts, settings.ts, db.ts
  preload/     the IPC bridge exposed to the UI
  renderer/    React UI (pages/, components/)
  shared/      types and file-naming rules shared by both sides
extension/     Edge cookie-bridge extension (Manifest V3)
resources/     app icon
docs/          original spec
```

Data (queue, settings, tools, browser profile) lives in `%APPDATA%\stream2local`.

## Getting help

- **[Discord](https://discord.gg/y8JbC4UEYw)** — questions, a site that will not play, chat.
- **[Issues](https://github.com/richenberg/Stream2Local/issues)** — bugs and suggestions. [CONTRIBUTING.md](CONTRIBUTING.md) says what a report needs.

Whichever you use: **never paste cookies, a pairing token or a signed stream
URL**. A signed URL carries your session.

## Credits

- Inspired by [The Stream Detector](https://github.com/54ac/stream-detector). No code is shared.
- Downloads are done by [yt-dlp](https://github.com/yt-dlp/yt-dlp) (Unlicense),
  [N_m3u8DL-RE](https://github.com/nilaoda/N_m3u8DL-RE) (MIT) and [FFmpeg](https://ffmpeg.org/)
  (GPL build from [yt-dlp/FFmpeg-Builds](https://github.com/yt-dlp/FFmpeg-Builds)). These tools are
  downloaded at runtime, not bundled or redistributed.

## License

[MIT](LICENSE)
