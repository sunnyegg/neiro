#!/usr/bin/env python3
"""Screenshot a page with WebKitGTK 6, the engine of the Neiro desktop window.

    webkit-shot.py URL OUT.png [--size 1040x700] [--js 'code to run first']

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
    parser.add_argument("--js", help="JavaScript to run after the page loads")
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

    def ran(webview, result):
        try:
            webview.evaluate_javascript_finish(result)
            GLib.timeout_add(SETTLE_MS, shoot)
        except GLib.Error as error:
            fail(f"--js failed: {error.message}")

    def run_js():
        view.evaluate_javascript(args.js, -1, None, None, None, ran)
        return False

    def changed(_, event):
        if event == WebKit.LoadEvent.FINISHED and not failed:
            GLib.timeout_add(SETTLE_MS, run_js if args.js else shoot)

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
