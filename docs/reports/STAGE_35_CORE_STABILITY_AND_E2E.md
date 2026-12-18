# 阶段 35：核心流程稳定性修复与浏览器 E2E 自动化报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`e7b0060 docs: record stage34 acceptance report`**  
**结论：完成八字 JSON 解析稳定性加固、易经/塔罗历史刷新复开验证，并建立可重复运行的 8 场景浏览器 E2E。真实本地模型 5/5 次八字解读成功，聊天八字 1/1 成功；E2E 8/8 通过。**

---

## 1. 八字 AI 输出稳定性

### 1.1 现状检查

阶段 34 已把提示词从约 25,285 字符压缩到约 1,240 字符，并禁止回显；但解析器仍只有：

- 简单代码块剥离
- 第一个 `{` 到最后一个 `}`
- 单一错误码 `BAZI_MODEL_OUTPUT_INVALID`

无法区分空输出、截断、JSON 语法错误、业务字段缺失。

### 1.2 本轮改动

`modules/bazi/errors.ts` 新增稳定错误码：

```text
BAZI_MODEL_EMPTY_OUTPUT
BAZI_MODEL_JSON_INVALID
BAZI_MODEL_TRUNCATED
BAZI_MODEL_FIELDS_MISSING
```

保留：

```text
BAZI_MODEL_OUTPUT_INVALID   （业务矛盾，如日主/缺时柱矛盾）
```

`modules/bazi/service.ts`：

- 新增 `extractJsonObject()`：
  - 扫描花括号，识别字符串与转义
  - 支持前后有说明文字
  - 支持 Markdown 代码块
  - JSON 未闭合 → `BAZI_MODEL_TRUNCATED`
  - 完全没有对象 → `BAZI_MODEL_JSON_INVALID`
- 空内容 → `BAZI_MODEL_EMPTY_OUTPUT`
- 缺字段/字段类型错误 → `BAZI_MODEL_FIELDS_MISSING`
- 仍只允许一次有界重试，不无限重试
- 最多重试后仍失败，按具体错误返回，不把原文当成功

### 1.3 新增单元测试

`tests/unit/bazi-service.test.ts` 覆盖：

- 正常 JSON
- Markdown 代码块包裹
- JSON 前后有说明文字
- 截断输出
- 空输出
- 非 JSON 文本
- 缺失业务字段
- 错误码分类
- 有界重试次数

测试结果：

```text
bazi-service.test.ts  8 passed
```

### 1.4 真实模型重复调用

命令：

```bash
pnpm e2e:model
```

环境：

```text
Ollama 11434
qwen2.5:7b
```

结果：

```text
runs = 5
ok = 5
fail = 0
```

耗时：

```text
1: 28,032ms
2: 18,494ms
3: 23,985ms
4: 22,133ms
5: 26,225ms
```

聊天八字真实调用：

```text
status = 200
agent = bazi
model = qwen2.5:7b
wallMs = 27,563
chart = 真实排盘
```

结论：

- 本轮 6 次真实调用（5 次 interpret + 1 次 chat）全部成功。
- 这不是“已彻底解决”的证明；只是当前环境 6/6 成功。
- 剩余风险：本地 7B 仍可能在更长输出/不同输入下返回异常 JSON；现在会被明确分类，不会伪装成功。

---

## 2. 易经历史刷新复开

真实页面 E2E 场景：

1. 打开 `iching.html`
2. 输入问题
3. 点击“起卦测算”
4. 等待真实 `/api/iching/cast/random` 返回
5. 等待历史写入 `yj_cast_history_v1`
6. 等待 AI 字段写入（本 E2E 用固定 AI fixture，避免耗时模型调用）
7. 刷新页面
8. 页面通过 `yj_current_cast_v1` 自动恢复
9. 对比本卦名和历史 JSON

结果：

```text
[PASS] I Ching cast and history reopen
```

验证内容：

- 真实起卦结果保存
- 刷新后本卦名一致
- 历史 JSON 一致
- current cast id 恢复

**注意：AI 部分使用固定 fixture，不冒充真实模型调用。**

---

## 3. 塔罗历史刷新复开

E2E 场景：

1. 打开 `tarot.html`
2. 输入问题
3. 点击“抽三张牌”
4. 等待真实 `/api/tarot/draw`
5. 等待 URL 带 `?draw=`
6. 读取 `yj_tarot_history_v1`
7. 刷新页面
8. 对比牌面、问题、历史 JSON

结果：

```text
[PASS] Tarot draw and history reopen
```

验证内容：

- 真实抽牌结果保存
- 刷新后问题和牌面恢复
- 历史 JSON 一致

---

## 4. 浏览器 E2E 自动化

### 4.1 方案

项目原先没有浏览器测试依赖。

新增最小依赖：

```text
playwright-core@1.55.0
```

使用本机 Chrome：

```text
C:\Program Files\Google\Chrome\Application\chrome.exe
```

可通过 `CHROME_PATH` 覆盖。

没有引入 `@playwright/test` 第二套框架；E2E 为独立 Node 脚本：

```text
scripts/e2e/product-e2e.mjs
scripts/e2e/bazi-model-stability.mjs
```

npm scripts：

```bash
pnpm e2e
pnpm e2e:model
```

### 4.2 覆盖场景

```text
1. 易经起卦 + 历史刷新复开
2. 塔罗抽牌 + 历史刷新复开
3. 八字排盘 + 历史刷新 + 一致性诊断
4. 改个人资料不改 Bazi 历史
5. 八字 AI 失败时保留排盘
6. 主 Agent 八字路由（无模型）
7. 未实现术数拦截
8. 普通聊天 UI（固定响应）
9. Chat API 失败提示
10. 7 个入口 × 4 个视口的横向溢出检查
```

### 4.3 真实/模拟分离

真实：

- 易经起卦
- 塔罗抽牌
- 八字排盘
- Bazi 一致性诊断
- 历史存储/刷新
- 个人资料
- 规则路由 / 未实现拦截
- 响应式布局

模拟：

- 易经 AI 响应（固定 fixture）
- 普通聊天响应（固定 fixture）
- 八字 AI 失败（HTTP 503 注入）

固定 fixture 已在测试代码中标注，报告不把它当作真实 AI 成功。

### 4.4 运行结果

```text
[PASS] I Ching cast and history reopen
[PASS] Tarot draw and history reopen
[PASS] Bazi chart, history, consistency and profile isolation
[PASS] Bazi AI failure preserves chart
[PASS] Main Agent routing without model calls
[PASS] Main Agent normal response UI (fixed fixture)
[PASS] Chat API failure is visible
[PASS] Responsive entry layouts

E2E result: 8 passed, 0 failed
```

---

## 5. 数据保护与清理

- E2E 每个场景使用独立 `browser.newContext()`
- 关闭 context 即清理隔离 localStorage
- 未操作默认用户 profile
- 未迁移/重算历史
- 未修改 `data/iching/v1`

默认浏览器 profile 最终：

```text
yj_bazi_history_v1 = null
yj_bazi_current_v1 = null
yj_tarot_history_v1 = []
yj_cast_history_v1 = []
```

真实 Bazi 历史仍为 0 条。

---

## 6. 测试结果

```text
Test Files  57 passed (57)
Tests       353 passed (353)

pnpm verify        0
pnpm data:validate 0
pnpm e2e           8 passed / 0 failed
pnpm e2e:model     5 passed / 0 failed
```

---

## 7. 修改文件

修改：

```text
modules/bazi/errors.ts         错误码分类
modules/bazi/service.ts        JSON 提取/解析/错误分类
tests/unit/bazi-service.test.ts 新增 3 组解析稳定性测试
package.json                   e2e 脚本
pnpm-lock.yaml                 playwright-core
eslint.config.js               E2E 脚本 browser globals
```

新增：

```text
scripts/e2e/product-e2e.mjs
scripts/e2e/bazi-model-stability.mjs
```

未修改：

- 命理算法/权重/阈值
- 历史存储结构
- 页面业务逻辑
- 数据库
- 数据文件

---

## 8. 端口与模型

```text
3100 API running
3101 Web running
3110 demo running
11434 Ollama running
qwen2.5:7b
```

未调用付费远程模型。

---

## 9. 未解决与限制

1. **真实模型稳定性样本仍有限**  
   5 次 interpret + 1 次 chat 全成功，但不能保证所有输入下 7B 都稳定。

2. **E2E AI 部分是固定 fixture**  
   易经 AI/普通聊天 AI 使用固定响应；真实模型由 `e2e:model` 单独验证。

3. **真实用户历史为 0**  
   未验证真实用户数据。

4. **E2E 依赖本机 Chrome 路径**  
   已支持 `CHROME_PATH`，但未配置 CI runner。

5. **没有正式 CI 集成**  
   `pnpm e2e` 需先确保 3100/3101 服务运行。

6. **只有 qwen2.5:7b**  
   3B 槽位实际也使用 7B。

---

## 10. Git

本阶段提交在报告提交后补充。


- `912cbd8 fix: stabilize bazi json parsing and add e2e suite`
