//go:build server

package main

import "net/http"

// guardAPI rejects cross-origin writes in server mode. That build answers
// plain HTTP, so without this any website open in the same browser could
// write to or delete from the library with a form or fetch. Safe methods
// (GET, HEAD, OPTIONS) pass, so the UI and media still load.
func guardAPI(h http.Handler) http.Handler {
	return http.NewCrossOriginProtection().Handler(h)
}
