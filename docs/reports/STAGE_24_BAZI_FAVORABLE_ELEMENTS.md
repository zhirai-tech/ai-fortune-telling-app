# 阶段 24：八字喜用神分析（可解释规则版）报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`f4d1dd3 docs: record stage23 strength validation report`**  
**结论：已实现独立的扶抑候选分析、五行候选明细、调候参考、冲突与缺失信息展示、历史保存和旧记录兼容。未把候选冒充最终喜用神定论，未实现喜神/用神的强行区分，未实现格局、吉凶、小运、流月吉凶、真太阳时。**

---

## 1. 实施前检查

实际检查：

```text
modules/bazi/daymaster-strength.ts
modules/bazi/seasonal-strength.ts
modules/bazi/hidden-stems.ts
modules/bazi/engine.ts
modules/bazi/types.ts
modules/bazi/service.ts
apps/web/pages/bazi.html
apps/web/src/pages/bazi.js
docs/reports/STAGE_20—STAGE_23
tests/unit/bazi-daymaster-strength.test.ts
tests/api/bazi-api.test.ts
```

确认：

- 日主强弱来自阶段 22 的 `dayMasterStrength`，未改权重和阈值。
- 月令季节状态来自阶段 21，未改动。
- 藏干和五行分布来自阶段 20，未改动。
- 四柱来自现有引擎，不使用当前流年/流月替代出生命局。
- 未知出生时间仍不生成时柱。

---

## 2. 实际采用的规则

新增：

```text
modules/bazi/favorable-elements.ts
```

### 2.1 扶抑方向

只读取阶段 22 的结果：

| 日主强弱 | 候选方向 |
|---|---|
| 偏弱 | 生扶：比劫、印星 |
| 偏强 | 泄耗/制约：食伤、财星、官杀 |
| 中和 | 不机械套用偏强/偏弱模板 |

`中和` 时：

- `favorableCandidates=[]`
- `avoidCandidates=[]`
- 五个候选全部标记为 `uncertain`
- 最终状态为 `insufficient`
- 页面显示“暂无法可靠判定”

### 2.2 候选五行分析

对木、火、土、金、水分别输出：

- 与日主关系：比劫/印星/食伤/财星/官杀
- 作用：生扶/泄耗/耗身/制约
- 是否为扶抑候选
- 在命局中已有的天干、藏干列表
- 已有次数与占比
- 当前月令季节状态
- 与调候参考的关系
- 支持理由
- 冲突理由

候选方向由日主强弱决定，不按五行出现次数排序。

### 2.3 已有分布冲突

采用明确的系统约定：

```text
某五行在已知天干 + 全部藏干统计中占比 >= 25%
→ 只提示“已有较多”冲突
→ 不改变候选方向
→ 不直接覆盖强弱结论
```

这只是候选检查阈值，不是命理权重分数。

### 2.4 调候参考

只做季节级粗粒度参考：

| 季节 | 参考 |
|---|---|
| 春 | 春温，不强制方向 |
| 夏 | 夏热偏燥，参考偏水 |
| 秋 | 秋凉偏燥，参考偏水 |
| 冬 | 冬寒，参考偏火 |

明确：

```text
climateReference.applied = false
```

即：

- 调候参考不覆盖扶抑方向
- 不把调候参考直接变成喜用神结论
- 当候选与调候方向相反时，只记录冲突
- 不细分寒暖燥湿、不透干、不调候成格

### 2.5 喜神、用神、忌神

- 输出 `favorableCandidates`：扶抑候选
- 输出 `avoidCandidates`：需谨慎方向
- `final.useGod = null`
- `final.joyGod = null`

原因：

> 本系统没有足够可靠规则区分喜神与用神，因此不把扶抑候选冒充最终用神/喜神定论。

### 2.6 最终状态

| 状态 | 含义 |
|---|---|
| `rule-candidates` | 有扶抑候选，但不是最终定论 |
| `disputed` | 扶抑候选存在已有分布或调候冲突 |
| `insufficient` | 中和或关键信息不足，暂不强行下结论 |

冲突与缺失信息单独输出，不藏在最终标签里。

---

## 3. 样例推导

### 3.1 偏强样例

```text
2024-11-07 12:00 男
甲辰 / 乙亥 / 乙亥 / 壬午
日主乙木，偏强
```

扶抑方向：泄耗/制约

候选：

```text
火 食伤
土 财星
金 官杀
```

需谨慎：

```text
木 比劫
水 印星
```

存在冲突：

- 木已有 6 个（46.2%）
- 水已有 4 个（30.8%）
- 冬季调候参考偏火，水与调候方向相反

最终：

```text
status = rule-candidates
label = 规则候选（非最终定论）
useGod = null
joyGod = null
```

说明：冲突落在“需谨慎方向”和调候参考上，因此仍保留扶抑候选，但不宣称最终喜用神。

### 3.2 偏弱样例

```text
2024-02-04 17:00 男
甲辰 / 丙寅 / 戊戌 / 辛酉
日主戊土，偏弱
```

扶抑方向：生扶

候选：

```text
火 印星
土 比劫
```

需谨慎：

```text
木 官杀
金 食伤
水 财星
```

冲突：

```text
土已有 4 个（28.6%）
```

最终：

```text
status = disputed
label = 存在冲突，候选仅供参考
```

没有把“土”因为数量多直接排除，也没有输出确定喜用神。

### 3.3 中和样例

```text
1986-05-29 00:00 男
丙寅 / 癸巳 / 癸酉 / 壬子
日主癸水，中和
```

结果：

```text
direction = undetermined
favorableCandidates = []
avoidCandidates = []
candidates 全部 uncertain
status = insufficient
```

同时显示火、水等已有分布和季节调候冲突，但不强行转化为喜用神。

### 3.4 未知出生时间

```text
1990-05-01 未知时间 男
庚午 / 庚辰 / 丙寅 / 时柱未生成
日主丙火，中和
```

结果：

```text
status = insufficient
confidence = low
missingInfo 包含出生时间未知
```

没有假定时柱，也没有因为缺失而编造候选。

### 3.5 调候冲突规则测试

构造真实规则的合成用例（不是现实命例）：

```text
日主水、偏强、夏季
```

- 扶抑候选包含火（财星）
- 夏季调候参考偏水，火与调候方向相反
- 结果：

```text
fire.status = favorable
fire.climateRelation = opposes
final.status = disputed
climateReference.applied = false
```

说明：调候冲突被记录，但没有覆盖扶抑候选。

---

## 4. 页面

新增独立“喜用神分析”区域：

- 日主与强弱
- 扶抑方向
- 最终状态
- 扶抑候选
- 需谨慎方向
- 五行候选明细
- 已有天干/藏干和占比
- 季节状态
- 冲突因素
- 缺失信息
- 调候参考
- 置信程度
- 限制
- 可展开的规则与逐项理由

明确显示：

- “扶抑候选”不等于最终喜神/用神
- `useGod/joyGod` 不设最终结论
- 偏强/偏弱不代表吉凶
- 不提供喜用神推荐
- 不按数量直接选喜用神
- 调候参考未应用

### 实测

390×844：

- 偏强样例：候选火/土/金，谨慎木/水，规则候选
- 偏弱样例：候选火/土，土已有 28.6% 冲突，状态 disputed
- 中和：无候选，状态 insufficient
- 未知时间：insufficient + low
- 旧记录：显示“旧记录无喜用神分析”，不报错、不重算
- AI 500：候选、冲突、四柱等保留
- 刷新：恢复，不重新请求 chart/interpret
- 修改个人资料：旧记录候选和四柱不变

### 视口

| 视口 | scrollWidth | clientWidth |
|---|---:|---:|
| 360×800 | 345 | 345 |
| 390×844 | 375 | 375 |
| 430×932 | 415 | 415 |
| 1366×768 | 1351 | 1351 |

无整体横向溢出，候选卡片未裁切。

截图：

- [喜用神分析](stage24/favorable-elements.png)

---

## 5. 修改文件

新增：

```text
modules/bazi/favorable-elements.ts
tests/unit/bazi-favorable-elements.test.ts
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
- 藏干映射
- 原五行统计
- 含藏干统计
- 季节旺衰规则
- 日主强弱权重/阈值
- 易经、塔罗
- 个人资料存储键
- 模型网关
- 数据库

---

## 6. 测试

```text
Test Files  51 passed (51)
Tests       295 passed (295)

pnpm verify        0
pnpm data:validate 0
```

新增覆盖：

- 偏强/偏弱/中和
- 五种日主五行关系
- 四季季节状态
- 天干/藏干已有分布
- 已有较多冲突
- 扶抑与调候冲突
- 未知出生时间
- 中和无法判定
- 结构化稳定/可复算
- 阶段 20—23 结果不变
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

1. 仅做扶抑候选，不做最终喜用神定论。
2. 喜神与用神不做强行区分，均为 null。
3. 调候只做季节级粗参考，未细分寒暖燥湿，不覆盖扶抑。
4. 未计算地支合冲刑害、月令司令、格局、小运、流月吉凶、真太阳时。
5. 五行已有占比 25% 的冲突阈值是本系统约定，不是公认命理标准。
6. 中和或关键信息不足时明确不下结论。
7. 未进行大规模命例统计校准。
8. 页面较长，喜用神区域位于日主强弱之后。

---

## 9. Git

本阶段提交在报告提交后补充。


- `b7b6d56 feat(bazi): add explained favorable-element candidates`
