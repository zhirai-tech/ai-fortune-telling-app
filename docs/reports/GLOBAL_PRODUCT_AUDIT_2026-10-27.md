# 易经 AI 算命项目 · 全局现状检查报告

**检查日期：2026-10-27**  
**项目：`E:/yijing-agent`**  
**检查性质：只读审计，未修改业务代码、数据、知识库或模型配置。**  
**Git 基线：`4e1fa1f docs: record reliability commit`（工作区干净）**

---

## 1. 检查范围与方法

### 已检查

- 全部 12 个 HTML 页面和对应 JS/CSS
- 静态服务器 `apps/web/server.mjs` 与 API 代理
- `apps/api/src` 路由、服务、依赖注入
- `modules/iching` 引擎、知识库、AI 解读
- `modules/daily` 每日运势
- `modules/agents` Agent 注册与路由
- `modules/decision` 决策引擎、会话、claims 审计
- 前端 localStorage 结构与实际数据
- 现有 29 个测试文件
- 实际运行中的 3100 / 3101 / 3110
- 真实浏览器页面打开、导航、空状态、决策多轮、冲突恢复
- 真实 API：健康、起卦、卦象、模型、每日运势、聊天

### 验证命令

```text
pnpm verify        0
pnpm data:validate 0
vitest             29 files / 164 tests passed
```

---

## 2. 页面与功能清单

### 2.1 顶层页面

| 路径                           | 用途                                                             | 依赖 API / 数据                                    | 状态                                                        |
| ------------------------------ | ---------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------- |
| `/`                            | 今日运势：四维、总览、免责声明                                   | `/api/daily-fortune/today`；localStorage 日缓存    | 已验证                                                      |
| `/pages/divination.html`       | 算法选择；易经入口                                               | 静态列表；`/pages/iching.html`                     | 已验证                                                      |
| `/pages/iching.html`           | 求测人资料、问题、六次铜钱起卦、卦象、卦辞爻辞、AI 解读、收藏    | `/api/iching/*`、知识库                            | 页面加载 / API / 既有测试已验证；本次未重新执行完整 UI 起卦 |
| `/pages/chat.html`             | 灵语对话；六个算法标签；欢迎气泡；输入/语音/发送                 | `/api/chat`；3B 模型                               | 部分完成                                                    |
| `/pages/decision.html`         | 统一决策：问题、背景、已有方向、方法、多轮追问、报告、易经、保存 | `/api/decision/analyze`；7B 模型；起卦引擎；知识库 | 已验证                                                      |
| `/pages/decision-history.html` | 决策记录、复盘                                                   | localStorage `yj_decision_records_v2`              | 已验证                                                      |
| `/pages/me.html`               | 我的、统计、六个入口                                             | localStorage 统计                                  | 已验证                                                      |

### 2.2 我的子页

| 路径                       | 用途                        | 数据                                          | 状态                        |
| -------------------------- | --------------------------- | --------------------------------------------- | --------------------------- |
| `/pages/history.html`      | 起卦历史                    | `yj_cast_history_v1`                          | 已验证（当前为空态）        |
| `/pages/favorites.html`    | 卦象收藏 + 旧决策收藏       | `yj_favorites_v1`、`yj_decision_favorites_v1` | 已验证；存在旧数据路径      |
| `/pages/chat-history.html` | 灵语会话记录                | `yj_chat_sessions_v1`                         | 已验证                      |
| `/pages/settings.html`     | 语言/主题占位、清空本地数据 | localStorage                                  | UI 已验证；破坏性按钮未点击 |
| `/pages/feedback.html`     | 邮件反馈表单                | `mailto:`                                     | UI 已验证；邮件客户端未验证 |

### 2.3 隐藏/辅助

- `iching.html` 内的「更多查询 / 原文核对」「AI 解读」「经典原文」是同一页面的隐藏面板，不是独立页面。
- 没有额外未链接的 HTML 页面。
- 静态服务器对不存在路径返回 404；无 SPA fallback。
- 3110 是同一套静态页面的隔离演示入口。

---

## 3. 后端 API 现状

| 路径                                        | 方法 | 用途            | 状态                            |
| ------------------------------------------- | ---- | --------------- | ------------------------------- |
| `/api/health`                               | GET  | 健康/能力       | 200，返回 iching/daily/decision |
| `/api/iching/cast/random`                   | POST | 随机三钱起卦    | 200，实测                       |
| `/api/iching/cast`                          | POST | 指定币面起卦    | 存在；前端无入口                |
| `/api/iching/interpret`                     | POST | 3B/7B 卦象解读  | 存在，IChing 页面使用           |
| `/api/iching/models`                        | GET  | 模型配置        | 200                             |
| `/api/iching/hexagrams`                     | GET  | 按名称查卦      | 存在                            |
| `/api/iching/hexagrams/:id`                 | GET  | 卦详情/经典资料 | 200                             |
| `/api/iching/hexagrams/:id/texts`           | GET  | 文本集合        | 存在                            |
| `/api/iching/hexagrams/:id/lines/:position` | GET  | 单爻            | 存在                            |
| `/api/daily-fortune/today`                  | GET  | 每日运势        | 200，source=ai                  |
| `/api/chat`                                 | POST | 灵语通用对话    | 200，3B                         |
| `/api/decision/analyze`                     | POST | 统一决策        | 200，多轮/版本/claims 已验证    |

---

## 4. 主要业务链路

### 4.1 起卦 / 易经

```text
iching.html
  → /api/iching/cast/random
  → IChing engine
  → /api/iching/hexagrams/:id
  → 知识库正式卦辞/爻辞
  → /api/iching/interpret (可选)
  → 结果页
  → localStorage 起卦历史 / 收藏
```

- 使用同一套 engine 与 knowledge。
- 保存历史、收藏、AI 结果分区。
- 有正式来源标签、校验、错误处理。

### 4.2 决策

```text
decision.html
  → /api/decision/analyze
  → 分类 / 选项 / 会话
  → 方法选择
  → [7B AI 或本地降级]
  → 决策报告
  → [可选真实起卦 + 知识库]
  → localStorage 决策记录
```

- 复用现有 engine/knowledge，没有重写起卦。
- 会话在内存，45 分钟。
- 结果保存/复盘在 localStorage。

### 4.3 每日运势

```text
index.html
  → /api/daily-fortune/today
  → DailyFortune baseline
  → 7B 生成 keyword / tip（后台）
  → 前端 localStorage 日缓存
```

**断点：** 前端只渲染 `overall` 和 4 个 `dimensions`；没有渲染 `keyword` / `tip`。后端实际调用了 7B，但 AI 结果在界面上没有可见用途。开启 AI 与不开 AI 的 Today 页面视觉结果几乎一样。

### 4.4 灵语对话

```text
chat.html
  → /api/chat
  → chat-service
  → agent router (random / keyword)
  → 3B model
  → 文本回复
  → localStorage chat session
```

**断点：**

- 六个算法标签只是 UI 和提示词路由，没有 tool 执行。
- 塔罗/星座/八字/紫微/奇门没有排盘或牌阵工具。
- 对话页面仍然显示这些算法标签，和测算页「即将开放」矛盾。
- Agent 不会在对话中起卦、抽牌或排盘。
- 欢迎语、UI、保存历史正常。

### 4.5 我的

```text
me.html
  → history / decision-history / favorites / chat-history / settings / feedback
  → localStorage
```

- 统计：测算记录、收藏、对话；没有决策记录统计。
- 收藏页同时有「卦象收藏」和「决策收藏」；后者来自旧版决策页，新版决策页不再写入。

---

## 5. 数据现状

### 已持久化

- `data/iching/v1` 正式卦象数据/知识库（文件）
- 项目代码、配置、文档
- 没有数据库，没有服务端用户数据

### 仅 localStorage

| key                        | 用途         | 现状                               |
| -------------------------- | ------------ | ---------------------------------- |
| `yj_cast_history_v1`       | 起卦历史     | 使用                               |
| `yj_favorites_v1`          | 卦象收藏     | 使用                               |
| `yj_decision_favorites_v1` | 旧决策收藏   | **当前新版决策页不写入，孤儿路径** |
| `yj_decision_likes_v1`     | 旧决策点赞   | **当前无 UI 使用**                 |
| `yj_decision_records_v2`   | 新决策记录   | 使用                               |
| `yj_chat_sessions_v1`      | 灵语会话     | 使用                               |
| `yj_profile_v1`            | 求测人资料   | IChing 使用                        |
| `daily-fortune:last`       | 每日运势缓存 | 使用                               |

### 仅内存

- `DecisionSessionStore`：最多 200 会话，45 分钟过期。
- Daily cache：服务端按日期缓存。
- 模型客户端 / 连接状态。

### 规则/模板生成

- 每日运势四维基线内容。
- 决策本地降级分析。
- 易经正式资料有来源；AI 现代反思不是经典。

### 模型生成

- Chat（3B）
- IChing AI 解读（3B/7B）
- Daily AI accent（7B，未展示）
- Decision AI（7B）

### 无法确认来源

- 模型输出中的市场、公司、数字陈述；已由 Decision claims 审计标记，其他页面没有同等审计。
- Chat 回复没有事实核验。
- IChing AI 有原文/引用校验，但现代解释仍为模型生成。

---

## 6. 真实运行与验证结果

### 已验证

- 12 个页面全部打开，5 栏底栏正常，控制台 0 page errors。
- 今日运势：4 个维度、总览正常加载。
- 测算选择：易经卡片链接到 `/pages/iching.html`。
- 我的 6 个入口 href 正确。
- 决策第一问 → 回答 → 第二问，不重复。
- 决策版本冲突：旧版本 409 → 冲突卡 → 恢复最新问题 → 回答保留。
- API 起卦 `200`，返回 values/changing/primary/relating。
- API chat `200`，3B 返回回复。
- API daily `200`，source=ai，7B 模型。
- API models：3B/7B 均已配置。

### 部分验证 / 未验证

| 项目                       | 状态                                                |
| -------------------------- | --------------------------------------------------- |
| IChing 完整 UI 起卦 + 动画 | 本次未执行，避免写入本地历史；API 与既有测试已验证  |
| Chat 页面发送按钮          | API 已验证；本次未在 UI 点击，避免新增会话记录      |
| Feedback 邮件打开          | 未验证（无邮件客户端）                              |
| Settings 清空按钮          | 未点击（破坏性，保护本地数据）                      |
| 3110 完整导航              | 根页 200；未逐页验证                                |
| 7B 决策真实报告            | 此前已验证；本次未重新等待 60–90 秒                 |
| 每日 AI 变化               | API source=ai，但 UI 没展示 keyword/tip；已确认断点 |

### 响应式

在窄屏和桌面宽度下检查 12 个页面：

- 无水平溢出
- 5 栏底栏存在
- 内容最大宽度受控

---

## 7. 问题清单与优先级

### P0

**无。**

未发现会造成数据损坏、密钥泄露或核心功能不可用的严重问题。

### P1

#### P1-1 对话 Agent 名义上支持六种算法，实际没有工具执行

- 证据：
  - `pages/chat.html` 六个算法标签
  - `modules/agents/*.ts` 只有 prompt/keywords/tools 声明
  - `chat-service.ts` 只做模型对话，不执行 tool
  - `divination.js` 中另外五种仍是「即将开放」
- 影响：用户会以为对话可以直接塔罗/八字/紫微，实际回复只是模型语言；可能出现“看起来懂、实际没排盘”的信任问题。
- 已有：显示 Agent 名称，有系统提示约束。
- 建议：先统一算法可用性注册表；未实现算法在聊天里明确禁用或标注；再接真实 tools。
- 保护：不要删除现有灵语 UI 和聊天历史。

#### P1-2 每日运势的 AI 结果没有被页面使用

- 证据：
  - `/api/daily-fortune/today` 返回 `source=ai`、`keyword`、`tip`
  - `today.js` 只渲染 `overall` 和 `dimensions`
  - `iching.html`/旧 UI 已去掉 AI 标签
- 影响：每天实际调用 7B，但用户看不到任何变化；模型开销与结果不一致。
- 已有：后端每日缓存、校验、降级。
- 建议：要么在产品中明确展示 AI 主题词/一句提醒并标注来源，要么停止每日 AI 调用，只保留基线。
- 保护：四维基线、日期缓存、免责声明。

#### P1-3 决策/其他 AI 结果没有全站统一的事实边界

- 证据：决策有 `claims.ts`、`basis`；Chat 和 IChing 没有同样的未经核验声明审计。
- 影响：Chat 可能把市场/数字/公司情况直接说出来；IChing 现代解释也可能有未经核验内容。
- 已有：IChing 有经典引用校验；Decision 有 claims。
- 建议：抽出统一 claim/basis 模块，或在各页面明确“未核验”。
- 保护：现有经典原文与引用校验。

### P2

#### P2-1 决策记录、聊天记录、收藏全部只在浏览器

- 影响：换设备、清缓存、换浏览器全部丢失；无法做真实跨设备复盘。
- 已有：localStorage 结构和记录页。
- 建议：先设计服务端决策记录/会话存储，再做账户。

#### P2-2 旧决策收藏/点赞成为孤儿数据

- `yj_decision_favorites_v1`、`yj_decision_likes_v1` 仍存在旧记录，新版决策页没有收藏/点赞入口；收藏页仍显示“决策收藏”。
- 影响：用户会看到旧结果，但无法从新决策页继续收藏。
- 建议：迁移到新 `yj_decision_records_v2` 的收藏字段，或明确移除旧入口。

#### P2-3 模型选择缺失

- `/api/iching/models` 存在，但只有 IChing 页面内部自动选择 7B；Chat 固定 3B；Daily 7B；Decision 7B。
- 设置页没有模型选择。
- 影响：用户无法控制质量/速度。
- 建议：统一模型配置读取/显示，至少显示当前模型，不一定要让用户任意切换。

#### P2-4 Decision 会话只在内存

- 45 分钟 / 200 会话上限，服务重启丢失。
- 影响：长决策、刷新、重启后上下文丢失；虽然有版本冲突处理，但没有服务端历史。
- 建议：服务端持久化会话，或明确“临时会话”。

#### P2-5 公共能力重复

- 每个服务各自 `loadEnv` + `createOpenAICompatibleChatClient`：`iching-service`、`chat-service`、`daily-service`、`decision-service`。
- 算法名称/可用性存在四套：`divination.js`、`chat.html`、`modules/agents`、`modules/decision`。
- 影响：可用性不一致、模型配置不一致、改动容易漏。
- 建议：抽一个公共 `ai-client`/`algorithm-registry`；但不要强行合并业务。

#### P2-6 死代码/重复实现

- `apps/web/src/core/poster.js` 已无入口（旧决策海报）。
- `apps/web/src/core/decision-options.js` 仅测试使用。
- `/api/iching/cast` 无前端入口。
- 旧决策 favorites/likes 无入口。
- 影响：维护者容易误判能力；测试与实际不一致。
- 建议：归档/删除前先确认无外部引用；本阶段不改。

#### P2-7 没有真实 E2E 测试

- 现有 164 个测试偏单元/API；浏览器操作是手工验证。
- 影响：跨页面导航、localStorage、刷新、冲突恢复回归成本高。
- 建议：引入 Playwright 或等价 E2E，覆盖核心路径。

#### P2-8 聊天、决策等高成本接口没有限流

- 本地模型接口可被本地任意脚本调用；无速率/并发限制。
- 影响：误用会打满模型；当前是本地项目，风险中等。
- 建议：服务端简单限流和超时；不改变现有接口契约。

### P3

- 语言地球按钮禁用；设置页「翻译 后续接入」。
- Feedback 只 mailto，无服务端记录。
- History 页使用独立返回样式，与其他子页的 subpage-bar 不一致。
- Chat 算法标签 DOM 有克隆节点（循环滚动），屏幕阅读器会看到重复 text；aria-hidden 已处理克隆，但结构仍重复。
- `daily-fortune` 的 AI `keyword/tip` 类型没有被前端使用。
- 缺少全局错误日志/统一错误 UI。
- 首页没有最近的决策/对话入口（可能是有意保持简洁）。
- “我的”统计不包含决策记录数量。

---

## 8. 重复建设与公共能力建议

### 应共用

1. **OpenAI-compatible client / env**
   - 目前四个 service 各自创建。
   - 建议抽 `createConfiguredChatClient()`，保留各业务自己的 prompt/model 选择。
2. **算法可用性注册表**
   - 统一 `iching / tarot / astrology / bazi / ziwei / qimen` 的 key、名称、状态、来源。
   - 分发给 divination、chat chips、Agent router。
3. **决策记录与收藏**
   - 新 decision record 应能标记 favorite；旧 favorites 迁移前先保留读取。
4. **事实边界/claims**
   - Decision 已有；可复用到 Chat/IChing 的现代解释。
5. **错误与超时**
   - 统一模型超时、JSON 校验失败、API 不可用提示。

### 应保持独立

- IChing 起卦 engine 与 knowledge 数据：不要合并进 Decision。
- Daily 基线内容：独立业务，不需要和 Chat 共享 prompt。
- Decision 方法库：独立业务。
- Chat 的说话风格/自由对话：不要强行做成表单式决策。

---

## 9. 下一阶段建议与依赖

### 阶段 1：产品真实性收口（先做）

**目标：** 不新增能力，先把“看起来能用但其实没有”的地方修正。

- 统一算法可用性注册表
- Chat 未开放算法改为明确“未开放/仅解释概念”，或隐藏标签
- 明确 Daily AI 是否展示；不展示则关闭 AI 调用
- 清理旧决策收藏/点赞入口或迁移
- 加 E2E 冒烟

**验收：**

- 页面显示的能力与真实工具一致
- 无死入口
- 现有 164 测试 + E2E 通过

**依赖：** 无破坏性数据迁移。

### 阶段 2：共享基础设施

- 统一模型客户端与模型可用性
- 统一算法注册表
- 服务端限流/超时/错误日志
- 统一 claims/basis 到 Chat、IChing 现代解释

**验收：**

- 各服务不再重复创建 client
- 可用性从一处读取
- 错误行为一致

### 阶段 3：持久化

- 服务端决策记录 + 决策会话
- 聊天历史（可选账户绑定）
- 跨页面记录索引
- 数据迁移策略（不覆盖现有 localStorage）

**验收：**

- 刷新/重启后记录仍在
- 旧 localStorage 可导入
- 无跨用户泄露

### 阶段 4：真实算法/工具

- 塔罗、星座、八字、紫微、奇门
- 接 Agent tools
- 统一算法输入（出生时间、地点、时区等）
- 独立 adapter + 许可声明

**验收：**

- 每个算法有真实计算/资料来源
- Chat 调用工具而不是编造
- 算法输入缺失时追问

### 阶段 5：体验与增长

- 每日 AI 真正展示或关闭
- 历史和收藏统一
- 模型选择/状态
- 语言翻译
- 反馈服务端化

---

## 10. 必须保护的能力

1. `modules/iching` engine 与正式知识库、数据校验。
2. 现有起卦数据、`data/iching/v1` 12 个文件。
3. `/api/iching/cast/random` 等既有契约。
4. Decision 的版本冲突/恢复、method-specific fields、claims 审计。
5. 现有 localStorage keys 的读取兼容（迁移前不删除）。
6. 今日运势四维基线、日期缓存、免责声明。
7. 164 个测试与 `pnpm verify` 基线。

## 11. 暂时不应该改

- 不要重写起卦引擎。
- 不要删除知识库/重建数据。
- 不要在没有迁移方案前清理旧 localStorage。
- 不要为了统一而把 Chat、Daily、Decision 合并成一个页面。
- 不要在没有真实工具前继续增加“Agent 能做什么”的宣传。
- 不要在没有服务端记录前声称支持跨设备。

---

## 12. 结论

项目当前的真实状态：

- **起卦 + 知识库 + IChing AI** 是相对完整、可验证的主链路。
- **决策**是当前完成度最高的新产品链路，具备多轮、方法、版本、事实边界。
- **今日运势**有真实 API 和缓存，但 AI accent 没有进入 UI。
- **灵语**有真实模型对话，但没有真实算法工具；六种算法标签与测算页状态不一致。
- **我的**全部是本地存储，跨设备不存在。
- **其他五种算法**尚无产品实现。
- **技术债集中在**：算法可用性不一致、模型客户端重复、旧决策收藏死路径、每日 AI 浪费、无 E2E、无服务端持久化。

建议先做 **阶段 1 产品真实性收口**，再统一模型/算法注册表，最后做持久化和真实算法。不要直接从最近的 Decision 模块继续堆功能。

---

**检查结束时：** 未修改业务代码。  
**服务：** 3100 / 3101 / 3110 正常。  
**数据：** 12/12 未变化。  
**测试：** 29 files / 164 tests passed；`pnpm verify` 0。
