# Changelog
## App 0.16.0 — "Editorial Precision" design (2026-12-22)
- New look from the supplied design system (docs/DESIGN_SYSTEM.md): cool chalk surfaces, white cards with hairline borders, navy ink, crimson accent, flat tonal layers with no shadows.
- Fonts: Plus Jakarta Sans (headings), Instrument Sans (interface), Red Hat Mono (IDs, versions, times, tabular numbers). Bundled; no font host.
- Sidebar and quick links have icons; the selected menu item is a tinted row. The header shows the app version and a search icon.
- Dashboard rebuilt to the mockup: icon quick-start cards, recent tickets with a type pill and time, status pills, the model in a tonal box, backups and "Waiting on you" panels.
- Status colours are dedicated tokens (success, warning, error and their containers), separate from the accent, in light and dark.
- Motion follows the design system: 120 ms colour changes, 200 ms fade-in, nothing moves on hover except the arrows on quick links; buttons no longer lift (0.14.0). Loading placeholders are static; the spinner and the loading bar remain.
- Crimson is the default accent; plum, indigo, petrol, graphite and green stay available in Settings. Settings that were on plum (the 0.15.0 default) move to crimson (migration 009).
- Fixed while testing: the build inlined small font files as data: URLs, which the content security policy blocks; fonts are now always separate files.
- 305 backend, 204 frontend and 81 end-to-end tests pass, including accessibility scans of every page in light and dark.
## App 0.15.0 — Accent colours; plum by default (2026-12-22)
- The accent (links, focus rings, the selected menu item, checkboxes, the loading bar) is now plum by default. The earlier green was close to the green of passed results, so a link or the selected item could read as a status.
- Settings → Appearance → Accent colour: Plum, Indigo, Petrol, Graphite or Green (the earlier look). Saved with your settings and in backups; applied before the page is drawn, so there is no flash of the old colour.
- Passed and "good" states (status dots, success messages, the copy tick, an under-limit bar) now always use their own green, whatever the accent.
- Contrast checked for every accent: link and text shades at least 6.7:1 on the paper and on dark. The accessibility scan runs on Settings, Toolbox and Academy for each accent in light and dark.
- Database: settings gets an accent column (migration 008); existing settings become plum.
- 304 backend, 204 frontend and 81 end-to-end tests pass.
## App 0.14.0 — Motion and loading states (2026-12-22)
- Buttons lift 1px on hover, press in on click and ease back; tool and menu chips press in too. Disabled buttons stay still.
- Buttons that wait for the server (save, draft with AI, ask, check, run, create backup and others) show a spinner, keep their words and cannot be pressed twice.
- Pages and toolbox panels fade in when opened; notices ease in; the phone menu slides in; the copy button shows a tick.
- Pages that load data show a spinner with words and grey placeholder lines in the shape of what is coming, instead of a bare "Loading…".
- A thin bar under the header moves while the app waits for the server; it appears only after 250 ms, so quick requests do not flicker it.
- The header is slightly translucent over scrolled content.
- People whose system asks for reduced motion get none of this (tested).
- Tests now wait for fade-ins to finish before accessibility scans, so contrast is measured at rest.
- 303 backend, 204 frontend and 79 end-to-end tests pass.
## App 0.13.0 — Toolbox: five everyday QA tools (2026-12-22)
- HAR analyser (API and logs): load a HAR saved from DevTools; summary of requests, failed (4xx, 5xx, no response), slow (threshold you set) and repeated requests (same method, URL and body); filter and search; per request: headers, query, bodies, timing ("most of the time was waiting for the server"); Copy for ticket and Copy as cURL with tokens, cookies and passwords hidden; download the list as CSV; download a cleaned HAR (secret headers, cookies, query values and JSON keys hidden; response bodies removed by default).
- Log viewer (API and logs): paste or load a log; stack traces stay with the line that started them; level and time read from common formats (ISO, Apache, syslog, JSON lines); filter by level, text or regex, time range and "only with a stack trace"; most repeated errors and warnings with numbers and IDs ignored; passwords, tokens, Bearer values and JWTs hidden by default; copy or download the shown entries.
- Table compare (Data): two CSV, TSV or .xlsx exports (or pasted Excel cells) matched by key columns, chosen automatically when one is unique in both; same, changed (cell by cell), only in A, only in B; options to ignore spaces, case, 100 vs 100.00 and chosen columns; warnings for columns that differ, duplicate and empty keys; download differences as CSV; copy a summary for a ticket. The .xlsx reader runs in the browser and uses the values Excel last saved (formulas are not recalculated); old .xls is not supported.
- Upload test files (Test design): valid PDF, PNG and JPEG, text or random files of an exact size (padding inside the file, so they still open); sizes 1 byte under, at and over a limit in both readings of KB/MB (1,000 and 1,024 based); 22 tricky files: empty, wrong extension, double extension .pdf.exe, no extension, damaged PDF and PNG, PNG claiming 30000 × 30000 pixels, accented/emoji/symbol/255-character names, CSV with BOM, UTF-16, semicolons, CRLF, formula cells, 10,000 rows, and an SVG with a script.
- Test session timer (Test design): charter, area, build and time box; start, pause, resume, end; notes tagged Bug, Question, Idea, Blocked or Note (or typed as b:, q:, i:, x:) with the session time; report in Markdown, Jira wiki or plain text; kept in this browser across reloads until a new session; Save to Knowledge (with the same patient-data and secret check as a new note).
- Fixed while testing: the HAR request list showed access_token query values in full (only the detail view hid them); generated text files stopped at 1,000,000 bytes.
- 303 backend, 201 frontend and 77 end-to-end tests pass, the end-to-end suite twice in a row; the five tools are in the accessibility scans in light and dark themes.
## App 0.12.0 — Toolbox: Character counter (2026-12-22)
- New Data tool "Character counter". Counts update as you type: characters (as a person sees them, so 👍🏽 is 1), code points, UTF-16 units and UTF-8 bytes side by side, plus words, sentences, lines and paragraphs. Selecting part of the text counts only that part.
- Check against a limit: type a limit, choose what it counts (characters, code points, UTF-16 units or UTF-8 bytes), optionally ignore spaces at the start and end. A bar and "N left / N over" update live, every unit is shown against the same limit, the part over the limit is highlighted, and the tool warns when a plain cut at the limit would split a character (e.g. an emoji at a byte limit). Presets for common limits (HTML maxlength, VARCHAR, NVARCHAR, Oracle VARCHAR2 BYTE, one SMS, bcrypt's 72 bytes); these are typical defaults, so check the real system's settings.
- Details: bytes in UTF-16 and Latin-1, letters (upper/lower), digits, punctuation, whitespace, non-ASCII, emoji, combining marks, longest line, line endings (warns on mixed LF/CRLF), spaces at start or end, double spaces, and scripts (warns when Latin is mixed with look-alike Cyrillic or Greek letters).
- SMS: GSM-7 or UCS-2, units and number of messages (160/153 or 70/67), which characters force UCS-2 and which count double. Standard GSM arithmetic; providers can differ.
- Hidden characters: zero-width spaces, no-break spaces, byte order marks, direction marks and other control or format characters are listed with their codes, shown marked in the text, and can be copied without them or removed from the text.
- Characters table: each distinct character with its code, kind, count and UTF-8 size; filter to unusual ones; copy as Markdown.
- 303 backend, 189 frontend and 72 end-to-end tests pass; the new tool is included in the accessibility scans in light and dark themes. A toolbar radio test failed once in one full run and could not be reproduced in two more runs; the new test clicks the visible label instead and passed 8 times in a row.
## App 0.11.0 — Toolbox: Redact screenshot becomes a screenshot editor (2026-12-21)
- Tools: Redact (solid black), Pixelate, Box, Highlight, Arrow, Pen, Text (plain or on a coloured label), numbered Steps (1, 2, 3… placed in order) and Crop. Seven colours, three line widths and three text sizes, scaled to the image so marks stay readable on large screenshots.
- Load by choosing a file, dropping it, or pasting (Ctrl+V) a screenshot; PNG, JPEG, WebP, GIF or BMP.
- Undo, redo (buttons, Ctrl+Z, Ctrl+Y) and Clear all; a status line counts marks and redacted areas.
- Keyboard: rectangle tools (redact, pixelate, box, highlight, crop) can be placed by typing the area in pixels, so redaction no longer needs a mouse. Arrows, pen, text and steps still need a mouse or touch.
- Download PNG or copy the image to the clipboard (the browser may ask permission). The export is pixels only: no file name, camera or location data.
- Pixelate is for faces and backgrounds, not text: blurred or pixelated text can sometimes be read back. Use Redact for names, numbers and IDs.
- Fixed while testing: text placed near the edge was cut off; a toolbar radio button could miss its click because the hidden input sat outside its label.
- 303 backend, 183 frontend and 71 end-to-end tests pass; the browser test checks the exported pixels (black redaction, blue box, red arrow, crop size, pixel blocks) and that a non-image file is refused.
## App 0.10.0 — Toolbox upgrade: the 5 test design tools (2026-12-21)
- Boundary values: now for numbers, text length and dates; each edge can be "allowed" or "not allowed" (for rules like "more than 0"); 2-value or 3-value analysis; an equivalence-partition table; an "Also test" list per type (empty, letters, one decimal place too many, negative, spaces around, far too large; only spaces and emoji for length; 29 February in a non-leap year and day/month order for dates); copy per value; export as CSV, Markdown or numbered test cases. Text-length values are counter strings (*3*5*7*10*), so a cut-off shows exactly where.
- Date checks: exact age in years, months and days; facts about a date (weekday, ISO week, day of year, quarter, leap year, days in month); years/months/days and weeks between two dates; working days between two dates and adding working days, skipping weekends and the holidays you paste (no holiday list is built in: they change every year); add days, weeks, months or years; period test dates with included or excluded edges, plus 29 February, the first month-end and 31 December when they fall inside; export.
- Pairwise combinations: "never together" rules (e.g. Plan = Bronze & Channel = Mobile) that rows always respect; 3-wise (every triple) as well as pairs; each run checks itself and says "every pair appears at least once" or how many are missing; warns when the rules make some combinations impossible; export as CSV, Markdown or test cases. The example still needs 10 rows (9 is the minimum possible for it); the largest allowed input (15 parameters × 20 values) takes about half a second here.
- Edge-case inputs: cases by field type (any text, name, email, number, date, password, URL) with an expected result for each; filter by group; download CSV or copy as Markdown; counter-string and repeated-character generators up to 1,000,000 characters; the length check compares against the limit (characters, UTF-16 units and bytes) and shows hidden characters marked, with a copy that removes them. Email cases use the reserved example.test domain.
- Test patients: choose columns, including age and plan status on a chosen date and an example.test email; edge-case rows can be turned off; output as CSV, TSV (for Excel), JSON, SQL INSERT (with a table name) or Markdown; a preview table; download.
- Fixed while testing: the exact age for a 29 February birthday disagreed with the full years shown next to it; switching boundary field type kept the old "not allowed" edges; "1 characters"; two output blocks had a second copy button that copied only the preview.
- 303 backend, 178 frontend and 71 end-to-end tests pass; the end-to-end accessibility scans now include all five tools with results showing, in light and dark themes.
## App 0.9.0 — Toolbox upgrade: the 13 API, log and data tools (2026-12-21)
- Each tool gained the features common in popular online versions, still running only in this browser (nothing is sent anywhere):
  - JSON format: formats as you type; line/column and a caret on errors (found by the tool itself, because browsers word JSON errors differently and some give no position); 2/4 spaces, tab or minify; sort keys; collapsible tree; path query ($.a[0], [*], [-1], ..key); unwrap stringified JSON; escape as a string; load file; size and depth facts.
  - JSON compare: ignore array order, treat 1 and "1" as equal, ignore listed keys; filter by change type; swap; copy as text; download CSV.
  - XML format: formats as you type, keeps the <?xml?> declaration; XPath query; XML to JSON; indent choice; element and attribute counts.
  - JWT decode: coloured parts; claims explained (exp, iat, nbf shown as dates with "in 3 days"/"2 hours ago"); warnings for expired, not yet valid, no expiry and alg "none"; signature check with a secret (HS256/384/512) or public key (RS, PS, ES). A warning stays on screen that decoding alone proves nothing.
  - Timestamps: live clock with copy buttons; many timestamps at once (one per line); RFC 2822; relative time; date + time + zone to Unix time.
  - HTTP statuses: 38 codes with a "what to check" hint for testers; filter by class.
  - Base64 / URL: plus HTML entities and hex; encode and decode; URL-safe Base64; encode a file; decoded files are recognised (PDF, PNG, JPEG, GIF, ZIP, GZIP, WebP) with download and image preview; URL broken into parts with secret parameters hidden.
  - Hash / checksum (was SHA-256): MD5, SHA-1, SHA-256, SHA-384, SHA-512 at once, of text or a file; HMAC with a key; paste an expected checksum to check a download; hex or Base64. MD5 and SHA-1 are marked "checksums only, not secure".
  - Regex test: flag checkboxes, highlighted matches, named groups, replace preview, a library of common patterns, cheat sheet.
  - Text diff: side by side or unified, word-level highlights inside changed lines, ignore spaces or case, only changed lines, load files, copy as unified diff.
  - CSV view: auto-detects the delimiter (comma, semicolon, tab, pipe); sortable columns; search; column summary (empty, unique, numeric); empty cells and cells with stray spaces marked; duplicate and ragged rows counted; download as JSON; copy as Markdown table.
  - SQL playground: tables sidebar, examples, recent queries, Ctrl+Enter to run, row count and time, sortable results, copy as Markdown, download CSV.
  - cURL to ticket: output as ticket text, Markdown, Jira or a clean cURL; browser noise headers (sec-ch-ua, user-agent…) left out by default.
- Fixed while testing: "Clean cURL" output put passwords from the request body back in; secrets in JSON and form bodies are now hidden there too. The CSV "(empty)" marker failed the contrast check. JWT header and payload tables were misaligned and "Copy payload json" lost its capitals.
- Limits: a badly written regex can still freeze the tab (the browser gives no safe way to stop it); clean cURL with hidden secrets will not run as is; nothing here sends requests (no HTTP client, by design).
- New browser tests drive every upgraded tool and scan each with results showing, in light and dark themes. 303 backend, 158 frontend and 71 end-to-end tests pass.
## App 0.8.0 — My tools: your own tools in the Toolbox (2026-12-20)
- New "My tools" dropdown in the Toolbox lists the tools in your private folder `<data dir>/my-tools/` (default `~/.local/share/qa-companion/my-tools/`), outside the repository, so work tools are never committed. Each tool has a small `qa-tool.json`; format in docs/MY_TOOLS.md.
- Three kinds, each run unchanged: page (an HTML tool, shown in a frame from a second local address, 127.0.0.1:port+1, so it keeps its own saved settings but cannot reach the app's data or the internet), script (a form built from its inputs; runs the program without a shell, shows exit code and output, offers the files it wrote and a zip), server (start and stop a tool's own local web server, shown in a frame; a server you started yourself is reused and never stopped).
- A tool with a mistake in its file, or a missing program (e.g. PHP), is listed as "(needs attention)" with the reason.
- The app's security policy now lets it frame pages from 127.0.0.1 and localhost (frame-src); nothing else was loosened.
- Tested here with the owner's 7 tools (kept private, not committed) on synthetic inputs: 2 page tools (file load, compare and export inside the frame behave as when opened directly), 3 script tools (correct output files) and 2 server tools (PHP and FastAPI: start, shown in the frame, stop). One server was started with uv-installed packages instead of the owner's own virtual environment; nothing has run on the owner's machine yet.
- An accessibility test scanned the Toolbox after scrolling, when the sticky header partly covers the first row of buttons; it now scans from the top.
- 303 backend, 125 frontend and 69 end-to-end tests pass.
## App 0.7.2 — Fits any screen size (2026-12-20)
- Wide monitors: the page area was capped at 1,080 px (ticket pages at 720 px), so a 1920 px screen was mostly empty. Work pages now use the width (up to about 1,800 px). On screens 1280 px and wider, a ticket shows the text to copy beside "Edit and self-check", with attachments beside version history; the Tickets page shows the new-ticket form beside saved tickets. The ticket text box grows with the window height.
- Reading pages (lessons, mentor, dictionary, settings) keep a narrower column on purpose: very long lines are harder to read.
- Phones and narrow windows (under 768 px): the menu took 240 px and the content was squeezed to 165 px with sideways scrolling. The menu now opens over the page from "Show menu", closes after choosing a page, with Escape or by tapping outside. The header search fills the free space; the app name is hidden visually on small phones but still read by screen readers. Dropdowns with long options (Mentor's lesson list) no longer push the page wider than the screen.
- New browser tests: ten main pages at 390, 1024, 1366 and 1920 px never scroll sideways; work pages use the width on a wide monitor; the phone menu opens, passes the accessibility scan and closes. The dark-theme accessibility test now waits until the theme is applied (it could measure the page mid-switch).
- 268 backend, 125 frontend and 65 end-to-end tests pass (the end-to-end suite twice in a row).
## App 0.7.1 — Toolbox fixes after testing every tool in the browser (2026-12-20)
- Fixed: Redact screenshot never worked in the app. It loaded the image through a blob: URL, which the app's security policy blocks, so every upload failed with "The image could not be read". It now reads the file as a data: image (already allowed); the policy was not loosened. Choosing a wrong file type now also clears the previous screenshot.
- Fixed: Test patients gave a plan end date to patients with no plan, and the newborn row could have a plan ending before the birth date. The newborn's "today" used the UTC date, which is yesterday in Manila before 8 a.m.; it now uses this computer's date.
- Fixed: invalid XML showed the browser's raw error page text; it now says "Not valid XML: <reason>". Invalid JSON no longer repeats the line and column. CSV view warns when a quote is never closed. "1 rows" is now "1 row" in the SQL playground and CSV view.
- New browser test drives all 19 Toolbox tools with inputs whose correct output is known (before, only JSON format and the SQL playground were driven end to end). The redact test checks the downloaded PNG's pixels and fails on the old code.
- 268 backend, 125 frontend and 59 end-to-end tests pass.
## Desktop launcher for Ubuntu (2026-12-20, app still 0.7.0)
- scripts/install-launcher.sh adds QA Companion to the app menu with its own icon; --autostart also adds a systemd user service that starts the server at login. scripts/uninstall-launcher.sh removes both; data is never touched.
- scripts/launch.sh (what the menu item runs): starts the server if needed, rebuilds the screens only when frontend files changed, runs npm ci when the lockfile changed, restarts a launcher- or service-started server when the code version differs after a pull, refuses if another program holds the port, then opens a Chrome/Chromium --app window with a separate profile (no extensions). scripts/quit.sh stops only a server the launcher or the service started, never one started by hand or by the tests.
- Fixed: the screens were not rebuilt when a server was already running (including the --autostart service, whose install only built when no build existed), so a pulled update could show old screens. The launcher now checks for changed frontend files on every open; a reload then shows the new screens. It also no longer opens a window on an older server started by hand; it tells you to stop it.
- Tested here in a throwaway home folder: install, first launch, second launch reuses the server, restart after a version change, rebuild after a source change, port held by another program, quit leaves a hand-started server alone, uninstall keeps data. Not tested here: the --autostart service (no systemd in this environment), the real Chrome window, the Ubuntu menu and dock.
## App 0.7.0 — Ticket self-check and spaced review (2026-12-20)
- Ticket self-check (Tickets, new and saved tickets): "Check my ticket" runs fixed rules, no AI, and lists what to fix, tips and what is done well, each linked to the lesson that explains it. Rules: required fields missing, possible patient data or secrets, vague or long title, title without module (defects), environment without a build or version, steps not numbered or vague ("check the page"), vague actual result, expected result same as actual or still only proposed, no evidence, opinion words, guesses outside the notes, more than one problem in one ticket. It checks wording and completeness only, never whether the facts are true. New endpoint POST /api/v1/tickets/check.
- Spaced review (Academy): a mastered lesson comes back for a short re-quiz after 3 days, then 10, 30 and every 90 days. A missed review comes back the next day; mastery is never taken away (Q-09). Attempts before the due date are practice and do not move the schedule. Shown on the Dashboard ("Due for review"), the lesson page, the Progress table and after each quiz. Migration 007 adds lesson_reviews and schedules lessons you already passed (first review 3 days after your first pass). New endpoint GET /api/v1/reviews.
- The review intervals are a simple fixed choice, not tuned from research or from your results.
- 268 backend, 123 frontend and 55 end-to-end tests pass.
## App 0.6.0 — All 12 Academy tracks have lessons (2026-12-20)
- 12 more draft lessons with quizzes (reviewed_by: null, for your review under Q-06); the Academy now has 41 lessons and every track has at least two:
  - Security: Injection and XSS concepts for testers; Privacy and safe test data.
  - Automation (new track 8): What to automate, and what not to; Locators and assertions in UI tests.
  - Integration (new track 9): Data flow and field mapping between systems; When the other system fails (timeouts, retries, duplicates).
  - Performance (new track 10): Response time, throughput and percentiles; Load, stress, spike and soak tests.
  - Specialized (new track 11): Testing file uploads and CSV imports; Testing AI features.
  - Advanced: Release readiness and honest QA metrics; Git and CI/CD for testers.
- Lesson links to checklists now use the checklists' real titles. A mapping example that matched a planted defect in the Medicine claim lab was replaced.
- 257 backend, 118 frontend and 53 end-to-end tests pass; the end-to-end suite opens every one of the 41 lessons and runs the accessibility scan.
## App 0.5.0 — 13 more Academy lessons (2026-12-20)
- Academy now has 29 lessons. New, all drafts with reviewed_by: null for you to review (Q-06):
  - Manual testing: Test plans that people actually read; Smoke, sanity and regression testing.
  - Web (new track 4): Frontend, backend and where a bug lives; Browser DevTools for testers; Cookies, sessions and browser storage; Accessibility testing basics.
  - API: HTTP methods and status codes; Headers, JSON bodies and API contracts; Authentication and authorization in APIs.
  - Database (new track 6): SQL SELECT, WHERE and NULL; Joins and data integrity checks.
  - Security (new track 7): Access control and IDOR (authorised test systems only).
  - Advanced (new track 12): Risk-based testing.
- Each lesson has every required section and a 4–5 question quiz, and points to practice that exists in the app (labs, SQL playground, Toolbox, checklists). The SQL in the database lessons was run against the playground data. Lesson examples do not give away the planted defects in the practice labs.
- Fixed: wide code blocks in lessons, mentor answers and knowledge items could not be scrolled with the keyboard (WCAG 2.1.1). They can now be focused. Lessons and mentor answers now use the same Markdown renderer as Knowledge.
- New browser test opens every lesson, checks the draft banner and quiz, and runs the accessibility scan. 257 backend, 118 frontend and 53 end-to-end tests pass.
## App 0.4.0 — More QA tools and a structured knowledge base (2026-12-20)
- Toolbox: six new tools, and the menu is grouped (Test design, API and logs, Data, Evidence). It now opens on Boundary values.
  - Boundary values: min/max/step give the 7 classic just-below/at/just-above values with Accept/Reject. Decimals use integer maths, so 0.1 steps don't drift.
  - Date edge cases: month-end adding (31 Jan + 1 month = 28/29 Feb, flagged), age on a date (29 Feb birthdays), inclusive coverage-period boundaries.
  - Pairwise combinations: "Name: a, b, c" lines give a small set covering every pair of values, with the full-combination count beside it.
  - Edge-case inputs: length limits, spaces, Filipino names (ñ, apostrophes, hyphens), Unicode, numbers as text, input-handling strings. Copy one or all.
  - Timestamp converter: epoch seconds/ms or ISO to UTC, Asia/Manila and local time; warns when no time zone is given.
  - cURL to ticket: turns a copied cURL into a readable request block. Tokens, cookies, passwords, API keys and user:pass in URLs are masked by default.
- Knowledge: each item has a type (business rule, environment, test data, known issue, release notes, how-to, checklist, meeting, other) with an optional starting outline, a module, and a pin. The list filters by type and module; pinned items come first. Items open in a formatted view.
- Knowledge: 8 built-in checklists and templates (regression before release, API testing, UAT readiness, exploratory charter, defect reproduction questions, healthcare claims test ideas, test-evidence privacy, environment smoke test). Boxes can be ticked, the list copied as Markdown or saved to your notes. All are drafts with reviewed_by: null, for you to review (Q-06). They appear in global search.
- Database migration 006 adds type, module and pin. Restoring an older (schema 5) backup is tested and migrates it.
- Fixed: checklist checkboxes had no accessible names. Animations are cut for people who ask for reduced motion.
- 257 backend, 117 frontend and 52 end-to-end tests pass (end-to-end three times in a row). Still not verified: any real AI model or GPU, and the owner checks in docs/PHASES2-5_EVIDENCE.md. Not added: an HTTP client (the app stays local-only; use Postman).
## App 0.3.1 — Hardening the working modules (2026-12-19)
Found by an edge-case sweep of all 60 API endpoints (hostile inputs, damaged files, malformed AI replies) and by walking each module in a real browser. Each fix has a regression test.
- AI safety: a prompt longer than the model's 8,192-token context was silently cut at the start by Ollama, dropping the "do not invent facts" rules. Over-long input is now refused with a clear message, and the template fallback is still offered.
- Knowledge questions: 5 sources x 4,000 characters went over that limit and always sent the start of each document. Sources now share the budget, and each sends the passage that matched the question. Document analysis is trimmed to the budget too.
- AI JSON wrapped in a Markdown code fence is accepted instead of rejected.
- Lost work: leaving a form with typed text (new ticket, ticket edit, new test suite, knowledge note and edit, lesson notes) now asks first, for menu links, search, Back and tab close or reload. The app now uses a React Router data router for this.
- Quiz: checking an untouched quiz recorded a 0% attempt and showed every answer. It now asks for at least one answer; the server refuses such attempts as well.
- Search excerpts showed raw brackets around matched words; matches are now highlighted, and real brackets in documents are left alone.
- Backups: a damaged backup could be uploaded and only failed at restore. Upload now verifies the file at once, refuses it with the failed checks, and does not keep it.
- SQL playground: a NUL character caused a server error; now a clear message. Unhandled errors were logged with status 0; now 500.
- Test cases from rules no longer repeat the requirement ID in the scenario ("[R-1] Met: ..." instead of "[R-1] R-1 met: ..."). "Delete suite" is set apart from the export buttons.
- 246 backend, 86 frontend and 47 end-to-end tests pass. Still not verified: any real AI model or GPU (none in this environment), and the owner checks in docs/PHASES2-5_EVIDENCE.md.
## App 0.3.0 — Code runner (Q-10: rootless Docker) (2026-12-19)
- Q-10 answered: rootless Docker. New automation lab: write Python unittest tests for a pricing rule; they run against the correct code and four variants with one planted defect each; tests that fail on correct code count for nothing.
- Runner: Docker CLI, refuses unless the daemon reports `name=rootless`; no network, read-only filesystem, read-only code mount, small noexec /tmp, user 65534, all capabilities dropped, no-new-privileges, 256 MB memory without swap, 1 CPU, 64 processes, 20 s limit (container killed), output capped, one run at a time, work folder deleted after each run.
- Setup steps shown in the app, including cgroup delegation (needed for CPU limits on Ubuntu 22.04) and fuse-overlayfs (ZFS).
- Docker is faked in tests; the harness is real. Not run against a real Docker daemon.
## App 0.2.1 — UI restyle (2026-12-19)
- New visual design: warm paper-and-ink neutrals, one deep green accent, hairline borders instead of shadows, ink primary buttons, serif page titles (Source Serif 4), IBM Plex Sans and Mono. No gradients, glass effects or glow. Fonts are bundled (OFL-1.1); nothing loads from the internet.
- Sidebar grouped into Work and Learn; sticky header with global search (press "/" to focus).
- Dashboard: quick-start row, recent tickets, status and backups side by side.
- Dates shown without seconds; quieter link underlines; status badges use a dot plus words.
- All 210 backend, 76 frontend and 46 end-to-end tests pass, including axe-core in both themes. Fixed during the restyle: the logo link's accessible name did not match its visible text.
## App 0.2.0 — Phases 2–5 built in one go (2026-12-19)
Built under the owner's override of the phase gate (AGENTS.md). Automated tests pass in the cloud session; owner checks pending, so no phase after 1 is closed (docs/PHASES2-5_EVIDENCE.md).
- Phase 2: templates; Ticket Studio with template and local-AI drafts (guards remove invented steps/facts; fallback when AI is off or down); append-only versions; sensitive-data warning before save; plain/Markdown/Jira wiki output; PDF/Markdown/text export. Test Case Studio with rule-based requirement gaps and AI drafts; CSV/XLSX/PDF export.
- Phase 3: Academy with 15 draft lessons in Tracks 1–3 and quizzes (unreviewed, labelled so); dictionary with Taglish lines (draft); progress (mastery ≥ 80 % once); notes; mentor with lesson grounding and a search fallback.
- Phase 4: three labs (login, eligibility API, medicine claim) with planted defects, guided/independent modes, reset, findings, reveal and score, link to write a ticket. Code runner disabled until Q-10.
- Phase 5: toolbox (JSON format/compare, XML, JWT decode, Base64/URL, regex, text diff, synthetic test patients, CSV, SQL playground, SHA-256, HTTP statuses, screenshot redaction); ticket attachments with AI description (suggestions only); knowledge base with PDF/text upload, full-text search and cited AI answers; global search; backup with attachments, upload and restore.
- Tests: 210 backend, 76 frontend unit, 46 end-to-end with axe-core. All passing.
- Defects found and fixed: damaged backup gave a server error; knowledge questions needed every word to match; unclear message for blocked SQL; an accessible-name mismatch; plus Phase 2–4 fixes listed in the evidence file.
- Not built: toolbox HTTP client (local-only design; Postman covers it). Not measured: AI quality (QA-024 needs the owner's GPU).
## App 0.1.0 — Phase 1: application shell (2026-12-19)
First application code. Built and tested in the cloud session. The owner reported all seven manual checks passed on their Ubuntu machine on 2026-12-19, so Phase 1 is closed (docs/PHASE1_EVIDENCE.md).
- Backend (FastAPI, Python 3.12): loopback-only config; Host/Origin checks; security headers; logs without bodies or query strings; SQLite with numbered SQL migrations; settings API; health API with four local-AI states; backup (VACUUM INTO, manifest with hashes, integrity check, atomic) and verify-backup; serves the built UI.
- Frontend (React, TypeScript, Tailwind): sidebar with all ten sections; "Planned for Phase N" pages with no controls; light/dark/system theme saved on the server and applied before first paint; Dashboard status; Settings for theme, AI and backups.
- Tests: 89 backend, 37 frontend unit, 31 end-to-end including axe-core on every page in both themes. All passing.
- Defects found and fixed during the phase: theme radio lagged behind the server response; FastAPI's built-in telemetry could be enabled by environment variables (now off in code).
- Decisions applied: P1-1 to P1-6. Planning files moved to docs/planning/; hardware check moved to scripts/.
- Not done in Phase 1 by plan: restore (Phase 5), global search (Phase 5), PHI warning (Phase 2), explanation-style setting (Phase 3).
## Planning v1.6 (2026-12-19)
- Added 20_PHASE1_PLAN.md: Phase 1 scope, 6 decisions for approval (P1-1 to P1-6), dependency and licence list, layout, feature details, tests mapped to ACs, manual checklist, work order, risks. Waiting for owner approval; no code written.
## Planning v1.5 (2026-12-19)
- The instruct build `qwen3:4b-instruct-2507-q4_K_M` gave a title in 0.63 s with no thinking output, 100% on the GPU. It is the proposed primary drafting model, pending the evaluation set (QA-024). The settings must pin the exact tag rather than the moving `qwen3:4b` tag.
## Planning v1.4 (2026-12-19)
QA-001 hardware assessment done. No application code written.
- Benchmark: `qwen3:4b` runs 100% on the GTX 1060 at about 34 tokens/s, using 3.5 GB of VRAM.
- Findings: the default `qwen3:4b` tag ignored no-think mode (thinking-only build), so the next step is the instruct variant. Free-chat output invented reproduction steps and a cause, which confirms that schema validation is required.
- ZFS cache (7.1 GiB) explains the memory reported as used.
- Docker is not rootless and the user is in the docker group: new open question Q-10, needed before Phase 4.
- AC14: proposed AI response-time targets.
## Planning v1.3 (2026-12-19)
Hardware report received (QA-001 in progress). No application code written; no model benchmark run yet.
- Added 19_HARDWARE_REPORT.md: GTX 1060 6 GB + 23 GiB RAM, Ollama already on loopback, four models present. Recommendation: `qwen3:4b` for drafts (to pull and evaluate), `llama3.2:3b` as comparison, `qwen3-vl:2b` for later screenshot analysis.
- ADR-002: Python 3.12 via uv, because Ubuntu 22.04 ships 3.10.
- Risk register: Pascal GPU on final driver branch.
## Planning v1.2 (2026-12-19)
Owner answered open questions Q-01 to Q-09. No application code written.
- Confirmed: local storage of company work data (policy checked; no PHI), Ubuntu/Linux first, Docker Engine for isolation, original v1.0 roadmap (reorder declined), 15 lessons in Tracks 1–3 reviewed by owner, Jira output in both Markdown and wiki markup, Taglish in dictionary only, mastery = ≥ 80% once.
- Backlog QA-018 and QA-023 moved to Phase 2 to follow Ticket Studio under the v1.0 roadmap; traceability matrix phases updated.
- ADR-006 now specifies Docker hardening flags and the docker-group/root caution.
- QA-031 marked Done. Backlog CSV line endings made consistent (CRLF, as in v1.0; v1.1 had mixed endings).
## Planning v1.1
Review of v1.0 and gap-filling proposals. No application code written; no tests of an application executed.
- Added gap analysis (24 findings), traceability matrix, data model, API contracts, security/privacy threat model, AI model selection method, content specification, templates and scales, decisions/open questions.
- Acceptance plan: measurable versions of AC06, AC12, AC14; new AC16–AC25 for requirements that had no criterion.
- Roadmap: proposed MVP-first reorder (template Ticket Studio in Phase 1) and risk register. v1.0 phases unchanged until approved.
- Backlog: QA-018 to QA-032.
- Hardware check: no longer fails without lspci; adds NVIDIA VRAM, uv, Podman/Docker, Ollama models, port check, macOS; new Windows PowerShell version (not executed on Windows).
- Added CLAUDE.md, .gitignore, and a reference sample lesson with quiz.
## Planning v1.0
Initial proposed requirements and Codex handoff. No application code or tests executed.
