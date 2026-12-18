//go:build production && !server

package main

import (
	_ "embed"
	"log"
	"net/http"
	"os"

	"github.com/sunnyegg/neiro/internal/api"
	"github.com/sunnyegg/neiro/internal/update"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// releaseKey is the public half of the key the release workflow signs with.
//
//go:embed release.pub
var releaseKey []byte

// mountUpdater serves /api/update in released desktop builds only: a dev build
// has no release to compare itself with. app is read when a request asks, as
// it is created after the API.
func mountUpdater(server *api.Server, app func() *application.App) {
	key, err := update.ParsePublicKey(releaseKey)
	if err != nil {
		log.Printf("updates are off: %v", err)
		return
	}
	updater := &update.Updater{
		Current: appVersion(),
		Key:     key,
		URL:     update.LatestURL,
		Client:  &http.Client{},
		Restart: func() error {
			if err := update.RestartApp(); err != nil {
				return err
			}
			app().Quit()
			return nil
		},
		OpenPage: func() error { return app().Browser.OpenURL(update.PageURL) },
	}
	if executable, err := os.Executable(); err == nil && update.CanSelfInstall(executable) {
		updater.Install = update.InstallDeb
	}
	server.Mount("/api/update", updater)
	server.Mount("/api/update/", updater)
}
