//go:build !production || server

package main

import (
	"github.com/sunnyegg/neiro/internal/api"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// Only released desktop builds look for updates (updater.go).
func mountUpdater(*api.Server, func() *application.App) {}
