# 阶段 15：八字出生资料与命盘可视化增强报告

**日期：2026-10-27**  
**项目：`E:/yijing-agent`**  
**分支：`main`**  
**基线：`3d9abb3 docs: record stage14 bazi module report`**  
**结论：通过。出生资料、五行分布、旧记录兼容和命盘分区已实现；旺衰、真太阳时、大运仍未实现并明确标记。**

---

## 1. 修改范围

### 修改

```text
modules/bazi/types.ts               出生资料、五行统计类型
modules/bazi/engine.ts              性别/出生地/时间精度、五行统计口径
apps/api/src/routes/bazi.ts         接收并校验新增资料
apps/web/pages/bazi.html            出生资料、五行图、原始/AI分区、大运占位
apps/web/src/pages/bazi.js          资料保存/恢复、五行图、旧记录兼容
apps/web/styles/bazi.css            资料网格、响应式五行条、大运占位
tests/unit/bazi-engine.test.ts      资料与五行统计测试
tests/api/bazi-api.test.ts          资料字段 API 测试
```

新增报告与截图：

```text
docs/reports/STAGE_15_BAZI_PROFILE_VISUALIZATION.md
docs/reports/stage15/
```

未修改：

- 易经核心
- 塔罗核心
- 统一 model-gateway
- 八字存储键（继续使用 `yj_bazi_history_v1` / `yj_bazi_current_v1`）
- 其他算法

---

## 2. 出生资料

新增字段：

| 字段         | 规则                                              |
| ------------ | ------------------------------------------------- |
| 性别         | male / female / unspecified，未填写为 unspecified |
| 国家/地区    | 文本，可空，最多 80 字符                          |
| 出生城市     | 文本，可空，最多 80 字符                          |
| 时区         | 固定 `Asia/Shanghai`（UTC+8），不从浏览器自动获取 |
| 时间精度     | `minute` 或 `unknown`                             |
| 出生时间未知 | 不生成时柱                                        |

实际保存位置：

```text
chart.input.gender
chart.input.country
chart.input.birthplace
chart.input.timezone
chart.input.timePrecision
chart.input.timeKnown
```

保存于：

```text
yj_bazi_history_v1
yj_bazi_current_v1
```

刷新后页面恢复全部资料。

### 规则边界

- 性别只保存，不改变四柱；本版不按性别改写排盘。
- 出生地只保存，不参与真太阳时、经度或时区换算。
- 时区固定 UTC+8，不使用浏览器当前时区。
- 未知时间不会被包装成真实时柱。
- 没有出生地地理编码，也没有真太阳时校正。

### 旧记录兼容

页面读取旧记录时：

- 缺少 `gender` → 显示「性别未填写」
- 缺少 `birthplace` / `country` → 显示「出生地未填写」
- 缺少 `timePrecision` → 按 `timeKnown` 推导
- 缺少 `wuXingStats` → 从旧 `wuXing` 计数计算比例
- 不删除、不重写旧记录

浏览器实际加载了模拟的阶段 14 记录，页面正常显示：

```text
性别未填写 · 出生地未填写 · Asia/Shanghai · 时间精确到分钟
```

五行图使用旧 `wuXing` 兼容计算，无报错。

---

## 3. 五行分布

### 计算口径

复用现有四柱结果，统计：

- 四柱天干
- 四柱地支本气

**不包含**：

- 藏干
- 纳音
- 月令权重
- 旺衰、格局、用神

有出生时间：8 个字符；无出生时间：6 个字符。

后端新增：

```text
wuXingStats.scope
wuXingStats.total
wuXingStats.percent
wuXingStats.strength = 'not_judged'
wuXingStats.note
```

百分比按：

```text
count / total * 100
```

保留 1 位小数。

### 明确区分

页面显示：

- 「五行数量分布」
- 统计口径
- 「这里只统计五行出现数量/比例，不等于旺衰判断；本版未实现旺衰。」

**没有**根据数量直接给出旺衰、喜用神或格局结论。

### 页面图表

- 纯 CSS 横向条形图
- 五种元素数量 + 百分比
- 响应式，无图表库、无新增大型依赖
- 390px 窄屏和 1600px 桌面均验证

实际 1986-05-29 00:00：

```text
木 1 · 12.5%
火 2 · 25%
土 0 · 0%
金 1 · 12.5%
水 4 · 50%
```

与服务端 `wuXing` / `wuXingStats` 一致。

---

## 4. 命盘展示

页面明确分区：

- **RAW CHART · 排盘原始结果**
  - 四柱
  - 农历
  - 日主
  - 前后节气
  - 五行数量
- **FIVE ELEMENTS · COUNT**
  - 条形图与口径
- **AI REFLECTION · 参考性解释**
  - AI 摘要、维度、建议、限制
- **FUTURE · NOT OPEN**
  - 大运 / 流年
  - 明确「尚未开放」
  - 不生成起运年龄、运程年份或虚假结论

---

## 5. 真实浏览器验证

隔离 context，未使用真实用户记录。

### 出生资料保存/恢复

实际填写：

```text
性别：女
国家：中国
城市：上海
日期：1986-05-29
时间：00:00
时区：Asia/Shanghai
```

结果：

- 四柱 丙寅 / 癸巳 / 癸酉 / 壬子
- 资料摘要：女 · 中国 · 上海 · Asia/Shanghai · 时间精确到分钟
- 五行：1 / 2 / 0 / 1 / 4
- 刷新后资料、四柱、五行、当前记录全部恢复
- 窄屏 390px：`scrollWidth=375`、`clientWidth=375`，无横向溢出
- 桌面 1600px：四柱四列、资料两列、无溢出

截图：

- [八字资料与五行图](stage15/bazi-profile-wuxing.png)
- [桌面布局](stage15/bazi-desktop.png)

### 未知时间

- 勾选未知时间后不提交时间
- 页面显示「时间未知 · 无时柱」
- 时柱显示「未生成」，不伪造
- 资料仍保存

### 旧记录

模拟阶段 14 记录（无 gender/birthplace/country/timePrecision/wuXingStats）：

- 页面正常打开
- 资料显示未填写
- 五行图正常
- 无报错

### AI 失败与重试

隔离 `/api/bazi/interpret` 500：

- 四柱和五行保持不变
- 当前 chart 指针不变
- 显示失败提示
- 重试真实 7B 成功：**29.0s**

---

## 6. 主 Agent 与隔离

实际浏览器：

- 「帮我用八字看看 1990年5月1日 早上8点的工作结构」
  - 真实排盘：庚午/庚辰/丙寅/壬辰
  - AI 成功
  - 返回八字记录链接
  - 打开后页面四柱一致
  - chat 记录中的八字资料显示「未填写」，没有伪造
- 「八字是什么？」
  - 普通回答
  - 八字记录 0，无结果链接
- 「用紫微斗数帮我看看工作」
  - 明确未开放
  - 不调用八字/塔罗

自动化测试覆盖原有：

- 易经起卦/历史/收藏
- 塔罗抽牌/记录
- 聊天、今日、决策
- 意图边界

---

## 7. 全量回归

```text
Test Files  43 passed (43)
Tests       234 passed (234)

pnpm verify        0
pnpm data:validate 0
```

新增/更新：

- 出生资料保存
- 默认未填写
- 五行统计 total/percent
- `strength=not_judged`
- 五行口径不含藏干
- API 资料字段
- 旧输入兼容

---

## 8. 易经、塔罗回归

真实浏览器：

- 易经：起卦成功，1 条历史，卦象正常
- 塔罗：抽 3 张成功，独立记录，未写易经历史
- 八字未写入易经/塔罗记录
- 意图边界自动化测试通过

未发现跨算法误写。

---

## 9. 数据与服务状态

- `data/iching/v1`：12/12 未变
- 外部数据集未访问/未修改
- 未清空用户 localStorage
- 八字继续使用独立数据键
- 测试使用隔离 context
- 3100 / 3101 / 3110 在运行
- 未调用付费远程模型

---

## 10. 仍未支持

1. 真太阳时与出生地经度修正。
2. 出生地地理编码/城市坐标选择。
3. 非 UTC+8 时区。
4. 历史夏令时自动换算。
5. 五行旺衰、格局、喜用神。
6. 大运、起运年龄、流年、小运。
7. 性别参与命理判断（本版仅保存资料）。
8. 旧记录的全量数据迁移（只做兼容读取）。

---

## 11. Git

本阶段提交在报告提交后补充。

## 12. Git 提交

- `b43c9d0 feat(bazi): add birth profile and five-element distribution view`
