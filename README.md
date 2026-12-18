<p align="center">
  <img src="frontend/public/assets/neiro-mascot.png" alt="" width="140">
</p>

<h1 align="center">Neiro</h1>

<p align="center">
  A personal music library for the desktop: collect songs from YouTube or your own
  audio files, build playlists, play them, and read the lyrics in one place.
</p>

![The library with a song ready to play](docs/screenshots/library.png)

![The same library shown as albums](docs/screenshots/albums.png)

## Features

- Add songs from a YouTube song or playlist link, or from audio files you have
  (mp3, m4a, ogg, opus, wav, flac).
- Songs are saved on your computer and play offline.
- Browse by song, album or artist, and build playlists.
- Lyrics that follow the song when timed ones exist. You can also edit them or
  load a `.txt` or `.lrc` file.
- Tells you when a newer release is out, and the `.deb` install updates itself.
- No account and no telemetry. Neiro goes online only to talk to YouTube, to
  [LRCLIB](https://lrclib.net) for lyrics, and to GitHub to look for a newer
  release.
- Light and dark themes.

## Platforms

| Platform | State |
| --- | --- |
| Linux (Ubuntu 24.04, Debian 13 or newer) | Where Neiro is developed and used. |
| Windows | Cross-compiled from Linux; not tested yet. |
| macOS | No release build; not tested. |

## Install

Download a build from
[Releases](https://github.com/sunnyegg/neiro/releases):

- **Ubuntu or Debian:** `sudo apt install ./neiro-<version>-linux-amd64.deb`
- **Other Linux:** unpack `neiro-<version>-linux-amd64.tar.gz` and run `neiro`.
  It needs GTK 4, WebKitGTK 6 and the GStreamer plugins from your distribution.
- **Windows (not tested):** run the installer, or unpack the `.zip`.

Releases carry what YouTube imports need. To check a download, put `SHA256SUMS`,
`SHA256SUMS.sig` and [`release.pub`](release.pub) beside it, then run:

```bash
openssl pkeyutl -verify -pubin -inkey release.pub -rawin \
  -in SHA256SUMS -sigfile SHA256SUMS.sig
sha256sum --check --ignore-missing SHA256SUMS
```

### Build from source

You need:

- Go 1.26+ (`GOTOOLCHAIN=auto` downloads it).
- Node 22 and pnpm.
- [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) (2025 or newer) and
  [a JavaScript runtime](https://github.com/yt-dlp/yt-dlp/wiki/EJS) for it, to
  import from YouTube.
- On Linux, GTK 4, WebKitGTK 6 and the GStreamer plugins for m4a/opus playback.
  `make install` gets them with `apt-get`; on other distributions install them
  with your own package manager and run `make deps`.

```bash
git clone https://github.com/sunnyegg/neiro.git
cd neiro
make install   # system packages (asks for sudo), Wails CLI, project dependencies
make build     # bin/neiro
./bin/neiro
```

`make install` puts the Wails CLI (`wails3`) in `$(go env GOPATH)/bin`, which has
to be on your `PATH`. `make doctor` reports anything still missing.

## Updates

At start a released Neiro asks GitHub for the newest release. When there is one,
a button appears above the version in the sidebar.

Installed from the `.deb`, it downloads the package, checks its signature, asks
for your password and offers to restart. `/usr/lib/neiro/install-update` does
the part that runs as root: it installs only a newer Neiro package listed in
checksums signed with the release key. Other copies (`.tar.gz`, Windows) open
the download page.

## Your data

Songs, playlists, lyrics and settings are in `library.db`, and audio and covers
are plain files in `media/`, both in:

- `~/.local/share/neiro` on Linux;
- the user config folder on macOS and Windows;
- or wherever `NEIRO_DATA_DIR` points.

Development builds use `neiro-dev` instead, so they can run beside an installed
Neiro.

## Development

```bash
make dev         # Vite dev server + live Go rebuilds
make build       # bin/neiro
make test        # Go tests (make test-fe for the frontend)
make lint        # golangci-lint (make lint-fe for the frontend)
make typecheck   # TypeScript
```

While `make dev` runs, the UI also works in a browser on this machine at
<http://127.0.0.1:9245>. The browser has its own library, separate from the
desktop window's. Dev builds serve the API for it on `127.0.0.1:9246`.

| Variable             | Default | Description                                            |
| -------------------- | ------- | ------------------------------------------------------ |
| `YTDLP_PATH`         | auto    | Path to the yt-dlp binary.                             |
| `YTDLP_COOKIES_FILE` | empty   | Netscape cookies file for videos that require a login. |
| `NEIRO_DATA_DIR`     | above   | Folder for the library.                                |

Neiro looks for yt-dlp in this order: `YTDLP_PATH`, the copy shipped with a
release, then `PATH`.

See [CONTRIBUTING.md](CONTRIBUTING.md) before sending a change.

## How it fits together

Built with Go and [Wails v3](https://v3.wails.io). The yt-dlp import API is Go
code inside the app binary, so there is no separate server to start.

- **UI** (`frontend/`): React 19, Vite 8, TypeScript, Tailwind v4. It is built
  into `frontend/dist` and embedded into the binary. Components and design rules
  are in [`frontend/src/components/ui/`](frontend/src/components/ui/README.md).
- **API** (`internal/api`): `/api/health`, `/api/youtube/resolve`,
  `/api/audio/import`, `/api/youtube/audio/:id`, `/api/youtube/artwork/:id`,
  `/api/youtube/lyrics/:id`. It plugs into the Wails asset server as middleware,
  so the UI's `fetch('/api/...')` calls reach Go in both development and
  production builds. Production builds open no port: only the app's own window
  can reach the API.
- **Lyrics**: LRCLIB first. If it has nothing and the song has a YouTube source,
  YouTube Music's lyrics are used (an unofficial API that can break), then the
  video's uploaded subtitles (never automatic captions), in the sung language
  where it can be told (`internal/api/language.go`).
- **Data** (`internal/library`): SQLite, each record stored as the frontend's JSON
  document. The UI reaches it through `/api/library/...`. On first start, a
  library that an older build kept in the webview's IndexedDB (`rak-lagu`) is
  copied over once and the old copy is left as it was.

## Releasing

The version lives in `VERSION`. Change it with `make version V=0.2.0`, which
updates every copy (a test fails if one is missed), commit and merge, then:

```bash
git tag v0.2.0
git push origin v0.2.0
```

The [Release workflow](.github/workflows/release.yml) tests, builds both
platforms, signs `SHA256SUMS` and publishes the GitHub release. A pull request
that changes `scripts/`, `build/`, the `Makefile` or the workflow builds the
same way without publishing. To build on your own machine:

```bash
make release          # both platforms, with SHA256SUMS
make release-linux    # bin/release/*.deb and *.tar.gz
make release-windows  # bin/release/*.zip, cross-compiled from Linux
```

- The `.deb` is for Ubuntu 24.04 or Debian 13 and newer (GTK 4, WebKitGTK 6).
- The signing key is an ed25519 private key in the repository secret
  `RELEASE_SIGNING_KEY`; `release.pub` is its public half. Keep a copy of the
  private key: a new one would not verify against the old `release.pub`.
- With NSIS installed (`sudo apt-get install nsis`) the Windows build also makes
  an installer; without it, only the `.zip`.
- Windows needs the WebView2 runtime (part of Windows 11).
- Every release carries `yt-dlp` and Deno (the JavaScript runtime YouTube needs),
  in `/usr/lib/neiro` for the `.deb` and beside the executable otherwise. Their
  versions and checksums are in `scripts/fetch-tools.sh`; YouTube changes often,
  so update them before a release.

## Limits

200 tracks per playlist, 30-minute and 80 MB cap per download, 3 concurrent
downloads, 8 KiB request bodies, 45 s resolve and 180 s download timeouts.

## Known gaps

- YouTube embed playback inside the webview is not verified yet; downloaded
  audio plays through the normal file player.
- The Windows builds are not code signed, so Windows may warn about them.

## Responsible use

Neiro is for your own collection. Only download what you have the right to keep:
downloading from YouTube can be against its Terms of Service and the law where
you live. Neiro is not affiliated with YouTube, Google or LRCLIB.

## License

[MIT](LICENSE). The bundled [Archivo](frontend/src/assets/fonts/Archivo-OFL.txt)
font is under the SIL Open Font License. Releases also carry
[yt-dlp](https://github.com/yt-dlp/yt-dlp) (its executable is GPLv3+) and
[Deno](https://github.com/denoland/deno) (MIT), unchanged and run as separate
programs; their licence texts ship with each release.
