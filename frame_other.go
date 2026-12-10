//go:build !linux

package main

import "github.com/wailsapp/wails/v3/pkg/application"

// setFrame and startFrame leave the system window bar alone outside Linux.
func setFrame(*application.WebviewWindowOptions) {}

func startFrame(*application.App) {}
