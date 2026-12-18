# 阶段 28：八字历史记录兼容性与一致性只读检查报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`a5afe97 docs: record stage27 consistency diagnosis report`**  
**结论：本轮只读检查未在生产代码、历史记录或 localStorage 中做任何修改。当前可访问浏览器 profile 的八字历史记录数量为 0，因此**真实历史记录的全量兼容性检查未执行**；使用隔离浏览器 context 构造了完整、旧版、未知时柱和损坏样例，验证了读取/展示/诊断流程。**

---

## 1. 实际存储位置与读取路径

检查代码后确认：

### 存储键

```text
localStorage:
  yj_bazi_history_v1    八字历史记录数组
  yj_bazi_current_v1    当前八字记录 id
  yj_personal_profile_v1 个人资料（独立键）
```

### 读取/保存路径

```text
apps/web/src/core/storage.js
  saveBaziRecord()
  listBaziRecords()
  getBaziRecord()
  updateBaziRecord()
  getCurrentBaziId()
  setCurrentBaziId()
  clearBaziHistory()
```

行为：

- 历史数组最多保留 50 条。
- 保存时写入 `updatedAt`。
- 记录没有显式 schemaVersion 字段，版本只能按字段存在性判断。
- 当前记录 id 单独保存。

### 页面读取路径

```text
apps/web/src/pages/bazi.js
  restore()
    → URL chart 参数或 getCurrentBaziId()
    → getBaziRecord(id)
    → state.chart = record
    → render()
  renderRecent()
    → listBaziRecords()
```

`restore()` 不会调用 `/api/bazi/chart`；历史详情来自浏览器已保存记录。

### 阶段 27 检查器

```text
modules/bazi/consistency-check.ts
  checkBaziConsistency(chart)
```

只读，不修改 chart，不调用模型。

---

## 2. 实际可访问历史记录数量

在真实运行页面同源下读取当前 MCP 浏览器 profile：

```text
origin: http://127.0.0.1:3101
yj_bazi_history_v1: null
yj_bazi_current_v1: null
```

同一 profile 中存在的其他键：

```text
yj_decision_favorites_v1
yj_decision_likes_v1
yj_favorites_v1
yj_decision_records_v2
yj_profile_v1
daily-fortune:last
yj_cast_history_v1
yj_chat_sessions_v1
```

结论：

- **实际可确认的八字历史记录：0 条。**
- 未执行真实历史记录全量扫描（无数据可扫描）。
- 未执行抽样。
- 不能声称真实用户的八字历史记录已通过兼容性检查。
- 其他 localStorage 键存在，但不属于八字历史；未读取/导出其内容。

检查后再次读取，`yj_bazi_history_v1` 和 `yj_bazi_current_v1` 仍为 null，没有因检查写入。

---

## 3. 隔离测试样例

为验证读取流程，在**新建隔离浏览器 context** 中构造样例；没有写入真实 profile。

### 3.1 完整记录

从实际 API 生成的当前完整 chart。

诊断：

```text
checkBaziConsistency → ok
issues=[]
```

### 3.2 旧版缺字段记录

删除：

```text
daYun
liuNian
liuYue
wuXingWithHiddenStems
seasonalStrength
dayMasterStrength
favorableElements
patternAnalysis
overallInterpretation
各柱 hiddenStemDetails
```

诊断：

```text
status=insufficient
issues 全部为 warning:
  HIDDEN_DETAILS_MISSING
  HIDDEN_STATS_MISSING
  SEASONAL_MISSING
  STRENGTH_MISSING
  FAVORABLE_MISSING
  PATTERN_MISSING
  OVERALL_MISSING
```

没有 error。

### 3.3 未知出生时间

```text
timeKnown=false
hour=null
```

诊断：

```text
status=warnings
UNKNOWN_TIME_ACCEPTED
无 error
```

### 3.4 损坏记录

将日主天干改为与日柱不一致：

```text
status=inconsistent
DAY_MASTER_GAN_MISMATCH
OVERALL_DAY_MASTER_MISMATCH
```

### 3.5 分类结果

本轮实际可做的分类：

| 类型 | 数量 |
|---|---:|
| 当前版本完整记录 | 0 条真实 / 1 条隔离样例 |
| 较早版本正常缺字段 | 0 条真实 / 1 条隔离样例 |
| 部分字段缺失 | 0 条真实 / 1 条隔离样例 |
| 关键字段损坏 | 0 条真实 / 1 条隔离样例 |
| 无法确认版本 | 0 条真实 |

真实记录分类总数为 0，因此不存在可报告的兼容性统计结论。

---

## 4. 真实页面回归（隔离记录）

在隔离 context 中保存 3 条测试记录：

- 完整记录
- 未知时柱记录
- 旧版缺新字段记录

### 历史列表

- 最近记录列表显示 3 条
- 页面无错误

### 完整记录

- 综合解读徽标：数据完整
- 页面正常显示

### 旧版记录

- 四柱正常
- 藏干区域显示“旧记录无藏干明细”
- 季节旺衰：旧记录无数据
- 日主强弱：旧记录无数据
- 喜用神：旧记录无数据
- 格局：旧记录无数据
- 综合解读：旧记录无数据
- 无报错、不自动重算

### 未知时柱记录

- 时柱显示“未生成”
- 综合解读徽标：部分信息缺失
- 没生成虚假时柱

### 刷新

- 使用 `?chart=fixture-legacy` 打开后刷新
- 仍读取原记录
- `/api/bazi/chart`、`/api/bazi/interpret` 请求均为 0

### 个人资料变更

在隔离 context 写入不同个人资料后重新打开旧记录：

- 四柱不变
- 综合解读不变
- 历史数组内容不变

### 只读性

记录历史 JSON 前后：

```text
before length = 47676
after  length = 47676
same = true
```

说明打开历史详情没有改写历史数组。

### 视口

| 视口 | scrollWidth | clientWidth |
|---|---:|---:|
| 360×800 | 345 | 345 |
| 390×844 | 375 | 375 |
| 430×932 | 415 | 415 |
| 1366×768 | 1351 | 1351 |

无整体横向溢出。

截图：

- [旧记录页面](stage28/history-legacy.png)

---

## 5. 发现的问题

### 真实记录

**未发现问题。**  
但这是因为当前可访问 profile 中没有八字历史记录，不能扩展为真实历史记录无问题。

### 兼容性观察

1. 记录没有显式 schemaVersion，只能按字段存在性判断新旧。
2. 旧版缺字段页面均显示明确占位，不自动补算。
3. 当前页面 `restore()` 会更新 `yj_bazi_current_v1` 指针（现有行为）；历史数组不变。测试仅在隔离 context 执行。
4. 未发现字段类型异常的历史记录，因为真实 Bazi 历史为 0。

### 影响范围

- 无生产代码、数据库、历史记录或真实 localStorage 被修改。
- 无前序算法被重算或覆盖。
- 本阶段未修复任何数据；如未来真实旧记录发现问题，应另开修复阶段。

---

## 6. 修改文件

本阶段**没有修改生产代码或页面**。

新增报告：

```text
docs/reports/STAGE_28_BAZI_HISTORY_COMPATIBILITY.md
```

未修改：

- `modules/bazi/*`
- `apps/web/*`
- `tests/*`
- 历史记录
- 个人资料
- 易经、塔罗
- 数据库
- `data/iching/v1`

---

## 7. 测试与命令

现有测试：

```text
Test Files  54 passed (54)
Tests       324 passed (324)

pnpm verify        0
pnpm data:validate 0
```

本阶段额外执行的只读检查：

- 真实浏览器 localStorage 读取：Bazi 键 0 条
- 隔离 fixture 的 checker 检查：ok / warnings / insufficient / inconsistent
- 隔离 fixture 页面打开、刷新、个人资料变更
- 隔离 fixture 历史 JSON 前后一致
- 四视口布局

---

## 8. 数据与端口

- `data/iching/v1`：12/12 未变
- 未访问外部数据集
- 真实 profile 的 Bazi 键前后均 null
- 未清空/重建任何存储键
- 未上传数据
- 未调用付费远程模型

```text
3100 running
3101 running
3110 running
```

---

## 9. 未检查范围

- 真实用户的八字历史记录：0 条可访问，未检查。
- 其他浏览器 profile / 其他设备：未访问。
- 大批量历史记录抽样：无数据。
- 损坏真实记录：未发现。
- 并发压力测试：未执行。
- 不修改历史记录、不做自动修复。

---

## 10. 已知限制

1. 当前 MCP 浏览器 profile 没有 Bazi 历史，所以本报告只能证明“读取/展示/诊断流程”在隔离记录上正常，不能证明真实历史记录全部兼容。
2. 历史记录没有显式版本字段，版本判断依赖字段存在性。
3. 页面 `restore()` 更新当前 id 指针是现有行为；历史数组不变。
4. 未对真实用户数据做批量扫描。
5. 未修复任何数据问题，因为本阶段只允许只读检查。

---

## 11. Git

本阶段仅提交报告，没有生产代码变更。

报告提交在 Git 提交后补充。


- `32beb24 docs: record stage28 bazi history compatibility audit`
