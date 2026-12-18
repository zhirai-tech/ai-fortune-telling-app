[English](README.md) | **简体中文**

# AI 算命应用 · yijing-agent

本地优先的易经、八字与塔罗 Web 应用，可选接入本地 OpenAI 兼容模型进行解读。

这个仓库从独立的工程基线开始，不复用旧版应用代码或数据库。

## 已实现能力

- 三枚铜钱六次投掷（18 个币面）的起卦引擎，支持本卦、变卦、动爻、用九/用六
- 带来源与校验的易经知识数据，HTTP API 提供起卦、知识查询、解读与对话
- 八字四柱、藏干、五行统计、旺衰与喜用分析、大运/流年/流月
- 塔罗三张牌抽取、历史记录与本地模型解读（可选）
- 五标签 H5 应用：今日、测算、对话、决策、我的
- 决策分析：多轮澄清、方法匹配、本地规则兜底
- 本地模型通过 OpenAI 兼容协议接入；未配置模型时应用仍可启动，解读会明确提示未配置

## 环境要求

- Node.js **>= 24**
- pnpm **10.32.1**（见 `packageManager`）
- 可选：本地 OpenAI 兼容模型服务（例如 Ollama）
- 可选：Chrome/Chromium（用于浏览器 E2E）

## 安装与运行

```bash
pnpm install
pnpm build

# API（默认 3100）
pnpm start

# UI（默认 3101，代理 /api 到 API）
pnpm web
```

模型配置使用服务端环境变量（见 `.env.example`）。API **不会自动加载 `.env`**，请在 shell 或进程管理器中导出。未配置模型时 API 仍可运行，解释性内容会回退到明确的未配置提示；每日运势仍提供确定性基线。

## 验证

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm lint
```

本次公开更新前实测：`pnpm test` 56 个测试文件通过（354 项通过，2 项跳过），`pnpm typecheck` 与 `pnpm build` 通过。

## 许可

MIT License，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。第三方依赖仍适用其各自许可证。

## 作者与联系

**ZHIRAI · 智睿科技 · 独立开发者**

- 网站：[zhirai.cloud](https://zhirai.cloud)
- GitHub：[github.com/zhirai-tech](https://github.com/zhirai-tech)
- 邮箱：[xtang3125@gmail.com](mailto:xtang3125@gmail.com)
