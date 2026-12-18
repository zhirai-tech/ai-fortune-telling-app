# 3100 API 安全更新与引文修复生效验收

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**

---

## 1. 重启前检查

Git：

```text
HEAD bde9f73 docs: record iching quote validation fix
修复提交 d4289d6 fix(iching): accept single-character shorthand quotes and names
工作区：干净
```

旧 API：

```text
PID: 15864
启动时间: 2026-10-28 11:55:36
命令: "C:\Program Files\nodejs\node.exe" dist/apps/api/src/main.js
端口: 3100
```

检查结果：

- 3100 只由该项目 API 进程监听
- 没有匹配到对应的 Windows 服务
- 没有发现自动重启管理器或 Scheduled Task
- 旧进程是普通 `node dist/apps/api/src/main.js`，不是系统服务
- 项目没有自动加载 `.env`；启动环境由进程环境变量提供
- API 不使用持久数据库连接；本阶段不会清空、重建或迁移用户数据
- 易经、八字、塔罗、决策业务数据在浏览器 localStorage；重启 API 不会删除

---

## 2. 安全更新

按同端口顺序更新：

1. 停止旧 PID `15864`
2. 等待 3100 释放
3. 确认没有残留 3100 监听进程
4. 使用原有启动入口启动新实例
5. 新实例监听 3100

新 API：

```text
PID: 29760
启动时间: 2026-10-28 16:35:13
工作目录: E:\yijing-agent
命令: "C:\Program Files\nodejs\node.exe" dist/apps/api/src/main.js
端口: 3100
```

启动环境：

```text
PORT=3100
APP_NAME=yijing-agent
AI_PROVIDER=local-ollama
AI_BASE_URL=http://127.0.0.1:11434/v1
AI_MODEL_3B=qwen2.5:7b
AI_MODEL_7B=qwen2.5:7b
AI_TIMEOUT_MS=120000
```

没有启动第二个 API，没有切换端口。

日志：

```text
tests/.tmp/api-runtime.log
[yijing-agent] listening on http://127.0.0.1:3100 (api stage)
[model] iching.interpret model=qwen2.5:7b status=ok elapsedMs=22878
[model] iching.interpret model=qwen2.5:7b status=ok elapsedMs=15609
```

错误日志为空。

---

## 3. 实际运行的构建产物

构建产物：

```text
E:\yijing-agent\dist\modules\iching\agent\validation.js
LastWriteTime: 2026-10-28 16:10:34
SHA-256: 0BC9EF7849364DE1FA5C12275877E3538956D41B14660CEAD3984B1C4D03CDCB
```

已确认产物包含：

- 单字引号匹配：`‘([^’]{1,80})’`
- 主卦/变卦简称允许：`item.nameShort`
- 伪造引文仍会校验失败

API 没有版本查询接口，因此通过以下三项联合确认新代码生效：

1. 新进程启动时间晚于修复构建
2. 运行入口明确指向当前 `dist`
3. 实际引文回归通过

---

## 4. 运行时验证

### 健康检查

```text
GET /api/health → 200
interpretationAvailable: true
interpretationConfigured: true
models: 3b=qwen2.5:7b, 7b=qwen2.5:7b
```

### 普通易经 API

```text
GET /api/iching/hexagrams/1 → 200
乾为天
```

### 真实失败样本回归

使用之前失败的同一组：

```text
问题：我应该继续坚持当前的项目吗？
卦象：山地剥 → 水地比
变爻：六五、上九
模型：qwen2.5:7b
```

实际 API 结果：

```text
POST /api/iching/interpret
HTTP 200
耗时：22.9 秒
主卦：山地剥
模型：qwen2.5:7b
```

模型实际输出仍使用：

```text
‘剥’卦 / ‘比’卦
```

这次不再返回 `MODEL_UNSUPPORTED_QUOTE`，说明单字简称与引号修复已在 3100 运行时生效。

### 伪造引文拒绝

通过新 `dist` 的同一校验服务注入：

```text
模型声称‘不存在的原文’。
```

结果：

```text
MODEL_UNSUPPORTED_QUOTE
details: ["不存在的原文"]
```

严格校验没有关闭。

### 前端真实起卦

真实浏览器打开 3101：

```text
问题：运行时验收：近期工作方向适合继续还是调整？
起卦：15 秒左右
真实模型自动解读：总计约 31.1 秒
结果：解读已生成
AI 标签页：有完整内容
主卦：泽火革
```

页面没有校验错误；自动解读正常显示。

---

## 5. 更新前后状态

| 项 | 更新前 | 更新后 |
|---|---|---|
| API PID | 15864 | 29760 |
| API 端口 | 3100 | 3100 |
| 启动命令 | node dist/apps/api/src/main.js | 同 |
| Web 3101 | 22152 | 22152 |
| Demo 3110 | 30300 | 30300 |
| Ollama 11434 | 29576 | 29576 |
| 引文失败样本 | 旧进程旧校验器 | 200 通过 |
| 伪造引文 | 拒绝 | 仍拒绝 |

没有重启或停止 Web、Demo、Ollama。

---

## 6. 测试结果

```text
pnpm test          57 files / 356 tests passed
pnpm verify        0
pnpm data:validate 0
pnpm e2e           11 passed / 0 failed
pnpm build         0
```

数据保护：

```text
data/iching/v1 = 12/12 未变
未修改 E:/易经AI算命/yijing_dataset
未修改 E:/archive/yijing_dataset_2026-10-25
未清空、重建或迁移历史
```

API 重启会丢失其内存中的临时排盘/会话缓存，这是运行进程特性；浏览器本地历史、收藏和个人资料未受影响。

---

## 7. 未解决

- API 没有显式版本接口，只能通过构建产物、启动时间和行为联合确认
- 模型仍可能生成其他真正不合法的引文；该情况继续拒绝
- API 重启前进行的未完成内存会话会失效，浏览器历史不受影响

---

## 8. Git

- `7cbb8de docs: record iching runtime activation`

本阶段只更新运行服务并新增本报告，没有重复提交引文修复。
