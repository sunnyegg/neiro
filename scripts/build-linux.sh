#!/usr/bin/env bash
# Builds the Linux release into bin/release: a .deb and a .tar.gz.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/lib.sh
refuse_beside_dev_server

version=$(<VERSION)
out=bin/release
name="neiro-$version-linux-amd64"
mkdir -p "$out"
rm -f "$out"/neiro-*-linux-* "$out"/neiro_*.deb

wails3 task linux:build ARCH=amd64
GOARCH=amd64 wails3 tool package -name neiro -format deb \
  -config build/linux/nfpm/nfpm.yaml -out "$out"
mv "$out"/neiro*.deb "$out/$name.deb"
tar -C bin -czf "$out/$name.tar.gz" neiro

echo
ls -lh "$out/$name".*
