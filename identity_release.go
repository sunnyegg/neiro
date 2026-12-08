//go:build production

package main

import "github.com/wailsapp/wails/v3/pkg/application"

// The released app keeps the Wails defaults: changing them would move its data
// folder and hide an installed user's library.
func setIdentity(*application.Options, *application.WebviewWindowOptions) {}
