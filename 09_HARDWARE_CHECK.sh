#!/usr/bin/env bash
# Read-only checks; installs nothing, changes nothing.
# Usage: bash 09_HARDWARE_CHECK.sh > hardware_report.txt
# Works on Linux and macOS. On Windows use 09_HARDWARE_CHECK.ps1.
# The report may contain your machine name: review it before sharing.

have() { command -v "$1" >/dev/null 2>&1; }
section() { printf '\n=== %s ===\n' "$1"; }
ver() { if have "$1"; then "$@" 2>&1 | head -n 1; else echo "$1: not installed"; fi; }

section "OS"
if [ -r /etc/os-release ]; then grep -E '^(PRETTY_NAME|VERSION_ID)=' /etc/os-release
elif have sw_vers; then sw_vers; fi
uname -srm

section "CPU"
if have lscpu; then lscpu | grep -E 'Model name|^CPU\(s\):|Thread\(s\) per core|Flags' | sed -E 's/(Flags:).*(avx2|avx512f).*/\1 has \2 (others omitted)/'
elif have sysctl; then sysctl -n machdep.cpu.brand_string 2>/dev/null; sysctl -n hw.ncpu; fi

section "RAM and swap"
if have free; then free -h; elif have sysctl; then echo "RAM bytes: $(sysctl -n hw.memsize)"; fi

section "GPU"
if have nvidia-smi; then nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv
elif have lspci; then lspci | grep -Ei 'vga|3d|display' || echo "no GPU listed by lspci"
elif have system_profiler; then system_profiler SPDisplaysDataType 2>/dev/null | grep -E 'Chipset Model|VRAM|Metal'
else echo "GPU: could not detect (lspci/nvidia-smi not available)"; fi

section "Disk (root and home)"
df -h / "$HOME" 2>/dev/null

section "Tools"
ver python3 --version
ver node --version
ver npm --version
ver git --version
ver uv --version
ver ollama --version
ver podman --version
ver docker --version

section "Ollama models (if any)"
if have ollama; then ollama list 2>&1 | head -n 20; else echo "ollama: not installed"; fi

section "Port 8765 and 11434 in use?"
if have ss; then ss -ltn 2>/dev/null | grep -E ':(8765|11434)\b' || echo "both free"
elif have lsof; then lsof -nP -iTCP:8765 -iTCP:11434 -sTCP:LISTEN 2>/dev/null || echo "both free"
else echo "could not check"; fi
