package api

import (
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

// Ported from apps/day8/tests/serverValidate.test.ts and youtube.test.ts.

func TestSanitizeYoutubeURLAccepts(t *testing.T) {
	cases := map[string]string{
		"https://music.youtube.com/playlist?list=OLAK5uy_abc": "https://music.youtube.com/playlist",
		"youtu.be/dQw4w9WgXcQ":                                "https://youtu.be/",
		"https://m.youtube.com/watch?v=dQw4w9WgXcQ":           "https://m.youtube.com/watch",
	}
	for input, prefix := range cases {
		got, err := SanitizeYoutubeURL(input)
		if err != nil {
			t.Fatalf("%q: unexpected error %v", input, err)
		}
		if !strings.HasPrefix(got, prefix) {
			t.Errorf("%q: got %q, want prefix %q", input, got, prefix)
		}
	}
}

func TestSanitizeYoutubeURLRejects(t *testing.T) {
	for _, input := range []any{
		"https://vimeo.com/1",
		"javascript:alert(1)",
		"file:///etc/passwd",
		"",
		nil,
		42,
		"https://youtu.be/" + strings.Repeat("a", 500),
	} {
		if got, err := SanitizeYoutubeURL(input); err == nil {
			t.Errorf("%v: expected error, got %q", input, got)
		}
	}
}

func TestSanitizeYoutubeURLDropsFragment(t *testing.T) {
	got, err := SanitizeYoutubeURL("https://www.youtube.com/watch?v=dQw4w9WgXcQ#t=10")
	if err != nil || strings.Contains(got, "#") {
		t.Fatalf("got %q, %v", got, err)
	}
}

func TestSanitizeVideoID(t *testing.T) {
	cases := []struct {
		in   any
		want string
		ok   bool
	}{
		{"dQw4w9WgXcQ", "dQw4w9WgXcQ", true},
		{" dQw4w9WgXcQ ", "dQw4w9WgXcQ", true},
		{"dQw4w9WgXc", "", false},
		{"../../etc/passwd", "", false},
		{nil, "", false},
	}
	for _, c := range cases {
		got, ok := SanitizeVideoID(c.in)
		if got != c.want || ok != c.ok {
			t.Errorf("SanitizeVideoID(%v) = %q, %v", c.in, got, ok)
		}
	}
}

func TestParseVideoID(t *testing.T) {
	valid := []string{
		"https://www.youtube.com/watch?v=dQw4w9WgXcQ",
		"youtube.com/watch?v=dQw4w9WgXcQ&t=30s",
		"https://youtu.be/dQw4w9WgXcQ",
		"https://music.youtube.com/watch?v=dQw4w9WgXcQ",
		"https://www.youtube.com/shorts/dQw4w9WgXcQ",
		"https://www.youtube.com/embed/dQw4w9WgXcQ",
		"dQw4w9WgXcQ",
	}
	for _, input := range valid {
		if got, ok := ParseVideoID(input); !ok || got != "dQw4w9WgXcQ" {
			t.Errorf("ParseVideoID(%q) = %q, %v", input, got, ok)
		}
	}
	for _, input := range []string{"https://vimeo.com/123456", "https://youtube.com/watch?v=pendek", "", "bukan link"} {
		if got, ok := ParseVideoID(input); ok {
			t.Errorf("ParseVideoID(%q) = %q, want rejection", input, got)
		}
	}
}

func entry(overrides map[string]any) map[string]any {
	e := map[string]any{"id": "dQw4w9WgXcQ", "title": "Lagu", "duration": 212}
	for k, v := range overrides {
		e[k] = v
	}
	return e
}

func mustJSON(t *testing.T, v any) []byte {
	t.Helper()
	raw, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

func TestParseResolvePlaylist(t *testing.T) {
	result, err := ParseResolveJSON(mustJSON(t, map[string]any{
		"_type": "playlist",
		"title": "Album Uji",
		"entries": []any{
			entry(map[string]any{"id": "aaaaaaaaaaa", "title": "Satu", "channel": "Aimer - Topic", "duration": 200}),
			entry(map[string]any{"id": "bbbbbbbbbbb", "title": "Dua", "uploader": "Gesang", "duration": 90.6}),
		},
	}))
	if err != nil {
		t.Fatal(err)
	}
	if result.Kind != "playlist" || result.Title != "Album Uji" || result.Truncated || len(result.Items) != 2 {
		t.Fatalf("unexpected result %+v", result)
	}
	if result.Items[0].Artist != "Aimer" || result.Items[1].Artist != "Gesang" {
		t.Errorf("artists = %q, %q", result.Items[0].Artist, result.Items[1].Artist)
	}
	if result.Items[1].DurationSec == nil || *result.Items[1].DurationSec != 91 {
		t.Errorf("duration = %v, want 91", result.Items[1].DurationSec)
	}
}

func TestParseResolveSingle(t *testing.T) {
	result, err := ParseResolveJSON(mustJSON(t, entry(map[string]any{"title": "Tunggal", "artist": "Penyanyi"})))
	if err != nil {
		t.Fatal(err)
	}
	if result.Kind != "track" || result.Title != "Tunggal" || result.Items[0].VideoID != "dQw4w9WgXcQ" || result.Items[0].Artist != "Penyanyi" {
		t.Fatalf("unexpected result %+v", result)
	}
}

func TestParseResolveSkipsPrivateLiveAndBrokenIDs(t *testing.T) {
	result, err := ParseResolveJSON(mustJSON(t, map[string]any{
		"title": "Campur",
		"entries": []any{
			entry(map[string]any{"id": "aaaaaaaaaaa", "title": "Private video"}),
			entry(map[string]any{"id": "bbbbbbbbbbb", "title": "Live", "live_status": "is_live"}),
			entry(map[string]any{"id": "rusak", "title": "ID rusak"}),
			entry(map[string]any{"id": "ccccccccccc", "title": "Aman"}),
		},
	}))
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Items) != 1 || result.Items[0].Title != "Aman" {
		t.Fatalf("unexpected items %+v", result.Items)
	}
}

func TestParseResolveTruncates(t *testing.T) {
	entries := make([]any, 0, MaxTracks+3)
	for i := 0; i < MaxTracks+3; i++ {
		entries = append(entries, entry(map[string]any{"id": fmt.Sprintf("k%010d", i), "title": fmt.Sprintf("Lagu %d", i)}))
	}
	result, err := ParseResolveJSON(mustJSON(t, map[string]any{"title": "Besar", "entries": entries}))
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Items) != MaxTracks || !result.Truncated {
		t.Fatalf("items=%d truncated=%v", len(result.Items), result.Truncated)
	}
}

func TestParseResolveRejectsBadData(t *testing.T) {
	cases := map[string]string{
		"bukan json":                      "unreadable",
		"[]":                              "unknown payload",
		`{"title":"Kosong","entries":[]}`: "no importable tracks",
		`{"title":"X"}`:                   "no importable tracks",
	}
	for raw, want := range cases {
		_, err := ParseResolveJSON([]byte(raw))
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("%s: err = %v, want %q", raw, err, want)
		}
	}
}

func TestArtworkURLs(t *testing.T) {
	want := []string{
		"https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
		"https://i.ytimg.com/vi/dQw4w9WgXcQ/sddefault.jpg",
		"https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
	}
	if got := ArtworkURLs("dQw4w9WgXcQ"); !reflect.DeepEqual(got, want) {
		t.Errorf("got %v", got)
	}
	if got := ArtworkURLs("rusak"); len(got) != 0 {
		t.Errorf("got %v", got)
	}
	if got := ArtworkURLs(""); len(got) != 0 {
		t.Errorf("got %v", got)
	}
}

func TestHelpers(t *testing.T) {
	if CleanArtist("Aimer - Topic") != "Aimer" || CleanArtist("Rick Astley") != "Rick Astley" || CleanArtist(nil) != "" {
		t.Error("CleanArtist")
	}
	cases := map[string]string{"m4a": "audio/mp4", "WEBM": "audio/webm", "opus": "audio/ogg", "bin": "application/octet-stream"}
	for ext, want := range cases {
		if got := MimeForExtension(ext); got != want {
			t.Errorf("MimeForExtension(%q) = %q", ext, got)
		}
	}
}

func TestExplainFailure(t *testing.T) {
	cases := map[string]string{
		"ERROR: Sign in to confirm you're not a bot": "sign-in",
		"does not pass filter (duration <= 1800)":    "30-minute",
		"HTTP Error 429: Too Many Requests":          "429",
		"ERROR: [youtube] x: Video unavailable":      "unavailable",
		"ERROR: something odd happened":              "something odd happened",
	}
	for stderr, want := range cases {
		if got := ExplainFailure(RunResult{Stderr: stderr}, "fallback"); !strings.Contains(got, want) {
			t.Errorf("%q -> %q, want %q", stderr, got, want)
		}
	}
	if got := ExplainFailure(RunResult{TimedOut: true}, "fallback"); !strings.Contains(got, "too long") {
		t.Errorf("timeout -> %q", got)
	}
	if got := ExplainFailure(RunResult{}, "fallback"); got != "fallback" {
		t.Errorf("empty -> %q", got)
	}
}

func TestAlbumPlaylistNamesItsTracks(t *testing.T) {
	target, err := ParseResolveJSON([]byte(`{"title":"Album - NeX GEn","entries":[
		{"id":"aaaaaaaaaaa","title":"one"},{"id":"bbbbbbbbbbb","title":"two","album":"Own"}]}`))
	if err != nil || target.Items[0].Album != "NeX GEn" || target.Items[1].Album != "Own" {
		t.Fatalf("got %+v %v", target.Items, err)
	}
}
