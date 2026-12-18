# 阶段 11：MCP 真实用户验收报告

**验收时间：2026-10-27 18:54–19:03（Europe/Berlin）**  
**项目：`E:/yijing-agent`**  
**分支：`main`**  
**验收基线：`5d9f5cf docs: record stage10 reliability report`**  
**结论：核心易经流程真实 MCP 验收通过；存在非阻断未验证项，判定为“有条件通过”。**

---

## 1. 验收基线与工作区

验收开始：

- 分支：`main`
- HEAD：`5d9f5cf docs: record stage10 reliability report`
- 工作区：干净
- 未发现阶段 10 报告与当前运行时不一致的阻断项

验收结束时新增：

- 聊天能力过度声明的修复
- `tests/unit/chat-reply.test.ts`
- 本报告与验收截图

---

## 2. 环境与模型实际状态

### 端口

```text
3100  running
3101  running
3110  running
```

### `/api/health`

```json
{
  "ok": true,
  "datasetVersion": "1.0.0",
  "interpretationAvailable": true,
  "interpretationConfigured": true,
  "models": { "3b": "qwen2.5:3b", "7b": "qwen2.5:7b" },
  "chat": { "available": true, "model": "qwen2.5:3b" },
  "dailyFortune": { "available": true, "model": "qwen2.5:7b" },
  "decision": { "available": true, "model": "qwen2.5:7b" }
}
```

### `/api/iching/models`

```text
interpretationAvailable: true
3b: configured=true, qwen2.5:3b
7b: configured=true, qwen2.5:7b
```

### 本地 Ollama 实际在线

实际查询 `http://192.168.41.119:11434/api/tags`：

- `qwen2.5:7b` 在线
- `qwen2.5:3b` 在线
- `qwen2.5:0.5b` 在线
- `deepseek-v3.1:671b-cloud` 也存在，但本阶段未调用，未产生费用

### 主浏览器数据只读基线

```text
origin: http://127.0.0.1:3101
castHistory: 0
currentCast: null
castFavorites: 1
decisionFavorites: 1
decisionLikes: 2
decisionRecords: 2
chatSessions: 2
profile: 存在
```

未清空、未覆盖。

---

## 3. MCP 浏览器工具与上下文

实际使用 DSH MCP 浏览器：

- `browser_run_code_unsafe`（Playwright 页面操作和隔离 context）
- `browser_take_screenshot`
- `browser_console_messages`
- 页面网络/performance 请求计数
- 主页面只读评估 localStorage

所有核心流程均在 **隔离 browser context** 中执行：

- 主 3101 页面未写入测试记录
- 隔离 context 的 localStorage 独立
- 390px 与 1600px 两种宽度
- 需要降低起卦动画耗时的地方使用 `prefers-reduced-motion`，但仍然调用真实 `/api/iching/cast/random`，不是伪造卦象

---

## 4. A：页面与基础 UI

在 390 / 1600 宽度逐一访问 12 个页面：

| 页面                           | 结果            |
| ------------------------------ | --------------- |
| `/` 今日                       | 200，正常       |
| `/pages/divination.html`       | 200，6 张算法卡 |
| `/pages/iching.html`           | 200             |
| `/pages/chat.html`             | 200             |
| `/pages/decision.html`         | 200             |
| `/pages/decision-history.html` | 200             |
| `/pages/me.html`               | 200             |
| `/pages/history.html`          | 200             |
| `/pages/favorites.html`        | 200             |
| `/pages/chat-history.html`     | 200             |
| `/pages/settings.html`         | 200             |
| `/pages/feedback.html`         | 200             |

检查结果：

- 所有页面 5 栏底栏
- 无横向溢出（`scrollWidth == clientWidth`）
- 无 page errors
- 无空白页
- 测算页只有「易经运势」可用，其余五类明确「即将开放」
- 聊天页未开放算法 chip 禁用并显示能力边界说明
- 主数据没有被测试写入

---

## 5. B：真实起卦

使用真实 API，不是前端伪造：

- 问题：`我最近的工作状态怎么样？`
- 实际结果：
  - 本卦：**水风井 #48**，binary `010110`
  - 六爻值：`8 7 7 6 7 6`
  - 变爻：**4、6**
  - 变卦：**天风姤 #44**，binary `111110`
- 卦辞：`改邑不改井，无丧无得，往来井井。汔至亦未繘井。羸其瓶，凶。`
- 六条爻辞均显示
- 经典原文标签显示数据集 1.0.0、来源 3 项
- 历史记录写入 `yj_cast_history_v1`
- current pointer 写入 `yj_current_cast_v1`
- 无 console/page error

确定性核对：

- 六爻值与 primary/relating 二进制/卦号一致
- 变爻位为 4、6，AI 也被要求只使用这些变化
- 没有把互卦/错卦/综卦当成变卦

截图：

- [起卦结果](stage11/stage11-01-cast.png)

---

## 6. C：真实 AI 解读

页面实际触发 `/api/iching/interpret`：

- 模型：**qwen2.5:7b**
- 实际耗时：**15,383ms**
- tokens：**1,215**
- 引用：**4 条**
- 状态：自动解读已生成
- AI 内容对应本次问题、本卦、变卦、变爻
- AI 明确标注“不是经典原文”
- 页面显示经典原文与 AI 分区

验证：

- 自动摘要完成后点击“生成解读”：
  - 请求数仍为 **1**
  - 状态：`完成 · qwen2.5:7b · 已复用本次自动解读`
  - 没有重复模型调用
- 如果手动失败，旧结果不会被显示成新结果
- 加载、成功、失败状态可见

截图：

- [恢复后的 AI 解读](stage11/stage11-02-ai.png)

---

## 7. D：连续追问

实际发送两条追问：

1. `那我第一步应该做什么？`
2. `如果一周后还是没有反馈呢？`

结果：

- 两条都真实调用 `/api/iching/follow-up`
- 模型：qwen2.5:7b
- 追问回答围绕 **水风井 / 四爻、上爻 / 天风姤**
- 第二次回答仍针对原始卦象和问题，没有变成重复完整解读
- 页面显示 4 条 follow-up 消息（2 问 2 答）
- 历史记录 `followUps` 保存 4 条
- 追问失败提示存在；用户输入不会因失败被删除

截图：

- [两条真实追问](stage11/stage11-03-followup.png)

---

## 8. E：刷新恢复

在真实 7B 解读和两次追问后刷新页面：

请求计数：

```text
/api/iching/cast/random: 0
/api/iching/interpret: 0
/api/iching/follow-up: 0
```

仅请求：

- `/api/health`
- `/api/iching/models`
- `/api/iching/hexagrams/48`
- `/api/iching/hexagrams/44`

恢复结果：

- 标题：已恢复上次起卦
- 问题：我最近的工作状态怎么样？
- 本卦：水风井
- AI 状态：已完成 · qwen2.5:7b
- AI 内容：完整恢复
- 追问：4 条恢复
- pointer 保持同一 ID
- 无重新起卦
- 无重新调用 AI
- 无横向溢出

第二起卦：

- 问题：`第二卦：我该不该接受新的工作机会？`
- 本卦：**天水讼 #6**，binary `111010`
- 六爻值：`8 7 8 9 7 9`
- 变爻：4、6
- 变卦：**坎为水 #29**，binary `010010`
- 刷新恢复第二条，而不是第一条

历史详情与 current 指针：

- 打开第一条详情：pointer 仍指向第二条
- 返回起卦页：恢复第二条
- 两条记录 AI/问题/追问没有串数据

截图：

- [刷新恢复](stage11/stage11-04-refresh.png)

---

## 9. F：历史、收藏与旧记录

历史详情实际内容：

- 问题
- 本卦/变卦
- 六爻/变爻
- 保存的 AI 解读
- 本次引用的经典原文
- 连续追问

收藏：

- 当前第二条起卦收藏
- 收藏页卡片链接：
  `/pages/history.html?record=cast-1793123858696`
- 链接指向正确记录

旧记录兼容（隔离 context）：

- 旧记录无 `throws`/`lines`：从 values 重建，恢复成功
- 无 AI：显示“未保存可用的 AI 解读，可手动生成”
- 不自动调用模型
- 记录损坏：清空 pointer，安全回退正常起卦页
- 主浏览器数据未受影响

截图：

- [历史详情](stage11/stage11-07-history.png)

---

## 10. G：普通聊天

真实 3B 连续对话：

- 第一条：真实回复
- 第二条：请求包含第一条 user/assistant 上下文
- 请求消息证据：

```text
第一轮 user/assistant + 第二轮 user
```

重复提交：

- 快速连续提交第三次
- 实际 `/api/chat` 只增加 1 次
- 消息只新增 1 条 user
- 没有重复回复/重复提交

未开放算法：

- 塔罗/八字等 chip 禁用
- capability guard 拦截
- 聊天内没有真实起卦/抽牌/排盘调用

**本次发现的真实缺陷：**

聊天模型曾回复：

> “我帮你做一个基本的六爻预测……”

这句没有真实工具执行，属于能力过度声明。

修复：

- 在 `apps/api/src/chat-service.ts` 增加服务端回复后处理：
  - 检测“我/帮你/给你 + 起卦/六爻预测/抽牌/排盘”等声明
  - 追加能力说明：聊天内不实际执行，真实起卦去测算页
- 新增 `tests/unit/chat-reply.test.ts`
- 修复后实际聊天回复不再声称执行六爻预测

截图：

- [聊天页](stage11/stage11-05-chat.png)

---

## 11. 模型故障与恢复验收

| 场景           | 方式                                          | 结果                                |
| -------------- | --------------------------------------------- | ----------------------------------- |
| 正常 3B/7B     | 真实 Ollama                                   | 成功                                |
| HTTP 500       | 真实浏览器 + 隔离 route 注入                  | 页面错误提示，不展示旧结果          |
| 故障恢复       | 注入 500 后移除，再点 AI                      | 真实 7B 成功，14,330ms              |
| 未配置模型     | 隔离 route 返回 interpretationAvailable=false | AI 禁用，提示后端模型未配置，无卡死 |
| 空内容         | 单元测试                                      | `MODEL_OUTPUT_INVALID`              |
| 非法 JSON/结构 | 单元测试                                      | 拒绝                                |
| 超时           | 单元测试                                      | `MODEL_TIMEOUT`                     |
| 模型 ID 不一致 | 单元测试                                      | `MODEL_ID_MISMATCH`                 |
| 快速重复提交   | 真实聊天                                      | 1 次请求                            |
| 刷新重复请求   | 真实刷新                                      | cast/interpret/followup 均为 0 次   |

故障注入失败时：

- 用户问题保留
- 旧结果不会被冒充为新结果
- 没有无限重试
- 恢复后可继续使用
- 失败后生成的新 AI 结果保存到当前记录

截图：

- [HTTP 500 后恢复真实 AI](stage11/stage11-06-recovery.png)

分类说明：

- “正常 3B/7B”“恢复真实 AI”= 真实本地模型
- HTTP 500 / 未配置模型 = 真实浏览器 + 隔离故障注入
- 空内容/非法/超时 = 单元测试补充
- **未实际停止 Ollama 进程测试**

### 单模型实际验证

使用真实 Ollama、独立服务对象，不影响 3100：

- 仅 3B：成功，5.30s，`qwen2.5:3b`
- 仅 7B：成功，12.28s，`qwen2.5:7b`
- 单模型请求另一模型：`MODEL_NOT_CONFIGURED`

未将 3100 进程重启为单模型；该部分为服务层真实验证，不是进程级验证。

---

## 12. 3110 隔离演示环境

实际状态：

- 3110 200
- 进程：`node apps/web/server.mjs`
- 页面：今日、测算、易经、聊天、我的均 200
- 5 栏底栏、390 宽度无溢出、0 errors
- 3110 origin localStorage：
  - castHistory 0
  - favorites 0
  - chat 0
- API 请求经 3110 `/api` 代理到后端

数据边界：

- 浏览器 localStorage 按 origin 隔离，3110 测试不会写入 3101 主数据
- 3110 与 3101 共享同一个 3100 后端和知识库；没有独立服务端用户数据
- 未在 3110 执行会写测试记录的完整起卦；只验证页面和 API 边界

---

## 13. 数据完整性

- `data/iching/v1`：**12/12 文件未变**
- 外部数据集目录未访问/修改
- 主 3101 localStorage 仍为：
  - castHistory 0
  - currentCast null
  - castFavorites 1
  - decisionFavorites 1
  - decisionLikes 2
  - decisionRecords 2
  - chatSessions 2
- 隔离测试记录没有混入主数据
- 未清空或迁移旧数据

---

## 14. 自动化测试

```text
Test Files  34 passed (34)
Tests       188 passed (188)

pnpm verify        0
pnpm data:validate 0
```

新增：

- `tests/unit/chat-reply.test.ts`（聊天能力过度声明后处理）

无失败项，无跳过项。

---

## 15. 缺陷清单

### 已修复

| 缺陷                           | 根因                                      | 修复                                       | 复验                               |
| ------------------------------ | ----------------------------------------- | ------------------------------------------ | ---------------------------------- |
| 聊天模型声称“我帮你做六爻预测” | 3B 模型未遵守“聊天内不起卦”的 prompt 约束 | 服务端检测能力声明并追加边界说明；新增测试 | 单元测试通过；实际聊天不再声称执行 |
| 阶段性恢复/历史问题            | 阶段 9/10 已有；本阶段未复现新阻断        | 保持现有修复                               | 刷新/历史/收藏均通过               |

### 非阻断未验证

1. 真正停止 Ollama 进程后的浏览器 UI（仅 HTTP 500 注入）。
2. 将 3100 实际重启为单模型环境（仅真实服务对象验证）。
3. 3110 完整起卦/AI 写入（只验证页面和 origin 边界）。
4. Settings 清空、Feedback 邮件客户端。
5. 完整 7B 决策报告本轮未重跑（决策代码未改）。
6. 模型空内容/非法/超时在浏览器 UI 中未逐项注入（单元测试覆盖）。

---

## 16. 最终判定

**有条件通过。**

通过的核心条件：

- 真实起卦、卦象/六爻/原文显示通过。
- 真实 7B AI 解读通过。
- 真实 7B 连续两次追问通过。
- 刷新恢复问题、卦象、原文、AI、追问，且未重新起卦、未重复调用模型。
- 第二起卦与第一条历史不串数据。
- 历史详情、收藏链接、旧记录兼容、损坏数据回退通过。
- 普通聊天真实 3B、连续上下文、重复提交保护通过。
- 聊天未开放算法边界通过；发现并修复了能力过度声明。
- 模型故障注入和恢复通过；未配置模型提示清晰。
- 12 页面 390/1600 无阻断 UI、无横向溢出、无 console/page errors。
- 数据、知识库、主 localStorage 保护通过。
- 自动化、`pnpm verify`、`pnpm data:validate` 通过。

未达到“完全无条件通过”的原因：

- 未实际停止 Ollama 进程做真实停服测试。
- 未以 3100 进程级方式验证单模型配置。
- 3110 未执行完整起卦/AI。
- 空内容/非法/超时未逐项在浏览器中注入。

这些均为非阻断验收缺口，不能写成“已完全验证”。

---

## 17. 服务、数据与 Git

- 3100 / 3101 / 3110 均在运行
- 数据 12/12 未变
- 主用户数据未清空
- 本阶段 Git 提交在报告提交后补充

## 18. Git 提交

- `9ad2fd5 fix(chat): prevent capability overclaim and record MCP acceptance`
