# Stage 2H：3D 铜钱动画生产集成与真实浏览器验收

**执行日期：2026-10-26**  
**最终状态：通过（初版关键帧动画）。**

> 2026-10-26 后续修正：动画已升级为 Cannon-es 刚体物理；以 `docs/reports/STAGE_2H_COIN_PHYSICS_CORRECTION.md` 为最新动画验收依据。  
> **生产页面：** `http://127.0.0.1:3101/`  
> **隔离 3D 演示（保留）：** `http://127.0.0.1:3110/`

> 初始同步动画的“机械感”在真实观看后被调整为：错峰起跳、不同飞行时长/高度/横向漂移、四元数翻滚、落地阻尼回弹、每次投掷的轨迹差异。操作完成后再次用 MCP 实际验收。

---

## 1. 执行前检查

| 项            | 结果                               |
| ------------- | ---------------------------------- |
| 项目          | `E:\yijing-agent`                  |
| 分支          | `main`                             |
| 执行前 HEAD   | `192861e`（3D 方案评估提交，存在） |
| 执行前工作区  | 干净                               |
| 3100 API      | 运行中，健康                       |
| 3101 生产前端 | 运行中，200                        |
| 3110 隔离演示 | 运行中，200；未关闭                |
| 现有前端      | 原生 HTML/CSS/JS；未使用 React     |
| 现有后端/数据 | 未修改                             |

已阅读 `docs/reports/COIN_3D_ANIMATION_EVALUATION.md`、`experiments/coin3d/` 的代码/资源/MIT 许可，以及生产 `app.js` 的六次投掷状态机。

---

## 2. 修改文件

```text
apps/web/index.html                 # 3D canvas、2D fallback 保留、2.2s 说明
apps/web/src/coin3d.js              # 新增：Three.js 铜钱舞台/动画
apps/web/src/app.js                 # 动态导入、逐次投喂真实 faces、重置/重播/降级
apps/web/styles.css                 # 3D canvas 层、fallback 隐藏/显示
apps/web/vendor/three.module.js     # Three.js r160.1 本地 vendor
apps/web/vendor/LICENSE-three.txt   # MIT 许可证
apps/web/README.md                  # Stage 2H 说明
eslint.config.js / .prettierignore  # 忽略 vendor
docs/reports/stage2h/               # 12 张 MCP 证据截图
```

未修改后端、API 契约、起卦引擎、知识库、AI 模型逻辑或 `data/iching/v1/`。  
没有新增 npm 依赖；Three.js 为本地 vendor，运行时无 CDN。

---

## 3. 生产 3D 实现

### 3.1 模型与材质

- 中国方孔钱造型：外圆、中心方形穿孔、真实厚度、Extrude 倒角边缘。
- 三枚独立 Mesh；每一枚有正/反面 CanvasTexture 与 bumpMap（方孔、内外圈、四字钱文、背面局名）。
- PBR 古铜材质、金属度/粗糙度、环境光、定向主光、补光、轮廓光、PCFSoftShadowMap 接触阴影。
- 不是美国硬币/现代纪念币；不是给旧 SVG 套 3D 旋转。
- 正反面文字属于视觉演示纹理，不参与经典/知识库内容。

### 3.2 动画（针对“机械感”的调整）

初版三枚币同时起落、同一条 sin 曲线、同一落点，视觉同步感强。现已改为：

- **错峰起跳**：三枚币启动延迟不同（约 0/28/64 ms，另有每轮微小变化）。
- **不同飞行时间**：约 1.54–1.83 s；落地不同时。
- **不同高度与横向漂移**：每枚币有独立峰高、X/Z 漂移。
- **四元数翻滚**：绕各自倾斜轴完成 3–5 圈完整旋转，最后一帧精确落到 API 币面朝向。
- **下坠加速**：上升约占 34%，下坠约占 66%，下落速度随时间加快，不是线性刹车。
- **落点散射**：最终落点不是初始排位，而是每枚币不同的 X/Z 落点，并带少量滑移；不会回到原位。
- **落地阻尼回弹**：落地后带衰减的小弹跳和轻微摇摆，再完全稳定。
- **逐轮差异**：每轮投掷加入小幅轨迹变化，避免六次看起来完全复制。
- 减少动画时使用约 220 ms 的短程过渡，仍保证最终币面正确。

### 3.3 业务绑定

- `app.js` 仍只调用一次 `POST /api/iching/cast/random`，保存完整响应。
- 每次点击只把对应 `throws[index]` 三面传给 `stage.animate(faces)`。
- 动画完成后才更新爻值/阴阳/动静与实时卦象；落地前不显示该爻结果。
- 重播只用已保存币面；不请求随机 API。
- 重置调用 `stage.reset()`；重新起卦保留确认弹窗。
- 手动 18 面输入仍走 `/api/iching/cast`，3D 舞台即时显示手动输入第一组三枚币面。
- 六爻、本卦、变卦、binary、经典/AI/知识全部沿用现有逻辑。

### 3.4 降级与资源释放

- 动态 `import('./coin3d.js')`；模块加载失败或 WebGL 初始化失败时：
  - `stage3d = null`
  - 隐藏 3D canvas
  - 显示“3D 初始化失败，已降级为 2D 铜钱”
  - 原 `.coins` 2D fallback 继续显示
  - 起卦、经典、AI、知识查询不受影响
- `beforeunload` 调用 `stage3d.dispose()`。
- 一个全局 resize 监听；重置不重复创建场景；几何/材质/纹理在 dispose 中释放。

---

## 4. 真实浏览器 / API 对拍

| 场景             | 实际结果                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| 生产页初始加载   | 3D 铜钱正常显示；旧 SVG/CSS 币隐藏在 fallback 类下；`6/6` 前不显示卦象                                   |
| 随机起卦最终六爻 | API `values=[6,8,8,8,7,9]`、本卦 #20 风地观 `110000`、变爻 `[1,6]`、变卦 #3 水雷屯 `010001`；UI 完全一致 |
| 另一次随机首轮   | API 第一组 `front,front,back`；UI 显示 正/正/反、值 8 少阴；一致                                         |
| 逐次投掷         | 进度 1→6；标签“已完成 N 爻 · 等待第 N+1 爻”；第 6 次后“六爻已成”                                         |
| 动画中           | 点击后 0/6；铜钱腾空；按钮禁用；无提前爻值                                                               |
| 全部 back 手动   | 坤为地 #2 `000000` → 乾为天 #1 `111111`，六爻全变；3D 三枚币显示背面                                     |
| 连续快速点击     | 只产生 **1** 次 `/api/iching/cast/random`；按钮锁定                                                      |
| 重播             | 14.5 s 后恢复 6/6；随机请求增量 **0**                                                                    |
| 重置             | 确认后 0/6，卦象/AI 清空，3D 币回到初始                                                                  |
| 减少动画         | 勾选后 450–500 ms 内完成第 1 爻                                                                          |
| 3D 模块加载失败  | `has3d=false`、canvas hidden、fallback 提示可见、3 枚 2D 币存在、API 状态正常                            |
| 随机 API 中断    | `API_UNAVAILABLE · 后端 API 不可用，请检查服务是否启动。`；0/6；按钮恢复可重试                           |
| API 恢复后重试   | 成功进入第 1 爻，状态恢复                                                                                |
| 经典原文         | 坤/乾等卦辞、来源、核验状态、修订记录正常                                                                |
| 知识查询         | 查询 #1 乾为天正常，来源/核验状态正常                                                                    |
| AI 7B            | 实际 `qwen2.5:7b`，18,895 ms，1,549 tokens，成功返回                                                     |
| 刷新             | 0/6；旧结果不残留                                                                                        |
| 控制台           | 干净加载 0 errors；断网/中断测试产生的网络错误为预期                                                     |
| 外部资源         | 资源列表仅 3101 本地 CSS/JS/vendor 与 `/api`，无 CDN/外部模型地址                                        |

### 截图

- [01 初始 3D 页面](stage2h/01-initial-3d.png)
- [02 投掷中（早期动画版本）](stage2h/02-tossing-mid.png)
- [03 最终六爻完成](stage2h/03-six-complete.png)
- [04 1920×1080](stage2h/04-desktop-1920.png)
- [05 390×844 手机](stage2h/05-mobile-390.png)
- [06 3D 模块失败降级](stage2h/06-webgl-fallback.png)
- [07 API 不可用](stage2h/07-api-unavailable.png)
- [08 全 back 确定性 3D 结果](stage2h/08-all-back.png)
- [09 自然投掷中（错峰/翻滚版本）](stage2h/09-natural-mid.png)
- [10 自然投掷落币结果](stage2h/10-natural-result.png)
- [11 下坠/落地中](stage2h/11-landing-mid.png)
- [12 散射落点与回弹结果](stage2h/12-landing-result.png)

---

## 5. 四种视口

| 视口      | scrollWidth | 横向溢出 |
| --------- | ----------: | -------- |
| 1920×1080 |        1905 | 无       |
| 1600×900  |        1585 | 无       |
| 897×600   |         882 | 无       |
| 390×844   |         375 | 无       |

- 390px 下 3D 三枚币完整可见，操作按钮不遮挡。
- 移动端 canvas 311×278；没有横向滚动。
- 3D 画布随视口 resize；窄屏使用更远相机距离以容纳三枚币。

---

## 6. 回归

| 命令                       |                      退出码 |
| -------------------------- | --------------------------: |
| `pnpm verify`              |                           0 |
| `pnpm test`                | 0（20 文件 / **107** 测试） |
| `pnpm typecheck`           |                           0 |
| `pnpm lint`                |                           0 |
| `pnpm format:check`        |                           0 |
| `pnpm build`               |                           0 |
| `pnpm data:validate`       |                           0 |
| `pnpm verify:test-failure` |                           0 |
| `node --check app.js`      |                           0 |
| `node --check coin3d.js`   |                           0 |

---

## 7. 数据、旧项目与服务

- `data/iching/v1` 12 个文件与执行前 HEAD `192861e` 的 SHA-256：**12/12 相同，DIFF=[]**。
- 封存备份 5 个源文件：**SHA-256 diff = 0**。
- 未连接/创建/迁移数据库。
- 未修改旧项目 `E:\易经AI算命\yijing_dataset` 或封存备份。
- 未调用收费远程模型；7B 使用本地已配置模型。
- 最终服务状态：
  - `3100` API：运行中，PID `26396`
  - `3101` 生产前端：运行中，PID `15132`
  - `3110` 隔离演示：运行中，PID `28548`
- 未为清理环境关闭任何用户运行中的服务。

---

## 8. Git

- 执行前 HEAD：`192861e`
- 生产集成提交：`948e8de feat(web): integrate natural Three.js coin toss into production`
- 下坠/散射调整提交：`64a84e9 fix(web): give 3D coins gravity landing bounce and scattered resting positions`
- 本报告随后单独提交。
- 最终工作区干净。

---

## 9. 已知限制

1. 生产用的是程序化 Three.js 方孔钱，不是下载的扫描模型；视觉上比原 SVG/CSS 强，但仍不是照片级扫描。若需要更强真实感，可在后续阶段接入已评估的 CC BY 4.0 扫描 GLB（需署名、登录下载、减面/压缩）。
2. 3D 动画是自建轨迹 + 四元数 + 阻尼回弹，不是完整刚体物理引擎；落点/朝向严格由 API 决定，物理感以视觉验收为准。
3. 只使用 Harness MCP Chromium 验收；未做 Firefox/Safari 和低端移动 GPU 的帧率/显存 profiling。
4. 只处理了 3D 模块加载/初始化失败的降级；运行中 WebGL context lost 没有自动恢复逻辑。
5. AI 测试验证了真实模型调用和页面结果，但本次没有新增 AI 专属截图。
6. 钱文为视觉演示纹理，不代表特定历史钱币的学术考证。

---

## 10. 最终判定

**通过。**

生产页面已实际加载 Three.js 3D 铜钱，六次真实 API 投掷、逐爻展示、全 back 边界、重复点击锁定、重播、重置、减少动画、经典原文、知识查询、AI 模型调用、API 失败恢复、3D 降级和四种视口均已通过 MCP Chromium 实际执行；回归测试全部通过，数据未变化，旧项目/封存备份未触碰，服务保持运行。
