//go:build !windows

package api

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// The shipped yt-dlp runs the real program as a child process.
func TestExecRunnerStopsChildrenOnTimeout(t *testing.T) {
	dir := t.TempDir()
	survived := filepath.Join(dir, "survived")
	binary := filepath.Join(dir, "yt-dlp")
	script := "#!/bin/sh\nsh -c 'sleep 1; touch " + survived + "' &\nwait\n"
	if err := os.WriteFile(binary, []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	result, err := ExecRunner(binary)(context.Background(), nil, 200*time.Millisecond, 1024)
	if err != nil || !result.TimedOut {
		t.Fatalf("got %+v, %v", result, err)
	}
	time.Sleep(1500 * time.Millisecond)
	if _, err := os.Stat(survived); err == nil {
		t.Error("the child carried on after the timeout")
	}
}
