package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/pem"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"testing"
)

func TestReleaseKeyIsEd25519(t *testing.T) {
	block, _ := pem.Decode([]byte(read(t, "release.pub")))
	if block == nil {
		t.Fatal("release.pub is not PEM")
	}
	key, err := x509.ParsePKIXPublicKey(block.Bytes)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := key.(ed25519.PublicKey); !ok {
		t.Fatalf("release.pub holds a %T", key)
	}
}

// The app is to check releases with Go, while the workflow signs them with
// openssl, so the two have to agree.
func TestSignReleaseScript(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("releases are signed on Linux")
	}
	if _, err := exec.LookPath("openssl"); err != nil {
		t.Skip("openssl not installed")
	}
	public, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	privateDER, err := x509.MarshalPKCS8PrivateKey(private)
	if err != nil {
		t.Fatal(err)
	}
	publicDER, err := x509.MarshalPKIXPublicKey(public)
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	publicFile := filepath.Join(dir, "test.pub")
	sums := []byte(fmt.Sprintf("%x  neiro.deb\n", sha256.Sum256([]byte("package"))))
	for name, data := range map[string][]byte{
		"test.pub":   pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: publicDER}),
		"neiro.deb":  []byte("package"),
		"SHA256SUMS": sums,
	} {
		if err := os.WriteFile(filepath.Join(dir, name), data, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	sign := func(publicKey string) ([]byte, error) {
		command := exec.Command("scripts/sign-release.sh", dir)
		command.Env = append(os.Environ(),
			"RELEASE_SIGNING_KEY="+string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: privateDER})),
			"RELEASE_PUBLIC_KEY="+publicKey)
		return command.CombinedOutput()
	}

	if out, err := sign(publicFile); err != nil {
		t.Fatalf("signing failed: %v\n%s", err, out)
	}
	signature, err := os.ReadFile(filepath.Join(dir, "SHA256SUMS.sig"))
	if err != nil {
		t.Fatal(err)
	}
	if !ed25519.Verify(public, sums, signature) {
		t.Error("Go does not accept the signature")
	}

	// A key that release.pub does not match must stop the release.
	ours, err := filepath.Abs("release.pub")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := sign(ours); err == nil {
		t.Error("signed with a key that release.pub does not match")
	}

	if err := os.WriteFile(filepath.Join(dir, "neiro.deb"), []byte("changed"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := sign(publicFile); err == nil {
		t.Error("signed checksums that the files do not match")
	}
}
