# Pitfalls

Mistakes that already happened here, so they do not happen twice. Skim the titles
before a task and read the entries that touch it.

## Adding one

Add an entry when something cost real time or reached the user, and no test or
lint rule now catches it. If a rule could catch it, add the rule instead.

Put it at the end of its section, in this shape:

```
### The trap, in one line
**What happened:** the symptom someone saw, and why.
**Instead:** what to do, or how to check.
```

Remove an entry once it can no longer happen.

## UI and desktop

### WebKitGTK does not draw like Chromium
**What happened:** a sort `<select>` looked right in the browser and appeared in
the app window as a grey system button, taller than its neighbours.
**Instead:** use `components/ui` controls, and screenshot UI changes in WebKitGTK
with the script in `verify-task`.

### A sticky element with backdrop-filter glitches while scrolling
**What happened:** the glass sidebar was `position: sticky` and flickered whenever
the page scrolled in WebKitGTK. The player bar, which is `fixed`, did not.
**Instead:** put glass on `fixed` elements. A headless screenshot cannot show it
(no GPU), so judge scrolling in `make dev`.

### Re-registering Media Session handlers lags the whole machine
**What happened:** handlers were registered on every render. WebKitGTK re-sent
MPRIS metadata each time, about 64 signals a second, and GNOME Shell stuttered
whenever a song played.
**Instead:** register them once and read changing values through a ref. Count
signals with the `dbus-monitor` command in `verify-task`.

### WebKitGTK draws the page's own scrollbar, and ignores `::-webkit-scrollbar` on it
**What happened:** a styled scrollbar had no effect on the page. The native one stayed,
grey, beside the frameless window's rounded frame instead of inside it. It also spans
the full height, so it cannot start below the window buttons. A headless screenshot does
not paint the page's scrollbar either, so none of this showed until the user looked.
**Instead:** the page scrolls inside `body` (a scrollbar of an inner element is styled
normally) and the frameless window draws `ScrollRail` over it. Judge scrollbars in
`make dev`; a ScrollRail is plain DOM, so a screenshot does show it.

### WebKitGTK plays songs from a `blob:` URL as static, silence or an error
**What happened:** the player fetched a song and played it from `URL.createObjectURL`.
Some m4a files came out as static with the position jumping 2-5 s ahead, some as silence
with the position moving normally, and one failed with "Internal data stream error". VLC
played the same files fine, and so did GStreamer outside WebKit. A direct `/api/...` URL
is no way out: the Wails asset scheme cannot stream media (error 4). Bluetooth was blamed
first and had nothing to do with it.
**Instead:** play from a `data:` URL (`lib/audioSource.ts`). Judge playback by sound, not by
the position: record a headless WebKitGTK routed to a null sink (`PULSE_SINK`,
`PIPEWIRE_NODE`) and compare the recording with the file. Headless WebKitGTK has to allow
autoplay; the Wails window does not, so there only a muted `play()` runs.

### `play()` after loading a file is refused as autoplay
**What happened:** the first Play after opening the app said the browser blocked
it. The window lets an audio element play sound only after it was used during a
user gesture, and `play()` came after the file was fetched, too late when that
took more than about a second. `webkit-shot.py` allows autoplay, so it did not
show.
**Instead:** call `player.unlock()` from the click itself, before anything async.
To reproduce, use a `WebKit.WebView` with its default autoplay policy and delay
the fetch of the file.

### The window buttons sit on top of whatever is in the top right corner
**What happened:** the lyrics drawer's close button was hidden under the frameless window's
buttons. A browser has no such buttons, so it looked right there.
**Instead:** start a floating panel with `top-float`. In a screenshot, fake the frameless
window with `--js 'window._wails = { flags: { frameless: true } }'`.

## Data

### Saved does not mean shown
**What happened:** lyrics were written to IndexedDB but never read back, so every
launch started with none. It went unnoticed since the first commit.
**Instead:** after saving anything, reload and look for it.

## Outside services

### A fake in a test only repeats our own assumption
**What happened:** album imports saved no album name, because yt-dlp's flat
playlist entries do not carry one. Tests with made-up responses could not show it.
**Instead:** make one real call before relying on a response's shape.

### YouTube Music lyrics can break at any time
**What happened:** nothing yet; it is an unofficial API, and only its Android
client version returns timestamps.
**Instead:** keep the LRCLIB and subtitle fallbacks. If lyrics stop being synced,
raise the client version in `internal/api/ytmusic.go` first.

## Network and dev setup

### Vite on `localhost` listens on IPv6 only
**What happened:** Wails proxies to `127.0.0.1`, so every request in `make dev`
was refused.
**Instead:** keep `server.host: '127.0.0.1'` in `vite.config.ts`.

### `make dev` and a release build share their output
**What happened:** a build run while `make dev` was up wrote to the same
`bin/neiro` and `frontend/dist`, and a test run read files mid-rewrite.
**Instead:** the release scripts refuse to run beside it. To check a build while
the user is developing, build from a copy of the repo.

### Some tools listen on every interface by default
**What happened:** `gtk4-broadwayd`, used for headless screenshots, opened a port
to the whole network.
**Instead:** check with `ss -ltnp` what a new listener binds. Use loopback or a
Unix socket. Production builds of Neiro open no port at all.
