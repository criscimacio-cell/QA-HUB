#!/usr/bin/env bash
# Open QA Companion in its own window. Starts the local server first if it is not running,
# rebuilding the screens only when the code changed. Used by the app-menu launcher.
source "$(dirname "$0")/_launcher_common.sh"
mkdir -p "$STATE_DIR" "$CONFIG_DIR"

start_server() {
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

# Rebuild the screens whenever the code changed, even if the server is already running:
# the server reads them from disk, so a reload shows the new version.
build_if_needed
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
