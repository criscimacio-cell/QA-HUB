#!/usr/bin/env bash
# Stop the local QA Companion server and close its window. Your data is not touched.
source "$(dirname "$0")/_launcher_common.sh"
if service_installed && systemctl --user is-active --quiet "$UNIT_NAME"; then
  systemctl --user stop "$UNIT_NAME"
fi
if pids="$(own_server_pid)"; then
  # shellcheck disable=SC2086
  kill $pids 2>/dev/null || true
fi
pkill -f -- "--user-data-dir=$CONFIG_DIR/browser-profile" 2>/dev/null || true
notify "Stopped. Your data is kept."
