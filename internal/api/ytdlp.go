package api

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	resolveTimeout   = 45 * time.Second
	downloadTimeout  = 180 * time.Second
	maxResolveStdout = 8 * 1024 * 1024
	defaultStdoutCap = 64 * 1024
	stderrCap        = 256 * 1024
)

// RunResult is the outcome of one yt-dlp invocation.
type RunResult struct {
	Code     int
	Stdout   []byte
	Stderr   string
	TimedOut bool
}

// Runner executes yt-dlp with args. Tests replace it with a fake.
type Runner func(ctx context.Context, args []string, timeout time.Duration, stdoutCap int) (RunResult, error)

// ErrBinaryMissing is returned when the yt-dlp binary cannot be started.
var ErrBinaryMissing = errors.New("yt-dlp was not found. Install yt-dlp or set YTDLP_PATH to the binary.")

// FindBinary picks the yt-dlp binary: YTDLP_PATH, then the copy a release
// ships with Neiro, then PATH.
func FindBinary() string {
	if env := strings.TrimSpace(os.Getenv("YTDLP_PATH")); env != "" {
		return env
	}
	name := executableName("yt-dlp")
	if exe, err := os.Executable(); err == nil {
		if path := bundled(filepath.Dir(exe), name); path != "" {
			return path
		}
	}
	return name
}

// bundled looks where a release puts its tools: lib/neiro for the .deb, so a
// distro's /usr/bin/yt-dlp is not taken for ours, otherwise beside Neiro.
func bundled(exeDir, name string) string {
	for _, dir := range []string{filepath.Join(exeDir, "..", "lib", "neiro"), exeDir} {
		if path := filepath.Join(dir, name); isFile(path) {
			return path
		}
	}
	return ""
}

// runtimeArgs points yt-dlp at a Deno shipped beside it. YouTube needs a
// JavaScript runtime, and on Linux yt-dlp only looks for one on PATH.
func runtimeArgs(binary string) []string {
	// A bare name is found on PATH; "beside it" would mean the working folder.
	if !filepath.IsAbs(binary) {
		return nil
	}
	deno := filepath.Join(filepath.Dir(binary), executableName("deno"))
	if !isFile(deno) {
		return nil
	}
	return []string{"--js-runtimes", "deno:" + deno}
}

func executableName(name string) string {
	if runtime.GOOS == "windows" {
		return name + ".exe"
	}
	return name
}

func isFile(path string) bool {
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}

// limitedBuffer keeps at most max bytes and discards the rest.
type limitedBuffer struct {
	buf bytes.Buffer
	max int
}

func (b *limitedBuffer) Write(p []byte) (int, error) {
	if room := b.max - b.buf.Len(); room > 0 {
		if len(p) > room {
			b.buf.Write(p[:room])
		} else {
			b.buf.Write(p)
		}
	}
	return len(p), nil
}

// ExecRunner runs the real binary.
func ExecRunner(binary string) Runner {
	return func(ctx context.Context, args []string, timeout time.Duration, stdoutCap int) (RunResult, error) {
		runCtx, cancel := context.WithTimeout(ctx, timeout)
		defer cancel()

		cmd := exec.CommandContext(runCtx, binary, append(runtimeArgs(binary), args...)...)
		prepare(cmd)
		// A child that ignores the signal must not keep the call waiting on its output.
		cmd.WaitDelay = 5 * time.Second
		stdout := &limitedBuffer{max: stdoutCap}
		stderr := &limitedBuffer{max: stderrCap}
		cmd.Stdout = stdout
		cmd.Stderr = stderr

		err := cmd.Run()
		result := RunResult{
			Stdout:   stdout.buf.Bytes(),
			Stderr:   stderr.buf.String(),
			TimedOut: errors.Is(runCtx.Err(), context.DeadlineExceeded),
		}
		var exitErr *exec.ExitError
		switch {
		case err == nil:
			result.Code = 0
		case errors.As(err, &exitErr):
			result.Code = exitErr.ExitCode()
		case errors.Is(err, exec.ErrNotFound) || errors.Is(err, os.ErrNotExist):
			return result, ErrBinaryMissing
		default:
			if result.TimedOut || ctx.Err() != nil {
				result.Code = -1
				return result, nil
			}
			return result, err
		}
		return result, nil
	}
}

// YTDLP wraps yt-dlp for version, resolve and download.
type YTDLP struct {
	Run         Runner
	CookiesFile string

	versionOnce sync.Once
	version     *string
}

func (y *YTDLP) cookieArgs() []string {
	if y.CookiesFile == "" {
		return nil
	}
	return []string{"--cookies", y.CookiesFile}
}

// Version returns the yt-dlp version, or nil when the binary is missing.
// It is cached after the first call.
func (y *YTDLP) Version(ctx context.Context) *string {
	y.versionOnce.Do(func() {
		result, err := y.Run(ctx, []string{"--version"}, 5*time.Second, defaultStdoutCap)
		if err != nil || result.Code != 0 {
			return
		}
		line := strings.TrimSpace(strings.SplitN(string(result.Stdout), "\n", 2)[0])
		if line != "" {
			y.version = &line
		}
	})
	return y.version
}

var (
	reBot         = regexp.MustCompile(`(?i)confirm you.?re not a bot|Please sign in|Sign in to confirm`)
	reFilesize    = regexp.MustCompile(`(?i)max-filesize|larger than max`)
	reFilter      = regexp.MustCompile(`(?i)does not pass filter`)
	reRateLimit   = regexp.MustCompile(`(?i)HTTP Error 429|Too Many Requests`)
	reForbidden   = regexp.MustCompile(`(?i)HTTP Error 403|Forbidden`)
	reUnsupported = regexp.MustCompile(`(?i)Unsupported URL`)
	reGeo         = regexp.MustCompile(`(?i)not available in your country|geo.?restrict`)
	reUnavailable = regexp.MustCompile(`(?i)Private video|Video unavailable|This video is unavailable|removed by the uploader`)
	reErrorPrefix = regexp.MustCompile(`(?i)^ERROR:\s*`)
)

func durationLimitMessage() string {
	return fmt.Sprintf("Audio is longer than the %d-minute limit.", MaxTrackDurationSec/60)
}

func firstErrorLine(stderr string) string {
	for _, line := range strings.Split(stderr, "\n") {
		cleaned := strings.TrimSpace(reErrorPrefix.ReplaceAllString(line, ""))
		if cleaned != "" {
			return truncate(cleaned, 220)
		}
	}
	return ""
}

// ExplainFailure turns yt-dlp stderr into a message a user can act on.
func ExplainFailure(result RunResult, fallback string) string {
	if result.TimedOut {
		return "yt-dlp took too long to respond. Try again or check your connection."
	}
	stderr := result.Stderr
	switch {
	case reBot.MatchString(stderr):
		return "YouTube requires a sign-in. Update yt-dlp or set YTDLP_COOKIES_FILE with browser cookies."
	case reFilesize.MatchString(stderr):
		return "Audio is larger than the 80 MB limit."
	case reFilter.MatchString(stderr):
		return durationLimitMessage()
	case reRateLimit.MatchString(stderr):
		return "YouTube rate-limited the request (429). Wait a moment and try again."
	case reForbidden.MatchString(stderr):
		return "YouTube refused the download (403). Update yt-dlp or add cookies."
	case reUnsupported.MatchString(stderr):
		return "yt-dlp does not support this link."
	case reGeo.MatchString(stderr):
		return "This video is region-locked and cannot be downloaded."
	case reUnavailable.MatchString(stderr):
		return "This video is unavailable or was removed."
	}
	if line := firstErrorLine(stderr); line != "" {
		return line
	}
	return fallback
}

// Resolve reads a track, album or playlist link into a list of tracks.
func (y *YTDLP) Resolve(ctx context.Context, link string) (ResolvedTarget, error) {
	args := []string{
		"--flat-playlist", "--dump-single-json", "--skip-download",
		"--no-warnings", "--no-progress", "--ignore-errors",
		"--socket-timeout", "15", "--extractor-retries", "2",
		"--playlist-end", strconv.Itoa(MaxTracks + 1),
	}
	args = append(args, y.cookieArgs()...)
	args = append(args, link)

	result, err := y.Run(ctx, args, resolveTimeout, maxResolveStdout)
	if err != nil {
		return ResolvedTarget{}, err
	}
	if ctx.Err() != nil {
		return ResolvedTarget{}, errors.New("Request cancelled.")
	}
	if len(bytes.TrimSpace(result.Stdout)) == 0 {
		return ResolvedTarget{}, errors.New(ExplainFailure(result, "Could not read the YouTube link."))
	}
	target, err := ParseResolveJSON(result.Stdout)
	if err != nil {
		return ResolvedTarget{}, errors.New(ExplainFailure(result, err.Error()))
	}
	return target, nil
}

// DownloadedAudio is a finished download in a temporary folder. The caller
// must call Cleanup once the file has been sent.
type DownloadedAudio struct {
	Path      string
	SizeBytes int64
	MimeType  string
	Extension string
	Cleanup   func()
}

// Download fetches one video's audio into a fresh temporary folder.
func (y *YTDLP) Download(ctx context.Context, videoID string) (*DownloadedAudio, error) {
	id, ok := SanitizeVideoID(videoID)
	if !ok {
		return nil, errors.New("Invalid video ID.")
	}
	dir, err := os.MkdirTemp("", "neiro-")
	if err != nil {
		return nil, errors.New("Could not create a temporary folder.")
	}
	cleanup := func() { _ = os.RemoveAll(dir) }

	args := []string{
		"-f", "bestaudio[ext=m4a]/bestaudio[ext=mp4]/bestaudio",
		"--no-playlist", "--no-warnings", "--no-progress", "--no-part",
		"--max-filesize", "80M",
		"--match-filter", fmt.Sprintf("duration <= %d", MaxTrackDurationSec),
		"--socket-timeout", "15", "--retries", "2", "--extractor-retries", "2",
		"-o", filepath.Join(dir, "%(id)s.%(ext)s"),
	}
	args = append(args, y.cookieArgs()...)
	args = append(args, "https://music.youtube.com/watch?v="+id)

	fail := func(err error) (*DownloadedAudio, error) {
		cleanup()
		return nil, err
	}

	result, err := y.Run(ctx, args, downloadTimeout, defaultStdoutCap)
	if err != nil {
		return fail(err)
	}
	if ctx.Err() != nil {
		return fail(errors.New("Download cancelled."))
	}
	if result.Code != 0 {
		return fail(errors.New(ExplainFailure(result, "Could not download the audio.")))
	}

	entries, err := os.ReadDir(dir)
	if err != nil {
		return fail(errors.New("Could not read the downloaded audio."))
	}
	var file string
	for _, entry := range entries {
		if !entry.IsDir() && !strings.HasSuffix(entry.Name(), ".part") {
			file = entry.Name()
			break
		}
	}
	if file == "" {
		// yt-dlp skips tracks that fail --match-filter without exiting non-zero.
		if reFilter.MatchString(string(result.Stdout) + "\n" + result.Stderr) {
			return fail(errors.New(durationLimitMessage()))
		}
		return fail(errors.New("yt-dlp finished without producing an audio file."))
	}

	path := filepath.Join(dir, file)
	info, err := os.Stat(path)
	if err != nil {
		return fail(errors.New("Could not read the downloaded audio."))
	}
	if info.Size() == 0 {
		return fail(errors.New("The audio file is empty."))
	}
	if info.Size() > MaxAudioBytes {
		return fail(errors.New("Audio is larger than the 80 MB limit."))
	}

	ext := "m4a"
	if dot := strings.LastIndex(file, "."); dot >= 0 && dot < len(file)-1 {
		ext = strings.ToLower(file[dot+1:])
	}
	return &DownloadedAudio{
		Path:      path,
		SizeBytes: info.Size(),
		MimeType:  MimeForExtension(ext),
		Extension: ext,
		Cleanup:   cleanup,
	}, nil
}

// compile-time check that limitedBuffer is a writer.
var _ io.Writer = (*limitedBuffer)(nil)
