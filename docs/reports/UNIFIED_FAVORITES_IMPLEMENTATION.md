# 全站收藏功能统一与补齐报告

**日期：2026-10-28**  
**项目：`E:/yijing-agent`**

---

## 1. 检查结论

原有实现：

- `yj_favorites_v1` 只存易经卦象，旧记录没有 `type`，也没有保存时间字段。
- `yj_decision_favorites_v1` 单独存旧版决策收藏。
- 收藏页把“卦象收藏”和“决策收藏”硬编码成两个区块，没有筛选。
- 易经结果页、易经历史详情页已有收藏按钮。
- 八字、塔罗、决策分析结果页没有收藏入口。
- `yj_decision_likes_v1` 有存储辅助函数，但没有用户界面。
- 聊天记录没有单条消息 ID，也没有单条回复详情页，无法可靠定位和恢复具体 AI 回复。

因此本轮采用“兼容旧数据 + 新建记录带类型”的最小统一方案，没有清空、覆盖或强制迁移旧收藏。

---

## 2. 统一后的收藏数据结构

新收藏记录：

```json
{
  "type": "iching | bazi | tarot | decision",
  "id": "原始内容稳定 ID",
  "savedAt": "ISO 时间",
  "title": "用户可读标题",
  "data": { "原始结果快照": true },
  "legacy": false
}
```

保存位置仍然是现有主键：

```text
yj_favorites_v1
```

兼容规则：

- 旧 `yj_favorites_v1` 卦象记录没有 `type`：读取时自动识别为 `iching`，保留原始字段。
- 旧 `yj_decision_favorites_v1`：继续读取，显示为 `decision`；取消时只从旧键删除，不改写旧记录格式。
- 新收藏记录写入 `yj_favorites_v1`。
- 去重键为 `type + id`，重复收藏不会产生重复条目。
- 旧记录不做批量迁移。

---

## 3. 各类型收藏入口

| 类型 | 入口 | 打开原内容 |
|---|---|---|
| 易经 | 结果页、历史详情 | `/pages/history.html?record=id` |
| 八字 | 结果页工具栏 | `/pages/bazi.html?chart=id` |
| 塔罗 | 结果页工具栏 | `/pages/tarot.html?draw=id` |
| 决策 | 分析结果页，保存后可收藏 | `/pages/decision-history.html?record=id` |

决策收藏必须先保存分析，按钮初始为“保存后可收藏”。这是为了避免为了收藏而静默写入一条历史记录，保持收藏与历史分离。

---

## 4. 收藏列表

`/pages/favorites.html` 现在支持：

- 类型筛选：全部、易经、八字、塔罗、决策
- 类型标签、标题、收藏时间
- 原内容打开
- 取消收藏即时更新
- 空列表、空筛选
- 损坏存储降级
- 原始记录不存在时显示“原始记录已不存在，仅保留收藏摘要”，不跳转错误页面

---

## 5. 真实验证

全部通过 Playwright 真实浏览器点击：

1. 易经：收藏 → 取消 → 再次收藏
2. 八字：收藏 → 取消 → 再次收藏
3. 塔罗：收藏 → 取消 → 再次收藏
4. 决策：保存 → 收藏 → 取消 → 再次收藏
5. 刷新后易经/八字/塔罗收藏状态恢复
6. 收藏页类型筛选正确
7. 从收藏页打开原内容
8. 历史详情取消收藏
9. 旧版易经裸记录可读取
10. 旧版决策收藏可读取并取消
11. 重复收藏只保留一条
12. 损坏 `yj_favorites_v1` 显示空状态，不崩溃
13. 原始记录缺失时显示提示
14. 360px 下收藏按钮和列表无横向溢出

E2E 结果：

```text
9 passed / 0 failed
```

决策收藏 E2E 使用固定 analyzed fixture，不调用真实模型；易经、八字、塔罗使用真实页面数据。

---

## 6. 历史数据保护

- 收藏/取消收藏不修改 `yj_cast_history_v1`
- 不修改 `yj_bazi_history_v1`
- 不修改 `yj_tarot_history_v1`
- 不修改 `yj_decision_records_v2`
- 决策取消收藏后，决策历史仍在
- `data/iching/v1`：12/12 未变
- 未迁移/清空/重算历史
- E2E 使用独立 browser context

---

## 7. 未实施

### 聊天单条回复收藏

未实施。原因：

- 当前 chat session 消息没有稳定单条 ID
- 没有单条回复详情页
- 无法从收藏可靠再次打开同一条回复

因此没有制作“只提示收藏成功但无法恢复”的假功能。

### 点赞

本轮明确不实现，仍没有用户入口。

---

## 8. 测试与命令

```text
pnpm test          353 passed
pnpm verify        0
pnpm data:validate 0
pnpm e2e           9 passed / 0 failed
```

固定端口：

```text
3100 API running
3101 Web running
3110 Demo running
11434 Ollama running
```

未调用付费远程模型。

---

## 9. 修改文件

```text
apps/web/src/core/storage.js
apps/web/src/pages/favorites.js
apps/web/pages/favorites.html
apps/web/styles/favorites.css
apps/web/src/pages/me.js
apps/web/src/pages/bazi.js
apps/web/pages/bazi.html
apps/web/src/pages/tarot.js
apps/web/pages/tarot.html
apps/web/src/pages/decision.js
apps/web/pages/decision.html
apps/web/src/pages/decision-history.js
scripts/e2e/product-e2e.mjs
```

未修改核心算法、历史结构、API、数据库或已验收页面布局。

---

## 10. 未解决 / 限制

1. 聊天单条回复收藏未实施（无可稳定定位的消息 ID/详情页）。
2. 点赞未实施。
3. 决策收藏要求先保存分析，不能收藏未保存的临时结果。
4. 旧决策收藏没有对应新版决策记录时，只能显示摘要和“原始记录不存在”，无法打开完整旧详情。
5. 收藏保存的是结果快照；原历史记录后续变化不会自动同步到收藏。
6. 没有跨标签页实时同步收藏状态。
7. 没有截图回归，只做真实点击与尺寸检查。

---

## 11. Git

- `7129307 feat(web): unify favorites across result types`
