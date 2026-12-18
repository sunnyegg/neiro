package update

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strconv"
	"strings"
)

// Paths the .deb installs (see build/linux/nfpm/nfpm.yaml).
const (
	installedApp = "/usr/bin/neiro"
	helper       = "/usr/lib/neiro/install-update"
)

// CanSelfInstall reports whether this process is the app the .deb installed,
// with what it takes to replace it.
func CanSelfInstall(executable string) bool {
	if executable != installedApp {
		return false
	}
	if _, err := os.Stat(helper); err != nil {
		return false
	}
	_, err := exec.LookPath("pkexec")
	return err == nil
}

// InstallDeb hands the downloaded release to the root helper, which asks for
// the password and checks the files again.
func InstallDeb(ctx context.Context, dir string) error {
	var output bytes.Buffer
	command := exec.CommandContext(ctx, "pkexec", helper, dir)
	command.Stdout, command.Stderr = &output, &output
	err := command.Run()
	var exit *exec.ExitError
	switch {
	case err == nil:
		return nil
	// pkexec: 126 means the password dialog was dismissed.
	case errors.As(err, &exit) && exit.ExitCode() == 126:
		return ErrCancelled
	}
	lines := strings.Split(strings.TrimSpace(output.String()), "\n")
	return fmt.Errorf("could not install the package: %w: %s", err, lines[len(lines)-1])
}

// RestartApp starts the installed app once this process is gone. Started any
// earlier, it would only raise the window that is still open.
func RestartApp() error {
	const wait = `while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; exec "$2"`
	return exec.Command("sh", "-c", wait, "sh", strconv.Itoa(os.Getpid()), installedApp).Start()
}
