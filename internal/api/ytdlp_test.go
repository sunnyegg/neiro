package api

import (
	"context"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
	"time"
)

func touch(t *testing.T, parts ...string) string {
	t.Helper()
	path := filepath.Join(parts...)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, nil, 0o755); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestBundledPrefersNeirosOwnFolder(t *testing.T) {
	root := t.TempDir()
	exeDir := filepath.Join(root, "bin")
	if got := bundled(exeDir, "yt-dlp"); got != "" {
		t.Errorf("nothing shipped: got %q", got)
	}
	// Beside /usr/bin/neiro is the distro's yt-dlp, not ours.
	beside := touch(t, exeDir, "yt-dlp")
	if got := bundled(exeDir, "yt-dlp"); got != beside {
		t.Errorf("portable layout: got %q, want %q", got, beside)
	}
	own := touch(t, root, "lib", "neiro", "yt-dlp")
	if got := bundled(exeDir, "yt-dlp"); got != own {
		t.Errorf("package layout: got %q, want %q", got, own)
	}
}

func TestRuntimeArgs(t *testing.T) {
	dir := t.TempDir()
	binary := touch(t, dir, executableName("yt-dlp"))
	if got := runtimeArgs(binary); got != nil {
		t.Errorf("no deno shipped: got %v", got)
	}
	deno := touch(t, dir, executableName("deno"))
	want := []string{"--js-runtimes", "deno:" + deno}
	if got := runtimeArgs(binary); !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
	t.Chdir(dir)
	if got := runtimeArgs("yt-dlp"); got != nil {
		t.Errorf("a yt-dlp from PATH must not pick up ./deno: got %v", got)
	}
}

func TestExecRunnerPassesTheShippedRuntime(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("uses a shell script as yt-dlp")
	}
	dir := t.TempDir()
	binary := filepath.Join(dir, "yt-dlp")
	if err := os.WriteFile(binary, []byte("#!/bin/sh\necho \"$@\"\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	deno := touch(t, dir, "deno")
	result, err := ExecRunner(binary)(context.Background(), []string{"--version"}, 5*time.Second, 1024)
	if err != nil {
		t.Fatal(err)
	}
	if got, want := strings.TrimSpace(string(result.Stdout)), "--js-runtimes deno:"+deno+" --version"; got != want {
		t.Errorf("got %q, want %q", got, want)
	}
}
