package api

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

const (
	maxBodyBytes           = 8 * 1024
	maxConcurrentDownloads = 3
	artworkTimeout         = 20 * time.Second
)

// Server serves the same /api routes as apps/day8/server/index.ts, so the
// unchanged web UI talks to Go instead of Node.
type Server struct {
	YT         *YTDLP
	HTTPClient *http.Client
	// Version is the app release, reported by /api/health.
	Version string

	activeDownloads atomic.Int32
	mux             *http.ServeMux
}

// NewServer wires the routes. client fetches artwork; nil uses a default
// client with a timeout.
func NewServer(yt *YTDLP, client *http.Client) *Server {
	if client == nil {
		client = &http.Client{Timeout: artworkTimeout}
	}
	s := &Server{YT: yt, HTTPClient: client, mux: http.NewServeMux()}
	s.mux.HandleFunc("GET /api/health", s.health)
	s.mux.HandleFunc("POST /api/youtube/resolve", s.resolve)
	s.mux.HandleFunc("POST /api/audio/import", s.importAudio)
	s.mux.HandleFunc("GET /api/youtube/audio/{videoId}", s.audio)
	s.mux.HandleFunc("GET /api/youtube/artwork/{videoId}", s.artwork)
	s.mux.HandleFunc("GET /api/youtube/lyrics/{videoId}", s.lyrics)
	s.mux.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusNotFound, errorBody("Endpoint not found."))
	})
	return s
}

// NewDefaultServer uses the yt-dlp binary from FindBinary and
// YTDLP_COOKIES_FILE, like the Node server did.
func NewDefaultServer() *Server {
	return NewServer(&YTDLP{
		Run:         ExecRunner(FindBinary()),
		CookiesFile: strings.TrimSpace(os.Getenv("YTDLP_COOKIES_FILE")),
	}, nil)
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) { s.mux.ServeHTTP(w, r) }

// Mount serves h for every path under prefix (e.g. "/api/library/"), so it is
// reachable wherever the server is: the window and the dev API alike.
func (s *Server) Mount(prefix string, h http.Handler) { s.mux.Handle(prefix, h) }

// Middleware sends /api/* to the Go server and everything else to next
// (the Wails asset server, or the Vite dev server in `wails3 dev`).
func (s *Server) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api" || strings.HasPrefix(r.URL.Path, "/api/") {
			s.ServeHTTP(w, r)
			return
		}
		next.ServeHTTP(w, r)
	})
}

type errorResponse struct {
	Error string `json:"error"`
}

func errorBody(msg string) errorResponse { return errorResponse{Error: msg} }

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":      true,
		"app":     "neiro",
		"version": s.Version,
		"ytdlp":   s.YT.Version(r.Context()),
	})
}

// readJSONBody reads at most maxBodyBytes and decodes it as an object.
func readJSONBody(r *http.Request) (map[string]any, int, string) {
	if r.ContentLength > maxBodyBytes {
		return nil, http.StatusRequestEntityTooLarge, "Request is too large."
	}
	raw, err := io.ReadAll(io.LimitReader(r.Body, maxBodyBytes+1))
	if err != nil {
		return nil, http.StatusBadRequest, "Could not read the request."
	}
	if len(raw) > maxBodyBytes {
		return nil, http.StatusRequestEntityTooLarge, "Request is too large."
	}
	var body map[string]any
	if err := json.Unmarshal(raw, &body); err != nil || body == nil {
		return nil, http.StatusBadRequest, "Body must be JSON with { url }."
	}
	return body, 0, ""
}

func (s *Server) resolve(w http.ResponseWriter, r *http.Request) {
	body, status, msg := readJSONBody(r)
	if status != 0 {
		writeJSON(w, status, errorBody(msg))
		return
	}
	link, err := SanitizeYoutubeURL(body["url"])
	if err != nil {
		writeJSON(w, http.StatusBadRequest, errorBody(err.Error()))
		return
	}
	target, err := s.YT.Resolve(r.Context(), link)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, errorBody(messageOr(err, "Could not read the YouTube link.")))
		return
	}
	writeJSON(w, http.StatusOK, target)
}

func (s *Server) importAudio(w http.ResponseWriter, r *http.Request) {
	body, status, msg := readJSONBody(r)
	if status != 0 {
		writeJSON(w, status, errorBody(msg))
		return
	}
	link, err := SanitizeYoutubeURL(body["url"])
	if err != nil {
		writeJSON(w, http.StatusBadRequest, errorBody(err.Error()))
		return
	}
	videoID, ok := ParseVideoID(link)
	if !ok {
		writeJSON(w, http.StatusBadRequest, errorBody("That link is not a YouTube video."))
		return
	}
	s.serveDownload(w, r, videoID, text(body["title"], 200))
}

func (s *Server) audio(w http.ResponseWriter, r *http.Request) {
	videoID, ok := SanitizeVideoID(r.PathValue("videoId"))
	if !ok {
		writeJSON(w, http.StatusBadRequest, errorBody("Invalid video ID."))
		return
	}
	s.serveDownload(w, r, videoID, truncate(strings.TrimSpace(r.URL.Query().Get("title")), 200))
}

var reUnavailableReason = regexp.MustCompile(`(?i)unavailable|removed by the uploader`)

type unavailableTrack struct {
	VideoID string  `json:"videoId"`
	URL     string  `json:"url"`
	Title   *string `json:"title"`
}

func (s *Server) serveDownload(w http.ResponseWriter, r *http.Request, videoID, title string) {
	if s.activeDownloads.Add(1) > maxConcurrentDownloads {
		s.activeDownloads.Add(-1)
		writeJSON(w, http.StatusTooManyRequests, errorBody("Another track is downloading. Try again shortly."))
		return
	}
	audio, err := s.YT.Download(r.Context(), videoID)
	s.activeDownloads.Add(-1)

	if err != nil {
		reason := messageOr(err, "Could not download the audio.")
		if reUnavailableReason.MatchString(reason) {
			track := unavailableTrack{
				VideoID: videoID,
				URL:     "https://www.youtube.com/watch?v=" + videoID,
			}
			if title != "" {
				track.Title = &title
			}
			writeJSON(w, http.StatusUnprocessableEntity, map[string]any{
				"code":  "VIDEO_UNAVAILABLE",
				"error": "This video is unavailable or was removed.",
				"track": track,
			})
			return
		}
		writeJSON(w, http.StatusBadGateway, errorBody(reason))
		return
	}
	defer audio.Cleanup()

	file, err := os.Open(audio.Path)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, errorBody("Could not read the downloaded audio."))
		return
	}
	defer file.Close()

	w.Header().Set("Content-Type", audio.MimeType)
	w.Header().Set("Content-Length", strconv.FormatInt(audio.SizeBytes, 10))
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)
	_, _ = io.Copy(w, file)
}

func (s *Server) artwork(w http.ResponseWriter, r *http.Request) {
	videoID, ok := SanitizeVideoID(r.PathValue("videoId"))
	if !ok {
		writeJSON(w, http.StatusBadRequest, errorBody("Invalid video ID."))
		return
	}
	for _, candidate := range ArtworkURLs(videoID) {
		data, contentType, err := s.fetchImage(r.Context(), candidate)
		if err != nil {
			if r.Context().Err() != nil {
				break
			}
			continue
		}
		w.Header().Set("Content-Type", contentType)
		w.Header().Set("Content-Length", strconv.Itoa(len(data)))
		w.Header().Set("Cache-Control", "public, max-age=86400")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(data)
		return
	}
	writeJSON(w, http.StatusNotFound, errorBody("No artwork found for this video."))
}

var errNotImage = errors.New("not an image")

func (s *Server) fetchImage(ctx context.Context, rawURL string) ([]byte, string, error) {
	if _, err := url.Parse(rawURL); err != nil {
		return nil, "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, "", err
	}
	resp, err := s.HTTPClient.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		return nil, "", errNotImage
	}
	contentType := resp.Header.Get("Content-Type")
	if !strings.HasPrefix(contentType, "image/") {
		return nil, "", errNotImage
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, MaxArtworkBytes+1))
	if err != nil {
		return nil, "", err
	}
	if len(data) == 0 || len(data) > MaxArtworkBytes {
		return nil, "", errNotImage
	}
	return data, contentType, nil
}

func messageOr(err error, fallback string) string {
	if err == nil || err.Error() == "" {
		return fallback
	}
	return err.Error()
}
