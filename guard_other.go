//go:build !server

package main

import "net/http"

// guardAPI leaves the window's handler as is: only the app's own webview can
// reach it. The dev API guards itself in devapi.go.
func guardAPI(h http.Handler) http.Handler { return h }
