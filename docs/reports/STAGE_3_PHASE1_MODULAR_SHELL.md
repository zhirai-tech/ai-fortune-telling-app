# Stage 3 Phase 1：五栏 H5 多页面骨架

**执行日期：2026-10-26**  
**状态：Phase 1 完成，可继续 Phase 2/3。**

---

## 1. 先说明结果

这次不是把原来的单页继续堆大，而是做成了**按页面拆分**的 H5 结构：

```text
/
  index.html                 今日
  pages/divination.html      测算算法选择
  pages/iching.html          易经测算（原来的单页搬到这里）
  pages/chat.html            对话（Phase 3）
  pages/decision.html        决策（Phase 2）
  pages/me.html              我的
  pages/history.html         测算历史

  styles/base.css            共享变量/排版
  styles/tabbar.css          底部五栏导航
  styles/today.css           今日
  styles/divination.css      测算选择
  styles/iching.css          易经
  styles/chat.css            对话
  styles/decision.css        决策
  styles/me.css              我的
  styles/history.css         历史

  src/core/tabbar.js         底部导航组件
  src/core/storage.js        本地历史/收藏
  src/core/daily.js          今日运势数据（本地每日轮换）
  src/components/coin-cast/  可复用铜钱动画模块
  src/pages/today.js
  src/pages/divination.js
  src/pages/iching.js
  src/pages/chat.js
  src/pages/decision.js
  src/pages/me.js
  src/pages/history.js
```

---

## 2. 已实现

### 五栏底部导航

```text
今日 | 测算 | 对话（凸起） | 决策 | 我的
```

- 五个一级页面都有底部导航
- `对话` 是中间凸起按钮
- 当前 tab 高亮
- `iching` / `history` 是二级页，不显示底部导航，左上角返回
- 历史记录放在「我的」里面

### 今日

- 四个维度：财富、健康、事业、爱情
- 每个维度有：今日状态、宜、忌
- 今日总览
- 按日期每天轮换，同一天内容固定
- 下一步接 `GET /api/daily-fortune/today` 后即可替换为 AI 每日生成缓存版

当前今日运势是**本地每日轮换版**，不是 AI 生成的；接口位已留好。

### 测算

- 先进入算法选择页
- 易经可用，进入原来的完整起卦流程
- 塔罗 / 星座 / 八字 / 紫微斗数 / 奇门遁甲显示“即将开放”
- 其他算法不会假装可用

### 易经

- 原单页完整搬到 `/pages/iching.html`
- 起卦、六爻、卦象、爻辞、卦意、解读、AI 仍可用
- 左上角返回测算入口
- 完成起卦后自动写入本地历史

### 我的 / 历史

- 我的：本地访客、记录数、收藏数、历史入口、反馈入口
- 测算历史：真实读取本地历史，显示问题、卦名、时间、爻值，可清空
- 收藏、设置、对话记录标记为后续接入

### 对话 / 决策

- 已有独立页面和底部导航
- 对话：方法标签、通用 Agent 空状态、Phase 3 标识
- 决策：旧版三步流程说明、Phase 2 标识
- 目前是结构壳，不伪造已经接入

### 动画模块

铜钱动画已单独放到：

```text
src/components/coin-cast/
  index.js
  coin3d.js
```

页面只通过组件导入，不再和页面脚本绑死；后续对话页或其他算法页可以直接复用。

---

## 3. 真实验证

- `/` 今日：四维卡片、总览、五栏导航
- `/pages/divination.html`：易经可用，其他五项即将开放
- `/pages/iching.html`：完整自动起卦成功，卦名「山天大畜」，六条爻辞
- 起卦后「我的」显示记录数 1
- `/pages/history.html` 能读到刚才的记录
- `/pages/me.html` 五栏导航 active = 我的
- `/pages/chat.html`、`/pages/decision.html` 无控制台错误
- 二级页不显示底部栏，返回链接正常
- 页面控制台 0 errors
- 107 个测试全部通过
- `pnpm verify` 0
- 数据 12/12 未变化
- 3100 / 3101 / 3110 保持运行

### 截图

- [01 今日](stage3/01-today.png)
- [02 测算算法选择](stage3/02-divination-methods.png)
- [03 我的](stage3/03-me.png)
- [04 测算历史](stage3/04-history.png)
- [05 对话壳](stage3/05-chat-shell.png)
- [06 决策壳](stage3/06-decision-shell.png)
- [07 易经二级页](stage3/07-iching-subpage.png)

---

## 4. 明确还没完成

1. **今日运势 AI 每日生成**：目前是本地每日轮换；后端接口/缓存还没加。
2. **对话**：通用 Agent、算法路由、聊天内起卦动画还没接；现在只是结构页。
3. **决策**：旧版 LazyDecision 逻辑还没迁入；现在只是流程说明页。
4. **收藏、设置、账号、云端历史**：未接。
5. **`src/pages/iching.js` 仍是约 45KB**：页面已经独立，但内部还可继续拆成 `api / coins / hex / reading / result / knowledge` 等模块；这是下一步的代码级拆解，不是再堆新功能。

---

## 5. 下一步

- Phase 2：今日运势后端每日缓存 + AI 四维润色；决策模块迁移
- Phase 3：对话 Agent 与工具路由
- 同时：把 `iching.js` 内部按能力继续拆小

---

**结论：Phase 1 多页面骨架已落地，可以继续 Phase 2/3。**

---

## 6. Git

- Stage 3 Phase 1 提交：`6679731 feat(web): split H5 into five-tab modular pages`
- 本报告随后提交。
