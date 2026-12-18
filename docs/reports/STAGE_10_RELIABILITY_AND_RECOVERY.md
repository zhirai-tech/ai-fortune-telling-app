# 阶段 10：易经核心可靠性与使用连续性完善

**日期：2026-10-27**  
**项目：`E:/yijing-agent`**  
**基线：`1a10316 docs: record stage9 core stability report`**  
**结论：刷新恢复、模型异常反馈、单模型、引用校验和记录一致性已补充并验证；未新增术数算法。**

---

## 1. 检查的文件、服务和页面

### 后端

- `infrastructure/src/ai/model-gateway.ts`
- `apps/api/src/iching-service.ts`
- `apps/api/src/routes/iching.ts`
- `apps/api/src/app.ts`
- `modules/iching/agent/model-client.ts`
- `modules/iching/agent/service.ts`
- `modules/iching/agent/prompt.ts`
- `modules/iching/agent/validation.ts`
- `modules/iching/engine/*`
- `apps/api/src/chat-service.ts`
- `modules/daily/service.ts`
- `modules/decision/service.ts`、`ai.ts`

### 前端

- `pages/iching.html`、`src/pages/iching.js`
- `src/core/storage.js`
- `pages/history.html`、`src/pages/history.js`
- `src/pages/favorites.js`
- `src/pages/chat.js`
- `src/pages/today.js`
- `src/pages/decision.js`
- 12 个页面与底栏

### 服务/数据

- 3100 / 3101 / 3110
- `data/iching/v1` 1.0.0
- 主浏览器 localStorage 与隔离浏览器测试数据

---

## 2. 实际发现的问题及证据

1. **刷新页面不会恢复上次起卦**。阶段 9 只有历史详情，没有 `current cast` 指针，刷新后回到空白起卦页。
2. **新记录缺少 `throws` / `lines`**。阶段 9 的历史记录只有 values，刷新后无法安全重建完整起卦视图，也无法继续追问。
3. **恢复旧记录缺少兼容处理**。旧记录没有 `throws`/`lines`，直接按新结构恢复会破坏或无法显示。
4. **模型引用校验存在误报**：模型引用用户问题中的短语（如“测试问题”）会被当作伪造经典引用，真实单模型验证中 7B 因问题标签被引号包裹而返回 `MODEL_UNSUPPORTED_QUOTE`。
5. **UI 状态“可调用”不准确**：`/api/health` 的 `interpretationAvailable` 表示“已配置”，并不代表模型服务正在运行；UI 仍显示“可调用”。
6. **历史/健康信息不足**：健康接口没有 chat/models 字段，模型替换时缺少可检查的配置输出。
7. **阶段 9 已有问题**：AI 入口折叠、自动/手动重复调用、问题漂移、无追问、记录无法重开，已在阶段 9 修复，本阶段验证并保持。

---

## 3. 已修复内容

### 3.1 刷新恢复

新增：

- `yj_current_cast_v1`：只保存当前起卦记录 ID，不改变历史记录含义。
- `getCurrentCastId()` / `setCurrentCastId()` / `clearCurrentCastId()`
- 新记录保存：
  - `throws`
  - `lines`
  - `primaryBinary` / `relatingBinary`
  - `ai`
  - `followUps`
- 页面加载后 `restoreCurrentCast()`：
  - 原始问题
  - 本卦/变卦
  - 六爻、变爻
  - 经典原文（异步读取）
  - 已保存 AI 解读
  - 已保存追问
- 恢复时：
  - 不重新起卦
  - 不自动调用 AI
  - 不覆盖旧记录
  - 标记“已恢复上次起卦”
- 当前记录不存在/损坏：
  - 清空 current ID
  - 安全回退正常起卦页
- 旧记录兼容：
  - 缺少 `throws`/`lines` 时，从前端 values 重建 canonical faces/lines
  - 缺少 binary 时，从 lines 推导
  - 缺少 AI 时明确显示“未保存 AI 解读”

### 3.2 记录一致性

- 新起卦生成唯一 ID；已保存记录不会被重复插入。
- AI 更新写回当前记录 ID。
- 追问写回当前记录。
- 收藏卡片链接到 `history.html?record=<id>`。
- 历史详情支持：
  - 卦象、六爻、变爻
  - AI 白话/分析/建议/限制
  - 引用原文
  - 连续追问
- 从历史详情打开旧记录不会改变 active current cast。
- 第二起卦完成后 active ID 正确切换。
- 页面刷新不会自动生成 AI 或重新起卦。

### 3.3 模型异常与配置

- 健康接口新增：
  - `interpretationConfigured`
  - `models.3b` / `models.7b`
  - `chat.available` / `chat.model`
- UI 将“可调用”改成“模型已配置”，避免把配置误报为在线可用。
- `interpretationAvailable` 明确表示服务已配置，不表示 Ollama 进程一定可达。
- 保留：
  - IChing UI 优先 7B
  - Chat 3B 优先
  - Daily/Decision 7B 优先
  - conversation/provider 业务差异
- 单模型：
  - 至少一个模型时可创建解读服务
  - 请求缺失模型时返回 `MODEL_NOT_CONFIGURED`
- 模型异常：
  - 无模型/无地址：AI 按钮禁用或显示配置错误
  - HTTP 错误：`MODEL_HTTP_ERROR`
  - 空内容：`MODEL_OUTPUT_INVALID`
  - 非法 JSON/结构：`MODEL_OUTPUT_INVALID`
  - 超时：`MODEL_TIMEOUT`
  - 模型 ID 不一致：`MODEL_ID_MISMATCH`
- 失败后：
  - 不覆盖用户问题
  - 不把旧结果当作本次结果
  - 不无限重试
  - 保留经典原文区域
  - 允许用户明确重试
- 引用校验：
  - 允许模型引用用户问题内容
  - 仍拒绝非知识库/正式卦名的伪造引用
  - 新增回归测试

### 3.4 模型调用日志

已有安全标签日志：

- `iching.interpret`
- `iching.followup`
- `daily.accent`
- `decision.analyze`
- `chat.reply`

仅记录标签、模型、状态、耗时、错误码；不记录问题、prompt、输出、key。

示例：

```text
[model] iching.interpret model=qwen2.5:7b status=ok elapsedMs=15798
[model] iching.interpret model=qwen2.5:3b status=ok elapsedMs=4839
```

---

## 4. 没有修改的功能及原因

- 起卦引擎：固定向量、随机分布、阴阳/变爻规则已有测试，未发现缺陷。
- 知识库与正式原文：未修改。
- 算法注册表与未开放算法：保持不变。
- 决策多轮、版本冲突、claims 边界：未修改。
- 普通聊天逻辑：本阶段仅验证；无新问题。
- 每日运势基线/AI 显示：本阶段仅验证。
- 历史/收藏旧数据：未清空、未迁移。

---

## 5. 3B/7B 模型异常与配置行为

### 当前配置

```text
AI_BASE_URL=http://192.168.41.119:11434/v1
AI_MODEL_3B=qwen2.5:3b
AI_MODEL_7B=qwen2.5:7b
AI_TIMEOUT_MS=180000
```

- 四服务共用 `getModelGateway()`
- 修改 env 后需要重启 3100
- 没有第二套模型客户端
- 未切换默认模型

### 实际单模型验证

使用真实 Ollama、独立服务对象（不切换 3100）：

- 仅 3B：200，**4.84s**，模型 `qwen2.5:3b`
- 仅 7B：200，**12.34s**，模型 `qwen2.5:7b`

### 服务健康

- `/api/health` 当前：
  - `interpretationConfigured: true`
  - `models.3b/7b` 正确
  - `chat.available: true`
- `/api/iching/models` 正确返回 3b/7b configured。
- 限制：这是配置状态，不是实时 Ollama 健康探针；模型服务停机时，首调会由 API 返回 503/502，页面显示错误。没有为了健康检查额外调用模型。

### 模型替换条件

未来更换模型时：

1. 修改 `AI_BASE_URL` / `AI_MODEL_3B` / `AI_MODEL_7B` / `AI_TIMEOUT_MS`。
2. 重启 3100。
3. 检查 `/api/health` 和 `/api/iching/models`。
4. 依次验证起卦、AI 解读、追问、聊天、每日运势、决策。
5. 模型必须兼容 OpenAI `/chat/completions`，响应中的 `model` 必须与请求 model 名一致，否则 `MODEL_ID_MISMATCH`。
6. 不应直接切换默认模型而不验证。

---

## 6. 起卦刷新恢复验证

使用隔离 browser context，不污染主记录：

- 真实起卦后刷新：恢复问题、卦象、六爻、变爻，未重新起卦。
- 已有 AI 后刷新：恢复 AI 解读，`interpret` 未再次调用。
- 已有追问后刷新：恢复 2 条追问消息。
- 刷新后 `cast/random` 请求数未增加，`interpret` 请求数未增加。
- 第二次起卦：使用“重新起卦”重置，current ID 切换，历史新增 1 条；刷新恢复第二条。
- 从历史详情打开第一条：current ID 不变；返回起卦页恢复当前第二条。
- 当前记录删除：刷新清空 pointer，回退正常起卦页。
- 旧 stage9 记录（无 throws/lines）：使用 values 重建并按旧记录恢复。
- localStorage 损坏：安全回退，不崩溃。
- 恢复已有 AI 时不会自动调用模型。

---

## 7. 历史记录保存与兼容性

当前保存：

- 起卦记录：localStorage `yj_cast_history_v1`
- 当前起卦指针：`yj_current_cast_v1`
- 收藏：`yj_favorites_v1`
- 旧决策收藏/点赞：保留
- 聊天会话：`yj_chat_sessions_v1`
- 决策记录：`yj_decision_records_v2`

已验证：

- 新起卦唯一 ID
- AI 结果写回正确记录
- 追问写回正确记录
- 两条记录的问题/AI 不混淆
- 旧记录无 AI 时详情明确说明
- 收藏链接指向正确详情 ID
- 重复保存未产生重复记录
- 记录不存在/损坏不崩溃
- 页面刷新恢复当前记录

仍未实现：

- 服务端持久化
- 账号/云同步
- 跨设备

清除浏览器数据会丢失本地记录、收藏、聊天和当前起卦指针；本阶段未改变这一点。

---

## 8. 易经术语、卦象、爻辞和引用检查

- 实际浏览器完成 #47 泽水困起卦：六爻、卦辞、六条爻辞、40 个来源项正确显示。
- 真实 7B 解读返回 #47 泽水困 → 雷水解，与本卦/变卦、变爻一致。
- 真实 7B 重新验证不再出现“互卦”误称。
- Prompt 增加：
  - relating 就是变卦
  - 不得把变卦称为互卦/错卦/综卦
- 服务端继续校验：
  - 非知识库引文
  - 第三个卦名
  - 未变化爻位
- 修补引用误报：允许引用用户问题，不把用户问题当成伪造经典。
- 新增测试：问题引用被允许、错误术语 prompt、固定向量、正式文本。
- 未声称完成全面事实核验；模型现代解释的语义准确性仍有风险。

---

## 9. 模型耗时与重复调用

真实调用：

| 调用             | 模型 | 耗时   |
| ---------------- | ---- | ------ |
| IChing interpret | 7B   | 13.8s  |
| IChing interpret | 7B   | 15.8s  |
| IChing interpret | 3B   | 6.3s   |
| IChing follow-up | 3B   | 3.4s   |
| Chat             | 3B   | 1.2s   |
| 单 3B 解读       | 3B   | 4.84s  |
| 单 7B 解读       | 7B   | 12.34s |

重复调用检查：

- 自动摘要 + 手动点击：mock 计数 1 次，手动复用。
- 刷新已有 AI：mock 计数未增加。
- 刷新已有追问：无新增模型调用。
- 聊天快速重复提交：1 次 `/api/chat`。
- 连续追问：请求 `/follow-up`，不重新 `/cast` 或完整 `/interpret`。
- 无自动无限重试。

---

## 10. 自动化测试

```text
Test Files  33 passed (33)
Tests       186 passed (186)
```

新增/更新：

- 模型空内容
- 用户问题引用校验
- 术语 prompt
- 单模型服务
- 阶段 9 已有 follow-up/history 测试

无失败项，无跳过项。

---

## 11. 项目检查

```text
pnpm verify        0
pnpm data:validate 0
```

---

## 12. 真实浏览器覆盖

已执行：

- 真实起卦（真实 API）
- 真实 7B AI 解读
- 真实 7B 连续追问
- 刷新后恢复 AI + 追问
- 第二次起卦 + 刷新恢复第二条
- 历史详情
- 真实经典原文
- 模型错误 mock（500）页面反馈
- 聊天连续对话/重复提交
- 每日运势
- 决策多轮
- 12 页面 390 / 1600，5 栏底栏，0 page errors，无横向溢出

未验证：

- 真实停掉 Ollama 后的浏览器 UI（使用 HTTP 500 mock 补充）
- 真实进程切换为单模型（使用真实单模型服务对象验证）
- 真实更换模型名称后的完整重启（代码/配置行为已检查）
- Settings 破坏性清空、Feedback 邮件客户端、3110 逐页
- 完整 7B 决策报告本阶段未重跑（决策代码未改）

---

## 13. 服务状态

```text
3100  running
3101  running
3110  running
```

端口未切换，未停止其他服务。

---

## 14. 原始数据、知识库、收藏、历史保护

- `data/iching/v1` 12/12 未变化
- 外部数据集目录未访问/修改
- 主 localStorage 未清空
- 主记录现状：
  - castHistory 0
  - currentCast null
  - castFavorites 1
  - decisionFavorites 1
  - decisionLikes 2
  - decisionRecords 2
  - chatSessions 2
- 浏览器流程使用隔离 context；主记录未被测试写入
- 未清理旧收藏/点赞/聊天/决策记录

---

## 15. Git

- 提交号在本报告提交后补充。

---

## 16. 尚存问题、影响与建议

1. **记录仍只在 localStorage**：换设备/清缓存丢失；无服务端历史/账号。
2. **恢复只覆盖 IChing 当前页**：其他页面不恢复；完整会话恢复需服务端 session。
3. **健康接口不是实时模型探针**：配置状态与 Ollama 进程状态可能不同；调用失败时有明确错误，但没有后台健康探测。
4. **模型质量仍有语义风险**：引用/卦名/爻位可由规则校验，现代解释不能保证专业准确。
5. **单模型验证使用服务对象**：未重启整个 3100 为单模型；单元/真实调用已覆盖，但进程级环境切换未验证。
6. **旧记录无 AI**：详情明确说明，不伪造。
7. **未开放术数**：保持 unavailable，未开发。

后续建议：

1. 服务端 IChing session + 历史，解决跨设备与刷新一致性。
2. 增加安全的模型健康探针或后台状态，不暴露内部地址。
3. 将术数术语/引用校验进一步规则化。
4. 在 CI 中加入真实浏览器回归（本地模型可选）。

## 17. 本阶段提交

- `cc9ac08 fix(iching): restore active cast and harden model error handling`
