package update

import (
	"context"
	"crypto/ed25519"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"sync"
	"time"
)

const (
	checkTimeout    = 15 * time.Second
	downloadTimeout = 30 * time.Minute
)

// States of an install, as the UI reads them.
const (
	StateIdle        = "idle"
	StateDownloading = "downloading"
	StateInstalling  = "installing"
	StateInstalled   = "installed"
	StateFailed      = "failed"
)

// ErrCancelled is returned by Install when the password prompt was dismissed.
var ErrCancelled = errors.New("the update was cancelled")

// Updater answers /api/update. Set the fields before serving.
type Updater struct {
	Current string
	Key     ed25519.PublicKey
	URL     string
	Client  *http.Client
	// Install installs the release downloaded into dir. Nil when this copy
	// cannot update itself; the UI then only offers the download page.
	Install func(ctx context.Context, dir string) error
	Restart func() error
	// OpenPage shows the download page in the user's browser.
	OpenPage func() error

	mu      sync.Mutex
	release *Release
	state   string
	percent int
	problem string
}

type status struct {
	Current    string `json:"current"`
	Latest     string `json:"latest,omitempty"`
	Available  bool   `json:"available"`
	Notes      string `json:"notes,omitempty"`
	CanInstall bool   `json:"canInstall"`
	State      string `json:"state"`
	Percent    int    `json:"percent"`
	Error      string `json:"error,omitempty"`
}

// check asks GitHub once per run; a failed request is tried again next time.
func (u *Updater) check(ctx context.Context) {
	u.mu.Lock()
	known := u.release != nil
	u.mu.Unlock()
	if known {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, checkTimeout)
	defer cancel()
	release, err := Latest(ctx, u.Client, u.URL)
	if err != nil {
		log.Printf("look for an update: %v", err)
		return
	}
	u.mu.Lock()
	u.release = &release
	u.mu.Unlock()
}

func (u *Updater) status() status {
	u.mu.Lock()
	defer u.mu.Unlock()
	s := status{Current: u.Current, CanInstall: u.Install != nil, State: u.state, Percent: u.percent, Error: u.problem}
	if s.State == "" {
		s.State = StateIdle
	}
	if u.release != nil && Newer(u.Current, u.release.Version) {
		s.Latest, s.Notes, s.Available = u.release.Version, u.release.Notes, true
	}
	return s
}

func (u *Updater) set(state string, percent int, problem string) {
	u.mu.Lock()
	defer u.mu.Unlock()
	u.state, u.percent, u.problem = state, percent, problem
}

// begin claims the install, so that two requests cannot run it together.
func (u *Updater) begin() (Release, bool) {
	u.mu.Lock()
	defer u.mu.Unlock()
	busy := u.state == StateDownloading || u.state == StateInstalling || u.state == StateInstalled
	if u.Install == nil || busy || u.release == nil || !Newer(u.Current, u.release.Version) {
		return Release{}, false
	}
	u.state, u.percent, u.problem = StateDownloading, 0, ""
	return *u.release, true
}

func (u *Updater) run(release Release) {
	ctx, cancel := context.WithTimeout(context.Background(), downloadTimeout)
	defer cancel()
	dir, err := os.MkdirTemp("", "neiro-update-*")
	if err != nil {
		u.set(StateFailed, 0, err.Error())
		return
	}
	defer func() { _ = os.RemoveAll(dir) }()

	err = Download(ctx, u.Client, release, u.Key, dir, func(percent int) {
		u.set(StateDownloading, percent, "")
	})
	if err == nil {
		u.set(StateInstalling, 100, "")
		err = u.Install(ctx, dir)
	}
	switch {
	case errors.Is(err, ErrCancelled):
		u.set(StateIdle, 0, "")
	case err != nil:
		log.Printf("install version %s: %v", release.Version, err)
		u.set(StateFailed, 0, err.Error())
	default:
		u.set(StateInstalled, 100, "")
	}
}

// ServeHTTP serves GET /api/update and the POSTs below it.
func (u *Updater) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	switch r.Method + " " + r.URL.Path {
	case "GET /api/update":
		u.check(r.Context())
		u.reply(w, http.StatusOK)
	case "POST /api/update/install":
		release, ok := u.begin()
		if !ok {
			u.reply(w, http.StatusConflict)
			return
		}
		// The download outlasts the request; the UI follows it with GET.
		go u.run(release)
		u.reply(w, http.StatusAccepted)
	case "POST /api/update/restart":
		if u.status().State != StateInstalled {
			u.reply(w, http.StatusConflict)
			return
		}
		u.do(w, u.Restart)
	case "POST /api/update/open":
		u.do(w, u.OpenPage)
	default:
		http.NotFound(w, r)
	}
}

func (u *Updater) do(w http.ResponseWriter, action func() error) {
	if err := action(); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (u *Updater) reply(w http.ResponseWriter, code int) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(u.status())
}
