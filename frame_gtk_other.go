//go:build linux && (!cgo || gtk3 || android || server || purego)

package main

// Builds that do not use GTK4 through cgo keep the window background as it is: GTK3
// makes the window transparent itself, and the others do not use this window.
func clearWindowBackground() {}
