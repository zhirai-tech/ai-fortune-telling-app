# 阶段 34：全产品功能串联与真实调用验收报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`15a24ae docs: record stage33 cross-era regression report`**  
**结论：易经、八字、塔罗三个测算入口和主 Agent 主要路径均完成真实本地调用。验收发现并修复两个阻断性问题：八字 AI 提示词过大导致 JSON 解读持续失败；八字聊天/大运文案错误声称未提供已实现的大运/流年。修复后结构化排盘、AI 解读和聊天可正常返回。真实用户历史仍为 0 条。**

---

## 1. 实际检查的入口

### 页面

```text
pages/iching.html
pages/bazi.html
pages/tarot.html
pages/chat.html
pages/profile.html
pages/divination.html
pages/me.html
```

### API

```text
POST /api/iching/cast/random
POST /api/iching/interpret
POST /api/bazi/chart
POST /api/bazi/interpret
POST /api/chat
POST /api/tarot/draw
POST /api/tarot/interpret
GET  /api/algorithms
GET  /api/health
```

### Agent / 模块

```text
modules/agents/router.ts
modules/agents/intent.ts
modules/agents/registry.ts
modules/bazi/intent.ts
modules/bazi/service.ts
apps/api/src/chat-service.ts
modules/algorithms/registry.ts
```

### 模型环境

本机 Ollama：

```text
qwen2.5:7b
```

本机**没有** `qwen2.5:3b`。为验收将 `AI_MODEL_3B` 与 `AI_MODEL_7B` 都指向已安装的 `qwen2.5:7b`：

```text
AI_BASE_URL=http://127.0.0.1:11434/v1
AI_MODEL_3B=qwen2.5:7b
AI_MODEL_7B=qwen2.5:7b
```

仅运行配置调整，未修改代码中的模型选择逻辑。

---

## 2. 功能状态表

| 功能 | 状态 | 判定依据 |
|---|---|---|
| 易经起卦与展示 | 已通过 | 浏览器真实起卦得到坎为水，显示六爻、变卦、原文 |
| 易经 AI 解读 | 已通过 | 本地 qwen2.5:7b 实际返回；历史记录中 elapsedMs 13060 |
| 易经历史刷新/复开 | 有限通过 | 起卦已写入 localStorage；未单独完成刷新复开验证 |
| 八字排盘 | 已通过 | 浏览器真实排盘：庚午/庚辰/丙寅/壬辰 |
| 八字结构化分析 | 已通过 | 藏干、五行、强弱、扶抑、格局、综合解读均展示 |
| 八字 AI 解读 | 已通过（修复后） | 修复提示词后实际 200；页面实际 elapsedMs 22729，API 重测 21750 |
| 八字历史保存/刷新/复开 | 已通过 | 记录 JSON 前后完全一致；刷新未请求 `/api/bazi/chart` |
| 八字一致性诊断 | 已通过 | 历史记录显示“检查通过” |
| 塔罗抽牌 | 已通过 | 浏览器真实抽三张：星星/圣杯侍从/星币国王 |
| 塔罗 AI 解读 | 已通过 | 本地 7b 实际返回；elapsedMs 15365 |
| 塔罗历史复开 | 有限通过 | draw 记录已写入；未单独完成刷新复开验证 |
| 主 Agent 普通聊天 | 已通过 | qwen2.5:7b 实际回复 |
| 主 Agent 明确八字路由 | 有限通过 | API 实际返回 bazi Agent + 真实排盘；聊天页面曾出现一次 JSON 解读失败，但排盘与链接保留 |
| 主 Agent 明确塔罗路由 | 已通过 | API 实际返回真实抽牌 + AI 解读 |
| 主 Agent 明确易经路由 | 已通过 | 进入 iching Agent，不自动起卦，提示到测算页 |
| 未指定算法默认行为 | 已通过 | 普通聊天保持文字对话，不自动伪造测算 |
| 未实现术数 | 已通过 | 紫微/奇门返回明确 capability guard；显式 method 返回 409 |
| 普通聊天与术数隔离 | 已通过 | 普通聊天无 tarot/bazi 结构化字段；guard 不伪造结果 |
| 个人资料保存 | 已通过 | profile.html 保存成功 |
| 改资料不改历史 | 已通过 | 修改资料后 Bazi 历史 JSON 完全不变 |
| API/模型失败提示 | 已通过 | 聊天、八字、易经失败均显示明确错误 |
| 移动端/桌面布局 | 已通过 | 7 个主要入口 × 4 个宽度无横向溢出 |

---

## 3. 主 Agent 路由结果

### 普通聊天

输入：

```text
你好，我最近有点焦虑
```

结果：

```text
agent = iching
model = qwen2.5:7b
tarot = false
bazi = false
```

没有伪造结构化命盘。

### 明确八字

输入：

```text
帮我用八字看看 1990年5月1日早上8点
```

API 结果：

```text
agent = bazi
真实四柱 = 庚午 / 庚辰 / 丙寅 / 壬辰
bazi.chart 存在
```

页面结果：

- 生成真实排盘
- 保存到 Bazi 历史
- 显示“查看本次八字排盘 →”
- 一次模型 JSON 失败时显示：

```text
AI 解读暂不可用：Model output is not valid JSON。
排盘已保留，可到八字页重试解读。
```

这是明确失败处理，不是伪造成功。

### 明确塔罗

输入：

```text
帮我用塔罗抽三张牌看看最近的变化
```

结果：

```text
agent = tarot
真实抽牌 = 星星 / 权杖五 / 权杖十
bazi = false
```

### 明确易经

输入：

```text
请用易经帮我分析这段关系
method=iching
```

结果：

```text
agent = iching
不自动起卦
提示用户到测算页真实起卦
```

### 未实现术数

默认：

```text
紫微斗数能看我的事业吗
→ capability-guard
```

显式：

```text
method=ziwei
→ HTTP 409 AGENT_UNAVAILABLE
```

没有假装完成排盘。

---

## 4. 真实模型调用证据

| 路径 | 模型 | 结果 | 耗时 |
|---|---|---|---|
| 易经 AI 解读 | qwen2.5:7b | 成功 | 13060ms |
| 塔罗 AI 解读 | qwen2.5:7b | 成功 | 15365ms |
| 八字页面 AI | qwen2.5:7b | 成功 | 22729ms |
| 八字 API 修复后 | qwen2.5:7b | 成功 | 21750ms |
| 普通聊天 | qwen2.5:7b | 成功 | 实测返回 |
| 聊天八字 | qwen2.5:7b | API 成功；页面一次失败 | 实测 |

未调用任何付费远程模型。

---

## 5. 发现并修复的问题

### 问题 1：八字 AI 解读持续 502

**现象**

```text
POST /api/bazi/interpret → 502
BAZI_MODEL_OUTPUT_INVALID
Model output is not valid JSON
```

两次连续重试均失败。

**根因**

- 提示词包含完整 `daYun/liuNian/liuYue/rules` 等大对象。
- 提示词长度约 25,285 字符。
- 本地 7b 模型回显输入数据，输出被截断，`parseOutput` 无法得到 JSON。
- 重试仍是同一大提示词，继续失败。

**修复**

`modules/bazi/service.ts`：

- 删除提示中的大型 `daYun/liuNian/liuYue/rules` JSON。
- 改为约 1,240 字符的事实摘要文本。
- 明确“不要回显输入数据”。
- 说明大运/流年/流月已由程序计算，不重算、不展开，也不得声称未提供。
- maxTokens 从 1000 提升到 1600。

**回归**

```text
tests/unit/bazi-service.test.ts
新增：prompt < 5000 字符、不含 liuYue/daYun 键、包含“不要回显”
```

修复后实际 API：

```text
200
summary = 日主为丙火...
dimensions = 5
```

### 问题 2：八字聊天文案错误

原聊天输出：

```text
本版本不做大运/起运
不提供大运/起运
```

页面实际已展示大运、起运、流年、流月。

**修复**

`apps/api/src/chat-service.ts`：

- 改为“大运/流年/流月已由程序计算，聊天内 AI 不重算”。

### 问题 3：大运说明仍称流年/流月未实现

`modules/bazi/dayun.ts` 的 note 仍写：

```text
流年、流月、旺衰、喜用和真太阳时仍未实现
```

与页面实际展示的流年/流月矛盾。

**修复**

- 改为“流年/流月由独立模块计算”。
- 新增 bazi-dayun 回归断言。

### 问题 4：本机模型环境不可用（已通过运行配置解决）

初始 API 配置指向不可达地址，且本机没有 `qwen2.5:3b`；健康检查仍显示聊天可用。

处理：

- 启动本机 `ollama serve`。
- 使用本机已安装的 `qwen2.5:7b`。
- 将 3B/7B 两个槽位都指向 7B。

**未修改健康检查逻辑。** 这是当前部署环境限制，不是本轮代码修复。

---

## 6. 尚未解决的问题

1. **八字聊天页曾出现一次 JSON 失败**  
   修复后 API 与调试调用成功，但聊天页面实测出现过一次 `BAZI_MODEL_OUTPUT_INVALID`。  
   页面保留了排盘和链接，未伪造结果。  
   本地 7b 的 JSON 稳定性仍不是 100%。

2. **真实用户历史为 0**  
   真实 profile 的 Bazi 历史键为 null；未声称真实用户历史通过。

3. **IChing/Tarot 历史复开未单独验证**  
   记录已实际写入 localStorage，但未完成刷新后重新打开逐项核对。

4. **没有自动化浏览器 E2E 套件**  
   本轮为真实浏览器手工/脚本验收，不是 CI 自动回归。

5. **模型只有 7B**  
   本机没有 3B；所有模型调用实际使用 7B。

6. **未做登录/限流/生产部署验收**  
   当前为本地单用户环境。

---

## 7. 实际浏览器验证

### 易经

- 真实起卦：坎为水
- 变卦：泽地萃
- 六爻记录、原文、AI 解释全部展示
- 无错误

### 八字

- 真实四柱：庚午 / 庚辰 / 丙寅 / 壬辰
- 藏干、五行、强弱、扶抑、格局、综合解读展示
- AI 解读生成成功（修复后）
- 历史保存 1 条
- 刷新后四柱一致
- 刷新未请求 `/api/bazi/chart`
- 一致性检查显示“检查通过”

### 塔罗

- 真实抽牌：星星 / 圣杯侍从 / 星币国王
- AI 解读成功
- 牌面与 AI 解释均展示

### 主 Agent

- 普通聊天成功
- 八字真实排盘 + 链接
- 塔罗真实抽牌 + 解读
- 未实现术数明确拦截

### 错误处理

模拟：

- `/api/chat` 503 → “这次没接上，稍后再试一次。”
- `/api/bazi/chart` 500 → 页面显示明确错误
- `/api/iching/cast/random` 500 → 页面显示明确错误

### 响应式

以下页面在 360×800、390×844、430×932、1366×768：

```text
/、/pages/divination.html、/pages/iching.html
/pages/bazi.html、/pages/tarot.html、/pages/chat.html、/pages/me.html
```

全部：

```text
scrollWidth == clientWidth
```

无横向溢出。

---

## 8. 数据保存与只读保护

### 历史

Bazi 历史：

- 保存 1 条
- 刷新前后完整 JSON 相同
- 当前记录 ID 不变
- 未触发 `POST /api/bazi/chart`
- 未触发 `POST /api/bazi/interpret`

### 个人资料

- profile.html 保存成功
- 修改资料后 Bazi 历史 JSON 完全不变
- 重新打开历史四柱不变

### 测试数据清理

隔离 context 关闭；默认浏览器 profile 中本轮测试产生的：

- Bazi 历史/当前记录
- Tarot 测试记录
- IChing 测试起卦记录
- 测试聊天 session

已按 id/时间定向清理。

清理后：

```text
yj_bazi_history_v1 = null
yj_bazi_current_v1 = null
```

未清空/重建真实 localStorage，未迁移历史，未修改数据库。

---

## 9. 测试结果

```text
Test Files  57 passed (57)
Tests       351 passed (351)

pnpm verify        0
pnpm data:validate 0
```

新增/修改回归：

- `bazi-service.test.ts`：紧凑提示词、禁止回显、字数上限
- `bazi-dayun.test.ts`：大运 note 与实际流年/流月能力一致

未发现自动化测试失败。

---

## 10. 修改文件

修改：

```text
modules/bazi/service.ts        八字 AI 提示词/解析可靠性
modules/bazi/dayun.ts          大运说明文案
apps/api/src/chat-service.ts   聊天八字文案
tests/unit/bazi-service.test.ts
tests/unit/bazi-dayun.test.ts
```

未修改：

- 八字历法/排盘算法
- 强弱/喜用/格局规则
- Schema/一致性检查
- 页面布局
- 数据文件
- 数据库
- 付费模型

---

## 11. 数据与端口

```text
data/iching/v1 = 12/12 未变
```

```text
3100 running
3101 running
3110 running
11434 local Ollama running
```

真实 Bazi 历史：0 条。

---

## 12. 距离正式验收还缺什么

1. 真实用户历史样本（当前为 0）。
2. 稳定的结构化 JSON 输出策略或更强的本地模型（聊天八字仍有一次失败）。
3. IChing/Tarot 历史刷新复开的逐项验证。
4. 自动化浏览器 E2E 套件，而不是仅手工/脚本验收。
5. 生产部署中的认证、限流、模型健康探测。
6. 视觉回归截图对比（本轮只验证无横向溢出和实际页面内容）。
7. 3B 模型实际可用性；当前 3B 槽位实际使用 7B。

---

## 13. Git

本阶段提交在报告提交后补充。


- `694eee2 fix: harden bazi interpretation and acceptance copy`
