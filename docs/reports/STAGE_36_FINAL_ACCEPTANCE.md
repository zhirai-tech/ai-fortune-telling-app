# 阶段 36：发布前整体验收与问题收口报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**  
**基线：`9fbd744 docs: record stage35 stability and e2e report`**

---

## 验收结论

**可以继续作为本地个人产品使用。**

核心流程已完成真实页面/API 回归，数据保护、历史兼容、异常提示和固定端口均通过。当前**不具备公开部署条件**：没有身份认证、限流、服务暴露控制、生产监控和密钥管理方案。

因此结论属于：

> **已具备本地个人使用条件；公开部署仍有明确前置条件。**

---

## 1. 实际执行命令与结果

| 命令 | 结果 |
|---|---|
| `pnpm verify` | 0 |
| `pnpm data:validate` | 0 |
| `pnpm test` | 57 files / 353 tests passed |
| `pnpm e2e` | 8 passed / 0 failed |
| `pnpm e2e:model`（阶段 36 额外 3 次） | 3 passed / 0 failed |

本轮没有跳过、删除或放宽失败测试。

---

## 2. 核心业务流程

| 流程 | 结果 | 依据 |
|---|---|---|
| 易经起卦、展示、历史、刷新恢复 | 通过 | E2E 真实起卦 + 历史刷新复开 |
| 八字排盘、结构化分析、历史、诊断 | 通过 | 真实排盘 + 一致性诊断 + 刷新 |
| 塔罗抽牌、展示、历史、刷新恢复 | 通过 | 真实抽牌 + URL 刷新复开 |
| 主 Agent 普通聊天 | 通过 | 真实 qwen2.5:7b 返回 |
| 明确八字路由 | 通过 | 真实排盘；图表模型后续调用 |
| 明确塔罗/易经路由 | 通过 | 阶段 34/35 实际验证 |
| 未实现算法拦截 | 通过 | E2E 紫微 guard，不伪造命盘 |
| 模型失败保留结果 | 通过 | E2E 注入 503，排盘仍在 |
| 个人资料修改不改历史 | 通过 | E2E 前后历史 JSON 完全一致 |
| 手机/桌面布局 | 通过 | 7 入口 × 4 视口无横向溢出 |

---

## 3. 真实模型测试

### 阶段 36 额外测试

环境：

```text
Ollama 11434
qwen2.5:7b
```

命令：

```bash
BAZI_STABILITY_RUNS=3 pnpm e2e:model
```

结果：

```text
runs = 3
ok = 3
fail = 0
```

耗时：

```text
56,666ms
10,395ms
20,672ms
```

### 阶段 35 已完成的真实调用

```text
Bazi interpret 5/5 成功
聊天八字 1/1 成功
普通聊天 1/1 成功（本轮 2,029ms）
```

累计：

```text
Bazi interpret 8/8
聊天八字 1/1
普通聊天 1/1
```

本轮没有观察到失败。

### 异常边界

- 截断输出、空输出、非法 JSON、缺失字段：单元测试覆盖，返回明确错误码
- 模型 503：E2E 注入并验证页面保留 Bazi 排盘
- 模型超时：没有真实触发本轮测试
- 本机没有 `qwen2.5:3b`，3B 槽位实际使用 7B；未声称 3B 已验证

---

## 4. 真实、固定 fixture 与模拟的区分

### 真实

- 易经起卦 `/api/iching/cast/random`
- 塔罗抽牌 `/api/tarot/draw`
- 八字排盘 `/api/bazi/chart`
- 八字一致性检查
- 历史 localStorage 保存/刷新恢复
- 个人资料保存
- 普通聊天真实模型
- 八字真实模型
- 路由与未实现拦截

### 固定 fixture

- E2E 易经 AI 结果
- E2E 普通聊天结果

固定 fixture 只验证 UI 和历史恢复，不作为真实 AI 成功证据。

### 模拟异常

- E2E 注入 Bazi `/api/bazi/interpret` 503
- E2E 注入 Chat `/api/chat` 503

---

## 5. 数据与历史保护

- `data/iching/v1`：12/12 未变
- 未清空/重建 localStorage
- 未迁移/重算 Bazi 历史
- E2E 使用独立浏览器 context，关闭即清理
- 默认 profile 未被 E2E 写入
- 真实 Bazi 历史仍为 0 条

历史兼容：

- Schema 守卫仍拦截未来版本/损坏记录
- 旧记录缺字段显示占位
- 一致性诊断仍为只读
- 刷新历史不触发 `/api/bazi/chart`

---

## 6. 启动、配置与文档

检查发现 README 和 `.env.example` 已明显落后于实际产品：

- README 仍写 Stage 3
- 错误声称 Tarot/BaZi 未实现
- 缺少 3110 demo、E2E 命令和 Chrome 前置
- `.env.example` 暗示 API 会自动加载 `.env`，实际只读取 process env

### 已修复

`README.md`：

- 当前功能状态更新到 Stage 36
- 增加 Bazi/Tarot/一致性/E2E 说明
- 增加 `pnpm e2e`、`pnpm e2e:model` 前置条件
- 增加 3110 demo 启动方式
- 增加本地模型配置示例
- 增加常见启动/模型失败排查
- 修正“未实现”清单

`.env.example`：

- 明确只作参考，API 不自动加载 `.env`
- 增加本地 Ollama 示例
- 说明 3B 缺失时可用 7B 双槽位测试，但不能声称验证 3B

这是本轮唯一修改的文件类型（文档/示例配置），没有修改业务代码。

---

## 7. 启动与运行状态

```text
Node.js >= 24
pnpm 10.32.1
3100 API running
3101 Web running
3110 demo running
11434 Ollama running
```

健康检查：

```text
GET /api/health → ok
```

Demo：

```text
GET http://127.0.0.1:3110/ → 200
```

启动命令：

```bash
pnpm install
pnpm build
pnpm start          # API 3100
pnpm web            # Web 3101
$env:WEB_PORT=3110
pnpm web            # demo 3110
```

---

## 8. 安全与敏感信息

已扫描工作区：

- 无 GitHub token
- 无私钥
- 无 API key
- 无硬编码局域网模型地址

报告不输出任何密钥原文。

公开部署仍缺：

- 身份认证
- API 限流
- TLS/反向代理
- 密钥管理/轮换
- 生产监控与备份
- 多用户数据隔离

因此**不得声称已通过公开部署安全验收**。

---

## 9. 风险分级

### P0

**无。**

未发现核心流程无法完成、历史被覆盖、数据被破坏或用户数据泄露。

### P1

**P1-1 启动文档与 `.env` 说明过期** — 已修复。

- 影响新环境使用者
- 已更新 README 和 `.env.example`
- 未改业务代码

### P2

1. `/api/health` 只反映配置可用性，不是实时模型生成探测。
2. 本机只有 `qwen2.5:7b`；3B 未验证。
3. E2E 使用本机 Chrome 路径，未接入 CI。
4. 真实用户历史为 0，未验证真实用户数据。
5. E2E 的 AI 部分是固定 fixture；真实模型由独立命令验证。
6. 本地 7B 仍有波动风险；8/8 不是永久稳定性证明。
7. 未做公开部署的认证、限流、TLS、监控和备份。
8. 视觉只验证了无横向溢出，未做完整截图回归。

以上 P2 不阻断本地个人使用，未扩大范围修复。

---

## 10. 未验证事项

- 新机器从零安装后的完整启动流程
- 真实用户历史（0 条）
- 真实模型超时
- 3B 模型
- 公开部署环境
- 多用户并发
- 长时间运行稳定性
- 完整视觉截图回归
- E2E 在 CI runner 上的运行

---

## 11. 修改文件

```text
README.md
.env.example
```

未修改：

- 命理算法/权重/阈值
- 数据库结构
- 历史数据
- 页面业务逻辑
- 测试断言
- 受保护目录

---

## 12. Git

本阶段提交在报告提交后补充。


- `6bfa88c docs: finalize local release acceptance and runbook`
