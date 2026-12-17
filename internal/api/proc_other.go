//go:build !windows

package api

import (
	"errors"
	"os"
	"os/exec"
	"syscall"
)

// prepare makes cancelling stop yt-dlp's children too. The shipped binary is a
// launcher with the real program as its child, which would otherwise carry on
// downloading. SIGTERM lets the launcher delete what it unpacked.
func prepare(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error {
		err := syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM)
		if errors.Is(err, syscall.ESRCH) {
			return os.ErrProcessDone
		}
		return err
	}
}
