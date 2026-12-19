#!/usr/bin/env bash
# Development mode: backend reloads on Python changes, frontend on http://127.0.0.1:5173
# reloads on UI changes. Ctrl+C stops both.
source "$(dirname "$0")/_common.sh"
require_tools

cd "$REPO_ROOT/backend"
uv run uvicorn app.main:create_app --factory --reload --host 127.0.0.1 \
  --port "${QA_COMPANION_PORT:-8765}" --no-access-log &
BACKEND_PID=$!
trap 'kill "$BACKEND_PID" 2>/dev/null || true' EXIT INT TERM

cd "$REPO_ROOT/frontend"
echo "Open http://127.0.0.1:5173"
npx vite
