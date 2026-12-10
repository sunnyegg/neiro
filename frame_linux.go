//go:build linux

package main

import (
	"os"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// setFrame removes the window bar GNOME would draw: the web UI draws its own, in
// the glass style (frontend/src/components/WindowChrome.tsx), and finds out it
// has to by asking the window whether it is frameless.
//
// A frameless window has square corners, so the window is made transparent and the page
// clips itself to rounded corners (index.css, `data-frameless`).
//
// NEIRO_NATIVE_TITLEBAR=1 keeps the system bar, to compare or if it misbehaves.
func setFrame(window *application.WebviewWindowOptions) {
	if os.Getenv("NEIRO_NATIVE_TITLEBAR") != "" {
		return
	}
	window.Frameless = true
	window.BackgroundType = application.BackgroundTypeTransparent
	window.BackgroundColour = application.NewRGBA(0, 0, 0, 0)
	frameless = true
}

var frameless bool

// startFrame finishes what setFrame began, once GTK is up and has a display.
func startFrame(app *application.App) {
	if !frameless {
		return
	}
	app.Event.OnApplicationEvent(events.Linux.ApplicationStartup, func(*application.ApplicationEvent) {
		clearWindowBackground()
	})
}
