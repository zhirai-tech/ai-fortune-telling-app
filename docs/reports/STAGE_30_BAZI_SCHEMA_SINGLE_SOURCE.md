# 阶段 30：八字历史 Schema 规则统一与前后端一致性验证报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`467ef05 docs: record stage29 history schema report`**  
**结论：Schema 版本、字段清单、分类规则和安全读取判断现在只有一个权威来源：`shared/bazi-schema.js`。服务端通过类型包装导入该文件；浏览器直接通过 `/shared/bazi-schema.js` 加载同一文件。前后端 9 类样例分类结果一致；真实 Bazi 历史仍为 0 条。**

---

## 1. 原有重复位置

阶段 29 存在两套规则：

```text
modules/bazi/history-schema.ts
  - CURRENT_BAZI_SCHEMA_VERSION = 1
  - 核心/完整字段清单
  - 分类规则
  - safeToRead 判断

apps/web/src/core/bazi-schema.js
  - SUPPORTED_BAZI_SCHEMA_VERSION = 1
  - 核心字段检查
  - 未来版本拒绝
  - 损坏记录拒绝
```

这会导致未来升级时版本常量、字段清单和读取判断不一致。

本阶段已删除：

```text
apps/web/src/core/bazi-schema.js
```

不再保留前端副本。

---

## 2. 最终共享方案

### 权威文件

```text
shared/bazi-schema.js
```

纯 JavaScript、无依赖，集中维护：

- `CURRENT_BAZI_SCHEMA_VERSION = 1`
- `SUPPORTED_BAZI_SCHEMA_VERSIONS`
- `CORE_BAZI_FIELDS`
- `CURRENT_BAZI_FIELDS`
- 字段类型校验
- 分类规则
- 未知版本处理
- 稳定错误 id
- `inspectBaziHistorySchema`
- `checkBaziRecordForRead`
- `isBaziChartSchemaCurrent`

### 服务端

```text
modules/bazi/history-schema.ts
```

只保留：

- TypeScript 类型
- 导入共享 JS
- 类型包装与再导出

服务端不再包含分类规则副本。

新 chart 的版本来自：

```text
shared/bazi-schema.js → CURRENT_BAZI_SCHEMA_VERSION
```

### 浏览器

页面直接导入：

```js
import { checkBaziRecordForRead } from '/shared/bazi-schema.js';
```

`apps/web/server.mjs` 新增只读静态路由：

```text
/shared/bazi-schema.js
```

仅允许这一个共享文件，不暴露整个 shared 目录。

### 构建

调整：

```text
tsconfig.base.json  allowJs=true, checkJs=false
tsconfig.json       include shared/**/*.js
tsconfig.build.json include shared/**/*.js
```

构建后：

```text
dist/shared/bazi-schema.js
```

服务端编译产物的相对导入可以解析到同一个共享文件。

### 类型声明

```text
shared/bazi-schema.d.ts
```

只声明导出类型，不定义业务规则。

---

## 3. 权威定义验证

浏览器实际请求：

```text
http://127.0.0.1:3101/shared/bazi-schema.js
```

结果：

```text
HTTP 200
```

浏览器内 `import('/shared/bazi-schema.js')` 读取到：

```text
CURRENT_BAZI_SCHEMA_VERSION = 1
```

页面守卫实际使用该模块，而不是旧本地副本。

---

## 4. 前后端一致性对照

使用同一份数据生成 9 类样例：

| 样例 | 服务端分类 | 浏览器分类 | 服务端 safe | 浏览器 safe |
|---|---|---|---|---|
| 完整当前版本 | current | current | true | true |
| 无版本、字段完整 | legacy-compatible | legacy-compatible | true | true |
| 无版本、缺后续字段 | legacy-partial | legacy-partial | true | true |
| 无版本、缺核心字段 | legacy-incomplete | legacy-incomplete | false | false |
| 字段类型错误 | malformed | malformed | false | false |
| 未来版本 v2 | unsupported-version | unsupported-version | false | false |
| schemaVersion 字符串 | malformed | malformed | false | false |
| 当前版本缺字段 | malformed | malformed | false | false |
| 非对象 | malformed | malformed | false | false |

错误 id、缺失字段数、类型错误字段也一致：

- `SCHEMA_NOT_OBJECT`
- `SCHEMA_VERSION_TYPE`
- `SCHEMA_VERSION_UNSUPPORTED`
- `SCHEMA_CORE_FIELD_MISSING`
- `SCHEMA_CURRENT_FIELD_MISSING`
- `SCHEMA_TYPE_ERROR`
- `SCHEMA_LATER_FIELD_MISSING`

多问题记录保留问题列表，不由最终分类覆盖。

---

## 5. 真实页面回归

隔离浏览器 context：

### 当前完整记录

- 正常打开
- 综合解读数据完整

### 无版本旧记录

- 正常打开
- 页面按旧记录读取
- 缺字段显示占位
- 不补版本、不重算

### 未来版本

```text
schemaVersion=2
```

结果：

- 显示“schemaVersion 不在支持范围”
- 结果区域保持隐藏
- 当前记录 id 保持原值
- 历史数组不变
- 不请求 `/api/bazi/chart`
- 不请求 `/api/bazi/interpret`

### 损坏记录

缺少 `pillars`：

- 显示“结构损坏或字段类型异常”
- 结果隐藏
- 当前记录 id 保持原值
- 历史数组不变
- 不请求生成接口

### 历史数组

```text
before = after
```

读取历史没有写回或覆盖记录。

### 真实历史

当前 MCP 浏览器 profile：

```text
yj_bazi_history_v1 = null
yj_bazi_current_v1 = null
```

仍为 0 条真实 Bazi 历史；未声称真实用户数据已验证。

---

## 6. 修改文件

新增：

```text
shared/bazi-schema.js
shared/bazi-schema.d.ts
docs/reports/stage30/schema-shared.png
```

修改：

```text
modules/bazi/history-schema.ts   改为类型包装/再导出
apps/web/server.mjs              增加 /shared/bazi-schema.js 只读路由
apps/web/src/pages/bazi.js      改为导入 /shared/bazi-schema.js
tsconfig.base.json               allowJs/checkJs
tsconfig.json / tsconfig.build.json include shared JS
tests/unit/decision-options.test.ts 移除因 allowJs 失效的 @ts-expect-error
```

删除：

```text
apps/web/src/core/bazi-schema.js
```

未修改：

- 存储键
- 历史记录
- 个人资料
- 命理算法/权重/阈值
- 易经、塔罗
- 数据库
- 数据文件

---

## 7. 测试与命令

```text
Test Files  55 passed (55)
Tests       333 passed (333)

pnpm verify        0
pnpm data:validate 0
```

新增/保持覆盖：

- 共享模块与类型包装同源
- 9 类 schema 分类
- 前后端分类和安全读取结果
- 未来版本拒绝
- 损坏结构拒绝
- 旧记录兼容
- 不修改输入
- API 返回 schemaVersion=1

真实 API：

```text
POST /api/bazi/chart → 200
data.schemaVersion = 1
```

---

## 8. 数据与端口

- `data/iching/v1`：12/12 未变
- 真实 profile 的 Bazi 键前后均 null
- 未清空/重建 localStorage
- 未批量补版本
- 未迁移历史记录
- 未调用付费模型

```text
3100 running
3101 running
3110 running
```

---

## 9. 未覆盖/未执行

- 真实 Bazi 历史：0 条，未检查
- 其他 profile/设备：未访问
- 未做历史批量迁移
- 未把 schema 诊断暴露为 API/页面
- 未做并发压力测试

---

## 10. 已知限制

1. 当前只登记 schemaVersion 1。
2. 浏览器通过静态 `/shared/bazi-schema.js` 读取源文件，生产部署必须保留该路由。
3. 构建配置启用 `allowJs`，会影响 TypeScript 对 JS 的类型检查范围。
4. Schema 规则与内容一致性检查仍是两套职责。
5. 真实历史为 0，不能声称真实用户历史已验证。
6. 未知版本只做安全拒绝，不做渲染级兼容。

---

## 11. Git

本阶段提交在报告提交后补充。


- `88a9c80 refactor(bazi): share history schema rules across runtimes`
