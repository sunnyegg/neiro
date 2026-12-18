// Neiro desktop: the Neiro web UI (apps/day8) in a Wails window, with the
// yt-dlp import API served by Go instead of the Node server.
package main

import (
	"embed"
	"log"
	"net/http"

	"github.com/sunnyegg/neiro/internal/api"
	"github.com/sunnyegg/neiro/internal/library"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// frontend/dist is produced by `task build` from apps/day8 (see frontend/package.json).
//
//go:embed all:frontend/dist
var assets embed.FS

// appIcon is the window and About-box icon; installers take theirs from build/.
//
//go:embed build/appicon.png
var appIcon []byte

func main() {
	server := api.NewDefaultServer()
	server.Version = appVersion()

	dir, err := library.DefaultDir(dataFolder)
	if err != nil {
		log.Fatalf("find the library folder: %v", err)
	}
	store, err := library.Open(dir)
	if err != nil {
		log.Fatalf("open the library in %s: %v", dir, err)
	}
	defer store.Close()
	server.Mount("/api/library/", library.NewHandler(store))
	var app *application.App
	mountUpdater(server, func() *application.App { return app })

	startDevAPI(server)

	options := application.Options{
		Name:        "Neiro",
		Description: "Personal music library",
		Icon:        appIcon,
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
			// /api/* is answered by Go before the asset server (or the Vite
			// dev server during `wails3 dev`) sees the request.
			Middleware: func(next http.Handler) http.Handler {
				return guardAPI(server.Middleware(next))
			},
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
	}

	window := application.WebviewWindowOptions{
		Title:     "Neiro",
		Width:     1280,
		Height:    820,
		MinWidth:  380,
		MinHeight: 560,
		// Midnight Violet --ground, so the window does not flash white on start.
		BackgroundColour: application.NewRGB(23, 16, 43),
		URL:              "/",
	}

	setIdentity(&options, &window)
	setFrame(&window)
	app = application.New(options)
	startFrame(app)
	app.Window.NewWithOptions(window)

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
