package api

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// fakeRunner answers yt-dlp calls without the binary. For downloads it writes
// payload to the -o template, like yt-dlp would.
type fakeRunner struct {
	version  string
	resolve  []byte
	payload  []byte
	stderr   string
	code     int
	lastArgs []string
}

func (f *fakeRunner) run(_ context.Context, args []string, _ time.Duration, _ int) (RunResult, error) {
	f.lastArgs = args
	if len(args) == 1 && args[0] == "--version" {
		if f.version == "" {
			return RunResult{}, ErrBinaryMissing
		}
		return RunResult{Stdout: []byte(f.version + "\n")}, nil
	}
	for i, arg := range args {
		if arg == "--dump-single-json" {
			return RunResult{Code: f.code, Stdout: f.resolve, Stderr: f.stderr}, nil
		}
		if arg == "-o" && f.payload != nil {
			out := strings.Replace(strings.Replace(args[i+1], "%(id)s", "dQw4w9WgXcQ", 1), "%(ext)s", "m4a", 1)
			if err := os.WriteFile(out, f.payload, 0o600); err != nil {
				return RunResult{}, err
			}
		}
	}
	return RunResult{Code: f.code, Stderr: f.stderr}, nil
}

func newTestServer(f *fakeRunner, client *http.Client) *Server {
	return NewServer(&YTDLP{Run: f.run}, client)
}

func do(t *testing.T, h http.Handler, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func decode(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var out map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("body %q is not JSON: %v", rec.Body.String(), err)
	}
	return out
}

func TestHealth(t *testing.T) {
	rec := do(t, newTestServer(&fakeRunner{version: "2026.11.30"}, nil), "GET", "/api/health", "")
	body := decode(t, rec)
	if rec.Code != 200 || body["ok"] != true || body["app"] != "neiro" || body["ytdlp"] != "2026.11.30" {
		t.Fatalf("got %d %v", rec.Code, body)
	}

	server := newTestServer(&fakeRunner{}, nil)
	server.Version = "1.2.3"
	if body := decode(t, do(t, server, "GET", "/api/health", "")); body["version"] != "1.2.3" {
		t.Fatalf("health should report the app version, got %v", body)
	}

	rec = do(t, newTestServer(&fakeRunner{}, nil), "GET", "/api/health", "")
	if body := decode(t, rec); body["ytdlp"] != nil {
		t.Fatalf("missing binary should report ytdlp=null, got %v", body)
	}
}

func TestResolve(t *testing.T) {
	f := &fakeRunner{resolve: []byte(`{"title":"Album","entries":[{"id":"aaaaaaaaaaa","title":"Satu","channel":"Aimer - Topic","duration":200}]}`)}
	rec := do(t, newTestServer(f, nil), "POST", "/api/youtube/resolve", `{"url":"https://music.youtube.com/playlist?list=OLAK5uy_abc"}`)
	if rec.Code != 200 {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	var target ResolvedTarget
	if err := json.Unmarshal(rec.Body.Bytes(), &target); err != nil {
		t.Fatal(err)
	}
	if target.Kind != "playlist" || len(target.Items) != 1 || target.Items[0].Artist != "Aimer" {
		t.Fatalf("unexpected %+v", target)
	}
	if last := f.lastArgs[len(f.lastArgs)-1]; !strings.HasPrefix(last, "https://music.youtube.com/playlist") {
		t.Errorf("link passed to yt-dlp = %q", last)
	}
}

func TestResolveRejectsBadInput(t *testing.T) {
	s := newTestServer(&fakeRunner{}, nil)
	cases := []struct {
		body   string
		status int
	}{
		{`not json`, 400},
		{`{"url":"https://vimeo.com/1"}`, 400},
		{`{"url":"` + strings.Repeat("a", maxBodyBytes) + `"}`, 413},
	}
	for _, c := range cases {
		rec := do(t, s, "POST", "/api/youtube/resolve", c.body)
		if rec.Code != c.status || decode(t, rec)["error"] == "" {
			t.Errorf("body %.30q: got %d %s", c.body, rec.Code, rec.Body)
		}
	}
}

func TestResolveExplainsYtdlpFailure(t *testing.T) {
	f := &fakeRunner{code: 1, stderr: "ERROR: Sign in to confirm you're not a bot"}
	rec := do(t, newTestServer(f, nil), "POST", "/api/youtube/resolve", `{"url":"https://youtu.be/dQw4w9WgXcQ"}`)
	if rec.Code != 502 || !strings.Contains(decode(t, rec)["error"].(string), "sign-in") {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
}

func TestImportStreamsAudioAndCleansUp(t *testing.T) {
	payload := bytes.Repeat([]byte("a"), 1024)
	f := &fakeRunner{payload: payload}
	rec := do(t, newTestServer(f, nil), "POST", "/api/audio/import", `{"url":"https://youtu.be/dQw4w9WgXcQ","title":"Lagu"}`)
	if rec.Code != 200 {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	if rec.Header().Get("Content-Type") != "audio/mp4" || rec.Header().Get("Content-Length") != "1024" {
		t.Errorf("headers %v", rec.Header())
	}
	if !bytes.Equal(rec.Body.Bytes(), payload) {
		t.Error("body differs from downloaded file")
	}
	var out string
	for i, arg := range f.lastArgs {
		if arg == "-o" {
			out = f.lastArgs[i+1]
		}
	}
	if _, err := os.Stat(filepath.Dir(out)); !os.IsNotExist(err) {
		t.Errorf("temporary folder %s was not removed", filepath.Dir(out))
	}
}

func TestImportUnavailableReturns422WithTrack(t *testing.T) {
	f := &fakeRunner{code: 1, stderr: "ERROR: [youtube] dQw4w9WgXcQ: Video unavailable"}
	rec := do(t, newTestServer(f, nil), "POST", "/api/audio/import", `{"url":"https://youtu.be/dQw4w9WgXcQ","title":"Lagu"}`)
	if rec.Code != 422 {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	body := decode(t, rec)
	track := body["track"].(map[string]any)
	if body["code"] != "VIDEO_UNAVAILABLE" || track["videoId"] != "dQw4w9WgXcQ" || track["title"] != "Lagu" {
		t.Fatalf("unexpected body %v", body)
	}
}

func TestImportRejectsNonVideoLink(t *testing.T) {
	rec := do(t, newTestServer(&fakeRunner{}, nil), "POST", "/api/audio/import", `{"url":"https://music.youtube.com/playlist?list=abc"}`)
	if rec.Code != 400 {
		t.Fatalf("status %d", rec.Code)
	}
}

func TestAudioRouteValidatesID(t *testing.T) {
	rec := do(t, newTestServer(&fakeRunner{}, nil), "GET", "/api/youtube/audio/rusak", "")
	if rec.Code != 400 {
		t.Fatalf("status %d", rec.Code)
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestArtworkFallsBackToNextSize(t *testing.T) {
	var seen []string
	client := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		seen = append(seen, r.URL.String())
		if strings.Contains(r.URL.Path, "maxresdefault") {
			return &http.Response{StatusCode: 404, Body: io.NopCloser(strings.NewReader("")), Header: http.Header{}}, nil
		}
		return &http.Response{
			StatusCode: 200,
			Body:       io.NopCloser(strings.NewReader("jpeg")),
			Header:     http.Header{"Content-Type": {"image/jpeg"}},
		}, nil
	})}
	rec := do(t, newTestServer(&fakeRunner{}, client), "GET", "/api/youtube/artwork/dQw4w9WgXcQ", "")
	if rec.Code != 200 || rec.Body.String() != "jpeg" || rec.Header().Get("Content-Type") != "image/jpeg" {
		t.Fatalf("got %d %q", rec.Code, rec.Body)
	}
	if len(seen) != 2 || !strings.Contains(seen[1], "sddefault") {
		t.Errorf("requests %v", seen)
	}
}

func TestMiddlewareRoutesOnlyAPI(t *testing.T) {
	s := newTestServer(&fakeRunner{version: "x"}, nil)
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(299) })
	h := s.Middleware(next)

	if rec := do(t, h, "GET", "/index.html", ""); rec.Code != 299 {
		t.Errorf("asset request went to API: %d", rec.Code)
	}
	if rec := do(t, h, "GET", "/apiary", ""); rec.Code != 299 {
		t.Errorf("/apiary went to API: %d", rec.Code)
	}
	if rec := do(t, h, "GET", "/api/health", ""); rec.Code != 200 {
		t.Errorf("/api/health: %d", rec.Code)
	}
	if rec := do(t, h, "GET", "/api/nope", ""); rec.Code != 404 {
		t.Errorf("/api/nope: %d", rec.Code)
	}
}
