//go:build production || server

package main

import "net/http"

// startDevAPI does nothing: production builds open no port, and server mode
// already serves the API itself.
func startDevAPI(http.Handler) {}
