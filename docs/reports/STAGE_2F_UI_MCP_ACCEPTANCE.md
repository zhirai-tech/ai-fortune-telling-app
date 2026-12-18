# Stage 2F：易经 Agent 操作界面 + MCP 真实验收报告

**执行日期：2026-10-26**

**最终状态：通过。**

已新增实际可操作的前端（`apps/web`，固定端口 **3101**），连接真实后端（固定端口 **3100**）；使用 Harness MCP 浏览器完成页面加载、随机/确定性起卦、3B/7B 真实解读、知识查询、错误状态、模型不可用、刷新恢复、控制台/网络和响应式布局验收。未使用静态假数据、Mock 模型或截图代替操作。

---

## 1. 执行前状态

| 项           | 结果                                                                          |
| ------------ | ----------------------------------------------------------------------------- |
| 项目         | `E:\yijing-agent`                                                             |
| 分支         | `main`                                                                        |
| 执行前 HEAD  | `795a46a`（Stage 2E 报告提交）                                                |
| 执行前工作区 | 干净                                                                          |
| 已有后端     | Stage 2A–2E 引擎、知识查询、API、Agent 均保留                                 |
| 已有前端     | 无 `apps/web`，无 HTML/TSX 页面                                               |
| Node/pnpm/TS | Node 24.14.0、pnpm 10.32.1、TypeScript 5.9.3                                  |
| 现有依赖     | Express 5、zod；未新增前端依赖或框架                                          |
| MCP 浏览器   | 可用：navigate/click/type/select/snapshot/screenshot/evaluate/console/network |

---

## 2. 新增与修改文件

**新增：**

```text
apps/web/
├─ index.html
├─ styles.css
├─ favicon.svg
├─ server.mjs                  # 静态服务 + 同源 /api 代理
├─ README.md
└─ src/app.js                  # 页面交互逻辑

docs/reports/stage2f/          # MCP 截图证据（10 张）
```

**修改：**

```text
apps/api/src/iching-service.ts  # 暴露已配置的模型元数据
apps/api/src/routes/iching.ts   # GET /api/iching/models
package.json                    # pnpm web
eslint.config.js                # 浏览器 JS 全局变量
docs/api/iching.md              # 模型元数据与 UI 说明
README.md                       # Stage 2F 启动方式
tests/api/interpretation-api.test.ts  # 模型元数据 API 测试
```

后端引擎、知识查询、Agent、模型评分标准、正式数据未改写。

---

## 3. 启动方式与端口

```bash
# 终端 1：后端，固定端口 3100
pnpm start

# 终端 2：前端，固定端口 3101
pnpm web
```

实际访问地址：`http://127.0.0.1:3101/`

环境变量：

- 后端端口：`PORT=3100`
- 前端端口：`WEB_PORT=3101`（不自动切换）
- 前端 API 代理：`API_BASE_URL=http://127.0.0.1:3100`，只在 `server.mjs` 使用
- 模型配置：`AI_BASE_URL` / `AI_MODEL_3B` / `AI_MODEL_7B` / `AI_TIMEOUT_MS` 仅在后端

浏览器只访问同源 `/api`，模型局域网地址、API Key 和环境变量不会进入前端 HTML/JS 或响应。

---

## 4. UI 功能与真实测试结果

### 4.1 页面加载

- MCP 打开 `http://127.0.0.1:3101/`。
- 标题：`易经 Agent · 本地模型解读`。
- 后端状态：API 正常，数据集 `1.0.0`，2/2 模型已配置。
- 页面结构：起卦、AI 解读、经典知识查询三区，深色桌面布局。

### 4.2 起卦区域

| 操作                    | 实际结果                                                                    |
| ----------------------- | --------------------------------------------------------------------------- |
| 空问题点击“按币面起卦”  | 页面显示 `INVALID_REQUEST_BODY · 请求参数不完整或格式错误。`                |
| 输入问题 + 随机起卦     | 真实 `POST /api/iching/cast/random` 200                                     |
| 随机结果                | 本卦 `天山遯 #33 / 111100`，变卦 `乾为天 #1 / 111111`，变爻 `1、2`          |
| 后端网络响应            | `primary=33/111100`、`relating=1/111111`、`changingLines=[1,2]`，与页面一致 |
| 确定性全 back           | 本卦 `坤为地 #2 / 000000`，变卦 `乾为天 #1 / 111111`，变爻 `1–6`            |
| 修改初爻第 1 枚为 front | 页面真实显示 `front / back / back`；本卦变为 `地雷复 #24 / 000001`          |
| 展示                    | 真实 18 币面、六爻值、阴阳、变爻、规范化输入                                |

固定向量核对：全 back → 坤变乾、六爻全变，与 Stage 2B 固定向量一致。

### 4.3 模型选择

- 下拉选项来自真实 `GET /api/iching/models`：
  - `Qwen2.5 3B · qwen2.5:3b`
  - `Qwen2.5 7B · qwen2.5:7b`
- 状态显示“后端可用 · 2/2 个模型已配置”。
- 不是前端根据下拉框自行宣称已连接；实际调用由后端完成，响应返回 `actualModel` 后再显示。

### 4.4 3B / 7B 真实解读

同一问题、同一确定性卦例：

> 请解释这次起卦对我当前工作选择的启示。

| 模型       | 页面显示实际模型 |     耗时 | token | 结果                         |
| ---------- | ---------------- | -------: | ----: | ---------------------------- |
| Qwen2.5 3B | `qwen2.5:3b`     | 4,800 ms | 1,521 | 完成，经典原文 + AI 分区显示 |
| Qwen2.5 7B | `qwen2.5:7b`     | 8,775 ms | 1,498 | 完成，经典原文 + AI 分区显示 |

- 模型请求为真实 `POST /api/iching/interpret`。
- 页面显示：请求 3B/7B、实际模型、配置 ID、耗时、token。
- 经典原文显示：卦辞、六爻、变卦卦辞；每条含 `部分核验`、来源、修订记录。
- AI 区显示：白话解释、结合问题的分析、AI 建议、限制说明和免责声明。
- 经典原文与 AI 内容视觉分区，AI 区明确标注“不是经典原文”。

截图：[3B 解读](stage2f/04-3b-final.png)、[7B 解读](stage2f/05-7b-final.png)。

### 4.5 知识查询

| 操作               | 实际结果                                                 |
| ------------------ | -------------------------------------------------------- |
| 按卦号查询 1       | 乾为天、`111111`、卦辞、六爻、彖/象/文言、英文未核验内容 |
| 按名称查询 坤为地  | 返回真实坤卦记录                                         |
| 查询 10 卦初爻中文 | 天泽履、初九：素履，往无咎。、部分核验、3 个来源         |
| 同爻位英文         | `Simple conduct. Progress without blame.`、`未核验`      |
| 查询 3（水雷屯）   | 文言 `该文本在正式数据集中不存在（available=false）`     |
| 查询名称“天”       | 409 `AMBIGUOUS_HEXAGRAM_NAME`，显示 15 个候选            |
| 查询 999           | 404 `HEXAGRAM_NOT_FOUND`                                 |
| 查询 1 的第 7 爻   | 400 `INVALID_LINE_POSITION`                              |
| 查询语言 `fr`      | 400 `INVALID_LANGUAGE`                                   |

截图：[乾卦知识查询](stage2f/02-knowledge-qian.png)、[缺失文言](stage2f/03-missing-wenyan.png)、[非法卦号](stage2f/06-invalid-id.png)、[非法语言](stage2f/10-invalid-language.png)。

### 4.6 模型不可用

- 使用独立后端 3102（真实 `AI_BASE_URL` 指向不可达服务）和 UI 3103。
- 在页面完成真实起卦后点击 AI 解读。
- 页面显示：`MODEL_UNAVAILABLE · 本地模型当前不可用，请检查服务状态。`
- 解读结果区保持清空；状态说明“解读失败；旧结果已清除，不会把失效结果冒充新结果。”
- 后端返回真实 503，非前端伪造。

截图：[模型不可用](stage2f/08-model-unavailable.png)。

### 4.7 刷新与一致性

- 刷新 `http://127.0.0.1:3101/` 后：
  - 起卦区显示空状态；
  - “开始解读”按钮禁用；
  - 之前的卦象和 AI 结果不显示；
  - 没有 localStorage 或伪造历史结果。

### 4.8 控制台与网络

- 成功流程的网络请求为 200：
  - `/api/health`
  - `/api/iching/models`
  - `/api/iching/cast`
  - `/api/iching/hexagrams/:id`
  - `/api/iching/interpret`
- 控制台没有未捕获 JS 异常。
- 控制台中的 4xx/5xx 条目对应刻意执行的无结果、歧义、非法参数和模型不可用测试；不是静默失败。
- favicon 404 已通过 SVG favicon + `/favicon.ico` 204 路由消除。

### 4.9 响应式/布局

MCP 实际 resize 并检查：

| 视口      |               横向溢出 |
| --------- | ---------------------: |
| 1600×1000 | 无（scrollWidth 1585） |
| 897×1000  |  无（scrollWidth 882） |
| 390×844   |  无（scrollWidth 375） |

截图：[390px 响应式](stage2f/09-responsive-390.png)。

### 4.10 可操作控件

已逐项实际操作：

- 随机起卦、按币面起卦、开始解读；
- 3B/7B 模型选择；
- 18 个币面下拉（至少实际操作并验证初爻第 1 枚）；
- 确定性面板折叠/展开；
- 按卦号、按卦名、按爻位三个查询表单；
- 爻位输入、语言输入、语言/名称/ID 错误；
- 所有成功/失败状态均有页面反馈。

---

## 5. MCP 证据清单

| 截图                                                         | 内容                      |
| ------------------------------------------------------------ | ------------------------- |
| [01-deterministic-7b.png](stage2f/01-deterministic-7b.png)   | 7B 确定性起卦与解读       |
| [02-knowledge-qian.png](stage2f/02-knowledge-qian.png)       | 乾卦完整知识              |
| [03-missing-wenyan.png](stage2f/03-missing-wenyan.png)       | 水雷屯缺失文言            |
| [04-3b-final.png](stage2f/04-3b-final.png)                   | 3B 真实解读，经典/AI 分区 |
| [05-7b-final.png](stage2f/05-7b-final.png)                   | 7B 真实解读，经典/AI 分区 |
| [06-invalid-id.png](stage2f/06-invalid-id.png)               | 非法卦号提示              |
| [07-random-cast.png](stage2f/07-random-cast.png)             | 随机起卦结果              |
| [08-model-unavailable.png](stage2f/08-model-unavailable.png) | 模型不可用                |
| [09-responsive-390.png](stage2f/09-responsive-390.png)       | 390px 响应式              |
| [10-invalid-language.png](stage2f/10-invalid-language.png)   | 非法语言                  |

MCP 实际操作的是当前 `http://127.0.0.1:3101/` 的本项目 UI，不是其他页面或旧版本。

---

## 6. 自动化回归

| 命令                       |                          真实退出码 |
| -------------------------- | ----------------------------------: |
| `pnpm test`                | 0（20 个测试文件 / **107** 个测试） |
| `pnpm typecheck`           |                                   0 |
| `pnpm lint`                |                                   0 |
| `pnpm format:check`        |                                   0 |
| `pnpm build`               |                                   0 |
| `pnpm data:validate`       |           0（11 checksum，0 issue） |
| `pnpm verify`              |                                   0 |
| `pnpm verify:test-failure` |             0（内部失败测试返回 1） |

新增测试：`GET /api/iching/models` 元数据接口，并验证不返回 `http://` 地址。

---

## 7. 数据与隔离

- `data/iching/v1` 12 个文件与执行前 HEAD `795a46a` 的 SHA-256 对比：**12/12 SAME，DIFF=[]**。
- 封存备份 5 个源文件与 `source-manifest.json`：**SHA-256 diff = 0**。
- 未连接/创建/迁移数据库。
- 未修改旧项目 `E:\易经AI算命\yijing_dataset`。
- 未修改封存备份。
- 未新增第三方依赖。
- 未调用 DeepSeek/OpenAI 或其他远程模型；前端不接触模型地址。
- 测试结束后 3100/3101/3102/3103 均无监听。

---

## 8. Git

- 执行前 HEAD：`795a46a`
- Stage 2F 代码/MCP 证据提交：`0ae3123 feat(web): add operational I Ching UI and MCP validation evidence`
- 本报告随后单独提交。
- 工作区最终干净。

---

## 9. 未执行 / 限制

1. 仅用 Harness MCP 的 Chromium 浏览器验证；未做 Firefox/Safari 跨浏览器验收。
2. 模型超时在 UI 上未单独注入；本阶段只实际测试了“模型不可用”（503），Stage 2E 已对 API 超时做过验证。
3. 3B/7B 的模型质量结论沿用 Stage 2E：3B 的引用/注入稳定性有限；本阶段只验证 UI 是否真实接通并正确分区展示。
4. 未实现认证、用户历史、数据库、SSE、支付；均不在本阶段范围。
5. 无真实生产域名/HTTPS；当前为本机固定端口 3101 + 后端 3100。
6. UI 是依赖精简的原生 HTML/CSS/JS + Node 静态/代理服务，未引入前端框架。

---

## 10. 最终判定

**通过。**

已满足本阶段必测要求：

- 实际 UI 已实现并可操作；
- 真实后端 API、真实 3B/7B 本地模型调用；
- MCP 完成随机/确定性起卦、知识查询、模型切换、原文/AI 分区、错误状态、模型不可用、刷新恢复、控制台/网络和响应式检查；
- 原有 Stage 2A–2E 数据、引擎、知识查询、Agent、API 未破坏；
- 数据与旧项目隔离未破坏。

剩余项为跨浏览器、超时专项和模型质量后续优化，不阻断 Stage 2F 的必测 UI/MCP 验收。
