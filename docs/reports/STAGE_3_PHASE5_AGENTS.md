# Stage 3 Phase 5：今日页头整理 + 多 Agent 路由骨架

**日期：2026-10-27**  
**状态：多 Agent 编排已落地为独立模块，算法工具仍待逐个接入。**

---

## 1. 今日页头部

顺序改为：

1. **今日运势**（主标题）
2. **27号 星期二**（中间小字）
3. **财富 · 健康 · 事业 · 爱情，四个维度看今天**（下面一小排）

已删除：

- 「易经 Agent」品牌头
- 「ZHIRAI」
- 「每日 00:00 更新」
- 「AI 生成」
- 「每日更新」
- 总览里的维度点名式写法

总览改成整体判断，不再逐项写“财富上、健康上、事业上、感情上”。

最底下保留一句：

> 仅供娱乐与自我反思，请勿作为现实决策、医疗、投资或法律依据。

## 2. 底部菜单

11 个页面全部加入同一套五栏底栏：

今日 / 测算 / 对话 / 决策 / 我的

包括历史、收藏、对话记录、设置、反馈；每页 active 状态正确。

## 3. 多 Agent

新增独立 Agent 模块：

```text
modules/agents/
  iching.ts       易经 Agent
  tarot.ts        塔罗 Agent
  astrology.ts    星座 Agent
  bazi.ts         八字 Agent
  ziwei.ts        紫微 Agent
  qimen.ts        奇门 Agent
  router.ts       主 Agent 路由
  prompt.ts       主 Agent 规则
  registry.ts
  types.ts
```

规则：

- 用户明确指定体系 → 用对应 Agent
- 消息中出现“塔罗 / 八字 / 紫微 / 奇门 / 起卦”等词 → 自动匹配
- 没有指定 → 主 Agent 随机选一个子 Agent
- 每个 Agent 有独立提示词、关键词、工具声明
- 回复里显示实际调用的 Agent 名称，例如「塔罗 Agent」

已实测：

```text
用户：帮我用塔罗看看这段关系。
返回：塔罗 Agent + 塔罗视角回复
```

这不是直接把多个提示词塞进一个 system prompt，而是每个 Agent 一个独立文件，由路由器选择。

## 4. 与开源项目的关系

开源参考已记录在：

[OPEN_SOURCE_AGENT_ALGORITHMS.md](OPEN_SOURCE_AGENT_ALGORITHMS.md)

原则：

- 不复制第三方源码
- 只参考接口、算法和数据结构
- 每个算法通过自己的 adapter 接入
- 保留许可证与第三方声明

## 5. 验证

- 127 个测试全部通过（新增 Agent 路由测试）
- `pnpm verify` 0
- 今日页 0 errors
- 对话页 0 errors
- 11 个页面底栏均为 5 项
- 数据 12/12 未变化
- 3100 / 3101 / 3110 正常

### 截图

- [今日页头部](stage3/29-today-clean-header.png)
- [通用底栏示例](stage3/30-universal-tabbar.png)

---

## 6. 仍待完成

1. 每个 Agent 真正调用自己的工具（起卦、抽牌、排盘）
2. 塔罗 78 张 / 三张牌阵
3. 八字、紫微、星座、奇门的 adapter
4. 主 Agent 对“没有指定时”的智能选择（当前是随机）
5. 对话历史与 Agent 结果打通

---

**结论：今日页头和通用底栏已修；Agent 从单提示词变成独立子 Agent + 主路由架构。第三方算法尚未复制，下一步逐个接 adapter。**
