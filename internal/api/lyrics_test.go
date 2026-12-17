package api

import (
	"io"
	"net/http"
	"strings"
	"testing"
)

type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

const sampleVTT = "WEBVTT\nKind: captions\n\n" +
	"00:00:01.360 --> 00:00:03.040\n[♪♪♪]\n\n" +
	"00:00:18.640 --> 00:00:21.880\n♪ We're no <i>strangers</i> ♪\n\n" +
	"00:00:22.640 --> 00:00:26.960\n♪ You know the rules\nand so do I ♪\n\n" +
	"01:02.000 --> 01:03.000\nrock &amp; roll\n\n" +
	"01:00:05.500 --> 01:00:06.000\nlast\n"

func TestVTTToLRC(t *testing.T) {
	want := "[00:18.64] We're no strangers\n[00:22.64] You know the rules and so do I\n" +
		"[01:02.00] rock & roll\n[60:05.50] last"
	if got := VTTToLRC(sampleVTT); got != want {
		t.Fatalf("got %q", got)
	}
	if got := VTTToLRC("WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nSubscribe!\n"); got != "" {
		t.Fatalf("too short to be lyrics, got %q", got)
	}
}

func TestLyricsEndpoint(t *testing.T) {
	var fetched string
	client := &http.Client{Transport: roundTrip(func(r *http.Request) (*http.Response, error) {
		if r.URL.Host == "music.youtube.com" {
			// No lyrics tab, so the endpoint falls back to subtitles.
			return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`{}`))}, nil
		}
		fetched = r.URL.String()
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(sampleVTT))}, nil
	})}
	f := &fakeRunner{resolve: []byte(`{"language":"ja","subtitles":{
		"de":[{"ext":"vtt","url":"https://sub.test/de"}],
		"en":[{"ext":"vtt","url":"https://sub.test/en"}],
		"ja":[{"ext":"srt","url":"https://sub.test/srt"},{"ext":"vtt","url":"https://sub.test/ja"}]}}`)}

	rec := do(t, newTestServer(f, client), "GET", "/api/youtube/lyrics/dQw4w9WgXcQ", "")
	if rec.Code != 200 || !strings.HasPrefix(decode(t, rec)["lyrics"].(string), "[00:18.64]") {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
	if fetched != "https://sub.test/ja" {
		t.Fatalf("should prefer the original language, fetched %s", fetched)
	}

	f.resolve = []byte(`{"subtitles":{},"automatic_captions":{"en":[{"ext":"vtt","url":"https://sub.test/auto"}]}}`)
	rec = do(t, newTestServer(f, client), "GET", "/api/youtube/lyrics/dQw4w9WgXcQ", "")
	if rec.Code != 404 {
		t.Fatalf("automatic captions must be ignored, got %d %s", rec.Code, rec.Body)
	}
}

// Each case is the shape of a real video's metadata.
func TestSungLanguage(t *testing.T) {
	for _, tc := range []struct {
		name, named, headline, description string
		subtitles                          []string
		want                               string
	}{
		{"named by YouTube", "ko-KR", "Love wins all", "", []string{"en", "ko"}, "ko"},
		{"Hangul title", "", "IU '이 별로부터' MV", "", []string{"en", "es", "id", "ko"}, "ko"},
		{"Hangul in the description only", "", "Blueming MV", "아이유 디지털 싱글 블루밍", []string{"en", "ko"}, "ko"},
		{"Han title, Japanese description", "", "群青", "公式ミュージックビデオはこちらからどうぞ", []string{"ja", "zh-Hant"}, "ja"},
		{"Han only", "", "告白氣球", "", []string{"en", "zh-Hant"}, "zh"},
		{"a kaomoji is not Japanese", "", "Hello", `¯\_(ツ)_/¯`, []string{"en", "ja"}, ""},
		{"one Latin language beside English", "", "Satu Bulan", "Lyrics:", []string{"en-x", "id-ID-y"}, "id"},
		{"other scripts are translations", "", "Despacito", "", []string{"en", "es", "es-ES-x", "ja"}, "es"},
		{"many translations of an English song", "", "Anti-Hero", "", []string{"de", "en", "fr", "ja", "zh-Hans"}, ""},
	} {
		if got := sungLanguage(tc.named, tc.headline, tc.description, tc.subtitles); got != tc.want {
			t.Errorf("%s: got %q, want %q", tc.name, got, tc.want)
		}
	}
}

func TestSubtitleURLReadsTheTitle(t *testing.T) {
	f := &fakeRunner{resolve: []byte(`{"language":null,"title":"이 별로부터","subtitles":{
		"en":[{"ext":"vtt","url":"https://sub.test/en"}],
		"ko":[{"ext":"vtt","url":"https://sub.test/ko"}]}}`)}
	got, err := (&YTDLP{Run: f.run}).SubtitleURL(t.Context(), "nP1xjFX86Po")
	if err != nil || got != "https://sub.test/ko" {
		t.Fatalf("got %q %v", got, err)
	}
}

func TestYTMusicLyricsEndpoint(t *testing.T) {
	timed := `{"a":[{"timedLyricsData":[
		{"lyricLine":"♪","cueRange":{"startTimeMilliseconds":"0"}},
		{"lyricLine":"one","cueRange":{"startTimeMilliseconds":"18870"}},
		{"lyricLine":"two","cueRange":{"startTimeMilliseconds":"22850"}},
		{"lyricLine":"three","cueRange":{"startTimeMilliseconds":"61005"}},
		{"lyricLine":"four","cueRange":{"startTimeMilliseconds":"70000"}}]}]}`
	plain := `{"musicDescriptionShelfRenderer":{"description":{"runs":[{"text":"one\r\ntwo"}]}}}`

	for _, tc := range []struct {
		browse, lyrics string
		synced         bool
	}{
		{timed, "[00:00.00]\n[00:18.87] one\n[00:22.85] two\n[01:01.00] three\n[01:10.00] four", true},
		{plain, "one\ntwo", false},
	} {
		client := &http.Client{Transport: roundTrip(func(r *http.Request) (*http.Response, error) {
			body := `{"tabs":[{"browseId":"MPREb_album"},{"browseId":"MPLYt_abc"}]}`
			if strings.HasSuffix(r.URL.Path, "/browse") {
				body = tc.browse
			}
			return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body))}, nil
		})}
		rec := do(t, newTestServer(&fakeRunner{}, client), "GET", "/api/youtube/lyrics/dQw4w9WgXcQ", "")
		body := decode(t, rec)
		if rec.Code != 200 || body["lyrics"] != tc.lyrics || body["synced"] != tc.synced || body["source"] != "youtube-music" {
			t.Fatalf("got %d %v", rec.Code, body)
		}
	}
}
