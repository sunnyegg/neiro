# Neiro

A personal music library for the desktop: collect songs from YouTube or local
audio files, build playlists, play them, and read the lyrics in one place.

Built with Go and [Wails v3](https://v3.wails.io). The UI is React + Vite in
`frontend/`. The yt-dlp import API is Go code inside the app binary, so there
is no separate server to start.

## How it fits together

- **UI** (`frontend/`): React 19, Vite 8, TypeScript, Tailwind v4. It is
  built into `frontend/dist` and embedded into the binary. Components and
  design rules are in `frontend/src/components/ui/`.
- **API** (`internal/api`): `/api/health`, `/api/youtube/resolve`,
  `/api/audio/import`, `/api/youtube/audio/:id`, `/api/youtube/artwork/:id`, `/api/youtube/lyrics/:id`.
  It plugs into the Wails asset server as middleware, so the UI's
  `fetch('/api/...')` calls reach Go in both `wails3 dev` and production
  builds.
- **Lyrics**: LRCLIB first. If it has nothing and the song has a YouTube
  source, YouTube Music's lyrics are used (an unofficial API that can break),
  then the video's uploaded subtitles (never automatic captions), in the sung
  language where it can be told (`internal/api/language.go`).
- **Data** (`internal/library`): songs, artists, albums, playlists, lyrics and
  settings are in SQLite (`library.db`, each record stored as the frontend's
  JSON document); audio and covers are plain files in `media/`. The UI reaches
  them through `/api/library/...`. The folder is `~/.local/share/neiro` on
  Linux (`neiro-dev` for development builds) and the user config folder on
  macOS and Windows; `NEIRO_DATA_DIR` overrides it. On first start, a library
  that an older build kept in the webview's IndexedDB (`rak-lagu`) is copied
  over once and the old copy is left as it was.

## Releasing

The version lives in `VERSION`. Change it with `make version V=0.2.0`, which
updates every copy (a test fails if one is missed), commit, then tag `v0.2.0`.

```bash
make release          # both platforms, with SHA256SUMS
make release-linux    # bin/release/*.deb and *.tar.gz
make release-windows  # bin/release/*.zip, cross-compiled from Linux
```

- The installed app and `make dev` are separate apps that can run side by side.
  On Linux their libraries are in `~/.local/share/neiro` and
  `~/.local/share/neiro-dev`.
- The `.deb` is for Ubuntu 24.04 or Debian 13 and newer (GTK 4, WebKitGTK 6).
- With NSIS installed (`sudo apt-get install nsis`) the Windows build also makes
  an installer; without it, only the `.zip`.
- Windows needs the WebView2 runtime (part of Windows 11).
- Every release carries `yt-dlp` and Deno (the JavaScript runtime YouTube needs),
  in `/usr/lib/neiro` for the `.deb` and beside the executable otherwise. Their
  versions and checksums are in `scripts/fetch-tools.sh`; YouTube changes often,
  so update them before a release.

## Requirements

- Go 1.26+ (Wails v3.1.0 requires it; `GOTOOLCHAIN=auto` downloads it).
- The Wails CLI: `go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0`.
- Node 22 and pnpm.
- `yt-dlp` (2025 or newer) for imports when running from source; releases ship
  their own. Neiro looks for it in this order: `YTDLP_PATH`, the shipped copy,
  then `PATH`. From source, `yt-dlp` also needs
  [a JavaScript runtime](https://github.com/yt-dlp/yt-dlp/wiki/EJS).
- Linux only: GTK 4 and WebKitGTK 6 dev packages
  (`libgtk-4-dev libwebkitgtk-6.0-dev`), plus GStreamer plugins for m4a/opus
  playback. Run `wails3 doctor` to check.

## Commands

```bash
make install     # system deps, Wails CLI, Go modules, frontend packages
make dev         # Vite dev server + live Go rebuilds
make build       # bin/neiro
make test        # Go tests (make test-fe for frontend)
make doctor      # check Wails system dependencies
```

While `make dev` runs, the UI also works in a browser on this machine at
<http://127.0.0.1:9245>. The browser has its own library, separate from the
desktop window's. Dev builds serve the API for it on `127.0.0.1:9246`.

The equivalent Wails commands:

```bash
wails3 dev      # Vite dev server + live Go rebuilds
wails3 build    # bin/neiro (bin/neiro.exe on Windows)
wails3 package  # platform installer/bundle
go test ./...   # API tests; no yt-dlp or network needed

cd frontend
pnpm lint && pnpm typecheck && pnpm test
```

Environment variables:

| Variable             | Default | Description                                            |
| -------------------- | ------- | ------------------------------------------------------ |
| `YTDLP_PATH`         | auto    | Path to the yt-dlp binary.                             |
| `YTDLP_COOKIES_FILE` | empty   | Netscape cookies file for videos that require a login. |

## Limits

200 tracks per playlist, 30-minute and 80 MB cap per download, 3 concurrent
downloads, 8 KiB request bodies, 45 s resolve and 180 s download timeouts.
Production builds open no port: only the app's own window can reach the API.

## Known gaps

- YouTube embed playback inside the webview is not verified yet; downloaded
  audio plays through the normal file player.
- No code signing or release workflow yet.
