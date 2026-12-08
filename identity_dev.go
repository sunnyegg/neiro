//go:build !production

package main

import (
	"os"
	"path/filepath"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// dataFolder names the development library folder (library.db and media/).
const dataFolder = "neiro-dev"

// Development builds are a separate app from the installed one, so both can run
// at once: their own title, dock entry and data folder (neiro-dev).
func setIdentity(app *application.Options, window *application.WebviewWindowOptions) {
	app.Name = "Neiro Dev"
	window.Title = "Neiro Dev"
	// Linux: WebKit names the data folder after the program name.
	app.Linux.ProgramName = "neiro-dev"
	app.Linux.ApplicationID = "dev.adila.neiro.Dev"
	// Windows names it after the .exe, which is the same for both builds.
	if config, err := os.UserConfigDir(); err == nil {
		app.Windows.WebviewUserDataPath = filepath.Join(config, "neiro-dev")
	}
}
