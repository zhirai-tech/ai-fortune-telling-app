# Web UI

A dependency-free static UI served by a small Node proxy server.

```bash
# backend (port 3100)
pnpm start

# UI (port 3101)
pnpm web
```

Environment:

- `WEB_PORT` default `3101`; the UI does not auto-switch ports.
- `API_BASE_URL` default `http://127.0.0.1:3100`; the browser only talks to the same-origin proxy.
- Local model configuration stays on the backend (`AI_BASE_URL`, `AI_MODEL_3B`, `AI_MODEL_7B`); no model address is sent to the browser.

## Stage 2G workbench

The UI now uses a three-coin toss stage with a six-step state machine. A single `/api/iching/cast/random` response supplies all 18 real faces; each toss reveals one saved group after a 2.4-second in-place 3D coin animation. The UI never requests a second random result for animation, and replay never calls the API.

- Primary/relating hexagrams are SVG components driven by actual binary/changing-line data.
- `重新起卦` confirms before discarding state.
- `减少动画` and `prefers-reduced-motion` shorten/skip the toss animation.
- Manual 18-face mode remains available for deterministic fixed-vector checks.

## Stage 2H 3D coin stage

The coin stage is now rendered by Three.js r160.1, vendored locally under `apps/web/vendor/` (MIT; see `vendor/LICENSE-three.txt`). No runtime CDN and no npm dependency are used.

- `index.html` keeps the legacy CSS coin markup only as a fallback.
- `src/components/coin-cast/coin3d.js` builds three beveled, square-holed bronze coins using the old project's real bronze face images (`assets/coins/just.png`, `opposite.png`) and reproduces its rotateY cadence (8/10/9 spins over 1.1/1.6/2.1 s) at fixed positions, with no physics.
- The cast page lazily imports the stage, passes each real API toss group to `animate(faces)`, and preserves the six-toss state machine.
- If the module or WebGL initialization fails, the page shows a fallback note and uses the legacy CSS coins; cast/classic/AI features remain available.
- The stage resets on reset, disposes on `beforeunload`, and resizes with the viewport.

### Stage 2K animation note

The production stage no longer uses Cannon-es or any physics simulation. Coins stay at fixed positions and only rotate in place: staggered first spin, a short pause, a second spin, then a decelerating settle to the API-determined face. There is no gravity, falling, collision, bounce, lateral drift, position correction, or recentering code. Three.js remains the only 3D dependency.

## Stage 2M mobile-first auto cast

The landing page is now one question field + one `起卦测算` button. Clicking it opens a single in-page casting sheet: the three coins animate at the top, the live hexagram builds below, and all six tosses run automatically (one random API request per cast). When complete, the result tabs appear inside the same sheet. The frontend model picker and animation checkbox were removed; model selection is backend-configured (prefers 7B, otherwise the first configured model) and reduced motion follows the OS preference.

## Stage 2O H5-only reading flow

The app is intentionally a single H5-width column (max 500px, centered on desktop). After one `起卦测算` click, the sheet shows only the coin animation on top and six red lines below; there are no progress counters, live labels, per-line values, or tabs in the casting view. When the six lines finish, the sheet becomes a plain reading: hexagram + name, 卦意 (official judgment), 解读 (official Xiang/Tuan), and an automatic plain-language AI 总结. Advanced classic/knowledge tabs live under a collapsed “更多查询 / 原文核对” details.

## Stage 2P reading layout

Empty question clicks now show an inline “请输入你想要询问的问题。” near the textarea and never call the API. The casting hexagram is a wider, square-ish red six-line block below the animation. On completion it slides left and becomes a compact hex + name, while the right half lists all six official line texts (changing lines marked). Below are 卦意, 解读, AI 解释, 建议 and a short 注意 note.

## Stage 3 Phase 1: modular mobile shell

The web app is now split by page instead of one monolithic page:

```text
index.html                 今日
pages/divination.html      测算算法选择
pages/iching.html          易经（原单页，二级页）
pages/chat.html            对话（灵语）
pages/decision.html        决策
pages/me.html              我的
pages/history.html         测算历史
styles/base.css            共享变量、基础排版
styles/tabbar.css          五栏底部导航
styles/<page>.css          每个页面独立样式
src/core/tabbar.js         底部导航组件
src/core/storage.js        本地历史/收藏
src/core/daily.js          今日运势接口与离线缓存
src/components/coin-cast/  可复用铜钱动画组件
src/pages/<page>.js        每个页面独立脚本
```

Bottom bar: 今日 / 测算 / 对话 / 决策 / 我的. The centre `对话` item is raised. Secondary pages (`iching`, `history`) use a top-left back link and do not render the bottom bar.

## Stage 3 Phase 3: 灵语 chat

`pages/chat.html` is a working conversation page: centred title, empty chat area, enlarged composer, icon-only voice and send buttons, and six method chips that cycle until the user picks one. Messages are sent to `POST /api/chat`, which keeps the system prompt on the server and defaults to the local 3B model. Voice input uses the browser `SpeechRecognition` API and the button is disabled when unsupported.

## Stage 3 Phase 5: daily fortune

`index.html` (今日) no longer generates copy in the browser. It renders `GET /api/daily-fortune/today`:

- Four dimensions and the overall paragraph are deterministic per date and produced by the server.
- The local model adds two short fields, `keyword` (today's keyword chip) and `tip` (今日一句), plus the status note `AI 生成中 / AI 生成 / 离线缓存`.
- The first response is the baseline (about 141 ms locally); the page polls every 4 s while `source === 'baseline'` and `available === true`, then stops once the accent arrives.
- If the API is unreachable, the last successful response for today is reused from `localStorage`; if there is none, the page says the forecast is unavailable instead of inventing copy.
