# 阶段 14：八字基础测算模块实施报告

**日期：2026-10-27**  
**项目：`E:/yijing-agent`**  
**分支：`main`**  
**基线：`4dfef3c docs: record stage13C intent boundary report`**  
**结论：八字基础排盘、独立页面、对话接入和 AI 解读通过；存在明确的第一版规则限制。**

---

## 1. 实施前检查

- Git 工作区干净，阶段 13C 提交已包含。
- 算法注册表中 `bazi` 此前为 unavailable，无页面、服务或数据。
- 主聊天目前只有 iching 文本 Agent，tarot 走专属流程。
- 没有现成八字代码或数据可复用。
- 选型调查后采用：

```text
lunar-typescript@1.8.6
License: MIT
Copyright: 2020 6tail
no runtime dependencies
```

仓库：<https://github.com/6tail/lunar-typescript>

选择原因：

- TypeScript 原生 API
- 无运行时第三方依赖
- 提供公历/农历、节气表、八字四柱与 EightChar
- MIT 许可证明确
- 只作为历法/干支计算器使用；业务规则、错误处理和解读边界由本项目控制

---

## 2. 已确认排盘规则

完整规则见：

[STAGE_14_BAZI_RULES.md](STAGE_14_BAZI_RULES.md)

采用单一规则集：

| 项目           | 规则                                 |
| -------------- | ------------------------------------ |
| 输入历法       | 仅公历；不支持农历                   |
| 时区           | 固定 `Asia/Shanghai`（UTC+8 标准时） |
| 夏令时         | 不自动换算；1986–1991 提示           |
| 年柱           | 立春精确时刻                         |
| 月柱           | 十二节精确时刻                       |
| 日柱           | 子初 23:00 换日，`sect=1`            |
| 时柱           | 十二时辰，23:00–00:59 子时           |
| 缺失时间       | 不生成时柱；年月日按当日 12:00 计算  |
| 真太阳时       | 第一版不支持，出生地不参与           |
| 大运/起运/流年 | 不计算、不输出                       |

### 可信样例

- `lunar-typescript` README 1986-05-29 00:00 → 丙寅 / 癸巳 / 癸酉 / 壬子
- 2024 立春公开资料（2 月 4 日 16:27 北京时间）：
  - 16:00 → 癸卯 / 乙丑
  - 17:00 → 甲辰 / 丙寅
- 2024 惊蛰公开资料（3 月 5 日 10:22 北京时间）：
  - 10:00 → 丙寅月
  - 11:00 → 丁卯月
- 子初边界：
  - 2024-01-01 22:59 → 甲子日 / 乙亥时
  - 2024-01-01 23:00 → 乙丑日 / 丙子时

来源说明已写入规则文档，包括：

- <https://github.com/6tail/lunar-typescript>
- 2024 立春报道：<https://zijing.com.cn/h5/article/2024-02/04/content_1192159003156725760.html>
- 2024 惊蛰报道：<https://www.163.com/dy/article/ISFGII2G0514B06N.html>

---

## 3. 新增计算模块

```text
modules/bazi/types.ts
modules/bazi/errors.ts
modules/bazi/engine.ts      四柱计算、校验、边界、warnings
modules/bazi/service.ts     排盘会话 + AI 解读
modules/bazi/intent.ts      八字意图与出生信息解析
```

### 输入

```text
date: YYYY-MM-DD
time: HH:mm | null
timeKnown: boolean
timezone: Asia/Shanghai
```

### 输出

- 农历日期
- 年/月/日/时柱
- 干支、五行、纳音、十神、藏干
- 日主
- 五行计数
- 前后节气边界
- 规则说明
- warnings
- 唯一 chart id

### 错误

- 无效日期
- 无效时间
- 不支持时区
- 农历输入
- 未知/过期 chart
- 模型未配置/超时/不可用/输出无效
- 输出与真实时柱或日主矛盾

### 不允许模型修改四柱

模型只接收 `chartFacts`：

- 已计算四柱
- 日主
- 五行
- 边界
- rules/warnings

提示词明确禁止重算、改柱、生成大运。

---

## 4. API

```text
POST /api/bazi/chart
  { date, time?, timeKnown, timezone, calendar? }
  → 结构化四柱

POST /api/bazi/interpret
  { chartId, question? }
  → summary / dimensions / advice / limitations / model
```

- 独立 `/api/bazi`
- 不写易经/塔罗记录
- 模型失败保留 chart
- 页面和对话复用同一个 BaziService

---

## 5. 独立页面

`/pages/bazi.html`

入口：

- 测算页八字卡显示「可用」
- 点击进入独立八字页面

页面包含：

- 公历出生日期
- 出生时间
- 不清楚时间
- 固定 UTC+8 时区
- 可选问题
- 四柱卡片
- 农历、日主、五行、前后节
- 限制说明（问号帮助）
- AI 解读
- 最近排盘

刷新：

- 读取当前 chart，不重新排盘
- 不自动 AI

AI 失败：

- 保留四柱
- 错误单独提示
- 可重试

---

## 6. 主 Agent 接入

- 算法注册表 `bazi` = real_engine / available
- 聊天 chip 八字启用
- 明确八字请求 + 公历日期 → 调用 BaziService
- 支持从自然语言解析：
  - `1990年5月1日 早上8点`
  - `1986-05-29 00:30`
  - `1990/5/1 下午3点`
- 只有日期时按未知时间处理，不伪造时柱
- 八字概念问题不排盘
- 未实现算法（紫微等）不错误调用八字
- 默认聊天仍不随机切换算法
- 对话与页面使用同一 chart 记录

---

## 7. 真实浏览器验收

### 页面

- 入口：八字卡「可用」→ `/pages/bazi.html`
- 1986-05-29 00:00：
  - 年柱 丙寅
  - 月柱 癸巳
  - 日柱 癸酉
  - 时柱 壬子
- 与服务端/READM 样例一致
- AI 成功：`qwen2.5:7b`，约 **26.5s**
- AI 内容使用真实四柱，包含时柱，不声称缺时柱

截图：

- [八字页面与 AI 结果](stage14/bazi-page.png)

### 缺失时间

1990-05-01 未知时间：

- 年柱 庚午
- 月柱 庚辰
- 日柱 丙寅
- 时柱：未生成
- 页面明确「无时柱」

### 刷新

- 刷新后四柱保持
- `/api/bazi/chart` 请求：0
- `/api/bazi/interpret` 请求：0
- 没有重新排盘或自动解读

### AI 失败保留

隔离 500：

- 四柱仍为 丙寅/癸巳/癸酉/壬子
- chart 指针不变
- 显示失败
- 重试真实 7B 成功：**19.3s**

### 对话

实际：

> 帮我用八字看看 1990年5月1日 早上8点的工作结构

结果：

- 先真实排盘：庚午/庚辰/丙寅/壬辰
- 日主丙火
- AI 成功 17.2s
- 返回“查看本次八字排盘”链接
- 打开链接后页面四柱完全一致
- 没有写入易经历史或塔罗记录

### 概念与未实现算法

- “八字是什么？”：普通回答，无排盘、无记录
- “用紫微斗数帮我看看工作”：明确未开放，无八字/塔罗调用

---

## 8. 自动化测试

```text
Test Files  43 passed (43)
Tests       232 passed (232)

pnpm verify        0
pnpm data:validate 0
```

覆盖：

- README 四柱样例
- 立春年/月边界
- 惊蛰月边界
- 子初 23:00 换日
- 缺失时间不生成时柱
- 无效日期/时间
- 不支持时区
- 农历拒绝
- 历史夏令时 warning
- Bazi service prompt 使用真实柱
- 模型失败保留 chart
- 模型矛盾时柱/日主拒绝
- 模型对象式 summary/advice 兼容
- API chart/interpret/错误/405/health
- 八字意图/出生信息解析
- 易经、塔罗、聊天、今日、决策全量回归

---

## 9. 数据保护

- `data/iching/v1` 12/12 未变
- 外部数据集未访问
- 未写入易经历史或塔罗记录
- 八字独立 keys：
  - `yj_bazi_history_v1`
  - `yj_bazi_current_v1`
- `clearAllLocalData` 会同时清理八字记录
- 浏览器验收使用隔离 context；测试产生的八字 context 数据已清理
- 未清空用户已有收藏/决策/聊天记录
- 未调用付费远程模型

---

## 10. 已知限制

1. 只支持公历和 UTC+8 标准时，不支持农历输入。
2. 不支持出生地、真太阳时、经度修正。
3. 不支持历史夏令时自动换算，只提示；1986–1991 需用户先换算。
4. 日柱固定子初 23:00 换日（sect=1），不提供子正换日切换。
5. 无出生时间时只输出年/月/日柱，日柱按当日 12:00 日期；无法判断 23:00 换日。
6. 不输出大运、起运年龄、流年、小运、神煞扩展。
7. 排盘会话存在内存，TTL 60 分钟；服务重启后旧 chart 可查看已保存 AI，但不能重试解读。
8. 7B 模型偶尔返回对象式 summary/advice 或矛盾表述；已做格式兼容、一次重试和矛盾拒绝，仍可能失败；失败不会破坏 chart。
9. 仅使用本地 Ollama 7B，未验证远程模型。

---

## 11. Git

本阶段提交在报告提交后补充。

## 12. Git 提交

- `49623d9 feat(bazi): add four-pillar calculation and interpretation module`
