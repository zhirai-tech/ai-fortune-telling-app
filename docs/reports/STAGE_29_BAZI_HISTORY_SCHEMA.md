# 阶段 29：八字历史记录 Schema 版本识别与兼容性诊断报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`87eaafd docs: record stage28 report hash`**  
**结论：新八字记录写入明确的 `schemaVersion = 1`；新增纯只读的历史 Schema 识别模块；旧记录不批量补版本；未来版本和损坏结构在读取时安全拒绝；隔离测试通过。真实 MCP profile 中 Bazi 历史仍为 0 条，未声称真实用户历史已验证。**

---

## 1. 实际实现

### 当前 schema 版本

```text
CURRENT_BAZI_SCHEMA_VERSION = 1
```

集中定义于：

```text
modules/bazi/history-schema.ts
```

新生成的完整 chart 由排盘引擎写入：

```text
chart.schemaVersion = 1
```

随后 `saveBaziRecord()` 原样保存到：

```text
yj_bazi_history_v1
```

旧记录不会被批量补版本。

### 当前版本字段结构

当前完整版本要求：

```text
id
input
lunar
pillars
dayMaster
wuXing
wuXingStats
wuXingWithHiddenStems
daYun
liuNian
liuYue
seasonalStrength
dayMasterStrength
favorableElements
patternAnalysis
overallInterpretation
boundaries
rules
warnings
computedAt
schemaVersion
```

核心读取字段：

```text
id
input
pillars
dayMaster
wuXing
wuXingStats
```

---

## 2. 版本识别规则

新增：

```text
modules/bazi/history-schema.ts
  inspectBaziHistorySchema(record)
```

### 分类

| 分类 | 含义 | 可安全读取 |
|---|---|---|
| `current` | 版本受支持且字段完整 | 是 |
| `legacy-compatible` | 无版本，但当前读取所需字段完整 | 是 |
| `legacy-partial` | 无版本，核心字段可读但缺少后续字段 | 是 |
| `legacy-incomplete` | 无版本，缺少核心字段 | 否 |
| `malformed` | 字段类型错误/声明当前版本但结构不完整 | 否 |
| `unsupported-version` | 声明了当前程序不支持的版本 | 否 |

### 优先级

1. 记录本身不是对象 → `malformed`
2. `schemaVersion` 类型异常 → `malformed`
3. 数值版本不受支持 → `unsupported-version`
4. 核心字段类型错误 → `malformed`
5. 版本声明为当前但缺核心字段 → `malformed`
6. 版本声明为当前且字段完整 → `current`
7. 无版本、缺核心字段 → `legacy-incomplete`
8. 无版本、核心完整、缺后续字段 → `legacy-partial`
9. 无版本、所有当前字段齐全（除版本）→ `legacy-compatible`

问题列表不会因最终分类而清空；多个问题会保留在 `issues`。

### 输出

```text
classification
declaredVersion
currentVersion
supportedVersions
safeToRead
issues[]
missingFields[]
typeErrors[]
checkedFields[]
summary
```

### 与阶段 27 的分工

- `history-schema.ts`：记录结构、版本、字段类型、兼容性。
- `consistency-check.ts`：记录内部四柱、强弱、候选、证据是否自洽。

两套检查独立；测试中分别验证。

---

## 3. 安全读取保护

新增前端只读守卫：

```text
apps/web/src/core/bazi-schema.js
```

`restore()` 在设置 chart 前检查：

- 记录不是对象 → 拒绝
- `schemaVersion` 类型异常 → 拒绝
- `schemaVersion` 不在支持范围 → 拒绝
- 缺少核心四柱/日主/五行结构 → 拒绝

拒绝时：

- 显示明确错误
- 不设置 chart
- 不更新当前记录 id
- 不自动重算
- 不覆盖旧记录

旧记录没有版本字段时仍按原流程读取；后续字段缺失显示占位。

---

## 4. 实际数据可访问性

当前 MCP 浏览器 profile 同源读取：

```text
yj_bazi_history_v1 = null
yj_bazi_current_v1 = null
```

**真实 Bazi 历史记录：0 条。**

同 profile 其他键存在，但不属于 Bazi 历史；未读取/导出内容。

因此：

- 未执行真实历史全量扫描
- 未执行真实历史抽样
- 未声称真实用户历史通过
- 所有版本识别和页面验证均使用隔离测试数据

---

## 5. 隔离验证

### 新记录版本

在实际页面生成新 chart 后：

```text
history count = 1
record.schemaVersion = 1
```

### schema 分类测试

- 新 chart → `current`
- 去掉 `schemaVersion` 的完整记录 → `legacy-compatible`
- 去掉后续字段 → `legacy-partial`
- 去掉核心 `dayMaster` → `legacy-incomplete`
- `dayMaster` 类型错误 → `malformed`
- `schemaVersion = 2` → `unsupported-version`
- 同一记录多次检查结果一致
- 检查前后记录 JSON 不变

### 浏览器守卫测试

完整记录：

```text
打开正常
```

旧记录（无 schemaVersion）：

```text
打开正常
后续字段缺失显示占位
```

未来版本 `schemaVersion=2`：

```text
错误：记录的 schemaVersion 不在当前程序支持范围
不渲染结果
当前记录 id 保持原值
历史数组未变化
```

损坏记录缺少 `pillars`：

```text
错误：缺少核心四柱/日主结构
不渲染
不自动重算
当前记录 id 保持原值
```

三种测试均未触发：

```text
/api/bazi/chart
/api/bazi/interpret
```

历史数组前后长度一致：

```text
seedLength = 132430
afterLength = 132430
same = true
```

---

## 6. 修改文件

新增：

```text
modules/bazi/history-schema.ts
apps/web/src/core/bazi-schema.js
tests/unit/bazi-history-schema.test.ts
```

修改：

```text
modules/bazi/types.ts
modules/bazi/engine.ts
apps/web/src/pages/bazi.js
tests/api/bazi-api.test.ts
```

未修改：

- `apps/web/src/core/storage.js`
- 存储键
- 历史记录内容
- 个人资料结构
- 数据文件
- 命理算法/权重/阈值
- 易经、塔罗
- 数据库

---

## 7. 测试与命令

```text
Test Files  55 passed (55)
Tests       333 passed (333)

pnpm verify        0
pnpm data:validate 0
```

新增覆盖：

- 当前版本识别
- legacy-compatible / partial / incomplete
- malformed
- unsupported-version
- 多问题保留
- schema 与一致性检查分离
- 稳定性
- 只读性
- API 新 chart schemaVersion

---

## 8. 数据与端口

- `data/iching/v1`：12/12 未变
- 真实 profile 的 Bazi 键前后均 null
- 未清空/重建存储键
- 未批量补版本
- 未迁移旧记录
- 未调用付费远程模型
- 未新增数据库表/上传接口

```text
3100 running
3101 running
3110 running
```

---

## 9. 未检查/未完成

- 真实 Bazi 历史记录：0 条，未检查
- 其他浏览器 profile/设备：未访问
- 真实历史批量扫描：无数据
- 未做旧记录批量迁移
- 未新增诊断 API/用户页面

---

## 10. 已知限制

1. 目前只登记了 schemaVersion 1。
2. 服务端版本常量与前端最小读取守卫各自维护，需同步更新（代码注释已标明）。
3. Schema 检查只检查结构，不替代阶段 27 的内容一致性检查。
4. 旧记录不自动补版本，不做数据迁移。
5. 真实历史为 0 条，不能声称真实用户历史已经验证。
6. 未对未知版本的记录做渲染级兼容，只做安全拒绝。

---

## 11. Git

本阶段提交在报告提交后补充。


- `bf4c620 feat(bazi): add history schema version guard`
