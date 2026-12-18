# 阶段 8：统一模型客户端与算法注册表

**日期：2026-10-27**  
**项目：`E:/yijing-agent`**  
**基线：`536056d docs: record product truth commit`**  
**状态：四套模型客户端已迁移到共享 Gateway；算法能力由单一服务端注册表驱动；未实现新算法。**

---

## 1. 修改前检查

### 四套模型客户端

| 服务               | 模型选择         | 业务差异                                           |
| ------------------ | ---------------- | -------------------------------------------------- |
| `iching-service`   | 3B + 7B          | 必须两者都存在才创建解读服务；同时暴露 models 列表 |
| `chat-service`     | 3B 优先，7B 兜底 | 文本对话；能力 guard；无 JSON 校验                 |
| `daily-service`    | 7B 优先，3B 兜底 | 只生成 keyword/tip accent；确定性基线              |
| `decision-service` | 7B 优先，3B 兜底 | 结构化 JSON；方法字段校验；本地降级                |

共同重复：

- `loadEnv()`
- `createOpenAICompatibleChatClient`
- baseUrl/apiKey/timeout
- 模型选择逻辑分散

差异不能统一成同一行为：

- IChing 需要双模型和正式原文
- Chat 需要快速 3B 文本
- Daily 只需要短 accent
- Decision 需要 7B 结构和校验

### 算法定义分散位置

- `apps/web/src/pages/divination.js`
- `apps/web/pages/chat.html` + `chat.js`
- `modules/agents/*` + `agents/registry.ts`
- `modules/agents/router.ts`
- `modules/decision/*`（分析方法，不是占卜算法）
- `/api/iching/models`（只覆盖模型，不覆盖算法）

---

## 2. 统一模型客户端

### 新结构

```text
infrastructure/src/ai/model-gateway.ts
```

接口提供：

- 统一读取 env
- 3B/7B 模型配置
- `preferred(order)` 模型选择
- 统一共享 `ChatClient`
- 统一 timeout
- 不改变底层 OpenAI-compatible 请求行为

保留：

- 底层 `modules/iching/agent/model-client.ts` 的超时、AbortController、错误映射、响应模型校验
- 各业务自己的 prompt、JSON 解析、降级、结果后处理

### 迁移调用方

| 文件                               | 现在                                     |
| ---------------------------------- | ---------------------------------------- |
| `apps/api/src/iching-service.ts`   | 使用 `getModelGateway()`；保留双模型条件 |
| `apps/api/src/chat-service.ts`     | 使用 Gateway，仍 3B 优先 / 7B 兜底       |
| `apps/api/src/daily-service.ts`    | 使用 Gateway，仍 7B 优先 / 3B 兜底       |
| `apps/api/src/decision-service.ts` | 使用 Gateway，仍 7B 优先 / 3B 兜底       |

迁移后：

- `createOpenAICompatibleChatClient` 只在 Gateway 和底层测试中直接使用。
- 业务服务不再重复 `loadEnv` / 创建 client。
- 底层 client 行为未变。
- `getModelGateway()` 使用进程内共享实例；env 变更需要重启，和现有服务配置方式一致。

### 兼容行为

保留：

- 双模型缺失时 IChing interpretation 为 null
- Chat 3B 不存在时使用 7B
- Daily/Decision 7B 不存在时使用 3B
- 无 base URL 时所有模型能力关闭
- 原有超时/错误码/JSON 校验/降级路径

---

## 3. 统一算法注册表

### 新文件

```text
modules/algorithms/registry.ts
```

字段：

- `id`
- `name`
- `icon`
- `description`
- `capability`
- `available`
- `executionPath`
- `requiredInputs`
- `limitations`
- `contexts`

能力类型：

- `real_engine`
- `knowledge`
- `text_only`
- `unavailable`

当前：

| ID          | 能力          | 可用 | 执行入口             |
| ----------- | ------------- | ---- | -------------------- |
| `iching`    | `real_engine` | 是   | `/pages/iching.html` |
| `tarot`     | `unavailable` | 否   | 无                   |
| `astrology` | `unavailable` | 否   | 无                   |
| `bazi`      | `unavailable` | 否   | 无                   |
| `ziwei`     | `unavailable` | 否   | 无                   |
| `qimen`     | `unavailable` | 否   | 无                   |

### API

```text
GET /api/algorithms
```

返回权威注册表；前端不再自己定义可用性。

### 接入情况

- **测算页**：`divination.js` 从 `/api/algorithms` 渲染 6 张卡；状态、执行链接来自 API。
- **聊天页**：`chat.js` 从 API 获取可用性，动态禁用未开放 chip，并生成说明。
- **Agent**：`agents/registry.ts` 从同一注册表派生 `available`；不再在每个 Agent 文件重复写 available。
- **Chat 服务端**：`routeAgent` 只用 available Agent；显式未开放 method 直接 409；文本提到未开放算法由 capability guard 拦截。
- **决策**：`decision.service` 在启用易经前检查注册表 `iching.available`；决策的 compare/dilemma/scenario/self/action 是分析方法，不是占卜算法，继续由决策模块定义。
- **P1 旧收藏/点赞**：未改动，不迁移、不清空。

---

## 4. 修改文件

```text
infrastructure/src/ai/model-gateway.ts          新增
modules/algorithms/registry.ts                  新增
apps/api/src/routes/algorithms.ts               新增
apps/api/src/app.ts                             挂载 /api/algorithms
apps/api/src/iching-service.ts                  使用 Gateway
apps/api/src/chat-service.ts                    使用 Gateway
apps/api/src/daily-service.ts                   使用 Gateway
apps/api/src/decision-service.ts                使用 Gateway
apps/web/src/pages/divination.js                改为 API 注册表渲染
apps/web/pages/chat.html                        去掉静态可用性
apps/web/src/pages/chat.js                      改为 API 注册表驱动
modules/agents/types.ts                         available 可选 seed 字段
modules/agents/*.ts                             移除重复的 available
modules/agents/registry.ts                      从注册表派生可用性
modules/decision/service.ts                     增加 I Ching 注册表 gate
tests/unit/model-gateway.test.ts                新增
tests/unit/algorithms-registry.test.ts          新增
tests/integration/product-smoke.test.ts         增加算法 API 测试
tests/agent/model-client.test.ts                增加 timeout 测试
```

---

## 5. 回归测试

```text
Test Files  33 passed (33)
Tests       179 passed (179)
pnpm verify 0
pnpm data:validate 0
```

覆盖：

- Gateway 3B/7B 配置、preferred 顺序、timeout、无 base URL、无 model
- 底层 client timeout / HTTP error / 非法响应 / 模型 ID mismatch
- 算法注册表唯一性和字段完整性
- 可用算法必须有执行入口，未实现算法不能有执行入口
- `/api/algorithms` 返回单一清单
- Agent 可用性来自注册表
- 未开放算法显式 409
- 既有起卦、知识库、解读、每日运势、决策和 Agent 测试全部回归

---

## 6. 实际验证

### API

- `/api/health`：IChing interpretation / daily / decision 均 true
- `/api/algorithms`：6 条，只有 `iching` available
- `/api/iching/cast/random`：200，真实六爻
- `/api/chat`：200，3B 回复
- `/api/decision/analyze`：200，追问
- `/api/daily-fortune/today`：200，四维

### 浏览器

- 12 个页面全部打开，5 栏底栏
- 控制台 0 page errors
- 测算页 6 张卡，易经「可用」，其余「即将开放」
- 聊天页未开放 chip 动态禁用，说明文字来自 API
- 聊天普通消息真实返回
- 聊天“八字/抽牌/起卦”被能力边界拦截
- 决策多轮仍正常
- 决策纯易经报告保存/重开仍正常

截图：

- [测算页：API 注册表](stage8/01-divination-registry.png)
- [聊天页：API 能力](stage8/02-chat-registry.png)

---

## 7. 服务、数据、Git

- 3100 / 3101 / 3110 正常
- 数据 12/12 未变化
- localStorage 未清空
- 未调用付费远程模型
- 未修改知识库/起卦引擎

Git：

- 提交号在报告提交后补充。

---

## 8. 未完成与后续

1. 聊天 HTML 仍保留算法名称展示映射；名称是显示映射，不再承载可用性。
2. 决策的 compare/dilemma/scenario/self/action 是分析方法，不由占卜算法注册表管理；只有易经执行入口受注册表控制。
3. Gateway 没有请求级日志/指标；本阶段没有为了“统一”而增加重试、缓存或并发。
4. 共享 Gateway 是进程级单例；环境变量变更仍需重启。
5. 没有 CI 级浏览器 E2E；本阶段使用现有 Vitest + DSH 浏览器实际验证。
6. 旧的 `yj_decision_favorites_v1` / `yj_decision_likes_v1` 仍未迁移，保留不动。
7. 未实现塔罗/八字/紫微/奇门/星盘算法。

## 9. Git

- `9302b2f refactor(ai): share model gateway and authoritative algorithm registry`
