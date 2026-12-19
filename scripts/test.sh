#!/usr/bin/env bash
# Run every automated test: backend, frontend, then browser end-to-end tests.
# Uses a temporary data folder and port 8799; your real data is never touched.
source "$(dirname "$0")/_common.sh"
require_tools

echo "== Backend: lint and tests"
(cd "$REPO_ROOT/backend" && uv run ruff check . && uv run pytest)

echo "== Frontend: type check, unit tests, build"
(cd "$REPO_ROOT/frontend" && npm run --silent typecheck && npm test --silent && npm run --silent build)

echo "== End-to-end and accessibility tests"
cd "$REPO_ROOT/e2e"
if ! npx playwright test --list >/dev/null 2>&1; then
  fail "Playwright is not set up. Run: (cd e2e && npm ci && npx playwright install chromium)"
fi
npx playwright test --trace off
echo
echo "All automated tests passed."
