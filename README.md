# AI Fortune Telling App · yijing-agent

**English** | [简体中文](README.zh-CN.md) | [Personal Website](https://zhirai.cloud)

A local-first I Ching, BaZi and Tarot web app with optional local-model interpretation.
This repository started from a clean engineering baseline; it does not reuse the legacy
application code or its database.

## Current status

The project is a local-first H5 fortune app. Stage 36 is the current acceptance baseline;
details are in `docs/reports/`.

Implemented:

- 18 coin-face casting engine: six throws of three coin faces, primary/relating hexagrams,
  changing lines, 用九/用六, deterministic and distribution-tested.
- Versioned I Ching knowledge dataset in `data/iching/v1/` with provenance, revisions and
  checksums.
- HTTP API: cast, random cast, grounded interpretation, knowledge queries, chat, daily
  fortune and health.
- Local model integration through an OpenAI-compatible endpoint (Ollama by default). Model
  address, model IDs and keys are read from server environment variables only and are never
  sent to the browser.
- Five-tab H5 app: 今日 / 测算 / 对话（灵语）/ 决策 / 我的, plus 易经 and 测算历史 secondary
  pages. 3D coin stage, one-page reading layout, local history and favorites in
  `localStorage`.
- Daily fortune API: a deterministic per-date baseline plus a validated local-model accent
  (today's keyword and one actionable line), cached until local midnight.
- BaZi chart: four pillars, hidden stems, five-element counts, seasonal state, rule-based
  strength/favorable/pattern candidates, dayun/liunian/liuyue and structured evidence.
- BaZi history schema guard and read-only consistency diagnostics (Schema + content).
- Tarot three-card draw with local-model interpretation and local history.
- Main Agent routing for normal chat, explicit BaZi/Tarot requests and unimplemented systems.
- Browser E2E coverage for I Ching/BaZi/Tarot history, routing, failure paths and layout.

### Stage history

| Stage       | Scope                                                                        |
| ----------- | ---------------------------------------------------------------------------- |
| 1           | Engineering baseline, health endpoint, tests, migration plan                 |
| 2A-2D       | Knowledge dataset, casting engine, HTTP API, knowledge queries               |
| 2E          | Local model interpretation with quote validation                             |
| 2F-2W       | H5 workbench: 3D coin stage, one-page reading, mobile-first layout           |
| 3 Phase 1-2 | Five-tab shell, method selection page, decision MVP                          |
| 3 Phase 3   | 灵语 chat page and `POST /api/chat`                                          |
| 3 Phase 4   | Favorites, chat history, settings and feedback pages, universal tabbar       |
| 3 Phase 5   | Daily fortune API, AI keyword / today's line, caching and degradation        |
| 20-31       | BaZi layered analysis, history schema, shared rules, consistency diagnostics |
| 32-35       | Calendar boundary sampling, local-model stabilization, browser E2E           |
| 36          | Final release acceptance and startup documentation                           |

Design notes and acceptance evidence live in `docs/reports/`. API contracts live in
`docs/api/`.

## Requirements

- Node.js **>= 24**
- pnpm **10.32.1** (see `packageManager`)
- Git
- Optional: a local OpenAI-compatible model server (Ollama) for interpretation, chat and the
  daily accent
- For `pnpm e2e`: Google Chrome (or Chromium) and a reachable Web/API instance; set
  `CHROME_PATH` if Chrome is not at the default Windows path

## Install

```bash
pnpm install
```

> On exFAT drives, pnpm's default symlinked store is unsupported. This repository sets
> `node-linker=hoisted` in `.npmrc`; keep that file when cloning to Windows/exFAT machines.

## Run

The API and the static UI are two processes on fixed ports.

```bash
# API on 3100 (after pnpm build) or pnpm dev for watch mode
pnpm build
pnpm start

# UI on 3101, proxying /api to the API
pnpm web

# Optional independent demo instance on 3110 (API and Web must already be running)
$env:WEB_PORT=3110
pnpm web
```

`pnpm start` requires `pnpm build` first. Keep API and Web on 3100/3101 (and demo on 3110)
unless you deliberately change both the process environment and client proxy settings.

Model access is configured with server-side environment variables before starting the API.
The API reads the process environment; it does **not** auto-load a `.env` file. Use
`.env.example` as a reference and export the variables in your shell or process manager.

| Variable        | Purpose                                                             |
| --------------- | ------------------------------------------------------------------- |
| `PORT`          | API port, default `3100`                                            |
| `AI_BASE_URL`   | OpenAI-compatible base URL, for example `http://127.0.0.1:11434/v1` |
| `AI_MODEL_3B`   | small model id used for chat and 3B interpretation                  |
| `AI_MODEL_7B`   | larger model id used for 7B interpretation and the daily accent     |
| `AI_API_KEY`    | optional bearer token for the model endpoint                        |
| `AI_TIMEOUT_MS` | model request timeout, default `120000`                             |
| `WEB_PORT`      | UI port, default `3101`                                             |
| `API_BASE_URL`  | upstream used by the UI proxy, default `http://127.0.0.1:3100`      |

With no model variables the API still runs: interpretation and chat report a clear
not-configured response, and the daily fortune serves its deterministic baseline.

Example for a local Ollama installation with only `qwen2.5:7b`:

```powershell
$env:AI_BASE_URL = 'http://127.0.0.1:11434/v1'
$env:AI_MODEL_3B = 'qwen2.5:7b'
$env:AI_MODEL_7B = 'qwen2.5:7b'
```

The 3B slot is a configuration slot. If `qwen2.5:3b` is not installed, using the installed
7B for both slots is an explicit local test configuration; do not claim 3B was verified.

Health check:

```bash
curl http://127.0.0.1:3100/api/health
```

## Verify

```bash
pnpm verify            # typecheck + lint + tests + build
pnpm verify:test-failure
pnpm data:validate
pnpm e2e               # 8 browser scenarios; requires 3100/3101 and Chrome
pnpm e2e:model         # repeated real local-model BaZi checks; requires Ollama
```

`pnpm verify:test-failure` creates a temporary failing test, proves that Vitest returns a
non-zero exit code, then removes the temporary file.

`pnpm e2e` uses `playwright-core` with the system Chrome. Set `CHROME_PATH` when Chrome is
not at `C:\Program Files\Google\Chrome\Application\chrome.exe`. The E2E suite uses
fixed AI fixtures for network-independent UI checks; `pnpm e2e:model` is the separate real
model check. Run both API and Web before E2E. The model suite is intentionally not part of
`pnpm verify`.

Common startup failures:

- `pnpm start` reports a missing module: run `pnpm build` first.
- E2E reports a missing browser: install Chrome/Chromium or set `CHROME_PATH`.
- AI requests return 502/503: verify `ollama serve`, `AI_BASE_URL`, and that the configured
  model IDs exist in `ollama list`. `/api/health` reports configured availability, not a live
  generation probe.
- Port already in use: stop the conflicting process; do not silently move the fixed ports.

## Directory boundaries

```text
apps/                 Application entrypoints: api/ and web/
infrastructure/       Configuration, database migration planning, future adapters
shared/               Cross-cutting types and errors; no business rules
modules/              Fortune systems, each owned end-to-end:
  iching/             engine, knowledge queries, interpretation agent
  daily/              daily fortune baseline, accent generation, caching
data/                 Versioned rule/knowledge data under data/iching/v1/
tests/                Unit, integration, data and project-policy tests
docs/                 Architecture, API contracts, reports and legacy record
scripts/              Data import/validation and the test-failure proof
```

- `apps/` composes infrastructure and shared code. It must not contain fortune rules.
- `shared/` must not import `apps/`, `infrastructure/` or modules.
- `data/` is populated only after provenance and cleaning checks. The legacy backup is
  read-only.

## Data provenance

- Chinese hexagram, line and commentary texts come from the sealed legacy backup via a
  read-only import script; every record carries source references and revision IDs.
- English records are retained as `UNVERIFIED` until translation provenance and licence are
  resolved.
- `pnpm data:validate` re-checks structure, checksums and revision linkage.
- The reviewed copy in `data/iching/v1/` is the only runtime source; the API never writes to
  it.

## Legacy project

- Legacy application: `E:\易经AI算命\yijing_dataset` (untouched)
- Verified file backup: `E:\archive\yijing_dataset_2026-10-25`
- Legacy database migration: **DEFERRED**; historical records are **NOT MIGRATED**
- The new project never points at the legacy database.

See [docs/legacy/legacy-project.md](docs/legacy/legacy-project.md).

## Security

- Never commit `.env` or real keys; `.env.example` contains placeholders only.
- Model endpoints, model IDs and keys live in the server process. Browser responses carry
  model names only, never addresses or credentials.
- Public endpoints validate input, bound request size and return stable error codes without
  stack traces or internal paths.
- No source maps or build artifacts are committed (`dist/` is ignored).
- The daily and interpretation endpoints never accept model configuration from the client.

## Not implemented yet

- Astrology, Zi Wei and Qi Men calculation engines; they are explicitly unavailable and do
  not pretend to produce charts.
- Accounts, quotas, cloud history, favorites and settings persistence beyond `localStorage`.
- Public deployment hardening: authentication, rate limiting, exposed-service controls,
  secret rotation and production monitoring are not implemented.
- Database-backed storage: `DATABASE_URL` is accepted but unused, and legacy records are
  **NOT MIGRATED**.
- Verified English translation of the I Ching corpus.
- Multi-process cache sharing for the daily fortune (single-process in-memory cache).
- A CI runner for browser E2E; `pnpm e2e` is a local command with explicit prerequisites.

## Repository policy

- No `new/`, `final/`, `v1/`, `v2/` or duplicate implementation directories.
- New code must have a real caller, a test and a documented owner.
- Extend the existing structure instead of creating a parallel stack.

## Decision engine

The decision page is now driven by a single API:

```text
POST /api/decision/analyze
```

It performs local problem classification, option extraction, clarification checks and
method selection, then optionally asks the configured local model for a structured
analysis. Validated AI output is used when available; otherwise the API clearly falls
back to a local rule-based analysis.

- UI: `/pages/decision.html`
- Records: `/pages/decision-history.html`
- Engine: `modules/decision/`
- Route: `apps/api/src/routes/decision.ts`
- Tests: `tests/unit/decision-engine.test.ts`, `tests/api/decision-api.test.ts`

The I Ching part reuses the existing cast engine and formal knowledge data and exposes
real citations separately from model reflection. It never converts a random cast into a
score for a real-life option.

### Method-specific analysis and multi-round sessions

`POST /api/decision/analyze` now returns a `sessionId` and `revision`. Reuse the
same `sessionId` to answer follow-up questions; the server keeps the answers in
memory for up to 45 minutes and only asks a question that has not been asked.

Selected methods now have required structural fields: `dilemma`, `scenarios`,
`selfExploration` and `validationPlan`. A model response that omits the fields
required by the selected methods is rejected and replaced with the local
fallback analysis. See `docs/reports/DECISION_METHODS_MULTIROUND.md`.

## License

MIT License. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Third-party components remain under their own licenses.

## Author & Contact

**ZHIRAI · 智睿科技 · Independent Developer**

- Website: [zhirai.cloud](https://zhirai.cloud)
- GitHub: [github.com/zhirai-tech](https://github.com/zhirai-tech)
- Email: [xtang3125@gmail.com](mailto:xtang3125@gmail.com)
