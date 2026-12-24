# AI Fortune Telling App

I Ching and BaZi charting web app with AI interpretations.

<p>
  <a href="https://zhirai.cloud/#work/ai-fortune-telling-app"><img src="https://img.shields.io/badge/project-zhirai.cloud-0b7285" alt="project"></a>
  <img src="https://img.shields.io/badge/license-MIT-868e96" alt="license">
  <img src="https://img.shields.io/badge/access-free-1971c2" alt="access">
</p>

> Project page: https://zhirai.cloud/#work/ai-fortune-telling-app · [Releases](https://github.com/zhirai-tech/ai-fortune-telling-app/releases) · [中文文档](README.zh-CN.md)

Charting and interpretation are separated: the chart follows traditional rules, the reading comes from AI, either a cloud model or a local Ollama.

React + Vite on the frontend, AI through Supabase Edge Functions.

![AI Fortune Telling App](docs/reports/stage15/bazi-desktop.png)

## Features

- Liuyao / BaZi charting and interpretation
- Works with a local OpenAI-compatible service (Ollama)
- Multi-turn follow-up sessions
- End-to-end test scripts included

## Requirements

| Item | Requirement |
| --- | --- |
| Platforms | Web / Node.js 24+ |
| Stack | React / Vite / Supabase / TypeScript |
| Node.js | >= 24 |
| pnpm | 10.32.1 (see the packageManager field) |
| Git | Required |
| Optional | Local Ollama for readings and chat |
| E2E tests | Google Chrome or Chromium |

## Install

1. **Install dependencies**

   ```bash
   pnpm install
   ```

2. **exFAT disks** — pnpm's symlinked store is not supported on exFAT; the repository sets node-linker=hoisted in .npmrc, keep that file when cloning onto Windows or exFAT drives.

3. **Start** — Configure the environment variables described in the Run section of the repository README, then start the frontend.

## Usage

- Runs on: Web / Node.js 24+
- Configure the environment variables described in the Run section of the repository README, then start the frontend.

## FAQ

**Q: pnpm install fails on an exFAT drive?**

pnpm's symlinked store is not supported there. The repository works around it with node-linker=hoisted in .npmrc; keep that file.

**Q: Does it have to call a cloud model?**

No, it can use a local OpenAI-compatible service such as Ollama for both readings and chat.

## Changelog

| Version | Date |
| --- | --- |
| — | 2026-12-09 |
| — | 2026-11-22 |

Full history and assets: [Releases](https://github.com/zhirai-tech/ai-fortune-telling-app/releases).

## Known issues

- On exFAT drives keep `node-linker=hoisted` in `.npmrc`, otherwise `pnpm install` fails.

## License

MIT — see [LICENSE](LICENSE).

## Author & Contact

ZHIRAI Studio · <https://zhirai.cloud> · [All works](https://zhirai.cloud/#works)

## More documentation

- [STANDARD.md](STANDARD.md)
- [docs/architecture/baseline.md](docs/architecture/baseline.md)
- [docs/api/iching.md](docs/api/iching.md)
- [docs/api/daily-fortune.md](docs/api/daily-fortune.md)
