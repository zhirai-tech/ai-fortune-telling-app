# 阶段 13B：塔罗牌基础测算模块实施报告

**日期：2026-10-27**  
**项目：`E:/yijing-agent`**  
**分支：`main`**  
**基线：`6a194c3 docs: record stage13A model interface acceptance`**  
**结论：塔罗基础版核心流程通过；存在明确的本地会话/数据隔离限制，已记录。**

---

## 1. 执行前检查

已检查：

- 当前 Git 状态与阶段 13A 提交
- `modules/algorithms/registry.ts`
- `apps/api/src/app.ts`、聊天服务、模型网关
- `apps/web/src/pages/divination.js`
- 现有 localStorage 结构与 `storage.js`
- 现有页面、底栏、subpage bar
- 测试与数据校验方式

确认：

- 此前没有塔罗实现、数据或页面
- 当前算法注册表只有易经 available
- 聊天主 Agent 目前只有 `iching` 作为文本 Agent
- 不能把聊天页面换标题冒充塔罗模块

---

## 2. 新增文件

```text
modules/tarot/cards.ts       78 张固定牌组
modules/tarot/types.ts       塔罗抽牌/解读类型
modules/tarot/spreads.ts     三牌阵定义（在 draw.ts）
modules/tarot/draw.ts        牌组洗牌、抽牌、正逆位
modules/tarot/service.ts     抽牌会话、真实牌面解读
modules/tarot/errors.ts      塔罗错误分类

apps/api/src/tarot-service.ts
apps/api/src/routes/tarot.ts

apps/web/pages/tarot.html
apps/web/src/pages/tarot.js
apps/web/styles/tarot.css

tests/unit/tarot-deck.test.ts
tests/unit/tarot-draw.test.ts
tests/unit/tarot-service.test.ts
tests/api/tarot-api.test.ts
```

修改：

```text
apps/api/src/app.ts                 挂载 /api/tarot、health、chat 注入
apps/api/src/chat-service.ts        塔罗意图走专属抽牌流程
apps/web/src/core/storage.js        独立塔罗记录/当前记录
apps/web/src/pages/chat.js          渲染塔罗抽牌结果和详情链接
apps/web/styles/chat.css           结果链接样式
apps/web/src/pages/settings.js      clear all 文案包含塔罗
modules/algorithms/registry.ts      tarot 改为 real_engine/available
modules/agents/registry.ts          文本聊天 Agent 仍只保留 iching
tests/...                           注册表兼容调整
```

---

## 3. 真实抽牌逻辑与数据完整性

### 牌组

- 完整 78 张
- 22 张大阿卡纳
- 56 张小阿卡纳
- 4 花色 × 14 张
- 所有 ID 唯一
- 所有中文展示名唯一
- 每张牌都有：
  - 中文名
  - 英文名
  - 大/小阿卡纳
  - 花色/等级
  - 正位定义
  - 逆位定义

### 牌阵

第一版只实现一个完整牌阵：

- 三牌阵
- 位置：过去 / 现在 / 未来
- 每个位置有固定 label 和 prompt

### 抽牌

服务端执行：

1. 校验问题
2. 校验牌阵
3. Fisher-Yates 洗牌
4. 抽 3 张不重复牌
5. 每张独立正/逆位
6. 生成唯一 `tarot-<uuid>` 记录
7. 保存问题、牌阵、时间、牌面、正逆位

模型不参与牌面选择。AI 只接收已经完成的真实牌面。

---

## 4. API

```text
POST /api/tarot/draw
  { question, spread: "three-card" }
  → { id, question, spreadName, drawnAt, cards[] }

POST /api/tarot/interpret
  { drawId }
  → { drawId, summary, cards[{position,positionLabel,reading}], advice, limitations, model }
```

- 独立 `/api/tarot` 边界
- 不写入易经历史/收藏
- 每次抽牌记录保存在内存会话中，供解读使用
- 解读只接受真实抽牌 ID
- 没有真实抽牌记录时不会生成解读
- 模型错误分类：
  - 未配置
  - 超时
  - 不可用
  - 输出格式错误
  - 牌位不一致

---

## 5. 模型接入

- 使用现有 `getModelGateway()`
- 不建立第二套模型客户端
- 优先 7B，回退 3B
- 真实 browser 验收使用 `qwen2.5:7b`
- 不调用付费远程模型

模型解读只得到：

- 用户问题
- 牌阵
- 三张真实牌
- 正逆位
- 牌面正/逆位定义

解析要求：

- 必须有三张牌对应的 reading
- position 支持 `past/现在/未来` 或 `过去/现在/未来`
- 牌位不匹配返回 `TAROT_CARD_MISMATCH`
- 模型失败不删除抽牌结果

---

## 6. 独立塔罗页面

入口：

- 测算页 → 塔罗占卜 → `/pages/tarot.html`
- 卡片显示「可用」

页面：

- 问题输入
- 三牌阵展示
- 抽三张牌
- 文本牌面卡片：
  - 牌位
  - 牌名
  - 正位/逆位
  - 对应牌义
- AI 解读按钮
- AI 状态
- 解读结果
- 限制说明
- 最近抽牌
- 独立 localStorage

不依赖图片，不伪造图片资源。

### 刷新恢复

- 当前记录指针 `yj_tarot_current_v1`
- 历史记录 `yj_tarot_history_v1`
- 刷新读取当前记录，不重新抽牌
- 已保存 AI 结果一并恢复
- 新抽牌后 URL 更新为本次 `?draw=<id>`，避免刷新回退到旧记录

### AI 失败

- 抽牌结果保留
- AI 错误单独显示
- 可重试
- 重试成功后写回同一记录

---

## 7. 聊天主 Agent 接入

- 算法注册表 tarot = real_engine / available
- 聊天 chip tarot 启用
- 文本消息包含“塔罗/抽牌/牌阵”时也触发塔罗流程
- 聊天直接调用同一个 `TarotService`：
  - 先真实抽牌
  - 再调用同一解读服务
- 聊天返回：
  - 牌阵
  - 三张真实牌
  - 正逆位
  - AI 摘要/建议
  - “查看本次塔罗记录”链接
- 聊天前端把 draw/interpretation 写入同一个 `yj_tarot_history_v1` 和当前记录
- 打开链接进入同一记录的塔罗页面，牌面完全一致
- 未指定算法时仍然沿用现有默认行为，不随机切换算法
- 其他术数仍 unavailable

---

## 8. 真实浏览器验收

### 入口

- 测算页塔罗卡：`/pages/tarot.html`，标签「可用」
- 实际点击进入塔罗页面成功

### 抽牌

实际抽取示例：

- 过去：权杖十（正位）
- 现在：高塔（正位）
- 未来：宝剑三（逆位）

或：

- 过去：宝剑二（正位）
- 现在：权杖六（逆位）
- 未来：宝剑七（正位）

每张牌都有牌位、牌名、正逆位和牌义。

### AI

- 真实 7B 解读成功
- 实际耗时：**14,492ms** / **12,812ms**
- 内容对应真实牌面
- 正逆位未替换
- 页面显示限制说明

### 刷新

- 刷新后 3 张牌、问题、AI 解读全部恢复
- 浏览器请求计数：
  - `/api/tarot/draw` = 0
  - `/api/tarot/interpret` = 0
- 没有重新抽牌或重新解读

### AI 失败

隔离 500：

- 3 张牌仍在
- 当前记录指针不变
- 状态：解读失败
- 错误显示
- 未保存假解读
- 重试真实 7B 成功：**11,657ms**

### 聊天

实际文本：

> 用塔罗看看我该不该换工作

结果：

- 聊天先真实抽牌
- 返回三张牌和正逆位
- 返回真实 7B 解读
- 显示“查看本次塔罗记录”链接
- 聊天 localStorage 与塔罗页面使用同一记录
- 打开链接后牌面一致

截图：

- [塔罗 AI 结果](stage13b/tarot-ai.png)

---

## 9. 测试

```text
Test Files  38 passed (38)
Tests       205 passed (205)
```

新增：

- 塔罗牌组完整性（78 / 22 / 56 / 唯一）
- 三牌阵与抽牌唯一性
- 位置、正逆位
- 服务解读只使用真实牌
- 模型失败保留抽牌
- 无模型时抽牌可用、解读拒绝
- API draw/interpret/错误/405
- 模型标签位置兼容

---

## 10. 数据保护与清理

- `data/iching/v1` 12/12 未变
- 外部数据集未访问
- 易经历史/收藏/决策/旧数据未改
- Tarot 使用独立 key：
  - `yj_tarot_history_v1`
  - `yj_tarot_current_v1`
- `clearAllLocalData` 会同时清除塔罗记录
- 未写入易经 cast history

### 需要说明的测试数据

本轮早期浏览器测试因复用主 origin context，曾在 3101 主 localStorage 产生：

- 5 条塔罗测试记录
- 2 条测试聊天会话

已按精确测试 ID 删除，未触碰原有：

- 旧收藏 1
- 决策收藏 1
- 点赞 2
- 决策记录 2
- 原聊天 2
- 易经历史 0

清理后基线恢复。后续塔罗浏览器验证使用独立 context。

---

## 11. 已知限制

1. 只有三牌阵，无其他牌阵。
2. 无正式牌面图片/翻牌动画，本阶段有意不做。
3. 抽牌会话在服务端内存，TTL 60 分钟；服务重启后旧记录仍可查看已保存 AI，但不能重试解读，需要重新抽牌。
4. 记录只在 localStorage，无账号/云同步。
5. Chat 中“塔罗”文字识别较宽，用户询问塔罗概念也可能触发一次真实抽牌。
6. 模型解读质量属于生成内容，不保证专业或预测准确。
7. 其他术数仍未实现。

---

## 12. Git

本阶段提交在报告提交后补充。

## 13. Git 提交

- `f6e6428 feat(tarot): add three-card tarot draw and interpretation module`
