---
name: verify-task
description: Verify work that has just been done in the Neiro repo (Go, Wails v3, React) before calling it finished. Use after implementing a feature, fixing a bug, refactoring or changing UI or styles, before reporting "done", committing or merging (UI changes are reported with screenshots), and whenever the user asks to verify, check, test or review a task ("cek lagi", "verifikasi", "sudah benar belum?", "coba tes"), including work done by another agent or an earlier session.
---

# Verify a finished task

Passing tests only shows that what was already covered still works. The job here
is to find out whether **what the user asked for** actually happens, and to say
plainly what was not checked. Try to break the work, not to confirm it.

## 1. Pin down what was promised

- Write the request as a short list of observable behaviours ("importing an album
  opens that album"). Use the user's own words, not the implementation. Add
  anything the previous summary claimed.
- Read the whole change: `git status --short`, `git diff HEAD`, and the untracked
  files. On a branch, also `git diff main...HEAD`.
- Look for what should not be there: temp files, debug output, unrelated edits,
  code or CSS that nothing uses any more, a README line that is now wrong.

## 2. Run the checks

```bash
.agents/skills/verify-task/scripts/check.sh
```

Fix failures that the change caused. If one was there before the change, say so
instead of silently fixing or ignoring it.

For a bug fix or new logic, there should be a test that fails without the change.
If there is none, add one when the logic can be tested without a browser.

## 3. Exercise the behaviour

Pick every row that matches the change. Each promised behaviour from step 1 needs
evidence from here or from a test that really covers it.

| Change touches | Evidence needed |
| --- | --- |
| `internal/api` | Call the endpoint for real (below). Include a bad input. |
| yt-dlp, YouTube, LRCLIB or any outside service | One live call. Fakes in tests only repeat our own assumption about the response. |
| `frontend/` UI or styles | See it in a browser, then in WebKitGTK (below). |
| Playback, media keys, desktop integration, performance | The desktop window; a browser does not cover it (below). |
| Stored data (`lib/db.ts`, `internal/library`, types, backfills) | Check with data saved by the old code, not only fresh data, in a `NEIRO_DATA_DIR` of your own. |
| Build tags, `main.go`, Taskfiles | `make build`, and `make dev` if the dev setup changed. |

### Running the app

First see whether the user already has it running:
`pgrep -af 'wails3 dev|bin/neiro'`. If so, use it (Vite and Go reload on their
own) and leave it running.

`make dev` serves the UI at `http://127.0.0.1:9245` with the API behind it, and
opens a desktop window. Stop whatever you start, and confirm ports 9245 and 9246
are free afterwards; killing `make` alone leaves its children running.

To call the API without a window:

```bash
tmp=$(mktemp -d)
go build -tags server -o "$tmp/neiro-server" .
WAILS_SERVER_PORT=18080 "$tmp/neiro-server" >"$tmp/server.log" 2>&1 &
server=$!
curl -s --retry 20 --retry-connrefused --retry-delay 1 http://localhost:18080/api/health
kill "$server"
```

Server mode embeds `frontend/dist`, which may be old. Use it for the API, not to
judge the UI.

### Looking at the UI

Running this skill is a request to look at the UI, so use the session's browser
tool. Use a private or incognito profile so test songs stay out of the library
the user browses with. To get data, import a small public album.

Walk through the flow the way the user would, then check:

- the empty, loading and error states the change can reach
- a long title, and a narrow window (about 400px)
- both themes if colours changed
- the other screens that share the classes you touched

UI is built from `frontend/src/components/ui` (rules in its README, gallery at
`/#/ui`). A change to a component or to `index.css` reaches every screen that
uses it, so check those screens, not only the one the task named.

- A screenshot that looks faded or blank may have caught the entrance animation.

With no browser tool, render the component with `react-dom/server` plus
the built CSS into a temp file, and report that interaction was not tested.

### Check the desktop engine too

The browser tool is Chromium; the app runs in WebKitGTK, which draws some things
differently. A sort dropdown once looked right in the browser and showed up in
the window as a grey system button, taller than the buttons beside it. Take a
WebKitGTK screenshot of any change to styles, and always for form controls
(`select`, `input`, `range`, checkboxes), fonts, scrollbars and layout that
relies on newer CSS.

```bash
.agents/skills/verify-task/scripts/webkit-shot.py \
  http://127.0.0.1:9245/ /tmp/library.png --size 1040x700 --js "<set up the state>"
```

It runs headless: no window appears and no desktop session is needed, and its
pixels matched a windowed run when this was set up. Do not pass `--window`
unless the user agrees first; every shot opens a window that steals keyboard
focus from whatever they are doing.

The library lives behind the Go API, so a shot of `127.0.0.1:9245` reads and
writes whatever library the running dev build uses: the user's own
`neiro-dev` one if they started `make dev`. For anything that needs data, run a
private server instead and shoot that:

```bash
tmp=$(mktemp -d)
pnpm --dir frontend build
go build -tags server -o "$tmp/neiro-server" .
NEIRO_DATA_DIR="$tmp/data" WAILS_SERVER_PORT=18080 "$tmp/neiro-server" &
```

Seed it through the API (`PUT /api/library/songs/<id>`, `PUT
/api/library/blobs/<key>`) or by importing in the UI, then reach the state you
need with `--js`, repeated for each step. Or render the component with
`react-dom/server` plus the built CSS into a temp HTML file and pass its
`file://` path. Open the PNG and compare neighbouring controls: same
height, border, background and label style.

It cannot show an opened native dropdown, hover states or how scrolling feels;
list those as not verified. If it cannot run (no WebKitGTK), say that the
desktop engine was not checked.

### Screenshots for the user

Every UI change comes with screenshots in the reply, so the user can judge the
result without opening the app. A description is not a substitute, and neither
is a file the user never sees.

- Capture each screen or dialog the change touched, in the state that shows the
  change. Add the narrow window or the other theme only if the change affects it.
  Two to four images is usually enough.
- Take them after your last fix. An image of the old state misleads.
- Open each one and look at it before sending: not blank, not caught mid
  animation, showing what the caption says.
- Save them outside the repo (a temp or scratch folder).
- Send them the way this session can show images: save the screenshot to a file
  and embed it with Markdown, `![Album view](/absolute/path.png)`, or use the
  file-sending tool if there is one. If neither works, give the full paths and
  say the images could not be displayed.
- Use test data from the private profile, never the user's own library.
- Label a static render as a render, not as the running app, and say which
  engine (browser or WebKitGTK) each image came from when both are used.

### Desktop-only behaviour

The window is WebKitGTK, which differs from the browser. For media session work,
count what reaches the desktop while a song plays; a handful of signals is
normal, dozens per second made the whole laptop lag:

```bash
timeout 8 dbus-monitor --session "type='signal',path='/org/mpris/MediaPlayer2'" |
  grep -c member=PropertiesChanged
```

If something can only be judged by a person (it sounds right, it feels smooth),
ask the user to try it and say exactly what to look for.

### Protect the user's data

The user's libraries are in `~/.local/share/neiro/` (released app) and
`~/.local/share/neiro-dev/` (`make dev`). Do not edit or delete them, and do not
run destructive flows against them.

## 4. Report

Fix what you find that belongs to the task, then rerun the affected checks. List
problems outside the task and let the user decide. A mistake that no check would
catch next time goes in `docs/pitfalls.md`.

Reply in the user's language, short, in this shape. The text goes in the reply
itself, not in a code block, so the images display:

```
Verdict: ready | ready with notes | not ready

Verified
- <behaviour>: <how you know>

Not verified
- <behaviour>: <why, and how the user can check it>

Found
- <problem>: fixed | left for you to decide

Screenshots (UI changes only)
<one line saying what to look at>
![<screen and state>](<absolute path>)
```

"Verified" means you saw it happen. Reading the code, or a typecheck, is not
enough to put a behaviour there. Do not commit or push unless asked.
