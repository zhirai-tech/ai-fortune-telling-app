# AI 算命应用

易经与八字排盘加 AI 解读的 Web 应用。

<p>
  <a href="https://zhirai.cloud/#work/ai-fortune-telling-app"><img src="https://img.shields.io/badge/project-zhirai.cloud-0b7285" alt="project"></a>
  <img src="https://img.shields.io/badge/license-MIT-868e96" alt="license">
  <img src="https://img.shields.io/badge/access-free-1971c2" alt="access">
</p>

> 项目主页：https://zhirai.cloud/#work/ai-fortune-telling-app · [更新记录](https://github.com/zhirai-tech/ai-fortune-telling-app/releases) · [English](README.md)

排盘和解读分开：盘面按传统规则算，解读交给 AI，可以接云端模型，也可以接本地 Ollama。

前端 React + Vite，AI 走 Supabase Edge Functions。

![AI 算命应用](docs/reports/stage15/bazi-desktop.png)

## 功能特性

- 六爻 / 八字排盘与解读
- 可接本地 OpenAI 兼容服务（Ollama）
- 多轮追问会话
- 带端到端测试脚本

## 环境要求

| 项 | 要求 |
| --- | --- |
| 支持平台 | Web / Node.js 24+ |
| 技术栈 | React / Vite / Supabase / TypeScript |
| Node.js | >= 24 |
| pnpm | 10.32.1（见 packageManager 字段） |
| Git | 需要 |
| 可选 | 本地 Ollama，用来做解读和聊天 |
| 端到端测试 | Google Chrome 或 Chromium |

## 安装

1. **装依赖**

   ```bash
   pnpm install
   ```

2. **exFAT 磁盘注意** — pnpm 默认的符号链接 store 在 exFAT 上不支持，仓库已经在 .npmrc 里设了 node-linker=hoisted，克隆到 Windows / exFAT 机器时别把 .npmrc 弄丢。

3. **启动** — 按仓库 README 的 Run 部分配好环境变量后启动前端。

## 使用

- 运行环境：Web / Node.js 24+
- 按仓库 README 的 Run 部分配好环境变量后启动前端。

## 常见问题

**Q：pnpm install 在 exFAT 盘上报错？**

pnpm 的符号链接 store 不被 exFAT 支持。仓库已经用 .npmrc 里的 node-linker=hoisted 绕开，保留这个文件就行。

**Q：一定要联网调模型吗？**

不一定，可以接本地 OpenAI 兼容服务（比如 Ollama），解读和聊天都走本地。

## 更新记录

| 版本 | 日期 | 内容 |
| --- | --- | --- |
| — | 2026-12-09 | 支持接本地 Ollama 做解读 |
| — | 2026-11-22 | 八字排盘规则校正 |

完整记录见 [Releases](https://github.com/zhirai-tech/ai-fortune-telling-app/releases)。

## 已知问题

- pnpm 在 exFAT 盘需要保留 .npmrc 里的 node-linker=hoisted

## 许可

MIT — see [LICENSE](LICENSE).

## 作者与联系

智睿工作室（ZHIRAI Studio）· <https://zhirai.cloud> · [全部作品](https://zhirai.cloud/#works)

## 更多文档

- [STANDARD.md](STANDARD.md)
- [docs/architecture/baseline.md](docs/architecture/baseline.md)
- [docs/api/iching.md](docs/api/iching.md)
- [docs/api/daily-fortune.md](docs/api/daily-fortune.md)
