# Contributing

Bug reports and small fixes are welcome. Neiro is a personal project, so please
open an issue before starting anything large.

## Reporting a bug

Say what you did, what you expected and what happened, with your OS and the
version shown at the bottom of the sidebar. Leave cookies files and other
credentials out of logs and screenshots.

## Making a change

1. Set up as in the [README](README.md#install), then run `make dev`.
2. Work on a branch.
3. Run every check and test:

   ```bash
   .agents/skills/verify-task/scripts/check.sh
   ```

4. In the pull request, say what you did not verify. For a UI change, include a
   screenshot from the app window: WebKitGTK does not draw everything the way
   Chromium does.

[AGENTS.md](AGENTS.md) has the conventions for people and coding agents alike:
where code goes, how commits are written, and the rules for touching stored
data. [docs/pitfalls.md](docs/pitfalls.md) lists mistakes already made here.

To try a change without touching your own library, point `NEIRO_DATA_DIR` at a
temporary folder.
