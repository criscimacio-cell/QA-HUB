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
