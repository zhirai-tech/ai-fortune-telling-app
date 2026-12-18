# 决策方法差异化与多轮分析升级报告

**日期：2026-10-27**  
**基线：`61bd130 docs: record decision engine commit`**  
**状态：方法专属结构、多轮会话、事实/推断分区已实现；已知限制见末尾。**

---

## 1. 本次检查的现有实现

- `modules/decision/types.ts`
- `modules/decision/classify.ts`
- `modules/decision/local-analysis.ts`
- `modules/decision/prompt.ts`
- `modules/decision/ai.ts`
- `modules/decision/service.ts`
- `apps/api/src/routes/decision.ts`
- 决策页与决策记录页
- 现有 AI 模型调用、结构化校验、起卦与知识库
- 现有 142 个测试、构建与端口状态

结论：原系统已经有统一入口和方法名称，但：

- 各方法主要在提示词里换标题
- 输出结构只有通用方案比较字段
- 没有方法专属校验
- 追问只有一轮，服务端不保存问题历史
- 事实与推断主要靠列表文字，结构不够硬

## 2. 方法差异化

### 新增方法专属输出结构

`modules/decision/types.ts` 新增：

- `DilemmaAnalysis`
- `ScenarioAnalysis`
- `SelfExploration`
- `ValidationAnalysis`
- `DecisionBasis`
- `MethodPlanItem`

`DecisionAnalysis` 现在可以同时承载：

```text
dilemma
scenarios
selfExploration
validationPlan
basis
methodPlan
```

### 各方法负责什么

| 方法       | 专属字段          | 必须完成的任务                                                |
| ---------- | ----------------- | ------------------------------------------------------------- |
| 多方案比较 | `options`         | 收益、代价、风险、适配、可逆性、未知项                        |
| 两难抉择   | `dilemma`         | 最好/最坏结果、机会成本、放弃的东西、不可妥协条件、第三条路径 |
| 情景推演   | `scenarios`       | 乐观/基准/悲观、关键假设、触发条件、观察信号、继续/暂停/退出  |
| 自我探索   | `selfExploration` | 用户明确说出的目标、顾虑、价值冲突、底线                      |
| 行动验证   | `validationPlan`  | 验证假设、低成本动作、观察信号、判断规则、成本                |
| 易经       | `iching`          | 真实起卦、正式卦辞/爻辞、来源、现代反思                       |
| 组合       | `methodPlan`      | 记录每个方法的职责，避免重复生成                              |

### 校验不是只换提示词

AI 输出必须满足：

- 选了 `dilemma`，必须返回 `dilemma`
- 选了 `scenario`，必须返回 `scenarios`
- 选了 `self`，必须返回 `selfExploration`
- 选了 `action`，必须返回 `validationPlan`
- 缺任何必需字段 → 视为模型输出不合格 → 切本地降级

本地降级也会生成对应的方法字段，所以“AI 失败”不会退回成一份只有通用方案比较的报告。

### 组合分析

方法按推荐顺序执行：

- 两难 + 多方案 + 行动
- 多方案 + 情景 + 行动
- 自我 + 两难 + 行动
- 另可勾选“再起一卦”，追加 `iching`

`methodPlan` 明确写出每个方法负责什么，避免同一段内容在每个区块重复。

## 3. 多轮追问

### 服务端会话

新增：

```text
modules/decision/session.ts
DecisionSessionStore
```

`POST /api/decision/analyze` 兼容旧请求，并新增可选字段：

```json
{
  "sessionId": "...",
  "revision": 3
}
```

响应新增：

```json
{
  "sessionId": "...",
  "revision": 4,
  "askedQuestions": ["..."]
}
```

### 连续追问规则

- 每个问题类型有独立问题队列
- 每轮只返回当前最关键、还没问过的问题
- 最多 3 个问题
- 用户已答问题不会重复
- 用户回答会写入会话上下文
- 第二轮起使用同一 `sessionId`
- 用户可以随时跳过，系统按现有信息分析
- 用户修改问题或方案时：
  - 问题变更会重置问答
  - 方案变更会重置已问问题
- 达到上限后继续分析，并明确提示“基于现有信息、未确认项按未知处理”

### 前端

决策页现在会连续显示追问卡片：

- 第一轮：原因/关键限制
- 第二轮：目标/代价/时间
- 第三轮：底线/退出条件
- 每轮可继续，也可跳过

新增可选「已有方向」字段，多个方向用顿号或逗号分隔；用户可以修改或增加方案，不需要被系统固定成两个方向。

## 4. 事实、推断、未知项

### 服务端

新增 `DecisionBasis`：

```text
userProvided    用户明确提供
verified        可信资料
inferences      系统/模型推断
assumptions     尚未验证的假设
unknowns        待确认信息
```

### 前端

“分析依据与边界”现在明确分成：

- 用户提供的信息
- 系统推断
- 待确认 / 假设

### 摘要处理

AI 生成的摘要不再直接作为最终摘要显示，改成服务端基于用户原文和未知项构造的安全摘要；模型主要提供方案分析和行动建议。这样可避免模型把“薪资、工作环境”等用户没说过的东西写成当前事实。

## 5. 测试

新增/更新：

- 多轮会话：三问、不重复、最终分析
- 回答追问
- 跳过追问
- 三个以上方案
- 方法差异：
  - `scenario` 必须出现 `scenarios`，不能混入 `dilemma`
  - `dilemma` 必须有机会成本和第三条路径
  - `action` 必须有验证动作
- AI 缺少必需方法字段 → 本地降级
- AI 合法输出
- AI 非法 JSON
- 纯易经
- 分析 + 易经组合
- API 多轮会话
- 原有起卦、知识库、解读、日报、Agent 回归

实际结果：

```text
Test Files  26 passed (26)
Tests       145 passed (145)
pnpm verify 0
```

## 6. 真实浏览器验证

- 输入「我要不要换工作？」→ 第一问
- 回答 → 第二问，不重复第一问
- 再回答 → 第三问
- 跳过 → 7B 分析完成（约 60–90 秒）
- 结果中出现方法专属区块：
  - 情景推演
  - 行动验证
- “分析依据与边界”显示三类标签
- 「已有方向（可选）」可填多个方向
- 控制台 0 errors

截图：

- [多轮追问](stage5/07-multi-round.png)
- [方法专属区块](stage5/08-method-sections.png)
- [已有方案输入](stage5/09-options-field.png)

## 7. 已知限制

1. 会话存储在内存，服务重启后丢失；45 分钟过期。
2. 决策记录仍只存在当前浏览器 localStorage；本阶段不做服务端记录。
3. `revision` 已返回并接收，但当前没有强制拒绝过期写入；以服务端最新上下文为准。
4. 7B 一次分析仍然较慢，部分问题需要 60–90 秒；没有流式输出。
5. 本地降级的方法字段是规则化的，深度不如模型输出。
6. AI 输出仍可能有推断；当前通过必需字段、来源分离、安全摘要和事实/推断分区控制，但不能逐句自动核验。
7. 组合方法目前是共享一个模型请求，不是多个独立 Agent 串行执行。
8. 卦象和经典原文来自现有知识库；现代反思仍可能是本地模板或模型生成。

## 8. 文件与 Git

主要新增/修改：

```text
modules/decision/types.ts
modules/decision/classify.ts
modules/decision/local-analysis.ts
modules/decision/prompt.ts
modules/decision/ai.ts
modules/decision/service.ts
modules/decision/session.ts
apps/api/src/routes/decision.ts
apps/web/pages/decision.html
apps/web/src/pages/decision.js
apps/web/styles/decision.css
tests/unit/decision-engine.test.ts
tests/api/decision-api.test.ts
```

## 9. Git

- `d51271b feat(decision): differentiate methods and add multi-round sessions`
