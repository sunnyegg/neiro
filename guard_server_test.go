//go:build server

package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestGuardAPIBlocksCrossOriginWrites(t *testing.T) {
	reached := 0
	h := guardAPI(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		reached++
		w.WriteHeader(http.StatusNoContent)
	}))

	cases := []struct {
		name    string
		method  string
		headers map[string]string
		want    int
	}{
		{"cross-site write", "PUT", map[string]string{"Sec-Fetch-Site": "cross-site"}, http.StatusForbidden},
		{"foreign origin delete", "DELETE", map[string]string{"Origin": "https://evil.example"}, http.StatusForbidden},
		{"same-origin write", "PUT", map[string]string{"Sec-Fetch-Site": "same-origin"}, http.StatusNoContent},
		{"own origin write", "PUT", map[string]string{"Origin": "http://localhost:8080"}, http.StatusNoContent},
		{"cross-site read", "GET", map[string]string{"Sec-Fetch-Site": "cross-site"}, http.StatusNoContent},
	}
	for _, c := range cases {
		req := httptest.NewRequest(c.method, "http://localhost:8080/api/library/songs/s1", strings.NewReader(`{"id":"s1"}`))
		for k, v := range c.headers {
			req.Header.Set(k, v)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != c.want {
			t.Errorf("%s: got %d, want %d", c.name, rec.Code, c.want)
		}
	}
	if reached != 3 {
		t.Errorf("handler reached %d times, want 3", reached)
	}
}
