# 开源参考与自研边界（Agent / 其他测算方式）

**日期：2026-10-26**  
**状态：已完成调研与选型，尚未复制或打包任何第三方源代码。**

> 约束：只参考开源项目的接口、数据结构和算法思路，不直接拷贝源码。真正接入时必须保留对应 LICENSE / 版权声明，并为每个库写独立 adapter。

---

## 1. 已选开源项目

| 方向           | 项目                                                                                        | 语言       | License   | 用途判断                           |
| -------------- | ------------------------------------------------------------------------------------------- | ---------- | --------- | ---------------------------------- |
| 紫微斗数       | [SylarLong/iztro](https://github.com/SylarLong/iztro)                                       | TypeScript | MIT       | 排十二宫命盘、星曜、四化；成熟度高 |
| 八字 / 黄历    | [6tail/lunar-javascript](https://github.com/6tail/lunar-javascript)                         | JavaScript | MIT       | 农历、干支、四柱、五行、宜忌、节气 |
| 塔罗           | [MarketingPipeline/Tarot.js](https://github.com/MarketingPipeline/Tarot.js)                 | JavaScript | MIT       | 牌组、牌阵、抽牌流程参考           |
| 星座 / 星盘    | [0xStarcat/CircularNatalHoroscopeJS](https://github.com/0xStarcat/CircularNatalHoroscopeJS) | JavaScript | Unlicense | 本命盘、宫位、相位计算             |
| 奇门遁甲       | [arc119226/qimen_dunjia](https://github.com/arc119226/qimen_dunjia)                         | JavaScript | MIT       | 起盘模块；成熟度较低，需要单独验证 |
| Agent 工具调用 | [langchain-ai/langchainjs](https://github.com/langchain-ai/langchainjs)                     | TypeScript | MIT       | Tool / Agent / 多步调用架构参考    |

易经部分继续使用现有自研 engine，不引第三方，避免两套卦象规则冲突。

---

## 2. 自研 adapter 边界

每个算法一个独立目录：

```text
modules/divination/
  iching/      已有 engine
  tarot/
  bazi/
  ziwei/
  astrology/
  qimen/
```

统一接口（只定义契约，不复制第三方实现）：

```ts
interface DivinationAdapter {
  key: string;
  name: string;
  ready: boolean;
  calculate(input: unknown): Promise<unknown>;
  explain(input: unknown): Promise<unknown>;
}
```

前端只依赖 `DivinationAdapter`，不直接依赖第三方库。这样以后换库或升级，不需要改页面。

---

## 3. Agent 工具层

灵语现在是基础本地模型对话。要变成真正的 Agent，下一步加服务端工具注册：

```text
tools/
  daily-fortune.get
  iching.cast
  tarot.draw
  bazi.calculate
  ziwei.chart
  astrology.chart
  qimen.board
```

流程：

1. 用户发消息
2. 模型判断意图
3. 如需要，返回 tool call
4. 服务端执行对应 adapter
5. 结果作为结构化卡片回到对话
6. 模型只负责解释，不直接编造牌/盘

参考 LangChain.js 的 Tool / Agent 组织方式，但不把整个框架搬进当前项目。

---

## 4. 推荐接入顺序

1. **塔罗**：结构最简单，先做 78 张牌 + 三张牌阵 MVP
2. **八字**：用 lunar-javascript 排四柱；需要补出生时间
3. **紫微斗数**：用 iztro；需要出生时间、性别、地点
4. **星座**：用 CircularNatalHoroscopeJS；需要出生时间、经纬度/时区
5. **奇门遁甲**：最后做，先验证 qimen_dunjia 的排盘准确性

每个算法接入前先补一个输入页面：出生日期、出生时间、出生地点/时区；不足的字段不能默认猜。

---

## 5. 许可与合规

- MIT：必须保留 copyright + license 文本；修改文件要标注。
- Unlicense：公共领域，但仍建议在 `THIRD_PARTY_NOTICES` 里注明来源。
- 塔罗牌面图片不跟代码一起默认搬运；Rider-Waite 1909 原画本身是公共领域，但具体扫描/重绘版本可能另有版权，需要逐套核对。
- 第三方源码不直接 copy 到 `apps/web` 或 `modules`；通过 adapter 依赖或独立 vendor 目录接入。

---

## 6. 结论

已选定可参考项目，但**还没有把第三方算法代码接进产品**。下一步按塔罗 → 八字 → 紫微 → 星座 → 奇门顺序逐个实现 adapter；Agent 工具层与算法 adapter 分开，避免把提示词、排盘和页面逻辑搅在一起。
