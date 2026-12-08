package api

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
)

// YouTube Music's own lyrics, through the unofficial API its apps use. Google
// can change it at any time; a failure here falls back to video subtitles.
const (
	ytMusicAPI      = "https://music.youtube.com/youtubei/v1/"
	maxYTMusicBytes = 4 * 1024 * 1024
)

// Only the Android client receives timestamps. If lyrics stop being synced,
// raising its version is the first thing to try.
var (
	ytMusicWeb     = map[string]string{"clientName": "WEB_REMIX", "clientVersion": "1.20261201.01.00", "hl": "en"}
	ytMusicAndroid = map[string]string{"clientName": "ANDROID_MUSIC", "clientVersion": "7.21.50", "hl": "en"}
)

func (s *Server) ytMusicCall(ctx context.Context, endpoint string, client, params map[string]string) (any, error) {
	body := map[string]any{"context": map[string]any{"client": client}}
	for key, value := range params {
		body[key] = value
	}
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, ytMusicAPI+endpoint+"?prettyPrint=false", bytes.NewReader(raw))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", "https://music.youtube.com")
	req.Header.Set("User-Agent", "Mozilla/5.0")

	resp, err := s.HTTPClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("YouTube Music answered %d", resp.StatusCode)
	}
	var out any
	err = json.NewDecoder(io.LimitReader(resp.Body, maxYTMusicBytes)).Decode(&out)
	return out, err
}

// findValue returns the first value under key, at any depth, that accept takes.
// The responses nest deeply in renderer objects that change often.
func findValue(node any, key string, accept func(any) bool) (any, bool) {
	switch typed := node.(type) {
	case map[string]any:
		if value, ok := typed[key]; ok && accept(value) {
			return value, true
		}
		for _, child := range typed {
			if value, ok := findValue(child, key, accept); ok {
				return value, true
			}
		}
	case []any:
		for _, child := range typed {
			if value, ok := findValue(child, key, accept); ok {
				return value, true
			}
		}
	}
	return nil, false
}

// ytMusicLyrics returns LRC (synced) or plain text. It returns errNoLyrics when
// YouTube Music has none for the video.
func (s *Server) ytMusicLyrics(ctx context.Context, videoID string) (text string, synced bool, err error) {
	next, err := s.ytMusicCall(ctx, "next", ytMusicWeb, map[string]string{"videoId": videoID})
	if err != nil {
		return "", false, err
	}
	// The lyrics tab is the page whose ID starts with MPLY.
	page, ok := findValue(next, "browseId", func(v any) bool {
		id, isText := v.(string)
		return isText && strings.HasPrefix(id, "MPLY")
	})
	if !ok {
		return "", false, errNoLyrics
	}
	lyrics, err := s.ytMusicCall(ctx, "browse", ytMusicAndroid, map[string]string{"browseId": page.(string)})
	if err != nil {
		return "", false, err
	}

	isList := func(v any) bool { _, ok := v.([]any); return ok }
	if lines, ok := findValue(lyrics, "timedLyricsData", isList); ok {
		if lrc := timedToLRC(lines.([]any)); lrc != "" {
			return lrc, true, nil
		}
	}
	isObject := func(v any) bool { _, ok := v.(map[string]any); return ok }
	if shelf, ok := findValue(lyrics, "musicDescriptionShelfRenderer", isObject); ok {
		if plain := runsText(shelf.(map[string]any)["description"]); plain != "" {
			return plain, false, nil
		}
	}
	return "", false, errNoLyrics
}

// timedToLRC keeps empty lines, which mark instrumental breaks.
func timedToLRC(lines []any) string {
	var out []string
	sung := 0
	for _, item := range lines {
		line, _ := item.(map[string]any)
		cue, _ := line["cueRange"].(map[string]any)
		start, _ := cue["startTimeMilliseconds"].(string)
		ms, err := strconv.Atoi(start)
		if err != nil || ms < 0 {
			continue
		}
		words, _ := line["lyricLine"].(string)
		words = strings.Join(strings.Fields(noteRemover.Replace(words)), " ")
		if words != "" {
			sung++
		}
		out = append(out, strings.TrimSpace(fmt.Sprintf("[%02d:%02d.%02d] %s", ms/60000, ms/1000%60, ms%1000/10, words)))
	}
	if sung < minLyricLines {
		return ""
	}
	return strings.Join(out, "\n")
}

// runsText joins YouTube's {"runs":[{"text":…}]} text object.
func runsText(node any) string {
	object, _ := node.(map[string]any)
	runs, _ := object["runs"].([]any)
	var out strings.Builder
	for _, item := range runs {
		run, _ := item.(map[string]any)
		part, _ := run["text"].(string)
		out.WriteString(part)
	}
	return strings.TrimSpace(strings.ReplaceAll(out.String(), "\r\n", "\n"))
}
