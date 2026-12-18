package update

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// feed is a GitHub that offers one release.
type feed struct {
	*httptest.Server
	key   ed25519.PublicKey
	files map[string][]byte
}

func newFeed(t *testing.T, version string) *feed {
	t.Helper()
	public, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	deb := []byte("the package")
	sums := []byte(fmt.Sprintf("%x  %s\n", sha256.Sum256(deb), PackageName(version)))
	f := &feed{key: public, files: map[string][]byte{
		PackageName(version): deb,
		"SHA256SUMS":         sums,
		"SHA256SUMS.sig":     ed25519.Sign(private, sums),
	}}
	f.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/latest" {
			_, _ = w.Write(f.files[r.URL.Path[1:]])
			return
		}
		var assets []map[string]string
		for name := range f.files {
			assets = append(assets, map[string]string{"name": name, "browser_download_url": f.URL + "/" + name})
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"tag_name": "v" + version, "body": "* Better", "assets": assets})
	}))
	t.Cleanup(f.Close)
	return f
}

func TestNewer(t *testing.T) {
	for _, test := range []struct {
		current, latest string
		want            bool
	}{
		{"0.2.0", "0.3.0", true},
		{"0.9.0", "0.10.0", true},
		{"0.3.0", "0.3.0", false},
		{"0.3.0", "0.2.9", false},
		{"0.3.0", "0.4.0-rc1", false},
		{"", "0.4.0", false},
	} {
		if got := Newer(test.current, test.latest); got != test.want {
			t.Errorf("Newer(%q, %q) = %v", test.current, test.latest, got)
		}
	}
}

func TestDownloadRejectsWhatItCannotTrust(t *testing.T) {
	for name, spoil := range map[string]func(*feed){
		"changed package":   func(f *feed) { f.files[PackageName("0.3.0")] = []byte("something else") },
		"changed checksums": func(f *feed) { f.files["SHA256SUMS"] = append(f.files["SHA256SUMS"], '\n') },
		"no signature":      func(f *feed) { delete(f.files, "SHA256SUMS.sig") },
		"another key": func(f *feed) {
			public, _, _ := ed25519.GenerateKey(rand.Reader)
			f.key = public
		},
		// A signed list of another version must not serve as this one.
		"checksums of an older release": func(f *feed) {
			older := newFeed(t, "0.1.0")
			f.files["SHA256SUMS"], f.files["SHA256SUMS.sig"], f.key = older.files["SHA256SUMS"], older.files["SHA256SUMS.sig"], older.key
		},
	} {
		f := newFeed(t, "0.3.0")
		spoil(f)
		release, err := Latest(context.Background(), f.Client(), f.URL+"/latest")
		if err != nil {
			t.Fatal(err)
		}
		if err := Download(context.Background(), f.Client(), release, f.key, t.TempDir(), nil); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}

func call(t *testing.T, u *Updater, method, path string) (int, status) {
	t.Helper()
	recorder := httptest.NewRecorder()
	u.ServeHTTP(recorder, httptest.NewRequest(method, path, nil))
	var s status
	_ = json.Unmarshal(recorder.Body.Bytes(), &s)
	return recorder.Code, s
}

func settled(t *testing.T, u *Updater) status {
	t.Helper()
	for range 500 {
		if s := u.status(); s.State != StateDownloading && s.State != StateInstalling {
			return s
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("the install never ended")
	return status{}
}

func TestInstallThroughTheAPI(t *testing.T) {
	f := newFeed(t, "0.3.0")
	outcome := ErrCancelled
	var installed []byte
	restarted := false
	u := &Updater{
		Current: "0.2.0", Key: f.key, URL: f.URL + "/latest", Client: f.Client(),
		Install: func(_ context.Context, dir string) error {
			installed, _ = os.ReadFile(filepath.Join(dir, PackageName("0.3.0")))
			return outcome
		},
		Restart: func() error { restarted = true; return nil },
	}

	if code, _ := call(t, u, "POST", "/api/update/install"); code != http.StatusConflict {
		t.Errorf("install before looking: %d", code)
	}
	_, found := call(t, u, "GET", "/api/update")
	if !found.Available || found.Latest != "0.3.0" || found.Notes != "* Better" || !found.CanInstall {
		t.Fatalf("status = %+v", found)
	}
	if code, _ := call(t, u, "POST", "/api/update/restart"); code != http.StatusConflict {
		t.Errorf("restart before installing: %d", code)
	}

	// A dismissed password prompt leaves the update on offer, with no error.
	call(t, u, "POST", "/api/update/install")
	if s := settled(t, u); s.State != StateIdle || s.Error != "" {
		t.Errorf("after cancelling: %+v", s)
	}

	outcome = errors.New("apt is busy")
	call(t, u, "POST", "/api/update/install")
	if s := settled(t, u); s.State != StateFailed || s.Error != "apt is busy" {
		t.Errorf("after a failure: %+v", s)
	}

	outcome = nil
	call(t, u, "POST", "/api/update/install")
	if s := settled(t, u); s.State != StateInstalled {
		t.Fatalf("after installing: %+v", s)
	}
	if string(installed) != "the package" {
		t.Errorf("installed %q", installed)
	}
	if code, _ := call(t, u, "POST", "/api/update/restart"); code != http.StatusNoContent || !restarted {
		t.Errorf("restart: %d", code)
	}
}

func TestNothingToInstall(t *testing.T) {
	f := newFeed(t, "0.3.0")
	current := &Updater{Current: "0.3.0", URL: f.URL + "/latest", Client: f.Client()}
	if _, s := call(t, current, "GET", "/api/update"); s.Available {
		t.Errorf("offers its own version: %+v", s)
	}
	// Without Install (tar.gz, Windows) the release is only announced.
	manual := &Updater{Current: "0.2.0", URL: f.URL + "/latest", Client: f.Client()}
	if _, s := call(t, manual, "GET", "/api/update"); !s.Available || s.CanInstall {
		t.Errorf("status = %+v", s)
	}
	if code, _ := call(t, manual, "POST", "/api/update/install"); code != http.StatusConflict {
		t.Errorf("install: %d", code)
	}
}

func TestOnlyTheInstalledAppInstalls(t *testing.T) {
	if CanSelfInstall("/home/someone/neiro/neiro") {
		t.Error("an unpacked copy would install over the system")
	}
}
