# Hardware report and assessment (QA-001, 2026-12-19)

Source: output of `09_HARDWARE_CHECK.sh` run by the owner on the main machine. Summary only; the raw report is not committed (this repository is public).

## Facts reported

| Item | Value |
|---|---|
| OS | Ubuntu 22.04.5 LTS, kernel 6.8, x86_64 |
| CPU | Intel Core i7-8700, 6 cores / 12 threads, AVX2 |
| RAM | 23 GiB total; at the time of the check 14 GiB used, 8.2 GiB available; swap 2 GiB |
| GPU | NVIDIA GeForce GTX 1060, 6 GB VRAM, driver 580.196.07 |
| Disk | 688 GB free (ZFS) |
| Python | 3.10.12 (system) |
| Node / npm | 24.14.0 / 11.12.1 |
| Git | 2.34.1 |
| uv | 0.13.15 |
| Ollama | 0.20.5, listening on 127.0.0.1:11434 (loopback only — meets AC13) |
| Docker | 29.9.3 installed; rootless or not: **not yet checked** |
| Podman | not installed (not needed, Q-03 chose Docker) |
| Ollama models present | `qwen3-vl:2b` (1.9 GB), `llama3.2:3b` (2.0 GB), `qwen2.5-coder:7b` (4.7 GB), `nomic-embed-text` (274 MB) |
| Port 8765 | free |

## Assessment

| Area | Result | Consequence for the plan |
|---|---|---|
| Hardware tier (`15_AI_MODEL_SELECTION.md`) | Between B and C: 6 GB VRAM GPU | Models up to about 4B parameters (Q4) fit fully on the GPU with room for context. 7–8B models (~5 GB) only fit partly; the rest runs on CPU and is much slower. |
| Python 3.10 vs ADR-002 (3.12+) | **Conflict** | Resolve with `uv python install 3.12` and a project-local virtual environment. The system Python stays untouched (Ubuntu tools depend on it). No cost. |
| Available RAM | 8.2 GiB free of 23 | Enough for the app, but 14 GiB was in use by something else. Check what before benchmarking, so the numbers are realistic. |
| GPU driver | NVIDIA 580 branch | The 580 branch is the last one NVIDIA ships for Pascal-generation cards like the GTX 1060. Works now; long-term, no new driver features. Low risk for this app because the template path works without AI. Check after every Ollama upgrade that models still run on the GPU (`ollama ps` shows `100% GPU`). |
| Vision (FR-021) | `qwen3-vl:2b` already installed | Screenshot description is feasible earlier than assumed. Still hardware-gated and Phase 5; evaluate quality before relying on it. |
| Embeddings | `nomic-embed-text` installed | No change: ADR-005 keeps SQLite FTS5 first; vector search only if FTS5 fails measured tests. |
| Disk | 688 GB free | No constraint. |
| Docker | Installed | Check rootless mode before Phase 4 (ADR-006). |
| Port 8765 | Free | ADR-007 unchanged. |

## Model recommendation (to confirm with the evaluation set)

| Use | Candidate | Size | Licence (verify on model card) | Status |
|---|---|---|---|---|
| Ticket/test drafts (primary) | `qwen3:4b` | ~2.5 GB | Apache 2.0 | **Not installed** — recommended to pull |
| Ticket/test drafts (compare) | `llama3.2:3b` | 2.0 GB | Llama 3.2 Community Licence | Installed |
| Ticket/test drafts (stretch) | `qwen3:8b` | ~5.2 GB | Apache 2.0 | Not installed; partial GPU offload, likely slow. Only if 4B fails the evaluation. |
| Screenshot description (Phase 5) | `qwen3-vl:2b` | 1.9 GB | Apache 2.0 | Installed |
| Code hints (automation playground, optional) | `qwen2.5-coder:7b` | 4.7 GB | Apache 2.0 | Installed; not needed for MVP |

Practical rules from this hardware:
- **Load one model at a time.** 6 GB VRAM cannot hold the text and vision models together with useful context. The AI adapter requests models one at a time; server setting `OLLAMA_MAX_LOADED_MODELS=1` is recommended.
- **Turn off Qwen3 "thinking" for drafts** (Ollama API `think: false`). Thinking mode writes long hidden reasoning first, which makes drafts much slower and can break JSON output. Mentor explanations may use it later if the evaluation shows a benefit.
- Context window: start at 8k tokens; larger contexts use more VRAM.

## Still to do for QA-001

1. ~~Check what is using 14 GiB of RAM.~~ Checked: no Ollama model was loaded. No single process uses more than ~0.7 GB; the top seven (Chrome tabs, Postman, Slack) total about 3.5 GB. The rest is most likely the **ZFS ARC cache**: on ZFS, file cache is reported as "used" by `free`, not as "buff/cache", and it shrinks when programs need memory. Confirm with `awk '/^size/ {printf "%.1f GiB\n", $3/2^30}' /proc/spl/kstat/zfs/arcstats`. Consequence: real free memory is higher than 8.2 GiB; no action needed for the app. Close busy browser tabs before benchmarking (one Chrome tab was using 168% CPU).
2. Check Docker mode (first attempt: output cut off at `[name=apparmor,pro`; rerun needed): `docker info --format '{{.SecurityOptions}}'` — contains `rootless` if rootless; and `id -nG | grep -w docker` — prints `docker` if your user is in the root-equivalent docker group.
3. Pull `qwen3:4b` (owner's choice: 2.5 GB download, free) and do a quick speed check: `ollama run qwen3:4b --verbose`, type `/set nothink`, then a short ticket prompt; read `eval rate` (tokens per second) at the end. Then `ollama ps` must show `100% GPU`. A repeatable benchmark script is part of QA-024.
4. Run the 10-case evaluation set (QA-024) on `qwen3:4b` and `llama3.2:3b`; record results here; then set the AI targets in AC14.
