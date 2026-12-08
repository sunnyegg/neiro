//go:build production

package main

import "github.com/wailsapp/wails/v3/pkg/application"

// dataFolder names the released app's library folder (library.db and media/).
// On Linux it is the same folder WebKit already uses for this build.
const dataFolder = "neiro"

// The released app keeps the Wails defaults: changing them would move its data
// folder and hide an installed user's library.
func setIdentity(*application.Options, *application.WebviewWindowOptions) {}
