#!/usr/bin/env python3
"""Screenshot a page with WebKitGTK 6, the engine of the Neiro desktop window.

    webkit-shot.py URL OUT.png [--size 1040x700] [--js 'step' --js 'next step']

The profile is ephemeral, so it starts with an empty library and never touches
the user's data. A window appears for a few seconds. Needs a display,
python3-gi and WebKitGTK 6.
"""

import argparse
import sys

import gi

gi.require_version("Gtk", "4.0")
gi.require_version("WebKit", "6.0")
from gi.repository import GLib, Gtk, WebKit  # noqa: E402

# Time for fonts and React updates to finish.
SETTLE_MS = 1200

# Entrance animations may not advance in a short-lived window, which would
# capture the page content while it is still transparent.
NO_MOTION = "*, *::before, *::after { animation: none !important; transition: none !important; }"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("url")
    parser.add_argument("out")
    parser.add_argument("--size", default="1040x700")
    parser.add_argument(
        "--js",
        action="append",
        default=[],
        help="JavaScript to run after the page loads; repeat for further steps",
    )
    args = parser.parse_args()
    width, height = (int(part) for part in args.size.lower().split("x"))

    loop = GLib.MainLoop()
    failed = []
    view = WebKit.WebView(network_session=WebKit.NetworkSession.new_ephemeral())
    view.get_user_content_manager().add_style_sheet(
        WebKit.UserStyleSheet.new(
            NO_MOTION,
            WebKit.UserContentInjectedFrames.ALL_FRAMES,
            WebKit.UserStyleLevel.USER,
            None,
            None,
        )
    )
    window = Gtk.Window()
    window.set_default_size(width, height)
    window.set_child(view)
    window.present()

    def fail(message):
        failed.append(message)
        loop.quit()

    def saved(webview, result):
        try:
            webview.get_snapshot_finish(result).save_to_png(args.out)
            loop.quit()
        except GLib.Error as error:
            fail(error.message)

    def shoot():
        view.get_snapshot(WebKit.SnapshotRegion.VISIBLE, WebKit.SnapshotOptions.NONE, None, saved)
        return False

    steps = list(args.js)

    def ran(webview, result):
        try:
            webview.evaluate_javascript_finish(result)
            GLib.timeout_add(SETTLE_MS, advance)
        except GLib.Error as error:
            fail(f"--js failed: {error.message}")

    def advance():
        if steps:
            # The value of a step is discarded; some (DOM nodes) cannot be returned.
            code = steps.pop(0) + "\n;undefined"
            view.evaluate_javascript(code, -1, None, None, None, ran)
        else:
            shoot()
        return False

    started = []

    def changed(_, event):
        # Only the first load starts the steps; a step may reload the page.
        if event == WebKit.LoadEvent.FINISHED and not failed and not started:
            started.append(True)
            GLib.timeout_add(SETTLE_MS, advance)

    view.connect("load-changed", changed)
    view.connect("load-failed", lambda _v, _e, uri, error: fail(f"{uri}: {error.message}"))
    view.load_uri(args.url)
    GLib.timeout_add_seconds(30, lambda: fail("timed out"))
    loop.run()

    if failed:
        print(failed[0], file=sys.stderr)
        return 1
    print(args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
