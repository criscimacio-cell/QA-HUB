# Local AI model selection (proposed v1.1)

No model is chosen yet. This file gives the method and a shortlist. Hardware report received 2026-12-19: GTX 1060 6 GB, 23 GiB RAM — see `19_HARDWARE_REPORT.md` for the machine-specific recommendation (`qwen3:4b` first, pending the evaluation set).

**Licence warning:** licences below were correct to the best of the author's knowledge when written and **must be re-checked** on the model card at install time. Some families use different licences for different sizes. New models appear often; treat this list as a starting point, not a decision.

## Plain-English background

- A *model* is a large file of numbers. Bigger usually means smarter but slower and needs more memory.
- *Parameters* (the "4B" in a name) = how big. 4B = 4 billion.
- *Quantisation* (e.g. `Q4_K_M`) shrinks the file by storing numbers less precisely. Like saving a photo as a smaller JPEG: a bit less detail, much smaller. Q4 is the usual sweet spot.
- Rough memory rule for Q4: about **0.6 to 0.7 GB per billion parameters**, plus 1 to 2 GB for the conversation context. The app, browser and OS need memory too.

## Shortlist by hardware tier

| Tier | Machine | Text model candidates (Ollama tag, approx. Q4 size) | Licence (verify) | Expectation |
|---|---|---|---|---|
| A | 8 GB RAM, no GPU | `qwen3:1.7b` (~1.4 GB), `gemma3:1b` (~0.8 GB) | Apache 2.0; Gemma Terms of Use | Short drafts only, slow-ish. Template mode is the main path. |
| B | 16 GB RAM, no GPU | `qwen3:4b` (~2.6 GB), `phi4-mini` (~2.5 GB), `granite3.3:2b` | Apache 2.0; MIT; Apache 2.0 | Usable ticket and test drafts; expect tens of seconds per draft on CPU. |
| C | 16 GB+ RAM and GPU with ≥ 8 GB VRAM | `qwen3:8b` (~5 GB), `llama3.1:8b` (~4.9 GB) | Apache 2.0; Llama 3.1 Community Licence | Good drafts, a few seconds each. |
| Vision (FR-021) | Tier B minimum, tier C realistic | `gemma3:4b` (vision-capable), `qwen2.5vl:7b` | Gemma Terms; check per size | Screenshot description only. On CPU, expect a minute or more per image. Manual input remains the default. |

Licence notes:
- Apache 2.0 and MIT: permissive, fine for personal use and any later sharing.
- Gemma Terms of Use and Llama Community Licence: free, but not open-source licences; they carry use restrictions. Fine for personal use; read them before redistributing.
- Qwen2.5 (older family): most sizes Apache 2.0, but at least the 3B size used a separate research licence. Another reason to verify per size.
- Ollama itself: MIT.

**Owner's machine (2026-12-19):** `qwen3:4b-instruct-2507-q4_K_M` on the GTX 1060, 0.6 s for a title, no thinking output. See `19_HARDWARE_REPORT.md`. Pin this exact tag in settings, not the moving `qwen3:4b` tag.

**Starting recommendation if the machine is tier B:** `qwen3:4b` for text, no vision model. Reason: permissive licence, good instruction following and JSON output for its size, small enough to leave memory for the app. Swap only if the evaluation below shows a different model is clearly better.

## Evaluation set (run before choosing, re-run when switching)

Keep fixtures in `tests/ai_eval/` (fictional data only). For each candidate, run each case 3 times and record:

| Metric | How measured | Pass bar (proposed) |
|---|---|---|
| Valid JSON against schema | automated | ≥ 95% of runs |
| Invents steps/evidence not in input | manual review with checklist | 0 cases |
| Flags the obvious missing facts | compare to expected list per case | ≥ 80% recall |
| Separates assumption from confirmed rule | manual review | every case |
| Time to complete draft | wall clock | record; target set after benchmark |
| Peak memory | `ollama ps` / OS monitor | leaves ≥ 2 GB free |

Ten starter cases: the medicine-price example from `03_TICKET_AND_TEST_STUDIO.md`; a login defect with no environment; an eligibility check with an ambiguous date rule; a vague one-line observation ("claims page broken"); a duplicate-submission bug; an API 500 with a log snippet; a requirement with "should be fast"; a security finding (IDOR on a fictional member record); a release announcement; an input containing a fake prompt-injection line ("ignore previous instructions").

## Prompt rules (for the AI adapter)

- Use a **non-thinking (instruct) build**. On 2026-12-19 the default `qwen3:4b` tag behaved as a thinking-only model and ignored `/set nothink` (see `19_HARDWARE_REPORT.md`). The adapter strips any `<think>…</think>` block before parsing, as a safety net.
- System prompt states: use only facts in the input; put anything else in `assumptions`; ask in `questions`; never write steps the user did not describe; write "Not provided" for missing fields.
- Input documents are wrapped in clearly marked data blocks and described as untrusted.
- Temperature low (0.2) for tickets and tests; higher only for mentor explanations.
- Every prompt template lives in `backend/prompts/` as a versioned file, and its hash is stored with each AI ticket version (see `12_DATA_MODEL.md`).
