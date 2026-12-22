# Contributing

Thanks for taking the time. Portuguese is welcome in issues and pull
requests, and so is English.

## Two things this project will not take

1. **DRM circumvention.** Stream2Local detects protected streams and reports
   them. It does not decrypt them, and no pull request that adds Widevine,
   PlayReady or FairPlay key handling will be merged here.
2. **Anything that hides what the app is doing**: spoofing a player to defeat
   a site's protections, scraping behind a paywall, or evading rate limits
   rather than respecting them. The queue pauses on HTTP 429 on purpose.

## Reporting a bug

Open an [issue](https://github.com/richenberg/Stream2Local/issues) with:

1. **The site and what you were doing.** You do not have to name a private
   URL, because "a Brazilian news site, HLS, 1080p" is often enough.
2. **What the app reported**: Free, AES-128 or DRM, and the resolutions it
   listed. A screenshot of the stream list says all of it at once.
3. **The log.** Settings → Open data folder → `logs/`. Paste the lines around
   the failure.
4. **Your version**, from the title bar, and your Windows version.

**Never paste cookies, a pairing token, a signed stream URL or anything from
your browser profile.** A signed URL carries your session. Replace the host
with `example.com` if you need to show the shape of one.

## Suggesting a feature

Say what it should do while you are using the app. Things that fit well:
naming rules, queue behaviour, library layout, more of what yt-dlp already
supports. Things that do not: see the two above.

## Pull requests

- Branch from `main`. One subject per pull request.
- `npm run lint` and `npm run typecheck` both pass.
- `npm run dev` and check the thing you changed by hand. There is no test
  suite yet, so this is the only safety net.
- Keep the main process and the renderer apart: anything privileged goes
  through the preload bridge, never `nodeIntegration` in the UI.
- Shared types and the file-naming rules live in `src/shared/` and are used
  by both sides. Change them there, not twice.
- External tools (yt-dlp, N_m3u8DL-RE, ffmpeg) are **downloaded at runtime,
  never bundled**. Keep it that way: their licences differ from this one.
- Comments and commit messages explain **why**, not what.

## Where things are

```
src/
  main/        Electron main process
    detector.ts    stream detection and probing
    capture.ts     hidden-window capture (season capture, link refresh)
    queue.ts       scheduler, pacing, retries, persistence
    downloader.ts  yt-dlp / N_m3u8DL-RE / ffmpeg runners
    tools.ts       downloads and updates the external tools
    monitor.ts     YouTube channel subscriptions
    cookies.ts     Edge import and the extension endpoint
  preload/     the IPC bridge exposed to the UI
  renderer/    React UI (pages/, components/)
  shared/      types and file-naming rules used by both sides
extension/     Edge cookie-bridge extension (Manifest V3)
docs/SPEC.md   the original spec
```

Data lives in `%APPDATA%\stream2local`.

## Building

Node.js 22+ and Windows.

```bash
npm install
npm run dev        # hot reload
npm run build:win  # installer in dist/
```

## License

By contributing you agree that your work is licensed under the
[MIT License](LICENSE), like the rest of the project.
