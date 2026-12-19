#!/usr/bin/env bash
# Build the frontend and start QA Companion on http://127.0.0.1:8765 (Ctrl+C to stop).
source "$(dirname "$0")/_common.sh"
require_tools
[ -d "$REPO_ROOT/backend/.venv" ] && [ -d "$REPO_ROOT/frontend/node_modules" ] \
  || fail "Dependencies missing. Run scripts/setup.sh first."

echo "== Building frontend"
(cd "$REPO_ROOT/frontend" && npm run --silent build)

echo "== Starting server"
cd "$REPO_ROOT/backend"
exec uv run python -m app
