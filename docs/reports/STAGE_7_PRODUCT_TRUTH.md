# 阶段 7：产品真实性收口与核心流程补齐报告

**日期：2026-10-27**  
**项目：`E:/yijing-agent`**  
**基线：`fbe7dec docs: add global product and system audit`**  
**状态：已完成并验证；现有服务/数据未被清除。**

---

## 1. 修改前确认的实际问题

1. `/api/daily-fortune/today` 返回 `source=ai`、`keyword`、`tip`，但 `today.js` 只渲染总览和四维，AI 结果没有进入页面。
2. 灵语聊天的六个算法标签都可用，但后端只有提示词路由，没有真实塔罗/八字/紫微/奇门工具。
3. 聊天在用户问“八字”时，3B 模型会索要出生信息并暗示可以分析，和“未实现专业算法”的真实能力矛盾。
4. 旧决策收藏 `yj_decision_favorites_v1` 仍有 1 条数据、点赞 `yj_decision_likes_v1` 仍有 2 条数据，新版决策页不写入，收藏页却显示“决策收藏”，存在误导。
5. 没有 API 级的产品冒烟测试；浏览器验证是手工执行。

---

## 2. 修改文件与原因

| 文件                                      | 修改                                                              |
| ----------------------------------------- | ----------------------------------------------------------------- |
| `apps/web/index.html`                     | 总览卡增加来源标签、AI 关键词、今日一句                           |
| `apps/web/src/pages/today.js`             | 展示 `keyword`/`tip`；区分 `AI`/`每日基础`/`离线缓存`；缺失时隐藏 |
| `apps/web/styles/today.css`               | AI 提示区域样式                                                   |
| `apps/web/pages/chat.html`                | 五个未开放算法禁用；说明聊天仅文字分析；更新算法 title            |
| `apps/web/src/pages/chat.js`              | 欢迎语不再暗示聊天可以起卦/塔罗                                   |
| `apps/web/styles/chat.css`                | 禁用 chip 样式、能力说明                                          |
| `modules/agents/types.ts`                 | Agent 增加 `available`；新增 `AgentUnavailableError`              |
| `modules/agents/*.ts`                     | 仅 `iching` 可用，其余五个标记不可用                              |
| `modules/agents/router.ts`                | 不随机选中未开放 Agent；新增 `capabilityGuard`                    |
| `modules/agents/prompt.ts`                | 明确禁止冒充塔罗/八字/紫微/奇门                                   |
| `apps/api/src/chat-service.ts`            | 未开放显式 method 直接拒绝；能力 guard 优先于模型                 |
| `apps/api/src/app.ts`                     | `AGENT_UNAVAILABLE` 返回 409                                      |
| `apps/web/src/pages/favorites.js`         | 旧决策收藏改标“旧版决策收藏”并说明新版位置                        |
| `apps/web/styles/favorites.css`           | 旧版说明样式                                                      |
| `tests/integration/product-smoke.test.ts` | 新增产品 API 冒烟 4 项                                            |
| `tests/unit/agent-router.test.ts`         | 更新能力边界测试                                                  |
| `tests/unit/agent-prompt.test.ts`         | 新增禁止冒充算法的 prompt 测试                                    |

---

## 3. Task A：每日运势完整接入

### 页面现在显示

- 总览：每日基线（`overall`）
- 来源标签：
  - `基础日运 · AI 提示`
  - `基础日运 · AI 提示缺失`
  - `每日基础`
  - `离线缓存`
- AI 关键词（`keyword`）
- AI 今日一句（`tip`）

截图：[今日 AI 提示](stage7/01-today-ai-accent.png)

### 行为

- API 返回 `source=ai` 且有字段 → 页面展示
- `source=baseline` 且无字段 → 只显示每日基础，不伪造 AI
- `source=ai` 但字段缺失 → 隐藏提示区，来源标“AI 提示缺失”
- 前端断网且无缓存 → “今日运势暂时不可用”
- 前端断网有缓存 → 显示缓存内容并标“离线缓存”
- 页面轮询只在 `source=baseline` 时继续；拿到 `ai` 后停止
- 服务端 `DailyFortuneService` 已有单次生成/缓存/失败退避；现有测试已验证 `state.calls === 1`

### 未做

- 没有让 AI 重写 overall 或四维内容，仍保持“基础内容 + AI 两个短提示”的真实边界。

---

## 4. Task B：算法能力与界面对齐

### 真实能力清单

| 算法     | 真实计算/工具         | 当前入口                       | 说明               |
| -------- | --------------------- | ------------------------------ | ------------------ |
| 易经     | 是，真实起卦 + 知识库 | 测算 → 易经；决策可额外起卦    | 聊天内不自动起卦   |
| 塔罗     | 否                    | 测算卡片「即将开放」；聊天禁用 | 聊天只能普通文字聊 |
| 星座     | 否                    | 同上                           | 没有星盘           |
| 八字     | 否                    | 同上                           | 没有四柱排盘       |
| 紫微斗数 | 否                    | 同上                           | 没有命盘           |
| 奇门遁甲 | 否                    | 同上                           | 没有时盘           |

### 页面调整

测算页保持：

- 易经「可用」
- 其余「即将开放」

聊天页：

- 易经 chip 可用
- 塔罗/星座/八字/紫微/奇门 chip 禁用
- 增加说明：
  > 聊天内只做一般性文字分析，不会自动起卦、抽牌或排盘；真实易经起卦请到「测算」。塔罗、星座、八字、紫微、奇门专业能力尚未开放。

![聊天能力说明](stage7/02-chat-capability.png)

### 后端保护

- `routeAgent` 只从 `available` Agent 里随机
- 显式传 `method=tarot` 返回 409 `AGENT_UNAVAILABLE`
- 文本提到“八字/塔罗/抽牌/起卦”时，`capabilityGuard` 直接返回能力边界说明，不再交给模型自由发挥
- 实测：
  - “帮我看看八字” → “八字的专业能力尚未开放……”
  - “帮我起一卦” → “当前聊天里不会自动起卦……请到测算 → 易经”
  - 请求 `method=tarot` → 409

### 未做

- 没有实现塔罗/八字/紫微/奇门算法。
- 没有给聊天接真实 tool。

---

## 5. Task C：旧决策收藏与点赞

### 检查结果

浏览器实际 localStorage：

```text
yj_decision_favorites_v1: 1 条
yj_decision_likes_v1:     2 条
yj_decision_records_v2:   2 条（新版）
```

旧收藏记录包含：

- question
- optionA / optionB
- primaryName / relatingName
- phrase / suggest / reading / nextStep
- values / changingLines

### 结论

- 旧记录有内容，**不删除**。
- 旧记录没有新版 `analysis`/`methodPlan` 结构，不能无损当作新决策记录。
- 旧点赞没有对应新记录入口。
- 因此：
  - 保留旧收藏读取/取消收藏
  - 收藏页明确标为「旧版决策收藏」
  - 说明新版结果去「我的 → 决策记录」
  - 不迁移、不清空、不重置
- 旧代码 `poster.js`、旧 likes 函数暂未删除，留待后续清理阶段。

### 未做

- 没有自动把旧收藏迁移成新记录。
- 没有新增“新版决策收藏”功能。

---

## 6. Task D：测试与真实浏览器验证

### 新增测试

- `tests/integration/product-smoke.test.ts`（4 项）：
  - 每日四维
  - 真实起卦 + 卦象读取
  - 无模型时 chat 返回 503，不伪造成功
  - decision 追问 API
- `tests/unit/agent-router.test.ts`：
  - 只允许 available Agent
  - 显式未开放算法抛错
  - 不把关键词路由到未开放 Agent
  - capabilityGuard
- `tests/unit/agent-prompt.test.ts`：
  - prompt 明确禁止冒充专业算法

### 完整测试

```text
Test Files  31 passed (31)
Tests       171 passed (171)
pnpm verify 0
pnpm data:validate 0
```

### 真实浏览器（DSH 浏览器，手工 E2E）

使用隔离 browser context，不污染主浏览器记录：

1. **今日**：来源“基础日运 · AI 提示”，关键词/今日一句可见，四维 4 个。
2. **起卦**：首页 → 测算 → 易经；完成一次真实起卦，得到「火水未济」「风雷益」；打开「更多查询 → 经典原文」，正确显示卦辞、六爻爻辞、来源。
3. **聊天**：普通消息真实返回；“八字”被 capability guard 拦截；“起一卦”提示去测算；未开放 chip 禁用。
4. **决策**：多轮第一问 → 第二问，不重复；纯易经决策生成报告，保存后决策记录页可重新访问。
5. **我的**：6 个菜单入口 href 正确。
6. **API 失败**：
   - 每日 500 → “今日运势暂时不可用”
   - Chat 500 → “这次没接上，稍后再试一次”
   - Decision 500 → 显示 HTTP 500 提示
7. **12 页面**：全部打开，5 栏底栏，0 page errors。

### 未验证

- 真实邮件客户端打开（Feedback）。
- Settings 破坏性清空按钮（保护数据）。
- 完整 7B 决策报告在本阶段的浏览器重跑；决策引擎本阶段未改，已有 API/方法测试和上一阶段报告。
- 3110 逐页。

---

## 7. 公共基础设施现状（未在本阶段重构）

### 四套模型客户端

| 服务               | 模型  | 重复点                     |
| ------------------ | ----- | -------------------------- |
| `iching-service`   | 3B/7B | 自己 loadEnv/create client |
| `chat-service`     | 3B    | 自己 loadEnv/create client |
| `daily-service`    | 7B    | 自己 loadEnv/create client |
| `decision-service` | 7B    | 自己 loadEnv/create client |

四套都重复：

- `loadEnv()`
- `createOpenAICompatibleChatClient`
- baseUrl/apiKey/timeout 处理

### 算法可用性分散

- `apps/web/src/pages/divination.js`（METHODS.available）
- `apps/web/pages/chat.html`（disabled/title）
- `modules/agents/*`（available）
- `modules/decision/types.ts`（决策方法）
- `modules/agents/router.ts`（可用过滤）

建议后续统一 `algorithm registry` 和 `configured chat client`。可能影响：divination/chat/agents/decision/health；需要兼容现有 API 和 localStorage。

---

## 8. Git、服务、数据

- 服务：3100 / 3101 / 3110 正常
- 数据：12/12 未变化
- 用户 localStorage：未清空；旧决策收藏 1、旧点赞 2 保留
- 未调用付费远程模型
- 未修改知识库、起卦引擎、数据库

Git 提交：

- `76a61d8 fix(web): display daily AI accents and align algorithm capabilities`

---

## 9. 未解决问题与后续依赖

1. 真实塔罗/八字/紫微/奇门/星座算法仍未实现；聊天会明确拒绝，不冒充。
2. 决策记录/聊天记录仍只在 localStorage。
3. 四套模型客户端仍未统一。
4. 算法可用性仍分散在前后端多处。
5. 旧收藏没有迁移到新版记录；仍为只读兼容。
6. 没有 CI 级真实浏览器 E2E；本次使用 DSH 浏览器手工验证 + API 集成测试。
7. 模型仍可能慢；本阶段未做流式/缓存重构。
8. 语言/翻译、Feedback 服务端留存仍未做。

后续建议顺序：

1. 统一模型客户端与算法注册表
2. 服务端持久化决策/聊天记录
3. 真实算法 adapter + Agent tools
4. CI 浏览器 E2E
5. 旧数据迁移/清理
