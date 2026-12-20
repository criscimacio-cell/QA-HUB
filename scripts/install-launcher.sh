#!/usr/bin/env bash
# Add QA Companion to the Ubuntu app menu (and dock, if you pin it).
#   scripts/install-launcher.sh              menu launcher only; the server starts when you open the app
#   scripts/install-launcher.sh --autostart  also start the server in the background when you log in
# Run it again after moving the repo folder. Undo with scripts/uninstall-launcher.sh.
source "$(dirname "$0")/_launcher_common.sh"

autostart=0
case "${1:-}" in
  "") ;;
  --autostart) autostart=1 ;;
  *) echo "Usage: $0 [--autostart]" >&2; exit 2 ;;
esac

command -v uv >/dev/null || { echo "ERROR: uv not found. Run this from the terminal where scripts/setup.sh worked." >&2; exit 1; }
command -v npm >/dev/null || { echo "ERROR: npm not found. Run this from the terminal where scripts/setup.sh worked." >&2; exit 1; }
command -v curl >/dev/null || { echo "ERROR: curl is needed: sudo apt install curl" >&2; exit 1; }
[ -d "$REPO_ROOT/backend/.venv" ] && [ -d "$REPO_ROOT/frontend/node_modules" ] \
  || { echo "ERROR: run scripts/setup.sh first." >&2; exit 1; }

mkdir -p "$CONFIG_DIR" "$STATE_DIR" "$APPS_DIR" "$ICON_DIR"
chmod +x "$REPO_ROOT/scripts/launch.sh" "$REPO_ROOT/scripts/quit.sh"

# Remember where uv and node live, because the app menu does not load ~/.bashrc (nvm, uv installer).
uv_dir="$(dirname "$(command -v uv)")"
node_dir="$(dirname "$(command -v npm)")"
printf 'QA_LAUNCHER_PATH=%q\n' "$uv_dir:$node_dir" >"$ENV_FILE"

cp "$REPO_ROOT/scripts/desktop/qa-companion.svg" "$ICON_DIR/qa-companion.svg"

desktop="$APPS_DIR/qa-companion.desktop"
cat >"$desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Version=1.0
Name=QA Companion
Comment=Local QA learning and work assistant
Exec="$REPO_ROOT/scripts/launch.sh"
Icon=qa-companion
Terminal=false
Categories=Development;Education;
StartupNotify=true
StartupWMClass=qa-companion
Actions=quit;

[Desktop Action quit]
Name=Quit QA Companion (stop the server)
Exec="$REPO_ROOT/scripts/quit.sh"
DESKTOP
chmod +x "$desktop"
command -v desktop-file-validate >/dev/null && desktop-file-validate "$desktop" || true
command -v update-desktop-database >/dev/null && update-desktop-database "$APPS_DIR" 2>/dev/null || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q -t "${ICON_DIR%/scalable/apps}" 2>/dev/null || true
echo "Added to the app menu: $desktop"

if [ "$autostart" = 1 ]; then
  command -v systemctl >/dev/null || { echo "ERROR: systemctl not found; --autostart needs systemd." >&2; exit 1; }
  mkdir -p "$UNIT_DIR"
  cat >"$UNIT_DIR/$UNIT_NAME" <<UNIT
[Unit]
Description=QA Companion local server (127.0.0.1:$PORT only)

[Service]
Type=simple
WorkingDirectory=$REPO_ROOT/backend
Environment=PATH=$uv_dir:$node_dir:/usr/local/bin:/usr/bin:/bin
ExecStart=$(command -v uv) run python -m app
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
UNIT
  # If a launcher-started server is running, stop it so the service can take the port.
  "$REPO_ROOT/scripts/quit.sh" >/dev/null 2>&1 || true
  (cd "$REPO_ROOT/frontend" && [ -f dist/index.html ] || npm run --silent build)
  systemctl --user daemon-reload
  systemctl --user enable --now "$UNIT_NAME"
  echo "Server will start when you log in (systemctl --user status $UNIT_NAME)."
fi

echo "Done. Open 'QA Companion' from the app menu. Right-click its dock icon > Pin to Dash to keep it there."
