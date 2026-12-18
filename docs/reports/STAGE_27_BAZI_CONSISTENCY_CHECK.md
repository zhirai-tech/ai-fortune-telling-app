# 阶段 27：八字分析结果一致性检查与证据校验报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`e051e0f docs: record stage26 overall interpretation report`**  
**结论：新增独立、只读的一致性诊断模块，覆盖四柱、日主、五行统计、季节旺衰、强弱、扶抑、格局、综合解读和证据来源。正常数据通过，旧字段缺失按兼容性降级，故意构造的冲突可被发现；未修改任何前序算法、页面或历史数据。**

---

## 1. 修改前检查

实际检查：

```text
modules/bazi/engine.ts
modules/bazi/types.ts
modules/bazi/hidden-stems.ts
modules/bazi/seasonal-strength.ts
modules/bazi/daymaster-strength.ts
modules/bazi/favorable-elements.ts
modules/bazi/pattern-analysis.ts
modules/bazi/overall-interpretation.ts
apps/web/pages/bazi.html
apps/web/src/pages/bazi.js
docs/reports/STAGE_20—26
tests/unit/*
tests/api/bazi-api.test.ts
```

确认：

- 四柱与日主字段存在。
- 原五行统计与含藏干统计口径不同。
- 强弱分项、扶抑候选、格局候选、综合解读都已在 chart 中。
- 旧记录可能缺少新字段。
- 本阶段不需要重新排盘或重新计算任何命理字段。

---

## 2. 新增模块

新增：

```text
modules/bazi/consistency-check.ts
```

接口：

```text
checkBaziConsistency(chart)
```

输出：

```text
status: ok | warnings | inconsistent | insufficient
issues[]
warnings[]
checkedSources[]
summary
```

每条问题：

```text
id
severity: error | warning | info
source
message
actual
expected
affectsOverall
```

模块只读取 chart，不写回、不修改、不模型调用。

---

## 3. 检查覆盖

### 3.1 四柱与日主

- 日柱存在
- 日主天干 = 日柱天干
- 日主五行 = 天干五行映射
- `timeKnown` 与时柱存在性一致
- 未知时柱明确记录为输入限制

### 3.2 原五行统计

独立重算验证：

- 四柱天干
- 各支主气
- 总数 = 已知柱数 × 2
- `strength = not_judged`
- 比例和约 100%

### 3.3 含藏干统计

独立重算验证：

- 已知天干
- 全部藏干
- 不重复计入地支主气
- 总数等于天干+藏干数量
- 比例和约 100%
- 与原统计总数相同或混用口径时报警

### 3.4 季节旺衰

固定表校验：

- 月支 → 季节分组
- 季节 → 五行旺相休囚死
- 日主季节状态一致
- 状态集合不重复/不遗漏

### 3.5 日主强弱

检查：

- 总分 = 季节分 + 天干分 + 藏干分
- 支持合计 = factors 正贡献
- 克泄耗合计 = factors 负贡献
- 总分 = 支持 - 克泄耗
- 等级符合阈值
- 确定性符合当前规则
- 未知时间不能为高确定性
- 根气总权重等于根列表

### 3.6 扶抑候选

检查：

- `useGod`、`joyGod` 必须为 null
- 调候参考 `applied=false`
- 扶抑候选列表与候选状态一致
- 需谨慎列表与候选状态一致
- 中和时不能有确定扶抑候选
- 最终状态不能与候选列表矛盾

### 3.7 格局候选

检查：

- `disputed` 不得有主候选
- `not-identified` 不得有主候选或候选
- `rule-satisfied` 必须恰好一个满足候选
- 主候选必须是已满足候选
- 候选来源藏干存在于月支
- 候选十神/透干状态与月支藏干记录一致
- `insufficient` 不得存在 satisfied 候选

### 3.8 综合解读

检查：

- 日主一致
- 强弱结果/总分一致
- 扶抑候选一致
- 格局状态/主候选一致
- overall useGod/joyGod 不得被写成确定值
- 证据 id 唯一
- 章节引用证据存在
- 证据来源在已登记字段范围内

### 3.9 证据来源

允许来源包括：

```text
chart.dayMaster
chart.pillars.month
chart.seasonalStrength
chart.input.timeKnown
chart.wuXingStats
chart.wuXingWithHiddenStems
dayMasterStrength.scores
dayMasterStrength.supportingFactors
dayMasterStrength.restrainingFactors
dayMasterStrength.rootAnalysis
favorableElements.candidates
favorableElements.final
favorableElements.climateReference
patternAnalysis.candidates
patternAnalysis.final
overall.missing
```

未知来源会报错。

---

## 4. 问题分类

### 错误（影响一致性）

- 日主/柱不一致
- 统计口径混用
- 强弱总分/等级/确定性不一致
- 未知时间高确定性
- useGod/joyGod 被确定
- 格局状态与候选矛盾
- 综合解读与来源不一致
- 证据引用缺失/来源未知

### 警告（兼容性/输入限制）

- 未知出生时间
- 旧记录缺藏干明细
- 缺含藏干统计
- 缺季节旺衰
- 缺强弱
- 缺扶抑
- 缺格局
- 缺综合解读

缺失字段不被判成算法错误；状态变为 `insufficient`。

---

## 5. 测试样例

### 正常完整四柱

`2024-11-07 12:00 男`

```text
status=ok
issues=[]
```

实际 API 返回也经过检查：

```text
HTTP 200
status=ok
summary=所有已检查的结构化结果一致
```

### 未知时间

`1990-05-01 未知时间`

```text
status=warnings
UNKNOWN_TIME_ACCEPTED
无 error
```

### 旧记录缺新字段

删除：

- `hiddenStemDetails`
- `wuXingWithHiddenStems`
- `seasonalStrength`
- `dayMasterStrength`
- `favorableElements`
- `patternAnalysis`
- `overallInterpretation`

结果：

```text
status=insufficient
全部为 warning
无 error
```

### 缺少扶抑/格局

```text
FAVORABLE_MISSING
PATTERN_MISSING
status=insufficient
```

### 强弱分数不一致

篡改 `scores.total=99`：

```text
STRENGTH_TOTAL_COMPONENTS
STRENGTH_TOTAL_BALANCE
OVERALL_STRENGTH_MISMATCH
```

### 强弱等级不一致

篡改结果为偏弱：

```text
STRENGTH_RESULT_THRESHOLD
```

### 未知时间高确定性

```text
STRENGTH_CONFIDENCE_MISMATCH
```

### 综合解读日主不一致

```text
OVERALL_DAY_MASTER_MISMATCH
```

### 格局状态与候选矛盾

- disputed 但有主候选 → `PATTERN_DISPUTED_HAS_PRIMARY`
- not-identified 但有主候选 → `PATTERN_NOT_IDENTIFIED_HAS_PRIMARY`
- insufficient 但有 satisfied → `PATTERN_INSUFFICIENT_HAS_SATISFIED`
- not-identified 但有候选 → `PATTERN_NOT_IDENTIFIED_HAS_CANDIDATES`

### useGod/joyGod 被确定

```text
HIDDEN_FAVORABLE_FINALIZED
```

### 统计口径混用

```text
HIDDEN_STATS_COUNT_MISMATCH
```

### 证据来源未知

```text
OVERALL_EVIDENCE_SOURCE_UNKNOWN
```

### 稳定性与只读

- 同一 chart 连续检查结果一致
- 检查前后 chart JSON 完全一致

---

## 6. 真实页面

本阶段没有新增用户页面或 API 字段；一致性检查是独立诊断模块。

为确认页面未被破坏，实际打开八字结果页：

- 390×844
- 综合解读徽标：数据完整
- 格局徽标：规则满足（非最终定论）
- `scrollWidth=375`
- `clientWidth=375`
- 无 JS 报错

---

## 7. 修改文件

新增：

```text
modules/bazi/consistency-check.ts
tests/unit/bazi-consistency-check.test.ts
```

未修改：

- 四柱、大运、流年、流月
- 藏干、五行统计、季节旺衰
- 日主强弱权重/阈值
- 扶抑候选规则
- 格局候选规则
- 综合解读字段
- API 返回结构
- 页面布局
- 历史记录
- 个人资料
- 易经、塔罗

---

## 8. 测试结果

```text
Test Files  54 passed (54)
Tests       324 passed (324)

pnpm verify        0
pnpm data:validate 0
```

新增 11 个一致性测试，覆盖：

- 正常完整 chart
- 未知时间
- 旧记录缺字段
- 缺扶抑/格局
- 分数/等级/确定性冲突
- 综合解读日主/证据冲突
- 格局状态冲突
- useGod/joyGod 被确定
- 统计口径混用
- 稳定性和只读

---

## 9. 数据与端口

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

## 10. 未覆盖/未执行

- 未把诊断结果暴露为 API 或普通用户页面。
- 未对全部历史记录批量运行检查。
- 未执行并发压力测试。
- 未用外部命理标准验证规则本身，只验证结构化实现一致性。
- 未修改前序算法。

---

## 11. 已知限制

1. 检查器验证的是结构自洽，不证明命理规则本身正确。
2. 证据来源采用登记白名单，新增来源需同步维护。
3. 旧记录字段缺失只降级，不自动补算。
4. 诊断模块当前不进入用户界面。
5. 未对大量真实历史记录做批量回归。

---

## 12. Git

本阶段提交在报告提交后补充。


- `769d17c test(bazi): add structured consistency diagnostics`
