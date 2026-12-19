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

## QA-001 results (2026-12-19)

**Memory.** ZFS ARC cache measured at 7.1 GiB. With ~3.5 GB in the top desktop apps (Chrome, Postman, Slack), that explains the 14 GiB "used". Real headroom is about 15 GiB. No action needed.

**Docker.** Security options: AppArmor, seccomp, cgroup namespaces. **Not rootless.** The owner's user is in the `docker` group, which is root-equivalent; it is also in the `lxd` group, which is root-equivalent too. Consequence for ADR-006: if the app starts sandbox containers through this Docker, the app (and every dependency it loads) can gain root on the host. Decision needed before Phase 4: see Q-10. Nothing changes for Phases 1–3.

**GPU speed, `qwen3:4b`.** One manual run, not the evaluation set:

| Measure | Result |
|---|---|
| Processor | `100% GPU` (GTX 1060 is used; no CPU fallback) |
| Loaded size | 3.5 GB VRAM at 4,096-token context |
| Generation speed | 34 tokens/s (two runs: 34.25 and 34.04) |
| Prompt reading speed | 198–472 tokens/s (short prompts; will be higher for long ones) |
| Model load time | ~0.1 s (already cached) |

Estimate from this: a structured defect draft of 300–500 output tokens takes about **9–15 s** without thinking. A ~60-token title takes about 2 s.

**Finding 1 — thinking could not be turned off.** After `/set nothink` the model still wrote its reasoning, ending with a bare `</think>` tag. That pattern matches a thinking-only model build. The `qwen3:4b` tag in the Ollama library now appears to point to a thinking variant (likely the 2507 "Thinking" release), which ignores the no-think setting. Effect: 922 tokens and 27 s for a one-line title, most of it reasoning. **Action:** check with `ollama show qwen3:4b`, then pull the instruct (non-thinking) tag from the Ollama library page for qwen3 (expected name: `qwen3:4b-instruct-2507-q4_K_M` or similar; verify on the page) and repeat the speed check. The AI adapter must also strip any `<think>…</think>` text before JSON parsing.

**Finding 2 — free chat invents facts, which confirms threat T-03.** The prompt gave only one sentence. The model:
- invented reproduction steps ("Create prescription with date X…");
- invented a cause ("discounts/expirations based on time") and a context ("prescription");
- contradicted itself in its reasoning ("changing the service date… shouldn't affect the price");
- added explanations and an emoji nobody asked for.

The title itself was good: "Medicine price remains unchanged when service date is modified." Conclusion: the model can't be used as a free chat for tickets. Every AI call must go through the adapter: strict system prompt, JSON schema with separate `assumptions` and `questions`, no-thinking model, and a validator that rejects reproduction steps the input does not contain. These are already in `13_API_CONTRACTS.md` and `15_AI_MODEL_SELECTION.md`. This run shows they are required, not optional. This was one unstructured prompt, not a verdict on the model; the evaluation set (QA-024) decides.

**Instruct variant, same prompt (2026-12-19).** `ollama show qwen3:4b` lists the `thinking` capability, consistent with Finding 1. Pulled `qwen3:4b-instruct-2507-q4_K_M` (2.5 GB, Apache 2.0):

| Measure | Thinking build (`qwen3:4b`) | Instruct build (`qwen3:4b-instruct-2507-q4_K_M`) |
|---|---|---|
| Reasoning text in output | Yes, despite `/set nothink` | **None** |
| Output tokens for a title | 922 | **14** |
| Total time | 27.6 s | **0.63 s** |
| Generation speed | 34 tokens/s | 35.7 tokens/s |
| Processor / VRAM | 100% GPU / 3.5 GB | 100% GPU / 3.5 GB |

Output: "Medicine Price Remains Constant Despite Service Date Change". It invented nothing, though only a title was requested. It left out the `[Module]` prefix, which is correct because no module was given. Title Case differs from the template's sentence style; the template renderer, not the model, will set the casing.

**Decision (proposed): `qwen3:4b-instruct-2507-q4_K_M` is the primary drafting model**, pending the evaluation set. The thinking build `qwen3:4b` is not used for drafts; it may be removed (`ollama rm qwen3:4b`) to free 2.5 GB, or kept for a later mentor experiment.

Note: `ollama ps` shows a 4,096-token context by default. The adapter must set `num_ctx` explicitly (planned 8,192) and re-check VRAM use, because a bigger context uses more of the 6 GB.

## Still to do (moves to QA-024)

1. ~~Pull the instruct variant of qwen3 4B and repeat the speed check.~~ Done, see above.
2. Run the 10-case evaluation set on the qwen3 4B instruct variant and on `llama3.2:3b`; record results here.
3. Confirm or change the proposed AI targets in AC14.
