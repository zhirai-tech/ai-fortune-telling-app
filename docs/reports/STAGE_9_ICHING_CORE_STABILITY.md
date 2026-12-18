# 阶段 9：易经核心流程完善与模型调用基础强化

**日期：2026-10-27**  
**项目：`E:/yijing-agent`**  
**基线：`c006db8 docs: record model gateway and algorithm registry`**  
**结论：核心流程已实际跑通；发现并修复了起卦问答、AI 复用、追问、历史重开、模型配置、聊天重复提交等问题。未开发新的术数算法。**

---

## 1. 实际检查的代码与页面

### 后端

- `infrastructure/src/ai/model-gateway.ts`
- 四个模型调用方：`iching-service`、`chat-service`、`daily-service`、`decision-service`
- `modules/iching/agent/*`：model-client、service、prompt、validation、types
- `apps/api/src/routes/iching.ts`
- `modules/daily/service.ts`
- `modules/decision/service.ts`、`ai.ts`
- `modules/algorithms/registry.ts`
- 现有测试：`tests/agent`、`tests/api`、`tests/integration`、`tests/unit`

### 前端

- `pages/iching.html`、`src/pages/iching.js`
- `src/core/storage.js`
- `pages/history.html`、`src/pages/history.js`
- `src/pages/favorites.js`
- `src/pages/chat.js`
- `pages/chat.html`
- `src/pages/today.js`
- `src/pages/decision.js`
- 12 个现有页面与底栏

### 运行状态

- 3100 / 3101 / 3110 均在运行
- 数据库/知识库未改
- 本地 Ollama 模型：`qwen2.5:3b` / `qwen2.5:7b`

---

## 2. 确认真实存在的问题

1. **AI 解读和追问藏在默认折叠的「更多查询 / 原文核对」里**。用户起卦后能看到自动摘要，却看不到完整 AI 入口和追问区，核心流程不可发现。
2. **自动摘要与手动“生成解读”重复调用模型**。起卦后自动调用 `/interpret`，用户再点按钮又调用一次，属于同一卦同一问题重复生成。
3. **起卦后修改问题会污染 AI 上下文**。自动/手动 AI 使用输入框当前值，历史记录保存的却是起卦时问题；两者可能不一致。
4. **AI 解读和追问没有保存**。历史只存问题、卦名、六爻，无法重新打开解读。
5. **历史记录不可重新打开**。卡片只有“再测一次”，没有记录详情。
6. **没有连续追问能力**。只有一次完整解读，没有围绕同一卦象的上下文追问。
7. **模型配置要求 3B 和 7B 同时存在**。只有一个模型时，IChing 解读整体为空；UI 仍可能显示某模型可调用。
8. **聊天存在重复提交窗口**。发送函数没有重入保护，快速重复提交可能产生重复消息/重复模型调用。
9. **AI 曾把“变卦”称为“互卦”**。实际知识库 relating 是变卦，模型出现了术数概念错误；服务端引用校验没有覆盖这个概念词。
10. **模型调用缺少安全的业务标签日志**。现有只有零散错误日志。

---

## 3. 已修复的问题与改动

### 3.1 AI/AI 追问入口可见

- 起卦完成后自动展开 `#more-tools`（`open = true`），AI 解读标签、生成按钮和追问区可见。
- 保留原有的“自动摘要 + 完整 AI 标签”结构。

### 3.2 自动摘要与手动 AI 不重复

- `state.autoResult` 保存本次自动 `/interpret` 的完整结果。
- 点击“生成解读”时，如果已有 `autoResult`，直接复用并展示，不再调用模型。
- 自动摘要生成期间禁用 AI 按钮，避免并发重复。
- 浏览器 mock 验证：`interpret` 请求次数 = 1，点击 AI 后状态为“已复用本次自动解读”。

### 3.3 起卦问题绑定

- 新增 `state.castQuestion`，在起卦开始时冻结。
- 自动解读、手动解读、历史记录、追问全部使用 `castQuestion`。
- 输入框后续修改不影响本次卦象的 AI 上下文。
- 浏览器 mock 验证：起卦后把输入改为“后来改过的问题”，实际 `/interpret` 请求中的问题仍是“原始问题”。

### 3.4 AI 解读保存

- `storage.js` 新增：
  - `getCastHistory(id)`
  - `updateCastHistory(id, patch)`
- 自动/手动 AI 成功后把完整 AI 结果写入当前 history record。
- 追问写入 `followUps`。
- 历史详情显示：
  - 问题
  - 本卦/变卦
  - 六爻与变爻
  - 保存的 AI 解读
  - 本次引用的经典原文
  - 连续追问
- 旧记录没有 AI 时明确显示“这次记录没有保存 AI 解读”，不会伪造。

### 3.5 历史记录可重新打开

- `/pages/history.html?record=<id>` 打开记录详情。
- 历史卡片和收藏卡片增加“查看记录”。
- 页面刷新后仍可从历史重新打开。
- 旧收藏、旧记录不清空、不迁移。

### 3.6 连续追问

新增完整链路：

```text
IChing AI 标签
  → GET/POST /api/iching/follow-up
  → 当前起卦 throws 重新解析
  → 本卦/变卦/变爻/经典文本
  → 模型基于同一卦象回答
  → 服务端引用/卦名/爻位校验
  → 前端对话气泡
  → 保存到 history.followUps
```

- 追问请求不重新起卦，只使用本次真实卦象。
- `state.followUps` 在同一卦内保留；重新起卦时清空。
- 服务端校验：必须包含原问题、追问、throws、model、messages。
- 模型失败时保留用户问题，显示错误，不覆盖已有解读。
- 追问回答也会检查未支持引用、错误卦名、未变化爻位。

### 3.7 单模型配置

- `InterpretationServiceConfig.model3b/model7b` 允许为 null，但至少一个存在。
- `modelIdFor` 对被请求但缺失的模型返回 `MODEL_NOT_CONFIGURED`。
- IChing 只在至少一个模型时创建 interpretation。
- UI 使用 `/api/iching/models.interpretationAvailable` 判断，避免“模型 ID 配了但服务未连接”仍显示可调用。
- 不改变 3B/7B 原有优先级：
  - IChing UI 仍优先 7B
  - Chat 3B 优先
  - Daily/Decision 7B 优先

### 3.8 聊天重复提交

- `chat.js` 增加 `sending` 重入保护。
- 浏览器 mock 验证：同时提交两次，`/api/chat` 只调用 1 次，只有 1 条用户消息、1 条回复。
- 连续两轮上下文验证：第二轮请求包含第一轮 user/assistant。

### 3.9 “变卦/互卦”概念约束

- 在 one-shot prompt 和 follow-up prompt 中都加入：
  - relating 就是变卦
  - 不得把变卦称为互卦、错卦、综卦
  - 不得引入未提供的互卦/错卦/综卦
- 重新调用真实 7B 验证，输出不再包含“互卦”。

### 3.10 模型调用可观察性

- 底层 OpenAI-compatible client 支持可选 `ChatOptions.label`。
- 记录只包含：
  - 业务标签
  - 模型 ID
  - 成功/失败
  - 耗时
  - 错误码
- 不记录 prompt、用户问题、模型输出、API key。
- 标签：
  - `iching.interpret`
  - `iching.followup`
  - `daily.accent`
  - `decision.analyze`
  - `chat.reply`
- 输出到 API 进程 stdout；示例：

```text
[model] iching.interpret model=qwen2.5:7b status=ok elapsedMs=15798
```

- 失败示例：

```text
[model] iching.followup model=qwen2.5:7b status=error code=MODEL_TIMEOUT elapsedMs=180000
```

- 为测试加了断言，确保日志不含用户问题。
- 没有为了统计增加额外模型调用。

---

## 4. 原本正常、未修改的部分

- 真实起卦引擎与随机币面规则
- 正式知识库、数据集 1.0.0 与 data:validate
- 算法注册表与未开放算法状态
- 决策 analyze 多轮、版本冲突、claims 边界
- 每日运势四维基线
- 普通聊天算法能力 guard
- 现有 localStorage keys、旧收藏、旧点赞
- 全站 UI 结构与底栏

---

## 5. 模型配置、选择、超时、降级实际行为

### 配置

- `AI_BASE_URL`、`AI_MODEL_3B`、`AI_MODEL_7B`、`AI_TIMEOUT_MS`
- 当前实际配置：`qwen2.5:3b` / `qwen2.5:7b`，timeout 180000ms
- 修改 env 后需要重启 API；Gateway 是进程级单例

### 选择

| 业务     | 选择                               |
| -------- | ---------------------------------- |
| IChing   | UI 优先 7B；服务端接受请求的 3b/7b |
| Chat     | 3B 优先，7B 兜底                   |
| Daily    | 7B 优先，3B 兜底                   |
| Decision | 7B 优先，3B 兜底                   |

### 错误与降级

- 超时：AbortController → `MODEL_TIMEOUT` 504
- 非 2xx：`MODEL_HTTP_ERROR` 502
- 空/非法内容：`MODEL_OUTPUT_INVALID` 502
- 模型 ID 不一致：`MODEL_ID_MISMATCH` 502
- IChing：不伪造解读，页面保留经典原文；显示错误
- Chat：错误气泡，不伪造回复
- Daily：保留 baseline，不显示 AI 字段
- Decision：本地降级分析
- 未开放算法：capability guard / 409，不假装执行

---

## 6. 《易经》完整实际测试

### 真实 7B 浏览器流程

隔离浏览器 context，不污染主用户数据：

1. 打开 `/pages/iching.html`
2. 输入“我最近的工作状态怎么样？”
3. 完成真实六次铜钱起卦
4. 结果：**天泽履 → 风泽中孚**，六爻 `7 7 8 9 7 7`，变爻第 4
5. 自动 AI 摘要使用 **qwen2.5:7b**，耗时 **15798ms**
6. 打开 AI 标签，确认完整解读
7. 发送追问“那我第一步应该做什么？”
8. 真实 7B 追问返回成功
9. 打开 `/pages/history.html`
10. 点击“查看记录”
11. 详情正确显示：问题、本卦/变卦、六爻/变爻、保存 AI 解读、引用原文、连续追问
12. 页面宽度 390，无横向溢出

### API 实测

- 3B interpret：200，**6.1s**
- 7B interpret：200，**13.8s**（另一轮 15.8s）
- 3B follow-up：200，**3.3s** / **4.0s**
- 真实 7B 重新验证不再出现“互卦”

### 自动化 mock 流程

- 自动解读请求次数 = 1
- 点击手动 AI 后无第二次调用
- 输入改为新问题后请求仍使用起卦时问题
- 追问 mock 成功，历史保存
- 没有把 mock 当作真实模型结果

---

## 7. 普通聊天、每日运势、决策

### 普通聊天

- 真实 3B 返回成功
- 同时提交两次只调用 1 次
- 两轮上下文正确：第二轮包含第一轮 user/assistant
- 未开放算法仍被拦截
- 错误显示气泡，不伪造回复

### 每日运势

- API 实际 `source=ai`、`model=qwen2.5:7b`，四维完整
- 页面显示“基础日运 · AI 提示”+ keyword/tip
- 模型未完成时显示“每日基础”，不冒充 AI
- 服务端单次生成/缓存/失败退避未改

### 决策

- 浏览器第一问 → 回答 → 第二问，不重复
- 决策 API 200，`needs_clarification`
- 决策方法、会话版本、claims 边界未改

---

## 8. 自动化测试

```text
Test Files  33 passed (33)
Tests       184 passed (184)
```

新增/更新：

- partial model configuration
- follow-up service、API 参数校验和 POST-only
- model timeout 日志测试
- 模型日志不含用户内容
- 原有起卦、知识库、解读、每日运势、决策、Agent 测试全部通过

无失败项，无跳过项，未删除旧测试。

---

## 9. 项目检查

```text
pnpm verify            0
pnpm data:validate     0
```

---

## 10. 真实浏览器覆盖与未验证

### 已实际执行

- 12 个页面，390 / 1600 两种宽度
- 5 栏底栏
- 无横向溢出
- 0 page errors
- 真实起卦
- 真实 7B AI 解读
- 真实 7B 连续追问
- 历史详情重新打开
- 聊天真实 3B 对话
- 聊天连续上下文与重复提交
- 每日运势真实 AI
- 决策多轮
- 首页/测算/我的主要导航

### 未验证

- Settings 破坏性清空按钮（保护数据，未点击）
- Feedback 邮件客户端实际打开
- 3110 逐页
- 真实模型超时/停服在浏览器中的 UI（API 单元测试已覆盖错误映射）
- 单模型 env 的真实服务重启（服务层单元测试已覆盖）
- 完整决策 7B 报告本阶段未重跑（决策代码本阶段未改）

---

## 11. 服务状态

```text
3100  running
3101  running
3110  running
```

端口未切换，未关闭其他服务。

---

## 12. 数据与用户记录保护

- `data/iching/v1` 12 个文件未变
- 外部数据集目录未访问/修改
- 主浏览器 localStorage：
  - castHistory 0
  - castFavorites 1
  - decisionFavorites 1
  - decisionLikes 2
  - decisionRecords 2
  - chatSessions 2
  - profile 存在
- 未清空、未重置、未迁移旧收藏/点赞/历史
- 浏览器测试使用隔离 context，主记录未被测试写入

---

## 13. Git

- 提交号在本报告提交后补充。

---

## 14. 尚存问题及影响

1. **记录仍只在 localStorage**。历史详情可重新打开，但换设备/清缓存会丢失。本阶段未引入账号或服务端历史。
2. **IChing 页面刷新不会自动恢复上一次起卦**；已保存记录可从历史详情重新打开。完整会话恢复需要后续持久化方案。
3. **追问仍是单轮 UI 历史**；不支持跨页面/跨天继续同一会话。
4. **AI 引用校验是模式规则**，不能证明模型所有现代解释都正确；“变卦/互卦”已加 prompt 约束，但仍可能有其他术数概念错误。
5. **Gateway 无集中指标/请求 ID**；日志只有单行 label/model/status/耗时/错误码。
6. **旧历史记录没有 AI 正文**，详情会明确说明；不伪造。
7. **其他术数仍为 unavailable**，没有真实算法。

---

## 15. 后续建议（本阶段未执行）

1. 设计服务端决策/起卦历史与账号，先解决跨设备记录。
2. 为 IChing 会话增加服务端 session，支持刷新恢复与同一卦多轮追问。
3. 将“变卦/互卦/错卦/综卦”等术语纳入更完整的输出校验。
4. 为模型调用增加 requestId / 结构化日志或指标，不记录用户文本。
5. 统一模型部分可用性在 UI 上的配置展示。

## 16. 本阶段提交

- `53649a9 fix(iching): stabilize AI interpretation follow-up and history recovery`
