# Shared by the release scripts; source it from the repo root.

# `make dev` writes the same bin/ and frontend/dist, so a release built beside it
# could package a development binary.
refuse_beside_dev_server() {
  local pid
  for pid in $(pgrep -f '^wails3 dev' || true); do
    if [[ $(readlink "/proc/$pid/cwd") == "$PWD" ]]; then
      echo "make dev is running here; stop it before building a release." >&2
      exit 1
    fi
  done
}
