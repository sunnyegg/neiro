package update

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
	"strings"
	"testing"
)

func write(t *testing.T, path string, data []byte, mode os.FileMode) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, data, mode); err != nil {
		t.Fatal(err)
	}
}

// The helper runs as root, so it is tried with real packages and signatures;
// only apt and the installed version are made up.
func TestInstallHelper(t *testing.T) {
	for _, tool := range []string{"dpkg-deb", "dpkg-query", "openssl"} {
		if _, err := exec.LookPath(tool); err != nil {
			t.Skipf("%s not installed", tool)
		}
	}
	public, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	der, err := x509.MarshalPKIXPublicKey(public)
	if err != nil {
		t.Fatal(err)
	}
	root := t.TempDir()
	script, err := os.ReadFile("../../build/linux/nfpm/install-update")
	if err != nil {
		t.Fatal(err)
	}
	write(t, filepath.Join(root, "install-update"), script, 0o755)
	write(t, filepath.Join(root, "release.pub"), pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: der}), 0o644)
	installs := filepath.Join(root, "installs")
	write(t, filepath.Join(root, "bin/apt-get"), []byte("#!/bin/sh\necho \"$@\" >>"+installs+"\n"), 0o755)
	write(t, filepath.Join(root, "bin/dpkg-query"), []byte("#!/bin/sh\nprintf 0.2.0-1\n"), 0o755)

	// release builds a signed download folder.
	release := func(name, version string) string {
		t.Helper()
		source := t.TempDir()
		write(t, filepath.Join(source, "DEBIAN/control"), []byte(fmt.Sprintf(
			"Package: %s\nVersion: %s-1\nArchitecture: amd64\nMaintainer: test\nDescription: test\n", name, version)), 0o644)
		dir := t.TempDir()
		deb := filepath.Join(dir, PackageName(version))
		if out, err := exec.Command("dpkg-deb", "--build", source, deb).CombinedOutput(); err != nil {
			t.Fatalf("%v: %s", err, out)
		}
		data, err := os.ReadFile(deb)
		if err != nil {
			t.Fatal(err)
		}
		sums := []byte(fmt.Sprintf("%x  %s\n", sha256.Sum256(data), PackageName(version)))
		write(t, filepath.Join(dir, "SHA256SUMS"), sums, 0o644)
		write(t, filepath.Join(dir, "SHA256SUMS.sig"), ed25519.Sign(private, sums), 0o644)
		return dir
	}
	run := func(dir string) (string, error) {
		command := exec.Command(filepath.Join(root, "install-update"), dir)
		command.Env = append(os.Environ(), "PATH="+filepath.Join(root, "bin")+":"+os.Getenv("PATH"))
		out, err := command.CombinedOutput()
		return string(out), err
	}
	refused := func(what, dir, reason string) {
		t.Helper()
		out, err := run(dir)
		if err == nil || !strings.Contains(out, reason) {
			t.Errorf("%s: err=%v, output %q", what, err, out)
		}
	}

	changed := release("neiro", "0.3.0")
	write(t, filepath.Join(changed, PackageName("0.3.0")), []byte("swapped"), 0o644)
	refused("swapped package", changed, "checksum")

	forged := release("neiro", "0.3.0")
	write(t, filepath.Join(forged, "SHA256SUMS.sig"), make([]byte, ed25519.SignatureSize), 0o644)
	refused("forged signature", forged, "not signed")

	refused("older release", release("neiro", "0.1.0"), "not newer")
	refused("same release", release("neiro", "0.2.0"), "not newer")
	refused("another package", release("sshd", "0.3.0"), "not the neiro package")
	if _, err := os.Stat(installs); err == nil {
		t.Fatal("a refused package reached apt")
	}

	if out, err := run(release("neiro", "0.3.0")); err != nil {
		t.Fatalf("a good release: %v: %s", err, out)
	}
	got, err := os.ReadFile(installs)
	if err != nil {
		t.Fatal(err)
	}
	if want := "install -y ./" + PackageName("0.3.0") + "\n"; string(got) != want {
		t.Errorf("apt-get %q, want %q", got, want)
	}
}
