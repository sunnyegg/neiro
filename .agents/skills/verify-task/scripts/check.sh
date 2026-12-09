#!/usr/bin/env bash
# Runs every static check and test in the repo, keeps going after a failure and
# ends with a summary. Output of passing steps is hidden.
cd "$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)" || exit 2

log=$(mktemp)
trap 'rm -f "$log"' EXIT
failed=()

step() {
  local name=$1
  shift
  if "$@" >"$log" 2>&1; then
    echo "ok    $name"
  else
    echo "FAIL  $name"
    tail -n 40 "$log" | sed 's/^/      /'
    failed+=("$name")
  fi
}

gofmt_clean() {
  local files
  files=$(gofmt -l . 2>&1)
  [ -z "$files" ] || { echo "not formatted: $files"; return 1; }
}

step "gofmt" gofmt_clean
# Build tags pick different files (devapi.go vs devapi_off.go), so vet all three.
step "go vet (dev)" go vet ./...
step "go vet (production)" go vet -tags production ./...
step "go vet (server)" go vet -tags server ./...
step "go test" make test
step "go test (server)" go test -tags server .
step "golangci-lint" make lint
step "typecheck" make typecheck
step "frontend tests" make test-fe
step "frontend lint" make lint-fe
step "no whitespace errors" git diff --check HEAD

if [ ${#failed[@]} -gt 0 ]; then
  echo "${#failed[@]} step(s) failed: ${failed[*]}"
  exit 1
fi
echo "all checks passed"
