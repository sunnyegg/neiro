//go:build windows

package api

import (
	"os/exec"
	"strconv"
	"syscall"
)

// prepare stops yt-dlp from flashing a console window, and makes cancelling
// stop its children too: the shipped binary is a launcher with the real program
// as its child.
func prepare(cmd *exec.Cmd) {
	cmd.SysProcAttr = hidden()
	cmd.Cancel = func() error {
		kill := exec.Command("taskkill", "/T", "/F", "/PID", strconv.Itoa(cmd.Process.Pid))
		kill.SysProcAttr = hidden()
		if err := kill.Run(); err != nil {
			return cmd.Process.Kill()
		}
		return nil
	}
}

func hidden() *syscall.SysProcAttr {
	return &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000} // CREATE_NO_WINDOW
}
