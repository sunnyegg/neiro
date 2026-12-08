package main

import (
	_ "embed"
	"strings"
)

//go:embed VERSION
var versionFile string

// appVersion is the release this binary was built from.
func appVersion() string { return strings.TrimSpace(versionFile) }
