package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"log"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

const (
	maxSubtitleBytes = 512 * 1024
	// Fewer lines than this is a title card or a credit, not lyrics.
	minLyricLines = 4
)

// errNoLyrics means the video has no uploaded subtitles usable as lyrics.
var errNoLyrics = errors.New("This video has no subtitles to use as lyrics.")

type subtitleTrack struct {
	Ext string `json:"ext"`
	URL string `json:"url"`
}

// SubtitleURL returns the WebVTT address of the video's uploaded subtitles.
// Automatic captions are ignored: speech recognition is poor on singing.
func (y *YTDLP) SubtitleURL(ctx context.Context, videoID string) (string, error) {
	args := []string{
		"--dump-single-json", "--skip-download", "--no-playlist",
		"--no-warnings", "--no-progress",
		"--socket-timeout", "15", "--extractor-retries", "2",
	}
	args = append(args, y.cookieArgs()...)
	args = append(args, "https://www.youtube.com/watch?v="+videoID)

	result, err := y.Run(ctx, args, resolveTimeout, maxResolveStdout)
	if err != nil {
		return "", err
	}
	var info struct {
		Language    string                     `json:"language"`
		Title       string                     `json:"title"`
		Channel     string                     `json:"channel"`
		Description string                     `json:"description"`
		Subtitles   map[string][]subtitleTrack `json:"subtitles"`
	}
	if result.Code != 0 || json.Unmarshal(result.Stdout, &info) != nil {
		return "", errors.New(ExplainFailure(result, "Could not read the video's subtitles."))
	}

	languages := make([]string, 0, len(info.Subtitles))
	for language := range info.Subtitles {
		if language != "live_chat" {
			languages = append(languages, language)
		}
	}
	slices.Sort(languages)

	// The sung language first, then English, then whatever is there.
	original := sungLanguage(info.Language, info.Title+" "+info.Channel, info.Description, languages)
	rank := func(language string) int {
		switch baseLanguage(language) {
		case original:
			return 0
		case "en":
			return 1
		}
		return 2
	}
	slices.SortStableFunc(languages, func(a, b string) int { return rank(a) - rank(b) })

	for _, language := range languages {
		for _, track := range info.Subtitles[language] {
			if track.Ext == "vtt" && track.URL != "" {
				return track.URL, nil
			}
		}
	}
	return "", errNoLyrics
}

var (
	reCueStart   = regexp.MustCompile(`^(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})\s+-->`)
	reMarkup     = regexp.MustCompile(`<[^>]*>`)
	reAnnotation = regexp.MustCompile(`\[[^\]]*\]`)
	noteRemover  = strings.NewReplacer("♪", " ", "♫", " ", "♬", " ", "\u200b", "")
)

// VTTToLRC turns WebVTT subtitles into LRC, one line per cue. Music notes and
// annotations such as [Music] are removed. It returns "" when too little is
// left to be lyrics.
func VTTToLRC(vtt string) string {
	var out strings.Builder
	count := 0
	vtt = strings.ReplaceAll(vtt, "\r\n", "\n")
	for _, block := range strings.Split(vtt, "\n\n") {
		lines := strings.Split(strings.TrimSpace(block), "\n")
		for i, line := range lines {
			match := reCueStart.FindStringSubmatch(line)
			if match == nil {
				continue
			}
			text := reMarkup.ReplaceAllString(strings.Join(lines[i+1:], " "), "")
			text = noteRemover.Replace(reAnnotation.ReplaceAllString(html.UnescapeString(text), ""))
			if text = strings.Join(strings.Fields(text), " "); text == "" {
				break
			}
			hours, _ := strconv.Atoi(match[1]) // absent hours are 0
			minutes, _ := strconv.Atoi(match[2])
			fmt.Fprintf(&out, "[%02d:%s.%s] %s\n", hours*60+minutes, match[3], match[4][:2], text)
			count++
			break
		}
	}
	if count < minLyricLines {
		return ""
	}
	return strings.TrimSuffix(out.String(), "\n")
}

type lyricsResponse struct {
	Lyrics string `json:"lyrics"`
	Synced bool   `json:"synced"`
	// Source is "youtube-music" or "youtube" (video subtitles).
	Source string `json:"source"`
}

// lyrics prefers YouTube Music's lyrics and falls back to the video's subtitles.
func (s *Server) lyrics(w http.ResponseWriter, r *http.Request) {
	videoID, ok := SanitizeVideoID(r.PathValue("videoId"))
	if !ok {
		writeJSON(w, http.StatusBadRequest, errorBody("Invalid video ID."))
		return
	}
	if text, synced, err := s.ytMusicLyrics(r.Context(), videoID); err == nil {
		writeJSON(w, http.StatusOK, lyricsResponse{Lyrics: text, Synced: synced, Source: "youtube-music"})
		return
	} else if !errors.Is(err, errNoLyrics) {
		log.Printf("YouTube Music lyrics for %s: %v", videoID, err)
	}

	text, err := s.fetchSubtitleLyrics(r.Context(), videoID)
	switch {
	case errors.Is(err, errNoLyrics):
		writeJSON(w, http.StatusNotFound, errorBody("No lyrics on YouTube for this video."))
	case err != nil:
		writeJSON(w, http.StatusBadGateway, errorBody(messageOr(err, "Could not read the video's subtitles.")))
	default:
		writeJSON(w, http.StatusOK, lyricsResponse{Lyrics: text, Synced: true, Source: "youtube"})
	}
}

func (s *Server) fetchSubtitleLyrics(ctx context.Context, videoID string) (string, error) {
	address, err := s.YT.SubtitleURL(ctx, videoID)
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return "", err
	}
	resp, err := s.HTTPClient.Do(req)
	if err != nil {
		return "", errors.New("Could not download the video's subtitles.")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("YouTube refused the subtitles (%d).", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxSubtitleBytes))
	if err != nil {
		return "", errors.New("Could not download the video's subtitles.")
	}
	if text := VTTToLRC(string(data)); text != "" {
		return text, nil
	}
	return "", errNoLyrics
}
