# 阶段 26：八字命局综合解读（结构化证据整合版）报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`6ebf857 docs: record stage25 pattern analysis report`**  
**结论：已实现只读取阶段 20—25 结构化结果的综合解读层，逐条提供证据来源、事实/候选/不确定性分类，并对缺失字段、未知时柱、争议格局做降级处理。未新增命理计算体系，未修改前序算法。**

---

## 1. 修改前检查

实际检查：

```text
modules/bazi/engine.ts
modules/bazi/types.ts
modules/bazi/seasonal-strength.ts
modules/bazi/daymaster-strength.ts
modules/bazi/favorable-elements.ts
modules/bazi/pattern-analysis.ts
modules/bazi/service.ts
apps/web/pages/bazi.html
apps/web/src/pages/bazi.js
docs/reports/STAGE_20—25
tests/unit/*
tests/api/bazi-api.test.ts
```

确认可直接读取的字段：

- `chart.pillars`
- `chart.dayMaster`
- `chart.seasonalStrength`
- `chart.wuXingStats`
- `chart.wuXingWithHiddenStems`
- `chart.dayMasterStrength.scores / factors / rootAnalysis`
- `chart.favorableElements.candidates / final / climateReference`
- `chart.patternAnalysis.candidates / final`
- `chart.input.timeKnown`

先检查后确认：

- 四柱和日主来自现有排盘引擎。
- 强弱、扶抑、格局字段均已存在。
- 旧记录可能没有新字段。
- 综合解读无需重新排盘或重算。

---

## 2. 新增模块

新增：

```text
modules/bazi/overall-interpretation.ts
```

模块只读取 chart 已有字段，不调用：

- 四柱排盘
- 月令/藏干计算
- 日主强弱计算
- 扶抑候选计算
- 格局候选计算

输出：

```text
available
status
generatedFrom
overview
strength
favorable
pattern
conclusion
evidence[]
confidence
confidenceNote
limitations[]
```

---

## 3. 结构化字段与证据

### 概览

读取：

- `chart.dayMaster`
- `chart.pillars.month`
- `chart.seasonalStrength`
- `chart.input.timeKnown`
- `chart.wuXingStats`
- `chart.wuXingWithHiddenStems`

输出：

- 日主天干、五行、阴阳
- 出生月令、季节、日主季节状态
- 原始五行口径与含藏干口径的总数
- 时柱是否参与

明确区分：

```text
原五行统计 ≠ 含藏干五行统计
季节状态 ≠ 整体日主强弱
```

### 日主强弱

读取：

- `dayMasterStrength.scores`
- `dayMasterStrength.supportingFactors`
- `dayMasterStrength.restrainingFactors`
- `dayMasterStrength.rootAnalysis`

输出：

- 原等级和总分
- 支持因素、克泄耗因素
- 根气分布
- 阶段22的确定性
- 未实现因素

没有重新计算总分或等级。

### 扶抑候选

读取：

- `favorableElements.candidates`
- `favorableElements.final`
- `favorableElements.climateReference`
- `favorableElements.conflicts`

输出：

- 扶抑候选、需谨慎方向
- 最终状态
- 冲突
- 调候参考及 `applied=false`
- `useGod=null`、`joyGod=null`

明确：

- 扶抑候选不是最终喜用神
- 调候不覆盖扶抑
- 不补出喜神或用神

### 格局候选

读取：

- `patternAnalysis.candidates`
- `patternAnalysis.final`
- `patternAnalysis.conflicts`
- `patternAnalysis.missingInfo`

输出：

- 候选格局
- 最终状态
- 主候选（仅在 rule-satisfied 时）
- 争议与限制

没有把 `rule-satisfied` 改写为无争议最终定格。

---

## 4. 证据类型

每条主要解释有：

```text
id
kind: fact | rule-candidate | uncertainty
source
statement
limitation
```

示例：

| 来源 | 类型 | 用途 |
|---|---|---|
| `chart.dayMaster` | fact | 日主 |
| `chart.seasonalStrength` | fact | 月令季节状态 |
| `chart.wuXingStats` | fact | 原五行口径 |
| `chart.wuXingWithHiddenStems` | fact | 含藏干口径 |
| `dayMasterStrength.scores` | rule-candidate | 强弱规则结果 |
| `favorableElements.candidates` | rule-candidate | 扶抑候选 |
| `favorableElements.final` | uncertainty | useGod/joyGod 未定 |
| `patternAnalysis.candidates` | rule-candidate | 格局候选 |
| `patternAnalysis.final` | uncertainty | 格局争议 |
| `overall.missing` | uncertainty | 缺字段降级 |

页面证据区可以展开查看来源。

---

## 5. 降级与冲突处理

实际覆盖：

### 所有来源正常

`status=complete`，输出完整概览、强弱、扶抑、格局、总结和证据。

### 缺少扶抑/格局字段

删除两类字段后：

```text
status=insufficient
generatedFrom.favorableElements=false
generatedFrom.patternAnalysis=false
favorable=null
pattern=null
overall.missing evidence
```

不补算喜用神，也不补造格局。

### 日主中和

- 不套用偏强/偏弱模板
- 扶抑候选为空
- `useGod/joyGod` 仍为 null
- 摘要明确“最终喜用神/用神未确定”

### 格局争议

- `pattern.finalStatus=disputed`
- `primary=null`
- 摘要不输出唯一格局

### 格局未识别

- `pattern.finalStatus=not-identified`
- `primary=null`
- 摘要明确“未识别到受支持的格局”

### 未知出生时间

- `status=partial`
- `confidence=low`
- 概览只列三柱
- 明确时柱未生成/未纳入
- 不补时柱

### 缺失字段

- `overall.missing` 证据
- `status=insufficient`
- 不做任何反向计算

---

## 6. 实际样例

### 2024-11-07 12:00 男

```text
甲辰 / 乙亥 / 乙亥 / 壬午
```

综合解读：

- 日主乙木（阴）
- 亥月、冬
- 阶段22：偏强，总分5.8
- 扶抑候选：火、土、金
- 最终喜用神/用神未确定
- 格局：正印格（rule-satisfied，仍非最终定论）
- `status=complete`
- 证据条数 > 10
- `useGod=null`、`joyGod=null`

页面：

- 概览、事实、规则候选、不确定项分开
- 原五行口径 8；含藏干口径 13
- 无吉凶、财富、婚姻或寿命结论

### 1986-05-29 00:00 男

```text
丙寅 / 癸巳 / 癸酉 / 壬子
```

- 日主癸水
- 阶段22：中和，总分-1.6，确定性low
- 扶抑候选：无
- `useGod/joyGod=null`
- 格局：正财格 rule-satisfied，但非最终定格
- 摘要保留低确定性和“不能当作最终喜用神”

### 2024-02-04 17:00 男

- 格局 disputed
- 主候选 null
- 综合解读不输出唯一格局

### 2023-01-04 12:00 男

- 格局 not-identified
- 主候选 null
- 综合解读不伪造格局

### 1990-05-01 未知时间

- `status=partial`
- confidence low
- 概览三柱
- 明确时柱未纳入

---

## 7. 页面

新增独立“命局综合解读”区域，位于四柱/元信息之后：

- 状态徽标
- 简洁综合摘要
- 命局概览
- 结构化事实
- 规则候选
- 不确定与争议
- 本模块不能判断
- 可展开证据、来源和限制

不重复堆叠所有前序卡片。

明确显示：

- 事实/规则候选/不确定性
- 扶抑候选不是最终喜用神
- 格局 rule-satisfied 仍不是最终定论
- 不做吉凶、财富、婚姻、寿命判断

旧记录：

- 显示“旧记录无综合解读”
- 不报错、不自动重算

### 实际浏览

- 390×844：完整；`scrollWidth=375`、`clientWidth=375`
- 360×800：345 / 345
- 430×932：415 / 415
- 1366×768：1351 / 1351
- 无整体横向溢出
- AI 500：综合解读和结构化结果保留
- 刷新：从已保存记录恢复，不重新请求 chart/interpret
- 修改个人资料：旧记录四柱、综合解读不变

截图：

- [命局综合解读](stage26/overall-interpretation.png)

---

## 8. 修改文件

新增：

```text
modules/bazi/overall-interpretation.ts
tests/unit/bazi-overall-interpretation.test.ts
```

修改：

```text
modules/bazi/types.ts
modules/bazi/engine.ts
apps/web/pages/bazi.html
apps/web/src/pages/bazi.js
apps/web/styles/bazi.css
tests/api/bazi-api.test.ts
```

未修改：

- 四柱、大运、流年、流月算法
- 藏干、五行统计、季节旺衰
- 日主强弱权重/阈值
- 扶抑候选、调候参考、useGod/joyGod
- 格局候选规则
- 易经、塔罗
- 个人资料存储键
- 模型网关
- 数据库

---

## 9. 测试

```text
Test Files  53 passed (53)
Tests       313 passed (313)

pnpm verify        0
pnpm data:validate 0
```

新增覆盖：

- 所有来源完整
- 缺少扶抑/格局字段
- 中和不强行套模板
- useGod/joyGod null
- 格局 disputed 不输出唯一格局
- 格局 not-identified 不伪造
- 未知出生时间
- 证据来源一致且唯一
- 稳定性
- 不修改前序分析
- API 输出
- 旧记录兼容
- 易经/塔罗/其他八字回归

---

## 10. 数据与端口

- `data/iching/v1`：12/12 未变
- 未访问外部数据集
- 未清空 localStorage、历史、收藏、个人资料
- 未调用付费远程模型
- 未新增数据库表或个人资料上传接口
- 未新增 AI 调用

```text
3100 running
3101 running
3110 running
```

---

## 11. 已知限制

1. 综合解读只整合现有结果，不新增命理判断。
2. 不把扶抑候选、格局候选或强弱等级转为吉凶。
3. `useGod`、`joyGod` 保持 null，不补出最终喜用神。
4. 格局 rule-satisfied 仍非无争议最终定格。
5. 缺少字段时只降级，不补算。
6. 未执行统计校准。
7. 未执行并发压力测试。
8. 页面已有多个分析区域，综合解读位于前部，详细证据需展开。

---

## 12. Git

本阶段提交在报告提交后补充。


- `cb4c3cc feat(bazi): add structured overall interpretation`
