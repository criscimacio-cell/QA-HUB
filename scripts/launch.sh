#!/usr/bin/env bash
# Open QA Companion in its own window. Starts the local server first if it is not running,
# rebuilding the screens only when the code changed. Used by the app-menu launcher.
source "$(dirname "$0")/_launcher_common.sh"
mkdir -p "$STATE_DIR" "$CONFIG_DIR"

build_if_needed() {
  local fe="$REPO_ROOT/frontend"
  [ -d "$REPO_ROOT/backend/.venv" ] && [ -d "$fe/node_modules" ] \
    || { notify "Setup not done. Run scripts/setup.sh in a terminal first."; exit 1; }
  if [ "$fe/package-lock.json" -nt "$fe/node_modules/.package-lock.json" ]; then
    echo "== Installing changed frontend dependencies" >>"$LOG_FILE"
    (cd "$fe" && npm ci --silent) >>"$LOG_FILE" 2>&1 || { notify "npm ci failed. See $LOG_FILE"; exit 1; }
  fi
  local dist="$fe/dist/index.html"
  if [ ! -f "$dist" ] || [ -n "$(find "$fe/src" "$fe/public" "$fe/index.html" "$fe/package.json" \
      -newer "$dist" -print -quit 2>/dev/null)" ]; then
    echo "== Building frontend" >>"$LOG_FILE"
    (cd "$fe" && npm run --silent build) >>"$LOG_FILE" 2>&1 || { notify "Build failed. See $LOG_FILE"; exit 1; }
  fi
}

start_server() {
  build_if_needed
  if service_installed; then
    systemctl --user restart "$UNIT_NAME"
  else
    (cd "$REPO_ROOT/backend" && env "$LAUNCH_MARK" setsid uv run python -m app >>"$LOG_FILE" 2>&1 </dev/null &)
  fi
  for _ in $(seq 1 60); do
    [ -n "$(running_version)" ] && return 0
    sleep 0.5
  done
  notify "The server did not start within 30 seconds. See $LOG_FILE"
  exit 1
}

stop_own_server() {
  local pids
  if pids="$(own_server_pid)"; then
    # shellcheck disable=SC2086
    kill $pids 2>/dev/null || true
    for _ in $(seq 1 40); do port_in_use || break; sleep 0.25; done
  fi
}

running="$(running_version)"
wanted="$(repo_version)"
if [ -z "$running" ]; then
  if port_in_use; then
    notify "Port $PORT is used by another program, not QA Companion. Close it or set QA_COMPANION_PORT."
    exit 1
  fi
  start_server
elif [ "$running" != "$wanted" ]; then
  # You pulled a new version while the old one was running: restart so screens and database match.
  if service_installed || own_server_pid >/dev/null; then
    stop_own_server
    start_server
  else
    # Do not open a window on screens that no longer match the code: that only confuses.
    notify "An older QA Companion ($running) is still running, probably from scripts/start.sh in a terminal. The code is $wanted. Stop it with Ctrl+C in that terminal (or: pkill -f 'python -m app'), then open QA Companion again."
    exit 1
  fi
fi

# A separate browser profile: no extensions can read your tickets, and the dock shows the app's own icon.
PROFILE="$CONFIG_DIR/browser-profile"
for b in google-chrome google-chrome-stable chromium chromium-browser; do
  if command -v "$b" >/dev/null 2>&1; then
    exec "$b" --user-data-dir="$PROFILE" --class=qa-companion --app="$URL" --no-first-run \
      --no-default-browser-check >/dev/null 2>&1
  fi
done
exec xdg-open "$URL"
