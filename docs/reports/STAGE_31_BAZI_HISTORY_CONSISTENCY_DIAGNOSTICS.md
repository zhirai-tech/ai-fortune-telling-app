# 阶段 31：八字历史记录一致性诊断接入报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`3438057 docs: record stage30 shared schema report`**  
**结论：历史详情现在先通过共享 Schema 安全守卫，再通过只读一致性诊断接口运行阶段 27 检查器。诊断结果只展示，不写回历史、不触发排盘或 AI。真实 Bazi 历史仍为 0 条。**

---

## 1. 实施前检查

实际检查：

```text
shared/bazi-schema.js
modules/bazi/history-schema.ts
modules/bazi/consistency-check.ts
apps/web/src/pages/bazi.js
apps/web/src/core/storage.js
apps/api/src/routes/bazi.ts
apps/api/src/app.ts
tests/api/bazi-api.test.ts
```

确认：

- Schema 守卫已在共享模块中统一。
- 阶段 27 检查器是 Node 端 TS 模块，浏览器不能直接导入。
- 历史详情读取在 `restore()` 中完成，不请求 chart。
- 全局 JSON body limit 为 16kb，历史 chart 约 45–130kb。
- 现有 API 测试明确要求其他路由的 16kb 限制保持 413。

---

## 2. 两层检查顺序

### 第一层：Schema 安全读取

位置：

```text
/shared/bazi-schema.js
checkBaziRecordForRead(record)
```

在 `restore()` 中执行：

- 不是对象 / 版本异常 / 版本不支持 / 缺核心字段 → 拒绝读取。
- 旧记录无版本仍可读取。
- 拒绝时不设置 chart、不更新 current id。

### 第二层：内容一致性

Schema 通过后，页面异步请求：

```text
POST /api/bazi/consistency
```

服务端：

1. 再次使用同一个共享 Schema 检查记录。
2. 只有 `safeToRead` 为 true 才运行：
   ```text
   checkBaziConsistency(record)
   ```
3. 返回 `{ schema, consistency }`。

两层职责分离：

- Schema：结构、版本、字段类型。
- 内容一致性：四柱/日主/统计/强弱/扶抑/格局/综合解读/证据是否自洽。

没有重写检查器，也没有复制规则。

---

## 3. API 接入

新增：

```text
POST /api/bazi/consistency
```

请求：

```json
{ "record": { ...八字历史记录... } }
```

成功：

```text
200 { ok: true, data: { schema, consistency } }
```

Schema 拒绝：

```text
422 BAZI_HISTORY_SCHEMA_INVALID
details: { classification, declaredVersion, issues[] }
```

检查器异常：

```text
500 BAZI_CONSISTENCY_FAILED
```

该路由使用独立 JSON parser：

```text
/api/bazi/consistency → 512kb
其他路由保持 16kb
```

原因：历史 chart 含大运/流年/流月等字段，通常超过 16kb；不能为了本接口放大所有 API 的请求体限制。

不调用：

- chart 重新排盘
- AI interpret
- 数据库
- 历史写回

---

## 4. 前端展示

新增独立“一致性检查”区域，仅历史模式显示；新排盘不显示。

状态映射：

| 检查器 status | 页面 |
|---|---|
| ok | 检查通过 |
| warnings | 存在警告 |
| inconsistent | 存在不一致 |
| insufficient | 数据不足，无法充分检查 |
| API 异常 | 检查失败 |

展示：

- 状态徽标
- 摘要
- 问题数、警告数、检查来源数
- 可折叠诊断问题

检查失败时：

- 明确显示“检查失败”
- 原始历史结果继续显示
- 不会伪装成“检查通过”
- 不写回、不删除、不重算

Schema 拒绝时：

- 维持原有错误
- 不请求一致性接口
- 不渲染结果

---

## 5. 自动化测试

新增 API 测试：

- 当前记录：Schema current，content ok
- 日主被篡改：Schema current，content inconsistent
- 未来版本：422，先 Schema 拒绝
- 非法请求：422，Schema 拒绝

测试结果：

```text
Test Files  55 passed (55)
Tests       337 passed (337)

pnpm verify        0
pnpm data:validate 0
```

全量测试中，其他 API 的 16kb 大小限制测试仍通过。

---

## 6. 真实浏览器验证

隔离 context 测试数据。

### 完整记录

- 请求：`POST /api/bazi/consistency`
- 页面：检查通过
- 摘要：所有已检查的结构化结果一致
- 结果正常显示

### 内容不一致

篡改日主：

- 请求：`POST /api/bazi/consistency`
- 页面：存在不一致
- 问题数 2
- 原始排盘仍显示

### 未知时柱

- 页面：存在警告
- 警告数 1
- 原始结果保留

### 旧记录缺后续字段

- Schema safe
- 页面：数据不足，无法充分检查
- 警告 6
- 缺失区域继续显示占位

### Schema 拒绝

未来版本和损坏记录：

- Schema 守卫拦截
- 不请求一致性接口
- 不渲染结果
- 不更新 current id

### 检查器/API 失败

拦截 `/api/bazi/consistency` 返回 500：

- 页面：检查失败
- 原始历史结果保留
- 历史数组不变

### 请求隔离

历史详情只产生：

```text
POST /api/bazi/consistency
GET /api/health
```

没有：

```text
POST /api/bazi/chart
POST /api/bazi/interpret
```

### 历史只读

- 读取前后历史 JSON 一致
- 刷新后仍一致

### 视口

| 视口 | scrollWidth | clientWidth |
|---|---:|---:|
| 360×800 | 345 | 345 |
| 390×844 | 375 | 375 |
| 430×932 | 415 | 415 |
| 1366×768 | 1351 | 1351 |

未出现横向溢出或内容遮挡。

截图：

- [一致性检查](stage31/consistency.png)
- [检查失败隔离](stage31/consistency-failure.png)

---

## 7. 修改文件

新增：

```text
apps/api/src/routes/bazi.ts 中的 createBaziConsistencyRouter
apps/api/src/app.ts 路由级 body parser
apps/web/pages/bazi.html 诊断区域
apps/web/src/pages/bazi.js 诊断请求与展示
apps/web/styles/bazi.css 诊断样式
tests/api/bazi-api.test.ts 4 个新测试
```

未修改：

- `shared/bazi-schema.js` 规则
- 阶段 27 检查器逻辑
- 命理算法/权重/阈值
- 存储键
- 历史记录
- 个人资料
- 易经、塔罗
- 数据库

---

## 8. 数据保护与端口

- 真实 profile 的 Bazi 历史仍为 0 条
- 未清空/重建 localStorage
- 未批量补版本
- 未写回诊断结果
- 未触发重新排盘或 AI
- `data/iching/v1`：12/12 未变

```text
3100 running
3101 running
3110 running
```

---

## 9. 未覆盖与限制

- 真实 Bazi 历史 0 条，未验证真实用户记录。
- 未做批量历史诊断。
- 未新增诊断缓存；每次历史详情即时请求。
- 一致性接口仅本地使用，未做认证/限流设计；当前产品为本地单用户。
- 检查器异常路径通过 API 500 和前端拦截验证，没有人为让检查器自身崩溃。
- 未执行并发压力测试。

---

## 10. Git

本阶段提交在报告提交后补充。


- `0fd1d90 feat(bazi): attach read-only consistency diagnostics to history`
