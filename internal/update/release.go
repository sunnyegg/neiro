// Package update finds a newer Neiro release on GitHub and, where the app came
// from the .deb, downloads and installs it.
package update

import (
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	"crypto/x509"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

const (
	// LatestURL is GitHub's answer for the newest published release.
	LatestURL = "https://api.github.com/repos/sunnyegg/neiro/releases/latest"
	// PageURL is where a release can be downloaded by hand.
	PageURL = "https://github.com/sunnyegg/neiro/releases/latest"

	maxChecksumBytes = 64 << 10
	maxPackageBytes  = 500 << 20
)

// Release is a published version and the address of each of its files.
type Release struct {
	Version string
	Notes   string
	assets  map[string]string
}

func fetch(ctx context.Context, client *http.Client, url string) (*http.Response, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	request.Header.Set("User-Agent", "neiro")
	response, err := client.Do(request)
	if err != nil {
		return nil, err
	}
	if response.StatusCode != http.StatusOK {
		_ = response.Body.Close()
		return nil, fmt.Errorf("GitHub answered %s", response.Status)
	}
	return response, nil
}

// Latest reads the newest release from url, which is LatestURL outside tests.
func Latest(ctx context.Context, client *http.Client, url string) (Release, error) {
	response, err := fetch(ctx, client, url)
	if err != nil {
		return Release{}, err
	}
	defer func() { _ = response.Body.Close() }()
	var body struct {
		Tag    string `json:"tag_name"`
		Notes  string `json:"body"`
		Assets []struct {
			Name string `json:"name"`
			URL  string `json:"browser_download_url"`
		} `json:"assets"`
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&body); err != nil {
		return Release{}, err
	}
	release := Release{Version: strings.TrimPrefix(body.Tag, "v"), Notes: body.Notes, assets: map[string]string{}}
	for _, asset := range body.Assets {
		release.assets[asset.Name] = asset.URL
	}
	return release, nil
}

func parseVersion(version string) ([3]int, bool) {
	var numbers [3]int
	parts := strings.Split(version, ".")
	if len(parts) != len(numbers) {
		return numbers, false
	}
	for i, part := range parts {
		n, err := strconv.Atoi(part)
		if err != nil || n < 0 {
			return numbers, false
		}
		numbers[i] = n
	}
	return numbers, true
}

// Newer reports whether latest is a later X.Y.Z version than current.
func Newer(current, latest string) bool {
	a, okA := parseVersion(current)
	b, okB := parseVersion(latest)
	if !okA || !okB {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return b[i] > a[i]
		}
	}
	return false
}

// ParsePublicKey reads the PEM ed25519 key releases are signed with.
func ParsePublicKey(data []byte) (ed25519.PublicKey, error) {
	block, _ := pem.Decode(data)
	if block == nil {
		return nil, errors.New("the release key is not PEM")
	}
	parsed, err := x509.ParsePKIXPublicKey(block.Bytes)
	if err != nil {
		return nil, err
	}
	key, ok := parsed.(ed25519.PublicKey)
	if !ok {
		return nil, fmt.Errorf("the release key is a %T", parsed)
	}
	return key, nil
}

// PackageName is the .deb of a version. It carries the version, so an older
// release that was signed too cannot be passed off as this one.
func PackageName(version string) string { return "neiro-" + version + "-linux-amd64.deb" }

// Download puts the signed checksums and the .deb of release into dir, and
// fails unless the signature and the .deb's checksum hold. progress is told how
// much of the .deb has arrived, in percent.
func Download(ctx context.Context, client *http.Client, release Release, key ed25519.PublicKey, dir string, progress func(int)) error {
	sums, err := download(ctx, client, release, "SHA256SUMS", dir, maxChecksumBytes, nil)
	if err != nil {
		return err
	}
	signature, err := download(ctx, client, release, "SHA256SUMS.sig", dir, maxChecksumBytes, nil)
	if err != nil {
		return err
	}
	list, err := os.ReadFile(sums.path)
	if err != nil {
		return err
	}
	sig, err := os.ReadFile(signature.path)
	if err != nil {
		return err
	}
	if !ed25519.Verify(key, list, sig) {
		return errors.New("the release is not signed with Neiro's key")
	}
	name := PackageName(release.Version)
	want := checksumOf(string(list), name)
	if want == "" {
		return fmt.Errorf("the release lists no checksum for %s", name)
	}
	deb, err := download(ctx, client, release, name, dir, maxPackageBytes, progress)
	if err != nil {
		return err
	}
	if deb.sha256 != want {
		return errors.New("the download does not match its checksum")
	}
	return nil
}

// checksumOf finds name in sha256sum output.
func checksumOf(list, name string) string {
	for line := range strings.Lines(list) {
		fields := strings.Fields(line)
		if len(fields) == 2 && strings.TrimPrefix(fields[1], "*") == name {
			return fields[0]
		}
	}
	return ""
}

type downloaded struct {
	path   string
	sha256 string
}

func download(ctx context.Context, client *http.Client, release Release, name, dir string, limit int64, progress func(int)) (downloaded, error) {
	url, ok := release.assets[name]
	if !ok {
		return downloaded{}, fmt.Errorf("the release has no %s", name)
	}
	response, err := fetch(ctx, client, url)
	if err != nil {
		return downloaded{}, fmt.Errorf("download %s: %w", name, err)
	}
	defer func() { _ = response.Body.Close() }()

	path := filepath.Join(dir, name)
	file, err := os.Create(path)
	if err != nil {
		return downloaded{}, err
	}
	hash := sha256.New()
	reader := io.LimitReader(response.Body, limit+1)
	if progress != nil && response.ContentLength > 0 {
		reader = &counter{reader: reader, total: response.ContentLength, report: progress}
	}
	written, err := io.Copy(io.MultiWriter(file, hash), reader)
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return downloaded{}, fmt.Errorf("download %s: %w", name, err)
	}
	if written > limit {
		return downloaded{}, fmt.Errorf("%s is larger than expected", name)
	}
	return downloaded{path: path, sha256: hex.EncodeToString(hash.Sum(nil))}, nil
}

type counter struct {
	reader      io.Reader
	done, total int64
	report      func(int)
}

func (c *counter) Read(p []byte) (int, error) {
	n, err := c.reader.Read(p)
	c.done += int64(n)
	c.report(int(c.done * 100 / c.total))
	return n, err
}
