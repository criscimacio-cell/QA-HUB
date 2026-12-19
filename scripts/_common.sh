# Shared helpers for the scripts in this folder. Not meant to be run directly.
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

fail() { echo "ERROR: $*" >&2; exit 1; }

require_tools() {
  command -v uv >/dev/null || fail "uv is not installed. See https://docs.astral.sh/uv/ (free)."
  command -v node >/dev/null || fail "Node.js is not installed (version 20 or newer needed)."
  command -v npm >/dev/null || fail "npm is not installed."
  local major
  major="$(node -p 'process.versions.node.split(".")[0]')"
  [ "$major" -ge 20 ] || fail "Node.js $major found; version 20 or newer needed."
}
