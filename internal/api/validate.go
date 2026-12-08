// Package api is the Go port of apps/day8/server: yt-dlp backed import
// endpoints served to the Neiro webview through the Wails asset server.
//
// This file holds the pure logic (input sanitising and yt-dlp output parsing)
// so it can be tested without running yt-dlp or touching the network.
package api

import (
	"encoding/json"
	"errors"
	"math"
	"net/url"
	"regexp"
	"strings"
)

const (
	MaxTracks           = 200
	MaxAudioBytes       = 80 * 1024 * 1024
	MaxArtworkBytes     = 5 * 1024 * 1024
	MaxURLLength        = 400
	MaxTrackDurationSec = 30 * 60
)

var videoIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)

var allowedHosts = map[string]bool{
	"youtube.com":          true,
	"m.youtube.com":        true,
	"music.youtube.com":    true,
	"youtu.be":             true,
	"youtube-nocookie.com": true,
}

var skippedTitles = map[string]bool{
	"Private video":   true,
	"Deleted video":   true,
	"[Private video]": true,
	"[Deleted video]": true,
}

// ResolvedTrack mirrors the `ResolvedTrack` type the frontend expects.
type ResolvedTrack struct {
	VideoID     string `json:"videoId"`
	Title       string `json:"title"`
	Artist      string `json:"artist"`
	Album       string `json:"album"`
	DurationSec *int   `json:"durationSec"`
}

// ResolvedTarget is the `/api/youtube/resolve` response body.
type ResolvedTarget struct {
	Title     string          `json:"title"`
	Kind      string          `json:"kind"`
	Truncated bool            `json:"truncated"`
	Items     []ResolvedTrack `json:"items"`
}

// SanitizeVideoID returns the trimmed ID when it is 11 YouTube-alphabet chars.
func SanitizeVideoID(input any) (string, bool) {
	s, ok := input.(string)
	if !ok {
		return "", false
	}
	s = strings.TrimSpace(s)
	if !videoIDPattern.MatchString(s) {
		return "", false
	}
	return s, true
}

// SanitizeYoutubeURL accepts only http(s) YouTube/YouTube Music links and
// returns them without a fragment.
func SanitizeYoutubeURL(input any) (string, error) {
	s, ok := input.(string)
	if !ok || strings.TrimSpace(s) == "" {
		return "", errors.New("Empty link.")
	}
	value := strings.TrimSpace(s)
	if len(value) > MaxURLLength {
		return "", errors.New("Link is too long.")
	}
	if !strings.HasPrefix(value, "http") {
		value = "https://" + value
	}
	parsed, err := url.Parse(value)
	if err != nil || parsed.Host == "" {
		return "", errors.New("Could not read the link.")
	}
	if parsed.Scheme != "https" && parsed.Scheme != "http" {
		return "", errors.New("Only http/https links are supported.")
	}
	host := strings.TrimPrefix(strings.ToLower(parsed.Hostname()), "www.")
	if !allowedHosts[host] {
		return "", errors.New("Link is not from YouTube or YouTube Music.")
	}
	parsed.Fragment = ""
	parsed.RawFragment = ""
	return truncate(parsed.String(), MaxURLLength), nil
}

// ParseVideoID extracts a video ID from the YouTube link shapes the web app
// accepts (port of src/lib/youtube.ts parseVideoId).
func ParseVideoID(input string) (string, bool) {
	value := strings.TrimSpace(input)
	if value == "" {
		return "", false
	}
	if videoIDPattern.MatchString(value) {
		return value, true
	}
	if !strings.HasPrefix(value, "http") {
		value = "https://" + value
	}
	u, err := url.Parse(value)
	if err != nil {
		return "", false
	}
	host := strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
	switch host {
	case "youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be":
	default:
		return "", false
	}
	segments := splitPath(u.Path)
	if host == "youtu.be" {
		if len(segments) > 0 && videoIDPattern.MatchString(segments[0]) {
			return segments[0], true
		}
		return "", false
	}
	if v := u.Query().Get("v"); videoIDPattern.MatchString(v) {
		return v, true
	}
	if len(segments) >= 2 {
		switch strings.ToLower(segments[0]) {
		case "shorts", "embed", "live", "v":
			if videoIDPattern.MatchString(segments[1]) {
				return segments[1], true
			}
		}
	}
	return "", false
}

func splitPath(p string) []string {
	var out []string
	for _, part := range strings.Split(p, "/") {
		if part != "" {
			out = append(out, part)
		}
	}
	return out
}

// truncate cuts s to at most max runes.
func truncate(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max])
}

func text(value any, max int) string {
	s, ok := value.(string)
	if !ok {
		return ""
	}
	return truncate(strings.TrimSpace(s), max)
}

var topicSuffix = regexp.MustCompile(`(?i)\s*-\s*Topic$`)

// CleanArtist strips the " - Topic" suffix of auto-generated music channels.
func CleanArtist(value any) string {
	return strings.TrimSpace(topicSuffix.ReplaceAllString(text(value, 120), ""))
}

// firstPresent mimics `a ?? b ?? c` over JSON object keys.
func firstPresent(entry map[string]any, keys ...string) any {
	for _, key := range keys {
		if v, ok := entry[key]; ok && v != nil {
			return v
		}
	}
	return nil
}

func toTrack(entry map[string]any) (ResolvedTrack, bool) {
	id, ok := SanitizeVideoID(entry["id"])
	if !ok {
		return ResolvedTrack{}, false
	}
	title := text(entry["title"], 200)
	if title == "" || skippedTitles[title] {
		return ResolvedTrack{}, false
	}
	if entry["live_status"] == "is_live" || entry["is_live"] == true {
		return ResolvedTrack{}, false
	}
	var duration *int
	if d, ok := entry["duration"].(float64); ok && d > 0 && !math.IsInf(d, 0) && !math.IsNaN(d) {
		rounded := int(math.Floor(d + 0.5)) // JS Math.round
		duration = &rounded
	}
	return ResolvedTrack{
		VideoID:     id,
		Title:       title,
		Artist:      CleanArtist(firstPresent(entry, "artist", "creator", "uploader", "channel")),
		Album:       text(entry["album"], 120),
		DurationSec: duration,
	}, true
}

// ParseResolveJSON turns `yt-dlp --flat-playlist --dump-single-json` output
// into a list of importable tracks.
func ParseResolveJSON(raw []byte) (ResolvedTarget, error) {
	var data any
	if err := json.Unmarshal(raw, &data); err != nil {
		return ResolvedTarget{}, errors.New("yt-dlp returned unreadable data.")
	}
	root, ok := data.(map[string]any)
	if !ok {
		return ResolvedTarget{}, errors.New("yt-dlp returned an unknown payload.")
	}

	title := text(root["title"], 120)
	if title == "" {
		title = "YouTube Music"
	}

	entries, isList := root["entries"].([]any)
	if !isList {
		single, ok := toTrack(root)
		if !ok {
			return ResolvedTarget{}, errors.New("This link has no importable tracks.")
		}
		return ResolvedTarget{Title: single.Title, Kind: "track", Items: []ResolvedTrack{single}}, nil
	}

	items := make([]ResolvedTrack, 0, len(entries))
	for _, raw := range entries {
		entry, ok := raw.(map[string]any)
		if !ok {
			continue
		}
		if track, ok := toTrack(entry); ok {
			items = append(items, track)
		}
	}
	if len(items) == 0 {
		return ResolvedTarget{}, errors.New("This playlist has no importable tracks.")
	}
	// YouTube Music names an album's playlist "Album - <title>" and leaves the
	// album off each track.
	if album, ok := strings.CutPrefix(title, "Album - "); ok {
		for i := range items {
			if items[i].Album == "" {
				items[i].Album = strings.TrimSpace(album)
			}
		}
	}
	truncated := len(items) > MaxTracks
	if truncated {
		items = items[:MaxTracks]
	}
	return ResolvedTarget{Title: title, Kind: "playlist", Truncated: truncated, Items: items}, nil
}

// ArtworkURLs lists YouTube CDN cover candidates, highest resolution first.
func ArtworkURLs(videoID string) []string {
	id, ok := SanitizeVideoID(videoID)
	if !ok {
		return nil
	}
	return []string{
		"https://i.ytimg.com/vi/" + id + "/maxresdefault.jpg",
		"https://i.ytimg.com/vi/" + id + "/sddefault.jpg",
		"https://i.ytimg.com/vi/" + id + "/hqdefault.jpg",
	}
}

// MimeForExtension maps a yt-dlp output extension to a Content-Type.
func MimeForExtension(ext string) string {
	switch strings.ToLower(ext) {
	case "m4a", "mp4", "aac":
		return "audio/mp4"
	case "webm":
		return "audio/webm"
	case "opus", "ogg", "oga":
		return "audio/ogg"
	case "mp3":
		return "audio/mpeg"
	case "flac":
		return "audio/flac"
	case "wav":
		return "audio/wav"
	default:
		return "application/octet-stream"
	}
}
