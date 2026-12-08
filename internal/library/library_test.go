package library

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func openTemp(t *testing.T) (*Store, string) {
	t.Helper()
	dir := t.TempDir()
	store, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { store.Close() })
	return store, dir
}

func call(t *testing.T, h http.Handler, method, path string, body []byte, header map[string]string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, bytes.NewReader(body))
	for k, v := range header {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestRecordsRoundTripAndPersist(t *testing.T) {
	store, dir := openTemp(t)
	h := NewHandler(store)

	song := `{"id":"s1","title":"Kataomoi","artist":"Aimer","sources":[],"createdAt":1}`
	if rec := call(t, h, "PUT", "/api/library/songs/s1", []byte(song), nil); rec.Code != 204 {
		t.Fatalf("put song: %d %s", rec.Code, rec.Body)
	}
	updated := `{"id":"s1","title":"Kataomoi (Live)","artist":"Aimer","sources":[],"createdAt":1}`
	call(t, h, "PUT", "/api/library/songs/s1", []byte(updated), nil)

	rec := call(t, h, "GET", "/api/library/songs", nil, nil)
	var songs []map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &songs); err != nil || len(songs) != 1 || songs[0]["title"] != "Kataomoi (Live)" {
		t.Fatalf("list: %s", rec.Body)
	}

	// Reopen from disk.
	store.Close()
	reopened, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer reopened.Close()
	if n, _ := reopened.Count(Songs); n != 1 {
		t.Fatalf("after reopen: %d songs", n)
	}

	h = NewHandler(reopened)
	if rec := call(t, h, "DELETE", "/api/library/songs/s1", nil, nil); rec.Code != 204 {
		t.Fatalf("delete: %d", rec.Code)
	}
	if n, _ := reopened.Count(Songs); n != 0 {
		t.Fatalf("after delete: %d songs", n)
	}
}

func TestEmptyCollectionIsArray(t *testing.T) {
	store, _ := openTemp(t)
	rec := call(t, NewHandler(store), "GET", "/api/library/playlists", nil, nil)
	if strings.TrimSpace(rec.Body.String()) != "[]" {
		t.Fatalf("got %q", rec.Body)
	}
}

func TestRejectsMismatchedOrUnsafeIDs(t *testing.T) {
	store, _ := openTemp(t)
	h := NewHandler(store)
	cases := []struct{ path, body string }{
		{"/api/library/songs/s1", `{"id":"other"}`},
		{"/api/library/songs/s1", `not json`},
		{"/api/library/songs/..%2Fetc", `{"id":"../etc"}`},
		{"/api/library/users/s1", `{"id":"s1"}`},
		{"/api/library/artists/a1", `{"id":"a1"}`},
	}
	for _, c := range cases {
		if rec := call(t, h, "PUT", c.path, []byte(c.body), nil); rec.Code != 400 {
			t.Errorf("%s %s: got %d", c.path, c.body, rec.Code)
		}
	}
}

func TestArtistNameAndAlbumTitleAreUnique(t *testing.T) {
	store, _ := openTemp(t)
	h := NewHandler(store)
	call(t, h, "PUT", "/api/library/artists/a1", []byte(`{"id":"a1","name":"Aimer","nameKey":"aimer"}`), nil)
	if rec := call(t, h, "PUT", "/api/library/artists/a2", []byte(`{"id":"a2","name":"AIMER","nameKey":"aimer"}`), nil); rec.Code != 409 {
		t.Fatalf("duplicate artist: %d", rec.Code)
	}
	// Renaming the same artist keeps working.
	if rec := call(t, h, "PUT", "/api/library/artists/a1", []byte(`{"id":"a1","name":"Aimer.","nameKey":"aimer"}`), nil); rec.Code != 204 {
		t.Fatalf("rename: %d", rec.Code)
	}

	call(t, h, "PUT", "/api/library/albums/b1", []byte(`{"id":"b1","artistId":"a1","title":"Walpurgis","titleKey":"walpurgis"}`), nil)
	if rec := call(t, h, "PUT", "/api/library/albums/b2", []byte(`{"id":"b2","artistId":"a1","title":"walpurgis","titleKey":"walpurgis"}`), nil); rec.Code != 409 {
		t.Fatalf("duplicate album: %d", rec.Code)
	}
	if rec := call(t, h, "PUT", "/api/library/albums/b3", []byte(`{"id":"b3","artistId":"a9","title":"Walpurgis","titleKey":"walpurgis"}`), nil); rec.Code != 204 {
		t.Fatalf("same title for another artist: %d", rec.Code)
	}
}

func TestLyricsAndSettings(t *testing.T) {
	store, _ := openTemp(t)
	h := NewHandler(store)
	if rec := call(t, h, "GET", "/api/library/lyrics/s1", nil, nil); rec.Code != 404 {
		t.Fatalf("missing lyrics: %d", rec.Code)
	}
	lyrics := `{"songId":"s1","text":"[00:01.00] la","synced":true,"instrumental":false,"source":"manual","updatedAt":1}`
	if rec := call(t, h, "PUT", "/api/library/lyrics/s1", []byte(lyrics), nil); rec.Code != 204 {
		t.Fatalf("put lyrics: %d", rec.Code)
	}
	if rec := call(t, h, "GET", "/api/library/lyrics/s1", nil, nil); !strings.Contains(rec.Body.String(), "[00:01.00] la") {
		t.Fatalf("get lyrics: %s", rec.Body)
	}
	call(t, h, "DELETE", "/api/library/lyrics/s1", nil, nil)
	if rec := call(t, h, "GET", "/api/library/lyrics/s1", nil, nil); rec.Code != 404 {
		t.Fatalf("deleted lyrics: %d", rec.Code)
	}

	call(t, h, "PUT", "/api/library/settings/app", []byte(`{"theme":"light","volume":0.4}`), nil)
	if rec := call(t, h, "GET", "/api/library/settings/app", nil, nil); !strings.Contains(rec.Body.String(), `"light"`) {
		t.Fatalf("settings: %s", rec.Body)
	}
}

func TestBlobsAreFilesWithRange(t *testing.T) {
	store, _ := openTemp(t)
	h := NewHandler(store)
	audio := bytes.Repeat([]byte("0123456789"), 100)

	rec := call(t, h, "PUT", "/api/library/blobs/k1", audio, map[string]string{"Content-Type": "audio/mp4"})
	if rec.Code != 200 {
		t.Fatalf("put blob: %d %s", rec.Code, rec.Body)
	}
	path := filepath.Join(store.MediaDir(), "k1.m4a")
	if data, err := os.ReadFile(path); err != nil || !bytes.Equal(data, audio) {
		t.Fatalf("file on disk: %v", err)
	}

	rec = call(t, h, "GET", "/api/library/blobs/k1", nil, nil)
	if rec.Code != 200 || rec.Header().Get("Content-Type") != "audio/mp4" || !bytes.Equal(rec.Body.Bytes(), audio) {
		t.Fatalf("get blob: %d %q", rec.Code, rec.Header().Get("Content-Type"))
	}
	rec = call(t, h, "GET", "/api/library/blobs/k1", nil, map[string]string{"Range": "bytes=10-19"})
	if rec.Code != 206 || rec.Body.String() != "0123456789" {
		t.Fatalf("range: %d %q", rec.Code, rec.Body)
	}

	// Replacing with another type swaps the file.
	call(t, h, "PUT", "/api/library/blobs/k1", []byte("jpeg"), map[string]string{"Content-Type": "image/jpeg"})
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Errorf("old file still exists")
	}
	if _, err := os.Stat(filepath.Join(store.MediaDir(), "k1.jpg")); err != nil {
		t.Errorf("new file missing: %v", err)
	}

	call(t, h, "DELETE", "/api/library/blobs/k1", nil, nil)
	if rec := call(t, h, "GET", "/api/library/blobs/k1", nil, nil); rec.Code != 404 {
		t.Fatalf("deleted blob: %d", rec.Code)
	}
	entries, _ := os.ReadDir(store.MediaDir())
	if len(entries) != 0 {
		t.Errorf("media folder not empty: %v", entries)
	}
}

func TestBlobSizeLimitLeavesNothingBehind(t *testing.T) {
	store, _ := openTemp(t)
	_, err := store.PutBlob("big", "audio/mpeg", bytes.NewReader(make([]byte, 101)), 100)
	if err != ErrTooLarge {
		t.Fatalf("err = %v", err)
	}
	entries, _ := os.ReadDir(store.MediaDir())
	if len(entries) != 0 {
		t.Errorf("leftover files: %v", entries)
	}
	if _, err := store.GetBlob("big"); err != ErrNotFound {
		t.Errorf("blob recorded: %v", err)
	}
}
