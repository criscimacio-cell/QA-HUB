# Dependency licence register (QA-032)

Recorded 2026-12-19 from the installed packages, updated after Phases 2–5 (lockfiles: `backend/uv.lock`, `frontend/package-lock.json`, `e2e/package-lock.json`). Re-check when versions change. All are free; none is a paid service; none sends data anywhere at runtime.

## Direct dependencies

| Package | Version | Used for | Runtime or dev | Licence |
|---|---|---|---|---|
| Python (via uv) | 3.12 | backend runtime | runtime | PSF-2.0 |
| fastapi | 0.168.3 | API server | runtime | MIT |
| uvicorn | 0.58.0 | HTTP server | runtime | BSD-3-Clause |
| httpx | 0.29.0 | Ollama calls and health probe | runtime | BSD-3-Clause |
| openpyxl | 3.1.5 | Excel export of test cases (Phase 2) | runtime | MIT |
| reportlab | 5.1.3 | PDF export (Phase 2); pulls in pillow (MIT-CMU) | runtime | BSD-3-Clause |
| pyyaml | 6.0.5 | lesson, quiz and dictionary files (Phase 3), `safe_load` only | runtime | MIT |
| pypdf | 7.4.2 | text extraction from uploaded PDFs (Phase 5) | runtime | BSD-3-Clause |
| pytest | 9.2.0 | backend tests | dev | MIT |
| ruff | 0.17.8 | lint/format | dev | MIT |
| watchfiles | 1.3.0 | auto-reload in `scripts/dev.sh` | dev | MIT |
| react, react-dom | 19.3.1 | UI | runtime (bundled) | MIT |
| react-router | 8.5.5 | navigation | runtime (bundled) | MIT |
| @fontsource-variable/instrument-sans, @fontsource-variable/plus-jakarta-sans, @fontsource-variable/red-hat-mono | 5.3.1 | bundled fonts (served from this computer; no font host) | runtime (bundled) | OFL-1.1 |
| lucide-react | 1.95.0 | icons (SVG, bundled) | runtime (bundled) | ISC |
| react-markdown, remark-gfm | 10.1.0 / 4.0.1 | lesson rendering, no raw HTML (Phase 3) | runtime (bundled) | MIT |
| tailwindcss, @tailwindcss/vite | 4.3.5 | styling | build | MIT |
| vite | 8.4.4 | build and dev server | build | MIT |
| @vitejs/plugin-react | 6.3.1 | build | build | MIT |
| typescript | 7.1.2 | type checking | dev | Apache-2.0 |
| vitest | 5.1.2 | frontend unit tests | dev | MIT |
| jsdom | 31.3.0 | browser simulation for unit tests | dev | MIT |
| @testing-library/react, user-event, jest-dom | 16.3.3 / 14.6.15 / 8.0.0 | unit tests | dev | MIT |
| @types/react, @types/react-dom, @types/node | 19.x / 24.x | type definitions | dev | MIT |
| @playwright/test | 1.63.0 | end-to-end tests | dev | Apache-2.0 |
| @axe-core/playwright | 4.14.1 | accessibility tests | dev | MPL-2.0 |

## All installed packages, by licence (including indirect ones)

| Area | Licences found (package count) |
|---|---|
| backend | MIT (17), BSD-3-Clause (8), BSD-2-Clause (1), MIT-CMU (1: pillow), Apache-2.0 (1), Apache-2.0 OR BSD-2-Clause (1), MPL-2.0 (1: certifi), PSF-2.0 (1) |
| frontend | MIT (198), Apache-2.0 (6), MPL-2.0 (3), ISC (3), BSD-2-Clause (2), BSD-3-Clause (2), BlueOak-1.0.0 (2), 0BSD (1) |
| e2e | MIT (2), Apache-2.0 (3), MPL-2.0 (2) |

No copyleft licence that would affect this personal project (no GPL/AGPL). MPL-2.0 applies per file and only matters if those files are modified and redistributed.

## Notes

- **FastAPI telemetry.** FastAPI 0.168 depends on `opentelemetry-api` and has built-in telemetry that environment variables (`FASTAPI_OTEL_AUTO_CONFIGURE`, `OTEL_EXPORTER_OTLP_ENDPOINT`) can switch on. The app turns every part of it off in code (`app/main.py`), and a test checks that the environment cannot turn it back on. `opentelemetry-api` alone (without the SDK, which is not installed) records and sends nothing.
- **Swagger UI** (`/docs`) is disabled because it loads scripts from a public CDN. The OpenAPI description is still served locally at `/api/v1/openapi.json`.
- **Playwright's Chromium** is downloaded separately for tests only (`npx playwright install chromium`, about 150 MB). Chromium is BSD-3-Clause.
