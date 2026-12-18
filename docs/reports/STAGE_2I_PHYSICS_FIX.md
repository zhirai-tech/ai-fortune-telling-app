# Stage 2I：3D 铜钱穿模、回缩与物理落点修复

**执行日期：2026-10-26**  
**状态：技术验收通过（视觉自然度仍需你实际确认）。**  
**生产页面：** `http://127.0.0.1:3101/`  
**隔离演示：** `http://127.0.0.1:3110/`（保留）

> 本阶段只修复 3D 铜钱物理链路，不改 UI、材质、业务、API、知识库或模型逻辑。

---

## 1. 执行前检查

| 项                 | 结果                                              |
| ------------------ | ------------------------------------------------- |
| 执行前 HEAD        | `4012e5c`                                         |
| 工作区             | 干净                                              |
| 3100 / 3101 / 3110 | 均运行中；未关闭                                  |
| 上一轮相关提交     | `64a84e9`、`81b4c53`、`ff11af5`、`4012e5c` 均存在 |
| 后端/数据          | 未修改                                            |

---

## 2. 根因定位（实际代码证据）

### 2.1 穿模：碰撞体厚度小于可见币体

修复前：

```js
const THICKNESS = 0.2;
const COIN_Y = THICKNESS / 2 + 0.012; // 0.112
front.position.z = THICKNESS / 2 + 0.045; // +0.145
back.position.z = -THICKNESS / 2 - 0.045; // -0.145
new CANNON.Cylinder(RADIUS, RADIUS, THICKNESS, 24); // 高度只有 0.2
ground.position.y = GROUND_Y - 0.004; // 与物理地面 y=0 也不一致
```

可见币面/倒角实际厚度约 **0.29**，但 Cannon 碰撞圆柱只有 **0.20**；可见下表面比碰撞体低约 0.045。铜钱压地时，视觉部分会进入地面，形成穿模。修复前的 `ground` 渲染面也比物理地面低 0.004。

### 2.2 回缩/聚拢：位置被后处理覆盖

修复前 `animate()` 中：

```js
function resolveRestPositions() {
  // clamp x: -2.95..2.95, z: -1.15..1.15
  // 并用 minimum = 2.9 做三枚币之间的推开
}

const restPositions = resolveRestPositions();
coin.position.x = body.position.x * (1 - correction) + rest.x * correction;
coin.position.y = Math.max(0.02, body.position.y) * (1 - correction) + COIN_Y * correction;
coin.position.z = body.position.z * (1 - correction) + rest.z * correction;
```

最终帧还执行：

```js
coin.position.set(rest.x, COIN_Y, rest.z);
body.position.set(rest.x, COIN_Y, rest.z);
```

这不是物理落点，而是：

1. 先把 x/z 强行 clamp 到固定范围；
2. 再用 2.9 最小距离把币推开（推开方向可能看起来像向中心收）；
3. 最后 38% 时间把视觉位置从 body 位置插值到 `restPositions`；
4. 最后一帧再用 `rest` 覆盖 body 和渲染位置。

**这就是“落地收缩/聚拢/回到排列位置”的直接原因。**

### 2.3 正常结束并没有调用 reset，但被位置插值伪装成了“回原位”

`tossNext()` 只在**新起一卦**首次请求后调用 `resetCoins()`；正常六爻结束调用 `completeCast()`，不再 reset。重播 `replaySequence()` 在用户主动点击重播时才 reset。  
真正让币“看起来回到某个排列”的，是 `resolveRestPositions()` + `correction` 的位置插值，而不是状态机 reset。

### 2.4 同步链路

- 物理步后没有第二套 CSS/关键帧动画覆盖 3D 分支；`.coins` 在 3D 模式隐藏。
- 但每帧写入的是“被 position 后处理修正过的位置”，不是刚体位置。
- 最终又用 `restPositions` 覆盖，导致物理/渲染不一致。

---

## 3. 修复内容

### 3.1 碰撞体与可见厚度对齐

```js
const FACE_OFFSET = THICKNESS / 2 + 0.045; // 0.145
const COLLISION_THICKNESS = FACE_OFFSET * 2; // 0.29
const COIN_Y = FACE_OFFSET + 0.012; // 0.157
```

- Cannon Cylinder 高度改为 `COLLISION_THICKNESS`（0.29）。
- 可见地面与物理 Plane 都对齐到 `y = 0`。
- 初始 coin/body 中心高度随之更新，币体底面与地面关系一致。

### 3.2 物理位置成为唯一权威

- 删除 `resolveRestPositions()`。
- 删除位置 clamp、最小距离推开、位置插值。
- 每帧只做：

```js
coin.position.set(body.position.x, body.position.y, body.position.z);
coin.quaternion.copy(physicsQuaternion).slerp(target, correction);
```

- 最终帧只做：

```js
coin.position.set(body.position.x, body.position.y, body.position.z);
coin.quaternion.copy(targetQuaternion);
body.quaternion.set(target...);
sleepBody(body);
```

**不再把币拉回中心、初始排列或固定终点。**

### 3.3 物理与渲染同步

- 三枚独立 Cannon 刚体，质量 0.012 kg，薄圆柱碰撞形状。
- 固定步长 `1/120`，每帧最多 5 substeps。
- 重力 9.82，恢复系数 0.08，地面摩擦 0.32，阻尼、睡眠阈值保留。
- 物理步后直接同步 body → mesh；没有第二个 3D 动画循环。
- 正常运行结束只停止模拟、让 body sleep、显示结果；不触发 reset。

### 3.4 朝向校正

- 物理引擎只负责运动/碰撞，不参与 `front/back`、爻值、本卦/变卦。
- 最终目标四元数来自 API；后段用 slerp 平滑校正，校正不修改位置。
- 不是最后一帧瞬移或强制摆平。

---

## 4. 最终同步实测证据

通过临时调试接口记录了修复后一次投掷结束时 **渲染对象 vs Cannon body**：

```text
coin 1
renderP [-1.428223, 0.161470, 2.269457]
bodyP   [-1.428223, 0.161470, 2.269457]
q equal

coin 2
renderP [-0.345532, 0.144995, -4.143443]
bodyP   [-0.345532, 0.144995, -4.143443]
q equal

coin 3
renderP [1.417146, 0.199362, 3.910519]
bodyP   [1.417146, 0.199362, 3.910519]
q equal
```

结论：

- 渲染位置与刚体位置**完全相等**；
- 最终 z 落点约 `+2.27 / -4.14 / +3.91`，不是初始 `-2.9 / 0 / +2.9`；
- 没有最终位置 clamp、中心化或回到初始排列；
- 三枚币 y 分别约 `0.161 / 0.145 / 0.199`，没有低于碰撞半厚度 0.145 的穿地值。

调试接口随后已移除，未留在生产代码。

---

## 5. MCP 真实验收

### 5.1 十轮连续观察

- 两段六爻流程，共 **10 次投掷**：`1→6`，reload 后 `1→4`
- 真实随机请求：两段共 **2 次**，每段六爻 1 次
- `pageerror`：**0**
- 未观察到持续抖动、飞出画面、无限回弹或穿地
- 第二段完成后继续补 2 爻到 6/6，用于 API 对拍

### 5.2 API 对拍

第二段完整 API：

```text
values=[8,8,7,6,8,8]
主卦=15 (地山谦) binary=000100
变爻=[4]
变卦=62 (雷山小过) binary=001100
```

页面总览显示：地山谦 #15 `000100` → 雷山小过 #62 `001100`，变爻四爻；六次投掷记录与 values 完全一致。

### 5.3 其他路径

| 场景               | 结果                                                  |
| ------------------ | ----------------------------------------------------- |
| 手动全 back        | 坤为地 #2 `000000` → 乾为天 #1 `111111`，六爻全变     |
| 重播               | 6/6 恢复；随机请求增量 **0**                          |
| 重置               | 0/6；状态清空                                         |
| 减少动画           | 450 ms 内完成第 1 爻                                  |
| API 中断           | `API_UNAVAILABLE`；0/6；可重试                        |
| 3D 模块/初始化失败 | canvas 隐藏、提示可见、2D 币回退；API 正常            |
| 控制台             | 干净加载 0 errors                                     |
| 资源               | 仅本地 CSS/JS/vendor/api                              |
| 性能               | 897 视口 2.5 s：150 帧，平均 16.8 ms/帧，最大 33.4 ms |
| 四种视口           | 1920 / 1600 / 897 / 390 均无横向溢出                  |

### 5.4 截图

- [01 空中翻转](stage2i/01-flight.png)
- [02 下落/接近地面](stage2i/02-impact.png)
- [03 物理落点结果](stage2i/03-result.png)
- [05 十轮观察页面](stage2i/05-ten-rounds.png)
- [06 六爻完成/API 对拍](stage2i/06-final-six.png)
- [07 390×844 手机](stage2i/07-mobile-390.png)

---

## 6. 回归、数据与 Git

| 命令                                |                      退出码 |
| ----------------------------------- | --------------------------: |
| `pnpm verify`                       |                           0 |
| `pnpm test`                         | 0（20 文件 / **107** 测试） |
| `pnpm typecheck`                    |                           0 |
| `pnpm lint`                         |                           0 |
| `pnpm format:check`                 |                           0 |
| `pnpm build`                        |                           0 |
| `pnpm data:validate`                |                           0 |
| `pnpm verify:test-failure`          |                           0 |
| `node --check app.js` / `coin3d.js` |                           0 |

- `data/iching/v1` 12 个文件与执行前 HEAD `4012e5c`：**12/12 相同，DIFF=[]**。
- 封存备份源文件：SHA-256 diff **0**。
- 未连接/迁移数据库；未修改旧项目/备份；未调用收费远程模型。
- 未新增 npm dependency；Cannon-es/Three.js 均本地 vendor，MIT 许可证保留。

### 服务状态

| 端口          | 状态   |   PID |
| ------------- | ------ | ----: |
| 3100 API      | 运行中 | 26396 |
| 3101 生产前端 | 运行中 | 15132 |
| 3110 隔离演示 | 运行中 | 28548 |

### Git

- 执行前 HEAD：`4012e5c`
- 根因修复提交：`2e17a32 fix(web): align coin collider and preserve physics landing positions`
- 本报告随后提交。
- 最终工作区干净。

---

## 7. 未完全消除的限制

1. 碰撞形状仍是薄圆柱近似，没有对方孔与浮雕做精细凸包；方孔视觉不参与碰撞。
2. 最终 API 币面朝向仍需后段 slerp 校正（约 0.9 s）；这是业务真值约束下的必要收尾，非最后一帧翻面。
3. 最终位置完全来自物理，因此三枚币可能互相靠近/叠靠；不再用位置 clamp/分离强行摆成整齐排列。
4. 只在 Harness MCP Chromium 验收；未做 Firefox/Safari、低端 GPU 长时 profiling。
5. 十轮验收为真实投掷 + 多张 MCP 截图/帧采样，不是视频编码录屏。

---

## 8. 结论

**技术验收通过。**

穿模的直接原因（碰撞体厚度与可见币面不一致）和回缩/聚拢的直接原因（`resolveRestPositions` + 位置插值 + 最终 `rest` 覆盖）均已在代码中定位并移除。最终渲染位置与 Cannon 刚体位置逐项相等，最终落点保留物理结果，不再回到初始排列。

自然度仍需要你实际观看确认；如果还觉得动作不自然，下一步应调整初始角速度/恢复系数/摩擦，而不是再引入位置后处理。
