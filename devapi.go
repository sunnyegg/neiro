//go:build !production && !server

package main

import (
	"log"
	"net"
	"net/http"
	"time"
)

// devAPIAddr is where Vite forwards /api for a browser opened during
// `make dev` (see frontend/vite.config.ts).
const devAPIAddr = "127.0.0.1:9246"

// startDevAPI serves the API over loopback HTTP, in dev builds only. A failure
// is logged and leaves the desktop window working.
func startDevAPI(api http.Handler) {
	server := &http.Server{
		Addr:              devAPIAddr,
		Handler:           loopbackOnly(http.NewCrossOriginProtection().Handler(api)),
		ReadHeaderTimeout: 10 * time.Second,
	}
	go func() {
		if err := server.ListenAndServe(); err != nil {
			log.Printf("dev API for the browser is off: %v", err)
		}
	}()
}

// loopbackOnly rejects other Host names, so a website cannot reach the API by
// pointing its own domain at 127.0.0.1 (DNS rebinding).
func loopbackOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.Host)
		if err != nil || (host != "127.0.0.1" && host != "localhost") {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}
