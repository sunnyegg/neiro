package main

import (
	"os"
	"regexp"
	"testing"
)

func read(t *testing.T, file string) string {
	t.Helper()
	data, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

// The install folder is chosen by the user, so removing it with its content
// could take their own files along.
func TestWindowsUninstallerKeepsOtherFiles(t *testing.T) {
	if regexp.MustCompile(`(?mi)^\s*RMDir\s+/r\s+"?\$INSTDIR`).MatchString(read(t, "build/windows/nsis/project.nsi")) {
		t.Error("project.nsi removes $INSTDIR recursively")
	}
}
