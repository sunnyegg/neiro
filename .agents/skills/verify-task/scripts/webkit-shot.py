#!/usr/bin/env python3
"""Screenshot a page with WebKitGTK 6, the engine of the Neiro desktop window.

    webkit-shot.py URL OUT.png [--size 1040x700] [--js 'step' --js 'next step']

Headless by default: it draws on a private gtk4-broadwayd display, so no window
appears and no desktop session is needed. --window draws on the real display
instead (hardware accelerated, as the app is); it steals focus from the user.

The profile is ephemeral, so it starts with an empty library and never touches
the user's data. Needs python3-gi and WebKitGTK 6.
"""

import argparse
import os
import shutil
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager

# Time for fonts and React updates to finish.
SETTLE_MS = 1200

# Entrance animations may not advance in a short-lived window, which would
# capture the page content while it is still transparent.
NO_MOTION = "*, *::before, *::after { animation: none !important; transition: none !important; }"


@contextmanager
def headless_display():
    """Run a private Broadway display and point GTK at it."""
    daemon = shutil.which("gtk4-broadwayd")
    if not daemon:
        raise SystemExit("gtk4-broadwayd not found; install it or pass --window")
    number = 100 + os.getpid() % 900
    runtime = os.environ.get("XDG_RUNTIME_DIR", tempfile.gettempdir())
    socket = os.path.join(runtime, f"broadway{number + 1}.socket")
    with tempfile.TemporaryDirectory() as tmp:
        # --unixsocket for the web side too: by default the daemon listens on
        # every network interface.
        process = subprocess.Popen(
            [daemon, "--unixsocket", os.path.join(tmp, "http.sock"), f":{number}"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            for _ in range(100):
                if os.path.exists(socket):
                    break
                if process.poll() is not None:
                    raise SystemExit("gtk4-broadwayd exited at start")
                time.sleep(0.05)
            else:
                raise SystemExit("gtk4-broadwayd did not start")
            os.environ.pop("WAYLAND_DISPLAY", None)
            os.environ.pop("DISPLAY", None)
            os.environ["GDK_BACKEND"] = "broadway"
            os.environ["BROADWAY_DISPLAY"] = f":{number}"
            # Broadway has neither OpenGL nor accessibility; skip both quietly.
            os.environ["GSK_RENDERER"] = "cairo"
            os.environ["GDK_DISABLE"] = "gl,vulkan"
            os.environ["GTK_A11Y"] = "none"
            yield
        finally:
            process.terminate()
            process.wait(timeout=5)
            if os.path.exists(socket):
                os.remove(socket)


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
    parser.add_argument("--window", action="store_true", help="draw on the real display")
    args = parser.parse_args()
    if args.window:
        return shoot_page(args)
    with headless_display():
        return shoot_page(args)


def shoot_page(args) -> int:
    # Imported here: GTK reads the display settings when it is first loaded.
    import gi

    gi.require_version("Gtk", "4.0")
    gi.require_version("WebKit", "6.0")
    from gi.repository import GLib, Gtk, WebKit

    width, height = (int(part) for part in args.size.lower().split("x"))

    loop = GLib.MainLoop()
    failed = []
    view = WebKit.WebView(
        network_session=WebKit.NetworkSession.new_ephemeral(),
        # Steps click from script, which would otherwise count as autoplay.
        website_policies=WebKit.WebsitePolicies(autoplay=WebKit.AutoplayPolicy.ALLOW),
    )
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
    # No title bar, so --size is the size of the page and of the image.
    window.set_decorated(False)
    window.set_default_size(width, height)
    # The headless screen is only 1024x768; without this GTK clamps to it.
    view.set_size_request(width, height)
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
