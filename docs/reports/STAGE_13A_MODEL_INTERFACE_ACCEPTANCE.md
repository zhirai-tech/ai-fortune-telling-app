# 阶段 13A：通用模型接口与局域网 / 远程 API 验收

**验收时间：2026-10-27 20:11–20:16（Europe/Berlin）**  
**项目：`E:/yijing-agent`**  
**分支：`main`**  
**基线：`8c50160 docs: record stage12 final acceptance report`**  
**结论：局域网兼容接口已真实通过；远程 API 因无授权测试凭据未验证。整体为有条件通过，不能宣称“局域网 + 远程”均已通过。**

---

## 1. 检查结果

### 当前配置

- API Base URL：`http://192.168.41.119:11434/v1`（局域网地址）
- API Key：未配置
- Model 3B：`qwen2.5:3b`
- Model 7B：`qwen2.5:7b`
- Timeout：`180000ms`
- Ollama 实际在线：3B / 7B
- 当前没有可用的远程 API Key；环境变量中没有已授权的远程凭据

### 模型网关

`infrastructure/src/ai/model-gateway.ts`：

- 统一读取 `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL_3B` / `AI_MODEL_7B` / `AI_TIMEOUT_MS`
- 统一构造 OpenAI-compatible client
- 易经、聊天、今日运势、决策四个服务共用同一 Gateway
- 3B/7B 优先级和各业务降级逻辑未改

### 实际请求逻辑

- 请求路径：`${AI_BASE_URL}/chat/completions`
- 鉴权：有 `AI_API_KEY` 时发送 `Authorization: Bearer ...`
- 请求体：`model`、`messages`、`temperature`、`max_tokens`、`response_format`（按业务）
- 响应解析：`choices[0].message.content`、`model`、`usage`
- 超时：AbortController
- 无硬编码 OpenAI/DeepSeek/OpenRouter/Ollama 供应商 URL 或密钥
- 修改 env 后需要重启 API；Gateway 是进程级单例

### 本次必要修复

1. **HTTP 错误分类**
   - 401/403 → `MODEL_AUTH_ERROR`
   - 404 → `MODEL_NOT_FOUND`
   - 429 → `MODEL_RATE_LIMITED`
   - 其他 → `MODEL_HTTP_ERROR`
   - 保留 `httpStatus` 详情；不返回远程响应体中的敏感内容。
2. **响应模型别名兼容**
   - 允许服务商返回 `requested-model-2026-01-01` 这类快照后缀。
   - 仍然拒绝完全不同的模型 ID。
3. **前端错误文案**
   - 增加鉴权失败、模型/路径不存在、限流/额度不足提示。
4. **API Key 测试**
   - 增加 Bearer header 单元测试。
   - 没有修改业务提示词、历史、追问、降级逻辑。

---

## 2. 局域网 API 真实验收

真实请求，不使用 Mock：

- endpoint：`http://192.168.41.119:11434/v1`（非 loopback LAN 地址）
- 页面：`http://127.0.0.1:3101/pages/iching.html`
- 浏览器真实起卦
- 自动 AI 使用 `qwen2.5:7b`
- 页面成功生成 AI 解读
- 无 console/page errors

结果：

- 起卦：水天需
- AI：自动解读已生成
- 记录写入隔离 context
- 截图：[LAN 浏览器结果](stage13a/lan-browser.png)

构建重启后补充 API 请求：

- 直连 3100 `/api/iching/interpret`
- 模型：`qwen2.5:3b`
- 耗时：**7.2s**
- HTTP 200
- 返回卦象正确

结论：**局域网 OpenAI 兼容接口真实验收通过。**

---

## 3. 远程 API 验收

**未验证。**

原因：

- 当前环境没有远程 API Key 或授权测试额度
- 未调用任何付费远程模型
- 未使用 Ollama 的远程 cloud 模型避免产生未授权费用

已验证的通用能力（不等同于远程真实调用）：

- Base URL 可配置
- API Key 可选 Bearer
- 模型 ID 可配置
- 响应模型别名兼容
- 401/404/429 分类
- 本地模拟 OpenAI-compatible 401 fixture：返回 `MODEL_AUTH_ERROR`
- 单元测试覆盖 API key header 和别名

未宣称远程提供商已实际验收。正式远程验收需要：

```text
AI_BASE_URL=<provider base including /v1>
AI_API_KEY=<authorized key>
AI_MODEL_3B=<provider model>
AI_MODEL_7B=<provider model>
AI_TIMEOUT_MS=<timeout>
```

然后重启 API，验证 health、一次真实聊天、一次易经 AI 解读，并确认没有额外费用。

---

## 4. 失败场景验证

| 场景               | 方式                                             | 结果                                |
| ------------------ | ------------------------------------------------ | ----------------------------------- |
| 错误 API Key       | 本地隔离 OpenAI-compatible 401 fixture（非远程） | `MODEL_AUTH_ERROR`，HTTP 401 分类   |
| 错误模型 ID        | 隔离 API，LAN Ollama                             | `MODEL_NOT_FOUND`，HTTP 404         |
| 不可达地址         | 阶段 12 隔离不可达 API                           | `MODEL_UNAVAILABLE` / 503，页面提示 |
| 超时               | 阶段 12 隔离 hanging server + timeout            | `MODEL_TIMEOUT`，加载结束           |
| 空内容             | 阶段 12 隔离 fake model                          | `MODEL_OUTPUT_INVALID`，页面拒绝    |
| 非法 JSON          | 阶段 12 隔离 fake model                          | `MODEL_OUTPUT_INVALID`，页面拒绝    |
| 未配置             | 阶段 12 无模型进程                               | AI 禁用，聊天明确失败               |
| 快速重复提交       | 阶段 12 真实聊天                                 | 1 次请求                            |
| 响应模型快照别名   | 单元测试                                         | 接受                                |
| 完全错误的响应模型 | 单元测试                                         | 拒绝 `MODEL_ID_MISMATCH`            |

说明：

- 错误 Key 测试使用本地 401 fixture，不是远程服务商真实 401。
- 真实远程 API Key 场景未验证。
- 局域网不可达、超时、空内容、非法内容复用阶段 12 的隔离真实服务证据，本阶段没有重新停止 Ollama。

---

## 5. 修改文件

- `modules/iching/agent/errors.ts`
  - 新增 `MODEL_AUTH_ERROR`、`MODEL_NOT_FOUND`、`MODEL_RATE_LIMITED`
- `modules/iching/agent/model-client.ts`
  - HTTP 状态分类
  - 响应模型快照别名兼容
  - 使用实际响应 model
- `apps/web/src/pages/iching.js`
  - 新增错误文案
- `tests/agent/model-client.test.ts`
  - 401/403/404/429
  - 模型别名
  - API Key Bearer

---

## 6. 自动化测试

```text
Test Files  34 passed (34)
Tests       191 passed (191)
```

`pnpm verify` 0，`pnpm data:validate` 0。

无失败项，无跳过项。

---

## 7. 数据与服务保护

- `data/iching/v1`：12/12 未变
- 外部数据集目录未访问/修改
- 主 3101 localStorage 未被阶段 13A 测试写入
- 3100 / 3101 / 3110 仍在运行
- 未调用付费模型
- 隔离测试进程已关闭，临时脚本已删除

主数据基线：

```text
castHistory 0
currentCast null
castFavorites 1
decisionFavorites 1
decisionLikes 2
decisionRecords 2
chatSessions 2
```

---

## 8. 剩余风险

1. **远程 API 未验证**：没有授权 Key/额度；不能宣称远程接入通过。
2. **真实厂商兼容差异未验证**：不同服务商可能使用不同参数名、响应格式、模型别名、限流/计费策略。
3. **API Key 错误测试是本地 401 fixture**，不是远程厂商真实 401。
4. **Base URL 必须包含正确的 API 前缀**（通常是 `/v1`）；当前代码只追加 `/chat/completions`，不会猜测供应商路径。
5. **模型别名规则为前缀兼容**；若服务商返回完全不同的别名，仍需配置实际模型名。
6. **无实时模型探针**：health 表示配置状态，不保证远程端点当前可达。

---

## 9. 最终结论

- **局域网 API：通过（真实请求）**
- **远程 API：未验证（无授权凭据）**
- **通用网关：通过配置检查与协议/错误测试**
- **整体：有条件通过；未达到“局域网和远程均验收通过”的标准**

后续若要完成远程验收，需要提供授权的远程 Base URL、API Key、实际模型 ID 和测试额度，在不产生未授权费用的前提下执行同样流程。

## 10. Git 提交

- `cb8afb5 feat(ai): support generic model endpoints and classify transport errors`
