// Package library keeps the Neiro library on disk: records (songs, artists,
// albums, playlists, lyrics, settings) in SQLite and audio/cover blobs as
// plain files next to it.
//
// Records are stored as the JSON documents the frontend already uses, so the
// TypeScript types in frontend/src/types.ts stay the single source of truth.
// Only the fields the database must enforce (ids, unique names) are columns.
package library

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

// Collection names, as used in /api/library/{collection}.
const (
	Songs     = "songs"
	Artists   = "artists"
	Albums    = "albums"
	Playlists = "playlists"
)

var collections = map[string]bool{Songs: true, Artists: true, Albums: true, Playlists: true}

// IsCollection reports whether name is a record collection.
func IsCollection(name string) bool { return collections[name] }

var keyPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

// ValidKey reports whether s is safe as a record id or blob key. Keys become
// file names, so anything else is rejected.
func ValidKey(s string) bool { return keyPattern.MatchString(s) }

var (
	ErrNotFound = errors.New("not found")
	ErrConflict = errors.New("a record with the same name already exists")
	ErrInvalid  = errors.New("invalid record")
)

const schema = `
CREATE TABLE IF NOT EXISTS songs (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS artists (
  id TEXT PRIMARY KEY,
  name_key TEXT NOT NULL UNIQUE,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS albums (
  id TEXT PRIMARY KEY,
  artist_id TEXT NOT NULL,
  title_key TEXT NOT NULL,
  data TEXT NOT NULL,
  UNIQUE (artist_id, title_key)
);
CREATE INDEX IF NOT EXISTS albums_by_artist ON albums (artist_id);
CREATE TABLE IF NOT EXISTS playlists (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lyrics (
  song_id TEXT PRIMARY KEY,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS blobs (
  key TEXT PRIMARY KEY,
  file TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
`

// Store is the on-disk library.
type Store struct {
	db       *sql.DB
	mediaDir string
}

// DefaultDir returns where the library lives: NEIRO_DATA_DIR if set,
// otherwise a folder named program in the platform's data location
// (~/.local/share/<program> on Linux, beside WebKit's own data for the same
// build, and the user config folder elsewhere). Release and development
// builds pass different names so they never share a library.
func DefaultDir(program string) (string, error) {
	if env := strings.TrimSpace(os.Getenv("NEIRO_DATA_DIR")); env != "" {
		return env, nil
	}
	if runtime.GOOS == "linux" {
		if xdg := strings.TrimSpace(os.Getenv("XDG_DATA_HOME")); filepath.IsAbs(xdg) {
			return filepath.Join(xdg, program), nil
		}
		home, err := os.UserHomeDir()
		if err != nil {
			return "", err
		}
		return filepath.Join(home, ".local", "share", program), nil
	}
	base, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(base, program), nil
}

// Open creates dir if needed and opens dir/library.db and dir/media.
func Open(dir string) (*Store, error) {
	mediaDir := filepath.Join(dir, "media")
	if err := os.MkdirAll(mediaDir, 0o755); err != nil {
		return nil, fmt.Errorf("create library folder: %w", err)
	}
	dsn := "file:" + filepath.ToSlash(filepath.Join(dir, "library.db")) +
		"?_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)&_pragma=foreign_keys(on)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	// One writer keeps SQLite free of "database is locked" errors.
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(schema); err != nil {
		db.Close()
		return nil, fmt.Errorf("create schema: %w", err)
	}
	return &Store{db: db, mediaDir: mediaDir}, nil
}

// Close closes the database.
func (s *Store) Close() error { return s.db.Close() }

// MediaDir is where blob files live.
func (s *Store) MediaDir() string { return s.mediaDir }

// List returns every record in a collection as raw JSON documents.
func (s *Store) List(collection string) ([]json.RawMessage, error) {
	if !IsCollection(collection) {
		return nil, ErrInvalid
	}
	rows, err := s.db.Query("SELECT data FROM " + collection + " ORDER BY rowid")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []json.RawMessage{}
	for rows.Next() {
		var data string
		if err := rows.Scan(&data); err != nil {
			return nil, err
		}
		out = append(out, json.RawMessage(data))
	}
	return out, rows.Err()
}

// Count returns the number of records in a collection.
func (s *Store) Count(collection string) (int, error) {
	if !IsCollection(collection) {
		return 0, ErrInvalid
	}
	var n int
	err := s.db.QueryRow("SELECT COUNT(*) FROM " + collection).Scan(&n)
	return n, err
}

func stringField(doc map[string]any, key string) string {
	v, _ := doc[key].(string)
	return v
}

// Put inserts or replaces a record. The document's "id" must equal id.
func (s *Store) Put(collection, id string, raw []byte) error {
	if !IsCollection(collection) || !ValidKey(id) {
		return ErrInvalid
	}
	var doc map[string]any
	if err := json.Unmarshal(raw, &doc); err != nil || doc == nil {
		return ErrInvalid
	}
	if stringField(doc, "id") != id {
		return ErrInvalid
	}
	data, err := json.Marshal(doc)
	if err != nil {
		return ErrInvalid
	}

	switch collection {
	case Artists:
		nameKey := stringField(doc, "nameKey")
		if nameKey == "" {
			return ErrInvalid
		}
		_, err = s.db.Exec(`INSERT INTO artists (id, name_key, data) VALUES (?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET name_key = excluded.name_key, data = excluded.data`,
			id, nameKey, string(data))
	case Albums:
		artistID, titleKey := stringField(doc, "artistId"), stringField(doc, "titleKey")
		if artistID == "" || titleKey == "" {
			return ErrInvalid
		}
		_, err = s.db.Exec(`INSERT INTO albums (id, artist_id, title_key, data) VALUES (?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET artist_id = excluded.artist_id,
			  title_key = excluded.title_key, data = excluded.data`,
			id, artistID, titleKey, string(data))
	default:
		_, err = s.db.Exec(`INSERT INTO `+collection+` (id, data) VALUES (?, ?)
			ON CONFLICT(id) DO UPDATE SET data = excluded.data`, id, string(data))
	}
	if err != nil && strings.Contains(err.Error(), "UNIQUE constraint failed") {
		return ErrConflict
	}
	return err
}

// Delete removes a record. Deleting a missing record is not an error.
func (s *Store) Delete(collection, id string) error {
	if !IsCollection(collection) || !ValidKey(id) {
		return ErrInvalid
	}
	_, err := s.db.Exec("DELETE FROM "+collection+" WHERE id = ?", id)
	return err
}

// GetLyrics returns the lyrics document for a song.
func (s *Store) GetLyrics(songID string) (json.RawMessage, error) {
	if !ValidKey(songID) {
		return nil, ErrInvalid
	}
	var data string
	err := s.db.QueryRow("SELECT data FROM lyrics WHERE song_id = ?", songID).Scan(&data)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return json.RawMessage(data), err
}

// PutLyrics stores lyrics; the document's "songId" must equal songID.
func (s *Store) PutLyrics(songID string, raw []byte) error {
	if !ValidKey(songID) {
		return ErrInvalid
	}
	var doc map[string]any
	if err := json.Unmarshal(raw, &doc); err != nil || stringField(doc, "songId") != songID {
		return ErrInvalid
	}
	data, _ := json.Marshal(doc)
	_, err := s.db.Exec(`INSERT INTO lyrics (song_id, data) VALUES (?, ?)
		ON CONFLICT(song_id) DO UPDATE SET data = excluded.data`, songID, string(data))
	return err
}

// DeleteLyrics removes a song's lyrics.
func (s *Store) DeleteLyrics(songID string) error {
	if !ValidKey(songID) {
		return ErrInvalid
	}
	_, err := s.db.Exec("DELETE FROM lyrics WHERE song_id = ?", songID)
	return err
}

// GetSetting returns a settings document by key.
func (s *Store) GetSetting(key string) (json.RawMessage, error) {
	if !ValidKey(key) {
		return nil, ErrInvalid
	}
	var data string
	err := s.db.QueryRow("SELECT data FROM settings WHERE key = ?", key).Scan(&data)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return json.RawMessage(data), err
}

// PutSetting stores any JSON value under key.
func (s *Store) PutSetting(key string, raw []byte) error {
	if !ValidKey(key) || !json.Valid(raw) {
		return ErrInvalid
	}
	_, err := s.db.Exec(`INSERT INTO settings (key, data) VALUES (?, ?)
		ON CONFLICT(key) DO UPDATE SET data = excluded.data`, key, string(raw))
	return err
}

// BlobInfo describes a stored blob file.
type BlobInfo struct {
	Key       string
	Path      string
	Mime      string
	Size      int64
	CreatedAt time.Time
}

var extByMime = map[string]string{
	"audio/mp4":    ".m4a",
	"audio/x-m4a":  ".m4a",
	"audio/mpeg":   ".mp3",
	"audio/ogg":    ".ogg",
	"audio/opus":   ".opus",
	"audio/webm":   ".webm",
	"audio/flac":   ".flac",
	"audio/x-flac": ".flac",
	"audio/wav":    ".wav",
	"audio/x-wav":  ".wav",
	"image/jpeg":   ".jpg",
	"image/png":    ".png",
	"image/webp":   ".webp",
	"image/gif":    ".gif",
}

func cleanMime(mime string) string {
	mime = strings.ToLower(strings.TrimSpace(strings.SplitN(mime, ";", 2)[0]))
	if mime == "" {
		return "application/octet-stream"
	}
	return mime
}

// PutBlob writes body (at most maxBytes) to a file and records it. An
// existing blob with the same key is replaced.
func (s *Store) PutBlob(key, mime string, body io.Reader, maxBytes int64) (BlobInfo, error) {
	if !ValidKey(key) {
		return BlobInfo{}, ErrInvalid
	}
	mime = cleanMime(mime)
	file := key + extByMime[mime]

	// Write to a temp file first so a failed upload never leaves half a song.
	tmp, err := os.CreateTemp(s.mediaDir, ".upload-*")
	if err != nil {
		return BlobInfo{}, err
	}
	tmpPath := tmp.Name()
	defer os.Remove(tmpPath)

	n, err := io.Copy(tmp, io.LimitReader(body, maxBytes+1))
	if closeErr := tmp.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return BlobInfo{}, err
	}
	if n > maxBytes {
		return BlobInfo{}, ErrTooLarge
	}

	old, oldErr := s.GetBlob(key)
	final := filepath.Join(s.mediaDir, file)
	if err := os.Rename(tmpPath, final); err != nil {
		return BlobInfo{}, err
	}
	now := time.Now()
	if _, err := s.db.Exec(`INSERT INTO blobs (key, file, mime, size, created_at) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(key) DO UPDATE SET file = excluded.file, mime = excluded.mime,
		  size = excluded.size, created_at = excluded.created_at`,
		key, file, mime, n, now.UnixMilli()); err != nil {
		os.Remove(final)
		return BlobInfo{}, err
	}
	if oldErr == nil && old.Path != final {
		os.Remove(old.Path)
	}
	return BlobInfo{Key: key, Path: final, Mime: mime, Size: n, CreatedAt: now}, nil
}

// ErrTooLarge is returned when a blob exceeds the size limit.
var ErrTooLarge = errors.New("file is too large")

// GetBlob looks up a blob's file.
func (s *Store) GetBlob(key string) (BlobInfo, error) {
	if !ValidKey(key) {
		return BlobInfo{}, ErrInvalid
	}
	var file, mime string
	var size, created int64
	err := s.db.QueryRow("SELECT file, mime, size, created_at FROM blobs WHERE key = ?", key).
		Scan(&file, &mime, &size, &created)
	if errors.Is(err, sql.ErrNoRows) {
		return BlobInfo{}, ErrNotFound
	}
	if err != nil {
		return BlobInfo{}, err
	}
	return BlobInfo{
		Key: key, Path: filepath.Join(s.mediaDir, filepath.Base(file)), Mime: mime,
		Size: size, CreatedAt: time.UnixMilli(created),
	}, nil
}

// DeleteBlob removes a blob and its file. A missing blob is not an error.
func (s *Store) DeleteBlob(key string) error {
	info, err := s.GetBlob(key)
	if errors.Is(err, ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	if _, err := s.db.Exec("DELETE FROM blobs WHERE key = ?", key); err != nil {
		return err
	}
	if err := os.Remove(info.Path); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}
