# Neiro

A personal music library for the desktop: Go and Wails v3, with a React + Vite
UI in WebKitGTK. Setup and architecture are in [README.md](README.md). This file
is how to work in the repo.

## Working with the user

- Reply in the user's language (usually Indonesian), short and plain. Code,
  comments, UI text, commit messages and docs are in English.
- For a redesign or a change of direction, discuss first: say what is wrong now,
  recommend one option, and wait. Small fixes and agreed plans just get done.
- Do large work in stages the user can look at, one commit per stage.
- Say what you did not verify. Do not call something done because it compiles.
- Never open windows or take keyboard focus on their desktop without asking.

## Git

- Work on a branch, not on `main`. Commit, push, merge and delete branches only
  when asked.
- Merge into `main` with `--ff-only`.
- Subject: an imperative sentence about the effect ("Show saved lyrics again
  after a restart"). Body: why, and what the user will notice.
- Unrelated changes go in separate commits; a bug found along the way gets its
  own.

## Where things go

| Path | What |
| --- | --- |
| `internal/api/` | HTTP API: yt-dlp, lyrics, validation |
| `devapi.go` / `devapi_off.go` | Loopback API for the browser, dev builds only |
| `frontend/src/components/ui/` | Design system primitives |
| `frontend/src/components/`, `screens/` | App UI built from them |
| `frontend/src/lib/` | Logic without UI; tested in `frontend/tests/` |
| `.agents/skills/` | Agent skills; `.claude/skills/` only links to them |

## Code

- Prefer what the repo and the platform already have over a new dependency. Ask
  before adding one.
- Logic that can be tested without a browser lives in `lib/` or `internal/` and
  gets a test. A bug fix gets a test that fails without it where possible.
- Comments explain why. Some older ones are Indonesian; write new ones in
  English.
- Delete what a change leaves unused: files, exports, styles, README lines.

## UI

Read [frontend/src/components/ui/README.md](frontend/src/components/ui/README.md)
before writing any. In short: build from `components/ui`, use tokens only, add a
missing control there and to the gallery (`/#/ui`). `pnpm lint` enforces it.

The same thing looks the same everywhere: a song is always a `SongRow`, a list
beside its detail is `MasterDetail`, a page starts with `PageHeader`.

## Verify

After finishing a task, follow the `verify-task` skill
(`.agents/skills/verify-task/SKILL.md`). All static checks and tests:

```bash
.agents/skills/verify-task/scripts/check.sh
```

A UI change also needs screenshots from WebKitGTK (headless, script in the
skill), sent to the user. A browser alone has missed real bugs.

`make dev` serves the UI at `http://127.0.0.1:9245` as well as in the window.
Check whether the user already has it running, and stop only what you started.

## Protect the user's data

Released builds keep their library in `~/.local/share/neiro/`, development builds
in `~/.local/share/neiro-dev/` (`library.db` and `media/`; a browser on
`make dev` uses the dev one through the dev API). Older builds kept it in each
webview's IndexedDB, which is still read once on start. Never edit or delete
any of them. Test with `NEIRO_DATA_DIR` set to a temp folder. A change to
stored data must still read what older code saved.

## Pitfalls

[docs/pitfalls.md](docs/pitfalls.md) lists mistakes already made here. Check it
before a task, and add to it when something new bites.
