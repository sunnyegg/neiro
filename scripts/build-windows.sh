#!/usr/bin/env bash
# Builds the Windows release into bin/release, from Linux: a .zip with the
# portable .exe, and an installer when NSIS (makensis) is installed.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/lib.sh
refuse_beside_dev_server

version=$(<VERSION)
out=bin/release
name="neiro-$version-windows-amd64"
mkdir -p "$out"
rm -f "$out"/neiro-*-windows-*

scripts/fetch-tools.sh windows
wails3 task windows:build ARCH=amd64
python3 -I -c 'import os, sys, zipfile
with zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED) as z:
    for path in sys.argv[2:]:
        z.write(path, os.path.basename(path))' "$out/$name.zip" \
  bin/neiro.exe bin/tools/windows-amd64/{yt-dlp.exe,deno.exe,THIRD-PARTY-LICENSES.txt}

if command -v makensis >/dev/null; then
  wails3 task windows:create:nsis:installer ARCH=amd64
  mv bin/neiro-amd64-installer.exe "$out/$name-installer.exe"
else
  echo "makensis not found: no installer (sudo apt-get install nsis)"
fi

echo
ls -lh "$out/$name"*
