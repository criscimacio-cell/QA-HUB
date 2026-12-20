# Shared by the launcher scripts. Not meant to be run directly.
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${QA_COMPANION_PORT:-8765}"
URL="http://127.0.0.1:${PORT}"
STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/qa-companion"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/qa-companion"
APPS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
ICON_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/scalable/apps"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
LOG_FILE="$STATE_DIR/server.log"
ENV_FILE="$CONFIG_DIR/launcher.env"
UNIT_NAME="qa-companion.service"

# Apps started from the menu do not read ~/.bashrc, so tools installed by nvm or the uv installer
# may be missing from PATH. install-launcher.sh records the PATH that worked in a terminal.
if [ -f "$ENV_FILE" ]; then
  # shellcheck disable=SC1090
  . "$ENV_FILE"
fi
export PATH="${QA_LAUNCHER_PATH:+$QA_LAUNCHER_PATH:}$HOME/.local/bin:$PATH"

notify() {
  echo "$*" >&2
  command -v notify-send >/dev/null 2>&1 && notify-send -i qa-companion "QA Companion" "$*" || true
}

# Prints the running app's version, or nothing if QA Companion is not answering on the port.
running_version() {
  local body
  body="$(curl -s -m 5 "$URL/api/v1/health" 2>/dev/null || true)"
  printf '%s' "$body" | sed -n 's/.*"app_version":"\([^"]*\)".*/\1/p'
}

repo_version() {
  sed -n 's/^APP_VERSION = "\(.*\)"/\1/p' "$REPO_ROOT/backend/app/__init__.py"
}

port_in_use() {
  (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null
}

service_installed() {
  [ -f "$UNIT_DIR/$UNIT_NAME" ] && command -v systemctl >/dev/null 2>&1
}

# The launcher marks the server it starts with this variable, so it never stops a server you started
# yourself (scripts/start.sh, tests) or one on another port.
LAUNCH_MARK="QA_COMPANION_LAUNCHED_BY=launcher-$PORT"

# Prints the pids of servers this launcher started (uv and its python child), or fails if there are none.
own_server_pid() {
  local pid found=""
  for pid in $(pgrep -u "$(id -u)" -f -- "-m app" || true); do
    tr '\0' '\n' <"/proc/$pid/environ" 2>/dev/null | grep -qx -- "$LAUNCH_MARK" && found="$found $pid"
  done
  [ -n "$found" ] && echo "$found"
}

# Rebuild the screens if any frontend source is newer than the last build; reinstall packages if the
# lockfile changed. Logs go to the server log.
build_if_needed() {
  local fe="$REPO_ROOT/frontend"
  [ -d "$REPO_ROOT/backend/.venv" ] && [ -d "$fe/node_modules" ] \
    || { notify "Setup not done. Run scripts/setup.sh in a terminal first."; return 1; }
  if [ "$fe/package-lock.json" -nt "$fe/node_modules/.package-lock.json" ]; then
    echo "== Installing changed frontend dependencies" >>"$LOG_FILE"
    (cd "$fe" && npm ci --silent) >>"$LOG_FILE" 2>&1 || { notify "npm ci failed. See $LOG_FILE"; return 1; }
  fi
  local dist="$fe/dist/index.html"
  if [ ! -f "$dist" ] || [ -n "$(find "$fe/src" "$fe/public" "$fe/index.html" "$fe/package.json" \
      -newer "$dist" -print -quit 2>/dev/null)" ]; then
    echo "== Building frontend" >>"$LOG_FILE"
    (cd "$fe" && npm run --silent build) >>"$LOG_FILE" 2>&1 || { notify "Build failed. See $LOG_FILE"; return 1; }
  fi
}
