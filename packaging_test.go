package main

import (
	"image/png"
	"os"
	"regexp"
	"strconv"
	"strings"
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

// An icon theme picks icons by the folder's size, so the image must match it.
func TestLinuxIconMatchesItsFolder(t *testing.T) {
	match := regexp.MustCompile(`src: '(.+)'\s+dst: '/usr/share/icons/hicolor/(\d+)x\d+/`).
		FindStringSubmatch(read(t, "build/linux/nfpm/nfpm.yaml"))
	if match == nil {
		t.Fatal("nfpm.yaml installs no icon")
	}
	file, err := os.Open(match[1])
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	config, err := png.DecodeConfig(file)
	if err != nil {
		t.Fatal(err)
	}
	if size, _ := strconv.Atoi(match[2]); config.Width != size || config.Height != size {
		t.Errorf("%s is %dx%d, installed as %dx%d", match[1], config.Width, config.Height, size, size)
	}
}

// The .desktop file is generated on every build, with "wails" as the keyword
// unless the Taskfile passes its own.
func TestLinuxMenuKeywordsAreOurs(t *testing.T) {
	if regexp.MustCompile(`(?m)^Keywords=.*wails`).MatchString(read(t, "build/linux/neiro.desktop")) {
		t.Error("neiro.desktop still has the template's keywords")
	}
	if !strings.Contains(read(t, "build/linux/Taskfile.yml"), "-keywords") {
		t.Error("generate:dotdesktop does not pass -keywords")
	}
}

// The install folder is not removed recursively, so each installed file needs
// its own Delete.
func TestWindowsUninstallerDeletesWhatItInstalls(t *testing.T) {
	script := read(t, "build/windows/nsis/project.nsi")
	files := regexp.MustCompile(`(?m)^\s*File ".*\\([^\\"]+)"`).FindAllStringSubmatch(script, -1)
	if len(files) == 0 {
		t.Fatal("project.nsi installs no tools")
	}
	for _, file := range files {
		if !strings.Contains(script, `Delete "$INSTDIR\`+file[1]+`"`) {
			t.Errorf("the uninstaller leaves %s behind", file[1])
		}
	}
}

// GNOME pairs a window with its menu entry by the window's app id, which Wails
// derives from the app name. Without the match, Alt+Tab shows the raw id and no
// icon.
func TestLinuxMenuEntryMatchesTheWindow(t *testing.T) {
	name := regexp.MustCompile(`Name:\s+"(\w+)"`).FindStringSubmatch(read(t, "main.go"))
	if name == nil {
		t.Fatal("main.go names no app")
	}
	line := "StartupWMClass=org.wails." + strings.ToLower(name[1])
	// The Taskfile too, because it rewrites the .desktop file on every build.
	for _, file := range []string{"build/linux/neiro.desktop", "build/linux/Taskfile.yml"} {
		if !strings.Contains(read(t, file), line) {
			t.Errorf("%s lacks %s", file, line)
		}
	}
}
