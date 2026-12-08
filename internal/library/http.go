package library

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
)

const (
	// MaxBlobBytes caps one stored file (audio or cover). Uploads are 80 MB
	// at most; the extra room covers container overhead.
	MaxBlobBytes   = 100 * 1024 * 1024
	maxRecordBytes = 1024 * 1024
)

// Handler serves the library over /api/library/... for the webview.
//
//	GET    /api/library/{collection}            all records (JSON array)
//	PUT    /api/library/{collection}/{id}       insert or replace a record
//	DELETE /api/library/{collection}/{id}
//	GET|PUT|DELETE /api/library/lyrics/{songId}
//	GET|PUT        /api/library/settings/{key}
//	GET|PUT|DELETE /api/library/blobs/{key}     raw file, Range supported
type Handler struct {
	Store *Store
	mux   *http.ServeMux
}

// NewHandler wires the routes.
func NewHandler(store *Store) *Handler {
	h := &Handler{Store: store, mux: http.NewServeMux()}
	h.mux.HandleFunc("GET /api/library/lyrics/{songId}", h.getLyrics)
	h.mux.HandleFunc("PUT /api/library/lyrics/{songId}", h.putLyrics)
	h.mux.HandleFunc("DELETE /api/library/lyrics/{songId}", h.deleteLyrics)
	h.mux.HandleFunc("GET /api/library/settings/{key}", h.getSetting)
	h.mux.HandleFunc("PUT /api/library/settings/{key}", h.putSetting)
	h.mux.HandleFunc("GET /api/library/blobs/{key}", h.getBlob)
	h.mux.HandleFunc("PUT /api/library/blobs/{key}", h.putBlob)
	h.mux.HandleFunc("DELETE /api/library/blobs/{key}", h.deleteBlob)
	h.mux.HandleFunc("GET /api/library/{collection}", h.list)
	h.mux.HandleFunc("PUT /api/library/{collection}/{id}", h.put)
	h.mux.HandleFunc("DELETE /api/library/{collection}/{id}", h.delete)
	return h
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) { h.mux.ServeHTTP(w, r) }

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeRaw(w http.ResponseWriter, raw []byte) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(raw)
}

func writeError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "Not found."})
	case errors.Is(err, ErrInvalid):
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid request."})
	case errors.Is(err, ErrConflict):
		writeJSON(w, http.StatusConflict, map[string]string{"error": "A record with the same name already exists."})
	case errors.Is(err, ErrTooLarge):
		writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "File is larger than 100 MB."})
	default:
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not save to the library on this computer."})
	}
}

func readRecord(r *http.Request) ([]byte, error) {
	raw, err := io.ReadAll(io.LimitReader(r.Body, maxRecordBytes+1))
	if err != nil {
		return nil, ErrInvalid
	}
	if len(raw) > maxRecordBytes {
		return nil, ErrTooLarge
	}
	return raw, nil
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	collection := r.PathValue("collection")
	if !IsCollection(collection) {
		writeError(w, ErrNotFound)
		return
	}
	docs, err := h.Store.List(collection)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, docs)
}

func (h *Handler) put(w http.ResponseWriter, r *http.Request) {
	raw, err := readRecord(r)
	if err == nil {
		err = h.Store.Put(r.PathValue("collection"), r.PathValue("id"), raw)
	}
	if err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) delete(w http.ResponseWriter, r *http.Request) {
	if err := h.Store.Delete(r.PathValue("collection"), r.PathValue("id")); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) getLyrics(w http.ResponseWriter, r *http.Request) {
	raw, err := h.Store.GetLyrics(r.PathValue("songId"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeRaw(w, raw)
}

func (h *Handler) putLyrics(w http.ResponseWriter, r *http.Request) {
	raw, err := readRecord(r)
	if err == nil {
		err = h.Store.PutLyrics(r.PathValue("songId"), raw)
	}
	if err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) deleteLyrics(w http.ResponseWriter, r *http.Request) {
	if err := h.Store.DeleteLyrics(r.PathValue("songId")); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) getSetting(w http.ResponseWriter, r *http.Request) {
	raw, err := h.Store.GetSetting(r.PathValue("key"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeRaw(w, raw)
}

func (h *Handler) putSetting(w http.ResponseWriter, r *http.Request) {
	raw, err := readRecord(r)
	if err == nil {
		err = h.Store.PutSetting(r.PathValue("key"), raw)
	}
	if err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) getBlob(w http.ResponseWriter, r *http.Request) {
	info, err := h.Store.GetBlob(r.PathValue("key"))
	if err != nil {
		writeError(w, err)
		return
	}
	file, err := os.Open(info.Path)
	if err != nil {
		writeError(w, ErrNotFound)
		return
	}
	defer file.Close()
	w.Header().Set("Content-Type", info.Mime)
	w.Header().Set("Cache-Control", "no-store")
	// ServeContent handles Range requests, so audio can seek.
	http.ServeContent(w, r, "", info.CreatedAt, file)
}

func (h *Handler) putBlob(w http.ResponseWriter, r *http.Request) {
	if r.ContentLength > MaxBlobBytes {
		writeError(w, ErrTooLarge)
		return
	}
	info, err := h.Store.PutBlob(r.PathValue("key"), r.Header.Get("Content-Type"), r.Body, MaxBlobBytes)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"key": info.Key, "size": info.Size})
}

func (h *Handler) deleteBlob(w http.ResponseWriter, r *http.Request) {
	if err := h.Store.DeleteBlob(r.PathValue("key")); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
