#!/usr/bin/env bash
# Downloads the yt-dlp and Deno that releases ship, with their licences, into
# bin/tools/<os>-amd64.
set -euo pipefail
cd "$(dirname "$0")/.."

# To update, change a version and copy the checksums its release publishes.
ytdlp=2026.12.12
ytdlp_linux=57fb976d662123be366065e364f0f4a8924007c2988c7b1ca3b309201333cc7a
ytdlp_windows=4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6
ytdlp_license=7e12e5df4bae12cb21581ba157ced20e1986a0508dd10d0e8a4ab9a4cf94e85c
ytdlp_third_party=510233b06ab5222b087d3384ac82ee3f369fde9991fb71e08175d88b72383584
deno=v2.9.9
deno_linux=96d071a7efe3104f3aab665ea4cfd7be8268a9b0e1ecdb4648b0108da91dd909
deno_windows=efdeb5d780faba02b4af2dddaaae6b360c188f97f0e43774df56e0240b7aeade
deno_license=f62497fffecc0852960c8d3e6934b9db86d16396e9b604072e923892cae3a588

case ${1:-} in
  linux)
    exe='' ytdlp_asset=yt-dlp_linux ytdlp_sum=$ytdlp_linux
    deno_asset=deno-x86_64-unknown-linux-gnu.zip deno_sum=$deno_linux ;;
  windows)
    exe=.exe ytdlp_asset=yt-dlp.exe ytdlp_sum=$ytdlp_windows
    deno_asset=deno-x86_64-pc-windows-msvc.zip deno_sum=$deno_windows ;;
  *)
    echo "usage: $0 linux|windows" >&2
    exit 2 ;;
esac

cache=bin/tools/cache
out=bin/tools/$1-amd64
mkdir -p "$cache" "$out"

# fetch <url> <sha256>: leaves a verified copy at $cache/<sha256>.
fetch() {
  local file=$cache/$2
  echo "$2  $file" | sha256sum --check --status 2>/dev/null && return
  echo "downloading $1"
  curl -fsSL --retry 3 -o "$file" "$1"
  echo "$2  $file" | sha256sum --check --status && return
  rm -f "$file"
  echo "checksum mismatch: $1" >&2
  exit 1
}

releases=https://github.com
raw=https://raw.githubusercontent.com
fetch "$releases/yt-dlp/yt-dlp/releases/download/$ytdlp/$ytdlp_asset" "$ytdlp_sum"
fetch "$releases/denoland/deno/releases/download/$deno/$deno_asset" "$deno_sum"
fetch "$raw/yt-dlp/yt-dlp/$ytdlp/LICENSE" "$ytdlp_license"
fetch "$raw/yt-dlp/yt-dlp/$ytdlp/THIRD_PARTY_LICENSES.txt" "$ytdlp_third_party"
fetch "$raw/denoland/deno/$deno/LICENSE.md" "$deno_license"

install -m 755 "$cache/$ytdlp_sum" "$out/yt-dlp$exe"
python3 -I -c 'import shutil, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z, z.open(sys.argv[2]) as src, open(sys.argv[3], "wb") as dst:
    shutil.copyfileobj(src, dst)' "$cache/$deno_sum" "deno$exe" "$out/deno$exe"
chmod 755 "$out/deno$exe"

{
  cat <<NOTICE
Neiro ships these programs unchanged and runs them as separate processes.

yt-dlp $ytdlp: https://github.com/yt-dlp/yt-dlp/tree/$ytdlp
  The bundled executable includes GPLv3+ code, so it is licensed under GPLv3+.
Deno $deno: https://github.com/denoland/deno/tree/$deno

======== yt-dlp ========
NOTICE
  cat "$cache/$ytdlp_license"
  printf '\n======== yt-dlp: third-party code ========\n'
  cat "$cache/$ytdlp_third_party"
  printf '\n======== Deno ========\n'
  cat "$cache/$deno_license"
} >"$out/THIRD-PARTY-LICENSES.txt"
