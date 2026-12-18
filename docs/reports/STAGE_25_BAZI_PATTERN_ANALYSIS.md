# 阶段 25：八字格局候选分析（独立规则版）报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`17c3588 docs: record stage24 favorable elements report`**  
**结论：已实现有限范围内、可复算的月令藏干十神格局候选分析。只做候选、不强行定格，不输出吉凶；未实现的格局明确拒绝识别。**

---

## 1. 实施前检查

实际检查：

```text
modules/bazi/pattern-analysis.ts（新增前不存在）
modules/bazi/types.ts
modules/bazi/engine.ts
modules/bazi/hidden-stems.ts
modules/bazi/daymaster-strength.ts
modules/bazi/favorable-elements.ts
modules/bazi/service.ts
apps/web/pages/bazi.html
apps/web/src/pages/bazi.js
docs/reports/STAGE_20—24
tests/unit/bazi-pattern-analysis.test.ts（新增）
tests/api/bazi-api.test.ts
```

确认：

- 四柱、月支和藏干来自现有排盘引擎。
- 月支藏干的十神来自阶段 20 的 `hiddenStemDetails.tenGod`，没有另写十神算法。
- 日主强弱和喜用神候选没有被格局分析改写。
- 未知出生时间仍不生成时柱。
- 没有使用公历月份、当前流年或流月代替出生月令。

---

## 2. 实际支持的格局范围

本版只支持以下八个月令藏干十神格候选：

```text
正官格
七杀格
正财格
偏财格
食神格
伤官格
正印格
偏印格
```

规则来源：

- 月支藏干
- 该藏干对应的现有十神
- 该藏干天干是否透出于任一已知四柱天干

### 必要条件

```text
1. 候选来自出生月支藏干
2. 该藏干十神属于上述八格范围
3. 该藏干天干透出于任一已知四柱天干
```

### 辅助条件

```text
是否为月令主气
```

辅助条件不通过不会伪造必要条件；但会写入争议说明。

### 不支持的格局

明确不纳入：

```text
建禄格
羊刃格 / 月劫格
从格
化气格
专旺格
其他需要额外规则的格局
```

月令藏干十神为比肩/劫财时，明确写入 `unsupported`，不强行套用八格。

### 争议处理

- 多个藏干同时透干：保留多个候选，`disputed`，不选唯一格局。
- 主气未透、次级藏干透干：候选中标记“月令主气未透”争议，`disputed`。
- 藏干未透：候选标记 `unconfirmed`，不能当作已满足规则。
- 所有候选都未透：`insufficient`。
- 没有受支持候选：`not-identified`。
- 未知时柱：`missingInfo` 记录，置信度降低。
- 不按五行数量排序，不按强弱分数选格局。

### 最终状态

| 状态 | 含义 |
|---|---|
| `rule-satisfied` | 恰好一个候选满足必要条件；仍只是规则候选，不是最终定论 |
| `disputed` | 多个候选满足，或存在取格争议 |
| `insufficient` | 有候选但均未透干，暂不判定 |
| `not-identified` | 没有受支持的格局候选 |

---

## 3. 手工核算样例

### 3.1 单一满足

```text
1986-05-29 00:00 男
丙寅 / 癸巳 / 癸酉 / 壬子
日主癸水，月令巳月
```

月支巳藏：

```text
丙（主气，正财，透于年柱天干丙）
戊（中气，正官，未透）
庚（余气，正印，未透）
```

候选：

```text
正财格：主气丙透干 → satisfied
正官格：戊未透 → unconfirmed
正印格：庚未透 → unconfirmed
```

最终：

```text
status=rule-satisfied
primary=正财格
confidence=high
```

页面明确标注“非最终定论”。

### 3.2 多个候选

```text
2024-02-04 17:00 男
甲辰 / 丙寅 / 戊戌 / 辛酉
日主戊土，月令寅月
```

月支寅藏：

```text
甲（主气，七杀，透于年干）
丙（中气，偏印，透于月干）
戊（余气，比肩，透于日干，本版不支持比肩格）
```

候选：

```text
七杀格 satisfied
偏印格 satisfied
比肩 unsupported
```

最终：

```text
status=disputed
primary=null
```

不强行在七杀/偏印中选一个。

### 3.3 无受支持候选

```text
2023-01-04 12:00 男
壬寅 / 壬子 / 壬戌 / 丙午
日主壬水，月令子月
```

月支子藏：

```text
癸（主气，劫财）
```

本版不支持劫财/羊刃类格局：

```text
unsupported=劫财
candidates=[]
status=not-identified
```

没有强行归入其他格局。

### 3.4 主气未透、次级透干争议

```text
2023-01-06 12:00 男
壬寅 / 癸丑 / 甲子 / 庚午
日主甲木，月令丑月
```

- 月令主气己（正财）未透
- 次级藏干透出
- 有一个满足透干条件的候选，但存在主气未透争议

最终：

```text
status=disputed
primary=null
```

### 3.5 全部未透

```text
1990-05-01 08:00 男
庚午 / 庚辰 / 丙寅 / 壬辰
日主丙火，月令辰月
```

月支辰藏戊、乙、癸，均未透出：

```text
status=insufficient
primary=null
```

### 3.6 未知出生时间

```text
1990-05-01 未知时间
```

- 时柱不生成
- `missingInfo` 明确包含出生时间未知
- `confidence=low`
- 不补造时柱透干结果

---

## 4. 页面

新增独立“格局分析”区域：

- 日主与出生月令
- 规则依据
- 月令藏干与透干对应
- 候选格局
- 必要条件/辅助条件逐项勾选
- 未确认候选
- 支持范围外藏干
- 冲突与争议
- 缺失信息
- 最终状态
- 规则主候选（仅 `rule-satisfied` 时）
- 置信度（非概率）
- 限制
- 可展开支持范围说明

页面明确：

- 格局名称不代表吉凶
- 不输出财富、婚姻、寿命结论
- 多候选时不强行定格
- 旧记录不自动补算

### 实际页面

390×844：

- 1986 样例：正财格规则满足，主候选正财格，未确认正官/正印，标记非最终定论
- 2024-02 样例：七杀格/偏印格同时满足，状态 disputed，主候选无
- 2023-01-04：无候选，未识别到受支持格局
- 2023-01-06：主气未透争议，状态 disputed
- 旧记录：显示“旧记录无格局分析”，不报错、不重算
- AI 500：结构化格局结果保留
- 刷新：从记录恢复，不重新请求 chart/interpret
- 修改个人资料：旧记录四柱和格局结果不变

### 视口

| 视口 | scrollWidth | clientWidth |
|---|---:|---:|
| 360×800 | 345 | 345 |
| 390×844 | 375 | 375 |
| 430×932 | 415 | 415 |
| 1366×768 | 1351 | 1351 |

无整体横向溢出，候选卡片未裁切。

截图：

- [格局分析](stage25/pattern-analysis.png)

---

## 5. 修改文件

新增：

```text
modules/bazi/pattern-analysis.ts
tests/unit/bazi-pattern-analysis.test.ts
```

修改：

```text
modules/bazi/types.ts
modules/bazi/engine.ts
modules/bazi/service.ts
apps/web/pages/bazi.html
apps/web/src/pages/bazi.js
apps/web/styles/bazi.css
tests/api/bazi-api.test.ts
```

未修改：

- 四柱、大运、流年、流月算法
- 藏干映射与五行统计
- 季节旺衰规则
- 日主强弱权重/阈值
- 喜用神候选规则
- 易经、塔罗
- 个人资料存储键
- 模型网关
- 数据库

---

## 6. 测试

```text
Test Files  52 passed (52)
Tests       304 passed (304)

pnpm verify        0
pnpm data:validate 0
```

新增覆盖：

- 八格范围内的单一满足
- 多候选冲突
- 主气未透、次级透干
- 全部未透
- 无受支持候选
- 不支持比劫格/羊刃格
- 月令藏干与透干对应
- 十神映射与阶段 20 一致
- 未知出生时间
- 不修改日主强弱/喜用神
- 稳定性
- API 输出
- 旧记录兼容
- 易经/塔罗/其他八字回归

---

## 7. 数据与端口

- `data/iching/v1`：12/12 未变
- 未访问外部数据集
- 未清空 localStorage、历史、收藏、个人资料
- 未调用付费远程模型
- 未新增数据库表或个人资料上传接口

```text
3100 running
3101 running
3110 running
```

---

## 8. 已知限制

1. 只支持八个月令藏干十神格候选，不支持全部传统格局。
2. 建禄格、羊刃格/月劫格、从格、化气格、专旺格等未实现。
3. 未处理地支合冲刑害、月令司令、调候成格、格局高低。
4. 透干仅按“同名天干出现在已知四柱天干”判断，不处理流派差异。
5. 月令主气未透而次级透干时只做争议，不强行定格。
6. 格局名称不代表吉凶、财富、婚姻或寿命。
7. 未进行大规模命例统计校准。
8. 未知时间时柱缺失，透干判断不完整。

---

## 9. Git

本阶段提交在报告提交后补充。


- `1c45f2d feat(bazi): add month-command pattern candidates`
