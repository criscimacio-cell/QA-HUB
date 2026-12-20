#!/usr/bin/env bash
# Remove the app-menu launcher, icon and login service. Your QA Companion data is NOT deleted.
source "$(dirname "$0")/_launcher_common.sh"
"$REPO_ROOT/scripts/quit.sh" >/dev/null 2>&1 || true
if command -v systemctl >/dev/null 2>&1 && [ -f "$UNIT_DIR/$UNIT_NAME" ]; then
  systemctl --user disable --now "$UNIT_NAME" 2>/dev/null || true
  rm -f "$UNIT_DIR/$UNIT_NAME"
  systemctl --user daemon-reload || true
fi
rm -f "$APPS_DIR/qa-companion.desktop" "$ICON_DIR/qa-companion.svg" "$ENV_FILE"
rm -rf "$CONFIG_DIR/browser-profile"
echo "Launcher removed. Your data in ${QA_COMPANION_DATA_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/qa-companion} was not touched."
