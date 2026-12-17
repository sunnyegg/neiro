#!/usr/bin/env bash
# Signs <folder>/SHA256SUMS into SHA256SUMS.sig with the ed25519 private key in
# RELEASE_SIGNING_KEY. Fails unless the files match their checksums and the
# signature verifies with release.pub, the key users check releases against.
set -euo pipefail
cd "$(dirname "$0")/.."

dir=${1:?usage: $0 <release folder>}
: "${RELEASE_SIGNING_KEY:?not set}"
public=${RELEASE_PUBLIC_KEY:-release.pub}

(cd "$dir" && sha256sum --check --quiet SHA256SUMS)

key=$(mktemp)
trap 'rm -f "$key"' EXIT
printf '%s\n' "$RELEASE_SIGNING_KEY" >"$key"
openssl pkeyutl -sign -rawin -inkey "$key" -in "$dir/SHA256SUMS" -out "$dir/SHA256SUMS.sig"
openssl pkeyutl -verify -pubin -inkey "$public" -rawin \
  -in "$dir/SHA256SUMS" -sigfile "$dir/SHA256SUMS.sig" >/dev/null
