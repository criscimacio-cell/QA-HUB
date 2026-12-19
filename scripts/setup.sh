#!/usr/bin/env bash
# Install the project's own dependencies (into backend/.venv and node_modules folders
# inside this repository). Installs nothing system-wide. Python 3.12 is downloaded by uv
# into its own cache if it is not already available; the system Python is not touched.
source "$(dirname "$0")/_common.sh"
require_tools

echo "== Backend (Python 3.12 via uv)"
(cd "$REPO_ROOT/backend" && uv sync)

echo "== Frontend"
(cd "$REPO_ROOT/frontend" && npm ci)

echo "== End-to-end tests"
(cd "$REPO_ROOT/e2e" && npm ci)

echo
echo "Done. Start the app with: scripts/start.sh"
echo "To run the browser tests you also need Playwright's Chromium (about 150 MB, free):"
echo "  (cd e2e && npx playwright install chromium)"
