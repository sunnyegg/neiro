#!/usr/bin/env bash
# Writes one version into VERSION and every file that carries its own copy.
# version_test.go fails if a file is left behind.
set -euo pipefail
cd "$(dirname "$0")/.."

new=${1:-}
if [[ ! $new =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "usage: $0 X.Y.Z   (numbers only: Windows version fields accept nothing else)" >&2
  exit 2
fi

echo "$new" >VERSION
n='[0-9]+\.[0-9]+\.[0-9]+'
edit() { sed -i -E "$1" "$2"; }

edit "s/^(  version: ')$n(')/\1$new\2/" build/config.yml
edit "s/^(version: ')$n(')/\1$new\2/" build/linux/nfpm/nfpm.yaml
edit "s/(\"(file_version|product_version|FileVersion|ProductVersion)\": \")$n\"/\1$new\"/" build/windows/info.json
edit "s/(define INFO_PRODUCTVERSION \")$n(\")/\1$new\2/" build/windows/nsis/wails_tools.nsh
edit "s/(name=\"dev\.adila\.neiro\" version=\")$n(\")/\1$new\2/" build/windows/wails.exe.manifest
edit "s/(\bVersion=\")$n(\.0\")/\1$new\2/" build/windows/msix/app_manifest.xml
edit "s/(\bVersion=\")$n(\.0\")/\1$new\2/" build/windows/msix/template.xml
for plist in build/darwin/Info.plist build/darwin/Info.dev.plist; do
  sed -i -E "/<key>CFBundle(ShortVersionString|Version)<\/key>/{n;s/<string>$n<\/string>/<string>$new<\/string>/}" "$plist"
done
edit "s/^(  \"version\": \")$n(\")/\1$new\2/" frontend/package.json

echo "version is now $new"
echo "after committing: git tag v$new && git push origin v$new"
