#!/usr/bin/env bash
# Read-only checks; no installation.
echo '=== OS ==='; cat /etc/os-release
echo '=== RAM ==='; free -h
echo '=== CPU ==='; lscpu | grep -E 'Model name|^CPU\(s\):'
echo '=== GPU ==='; lspci | grep -Ei 'vga|3d|display'
echo '=== DISK ==='; df -h /
for cmd in python3 node npm git ollama; do echo "=== $cmd ==="; command -v "$cmd" >/dev/null && "$cmd" --version || true; done
