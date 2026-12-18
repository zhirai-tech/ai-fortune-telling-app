# 阶段 6：决策可靠性加固与质量验收报告

**日期：2026-10-27**  
**基线：`fe22325 docs: record method and multi-round commit`**  
**状态：会话版本保护、事实边界标记、决策质量回归测试已完成；仍有明确限制。**

---

## 1. 修改前发现的实际问题

检查了：

- `modules/decision/session.ts`
- `modules/decision/service.ts`
- `modules/decision/ai.ts`
- `modules/decision/local-analysis.ts`
- `DecisionBasis`
- `POST /api/decision/analyze`
- 决策页多轮追问与恢复逻辑
- 现有测试与运行服务

确认的问题：

1. 服务端接收并返回 `revision`，但从不比较。
2. 两个旧版本请求可以先后覆盖同一个会话。
3. 同一回答可以重复提交。
4. 会话不存在/过期时服务端会静默新建会话，而不是明确报错。
5. 前端没有版本冲突处理；冲突时只显示普通错误。
6. AI 生成的摘要可能把用户没有说过的内容写成事实。
7. `verified` 没有强制来源；模型输出中的数字和外部信息没有专门标记。
8. 事实/推断主要靠 UI 文字，缺少“未经核验的模型陈述”字段。

## 2. 修改文件

| 文件                                       | 修改原因                                         |
| ------------------------------------------ | ------------------------------------------------ |
| `modules/decision/session.ts`              | 版本检查、过期判断、快照、错误类型               |
| `modules/decision/service.ts`              | 传递冲突错误、claims 审计、I Ching verified 来源 |
| `modules/decision/claims.ts`               | 新增未经核验声明检测                             |
| `modules/decision/types.ts`                | `DecisionBasis.unverifiedClaims`                 |
| `modules/decision/local-analysis.ts`       | 本地分析 basis 默认值                            |
| `modules/decision/ai.ts`                   | AI analysis basis 默认值                         |
| `apps/api/src/routes/decision.ts`          | 返回 409/410/428 与当前快照                      |
| `apps/web/pages/decision.html`             | 冲突/过期提示卡                                  |
| `apps/web/src/pages/decision.js`           | 版本冲突处理、恢复、保留输入                     |
| `apps/web/styles/decision.css`             | 冲突卡样式                                       |
| `tests/unit/decision-session.test.ts`      | 版本/过期/重复提交测试                           |
| `tests/unit/decision-claims.test.ts`       | 事实边界测试                                     |
| `tests/decision/quality-scenarios.test.ts` | 10 个固定决策质量场景                            |
| `tests/api/decision-api.test.ts`           | API 409 测试                                     |

## 3. 会话版本校验机制

### 版本递增

- 新会话：`revision = 1`
- 服务端提出一个追问：`revision += 1`
- 用户回答被接受：`revision += 1`
- 跳过追问：`revision += 1`
- 修改问题、方案、方法、起卦开关：`revision += 1`
- 版本只在成功修改服务端状态时递增

### 写入规则

带 `sessionId` 的写请求必须携带该会话的 `revision`。

服务端流程：

1. 查找会话
2. 检查过期
3. 检查请求是否要修改状态
4. 写请求必须有 `revision`
5. `revision` 与当前版本不一致 → 拒绝，不修改旧会话
6. 版本一致 → 应用修改 → 递增版本
7. 返回新版本

### 错误状态

| 状态                            | 含义                             |
| ------------------------------- | -------------------------------- |
| 409 `SESSION_REVISION_CONFLICT` | 版本已过期；返回当前完整会话快照 |
| 410 `SESSION_EXPIRED`           | 会话不存在或超过 45 分钟         |
| 428 `SESSION_REVISION_REQUIRED` | 修改会话但没有带版本             |

409 的 `details` 包含当前：

- `sessionId`
- `revision`
- `problem`
- `context`
- `options`
- `askedQuestions`
- `answers`
- `skipped`

前端冲突提示：

> 另一个请求已经把会话更新到第 4 版。你刚才填写的内容还保留着，恢复最新会话后可以继续提交。

点击「恢复最新会话」后：

- 更新本地 `sessionId` 和 `revision`
- 恢复服务端最新问题
- 保留用户已经填写的回答
- 不会静默丢弃

浏览器实际验证：

- 页面第一问
- 另一个请求先提交答案 → 服务端版本变为 4
- 页面用旧版本提交 → 出现冲突卡
- 输入框内容仍保留
- 点击恢复 → 显示服务端最新第二问

截图：[会话冲突](stage5/10-session-conflict.png)

## 4. 重复提交与旧请求

- 同一版本的两个写请求：第一个成功，第二个 409
- 旧请求晚到：409，不会覆盖新回答
- 同一回答重复提交：409
- 用户修改方案后旧追问回答迟到：版本不匹配 → 409
- 会话过期后提交：410
- 正常回答、跳过、分析完成流程保持可用

测试：

```text
tests/unit/decision-session.test.ts
tests/api/decision-api.test.ts
```

## 5. 事实边界

### 结构

`DecisionBasis` 现在包含：

```text
userProvided
verified
inferences
assumptions
unknowns
unverifiedClaims
```

前端「分析依据与边界」显示：

- 用户提供的信息
- 系统推断
- 可核验资料
- 待确认 / 假设
- 未经核验的模型陈述

### 已验证事实

- 模型生成的文字不会自动进入 `verified`
- 只有正式易经卦辞/爻辞会进入 `verified`，并带卦名、文本类型、爻位和来源
- 用户输入只进入 `userProvided`，不自动升级成已验证事实

### 未经核验声明检测

`modules/decision/claims.ts` 会检测：

- 百分比
- 成功率 / 概率 / 胜率 / 收益率
- 市场、行业、政策、统计、调查、研究等外部信息
- 金额、时间等具体数字

如果该片段没有出现在用户原始问题或补充背景中，就进入 `unverifiedClaims`，并添加提示：

> 模型输出包含具体数字或外部信息，但没有用户提供或可核验依据，已标记为未经核验。

### AI 摘要

AI 生成的摘要不再直接显示为最终摘要。最终摘要由服务端基于：

- 用户原问题
- 候选方向数量
- 最关键未知项

构造，避免模型把用户没说过的工作、收入、家庭、公司情况写成当前事实。

### 本地降级

本地降级使用同一套 `DecisionBasis`：

- `verified` 为空
- `unverifiedClaims` 为空
- `unknowns` 来自问题类型和缺失信息

## 6. 仍无法自动核验的部分

必须明确：

- 没有外部数据源、搜索、数据库或事实核查服务
- 只能检测明显的数字/概率/外部信息模式
- 无法判断一句自然语言推断是否真实
- 无法自动验证模型提到的公司、市场、政策是否真实
- 无法逐句追溯模型引用的来源
- 不能声称已经实现自动事实核验

因此当前实现是：

> **结构化分区 + 可追溯来源 + 未经核验声明标记 + 明确限制**，不是自动真理判定。

## 7. 测试

新增/更新：

- 会话版本冲突
- 旧请求迟到
- 同一回答重复提交
- 缺少 revision
- 会话过期（可控时钟）
- 修改方案后的版本
- 正常回答 / 跳过 / 完成
- API 409 + 当前 revision
- AI 数字声明进入 unverifiedClaims
- AI 摘要不能自动成为 verified
- 本地降级 basis
- 正式易经引用进入 verified
- 10 个固定质量场景：
  1. 信息不足
  2. 明确 A/B
  3. 三个以上方案
  4. 明显未知条件
  5. 两难
  6. 情景
  7. 行动验证
  8. 纯易经
  9. 分析 + 易经
  10. 修改方案

结果：

```text
Test Files  29 passed (29)
Tests       164 passed (164)
pnpm verify 0
```

## 8. 浏览器实测

- 多轮追问：第一问 → 回答 → 第二问，不重复
- 冲突：旧版本提交 → 409 → 冲突卡
- 恢复：显示最新第二问，回答内容保留
- 正常第二问 → 第三问
- 方法专属区块：情景/行动验证显示
- 分析依据：用户提供 / 系统推断 / 可核验资料 / 待确认 / 未经核验
- 控制台唯一 error 是预期的 409 network log，没有页面 JS 错误
- 数据 12/12 未变化
- 3100 / 3101 / 3110 正常

## 9. 仍未解决

1. 会话仅在内存，服务重启丢失；45 分钟过期。
2. 决策记录仍只存在 localStorage。
3. `revision` 冲突恢复依赖前端保存的最后一轮输入；极端断开场景可能仍需要重新开始。
4. 7B 分析仍然慢，约 60–90 秒。
5. 方法专属字段结构已强制，但本地降级的方法深度仍有限。
6. 事实检测是模式匹配，不是语义事实核验。
7. 没有流式输出、缓存或性能优化。
8. 没有跨设备、账户、服务端历史。

## 10. Git 与服务

- 阶段 6 报告将与代码一起提交。
- API：3100
- Web：3101
- Demo：3110
- 数据校验：12/12 未变化

## 11. Git

- `742e583 fix(decision): enforce session revisions and audit claims`
