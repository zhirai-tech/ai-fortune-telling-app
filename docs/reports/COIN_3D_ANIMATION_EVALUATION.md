# 3D 铜钱动画方案评估与替换准备

**评估日期：2026-10-26**  
**状态：评估 + 隔离可运行演示完成；生产页面未替换。**

> 生产页面仍为 `http://127.0.0.1:3101/`（旧版工作的铜钱起卦工作台）。  
> 3D 演示在独立地址 `http://127.0.0.1:3110/`，没有接入生产路由。

---

## 1. 执行前状态

| 项           | 结果                                     |
| ------------ | ---------------------------------------- |
| 项目         | `E:\yijing-agent`                        |
| 分支/HEAD    | `main` / `bf4ed34`                       |
| 工作区       | 有一张上轮保留截图未跟踪；未覆盖生产页面 |
| 当前生产服务 | 3100 API + 3101 Web 均在运行             |
| 现有前端     | 原生 HTML/CSS/JS，无 React/Vue/Three.js  |
| 现有依赖     | Express/zod；没有 Three.js               |
| 后端         | 起卦、知识库、3B/7B 模型接入不变         |

---

## 2. 四个候选仓库逐项检查

### 结论总表

| 仓库                                                                                                         | 实际代码/动画                                                                              | 许可证                                       | 依赖                                                      | 资源                                                                        | 可移植性                                                  |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | -------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------- |
| [3D-Interactive-Coin-ThreeJS](https://github.com/d5b94396feba3/3D-Interactive-Coin-ThreeJS) commit `b1b0f40` | 单个 `index.html`；Three.js r128 CDN；程序化纪念币、旋转翻面、粒子、CanvasTexture          | **无 LICENSE 文件；GitHub API license 为空** | Three r128、FontLoader、TextGeometry、Font Awesome CDN    | 无 glTF/GLB；仅程序化纹理；另有 threejs.org 粒子贴图                        | 可读作思路，但无许可证，不能安全复制                      |
| [FLIP](https://github.com/WESBANDERSON/FLIP) commit `1dcb7c7`                                                | React + R3F + GSAP 场景；现代装饰币，灯光/后处理                                           | **无 LICENSE 文件；API license 为空**        | React 18、R3F、drei、postprocessing、GSAP、three 0.161 等 | 无独立 GLB 模型；装饰环/程序化币；`coin_normal.jpg` 仅 1 字节               | 需整套 React；与本项目“不迁 React、少依赖”冲突            |
| [lifechoices](https://github.com/jessicalh/lifechoices) commit `eb62a3b`                                     | 单 HTML；Three r128 + Cannon 0.6.2；真实落地/反弹物理、灯光、接触阴影、US quarter 程序化币 | **MIT**（Copyright 2025 jessicalh）          | CDN Three r128、Cannon 0.6.2；无 npm package              | 无外部 3D 模型；程序化 quarter 纹理                                         | MIT 代码/物理思路可利用并保留声明；但必须替换美国硬币造型 |
| [coin-flip](https://github.com/oksana-miazina/coin-flip) commit `5dd1ba3`                                    | Three 0.133 + tween.js；圆柱币、贴图正反面、翻转                                           | **无 LICENSE；API license 为空**             | three 0.133.1、@tweenjs/tween.js 18.6.4、Vite 2           | `head.png` 是**现代纪念币**（非中国古钱），还有 space/moon 贴图；许可证不明 | 造型与许可证都不合适，不采用                              |

检查依据：实际 `git clone --depth 1` 后的源码、`package.json`、`LICENSE` 文件、资源目录和 GitHub API。  
**没有把 `threejs-coin`、FLIP 或 `coin-flip` 的代码或贴图复制进本项目。**

### 2.1 `3D-Interactive-Coin-ThreeJS`

- 单个 HTML 43 KB；无 `package.json`、无 `LICENSE`。
- Three.js r128 来自 CDN，另有 `FontLoader`/`TextGeometry`/Font Awesome CDN。
- 是“现代纪念币”程序化几何，不是中国方孔钱；翻转主要是 `rotation.y` 跳跃，不是连续三枚物理投掷。
- 可借鉴“CanvasTexture 正反面 + 轻量粒子”的展示方式；**代码和素材不可直接复用**。

### 2.2 `FLIP`

- `package.json` name 为 `coindiscovery`；React 18、R3F、drei、postprocessing、GSAP、three 0.161、three-stdlib。
- 无 `LICENSE`；没有可独立复用的 GLB 模型；币体是装饰性程序化几何。
- 移植等于引入 React 整套运行时，与当前原生前端及“不新增大型不必要依赖”冲突。

### 2.3 `lifechoices`（唯一 MIT）

- MIT License，允许商业使用、修改、分发，需保留版权/许可声明。
- Three r128 + Cannon 0.6.2；单 HTML；包含真实的落地、弹跳、阴影、相机/灯光处理。
- 用的是美国 quarter 程序化币与美元符号，**不能直接当中国古钱**。
- 推荐复用它的**物理/落地/阴影思路**，替换所有币体几何、正反面和场景视觉；保留 MIT 声明。

### 2.4 `coin-flip`

- Three 0.133 + tween.js；官方场景是太空/现代纪念币；`head.png` 实测为现代人物纪念币，不是中国钱币。
- 无许可证文件，贴图来源与再分发权不明确；不适合作为生产资产来源。

---

## 3. 中国古钱币 3D 模型评估

### 可用的 CC BY 4.0 候选

| 模型                                                                                                         | 作者/来源 | 文件/资源                                                   | 许可                                | 评估                                                   |
| ------------------------------------------------------------------------------------------------------------ | --------- | ----------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------ |
| [Chinese Coin (Sketchfab)](https://sketchfab.com/3d-models/chinese-coin-c71b14a7affa450db4659c50dafa9ce7)    | Artec 3D  | GLB 4,909,424 B；114,166 faces；57,085 vertices；1 material | **CC BY 4.0**，允许商业使用，需署名 | 真实扫描质感最好；需要 GLTFLoader、可做 Draco/减面优化 |
| [Chinese Coin (Sketchfab)](https://sketchfab.com/3d-models/chinese-coin-fe672c79593b48aebc1bfedf6432275b)    | AyoubBani | GLB 781,788 B；27,648 faces；13,824 vertices；0 textures    | **CC BY 4.0**，允许商业使用，需署名 | 最轻量；无贴图，需自建青铜材质/文字贴图                |
| [Chinese coin (Tang dynasty)](https://sketchfab.com/3d-models/chinese-coin-384f557db51a407e807c59af188cc9cc) | BenP5     | GLB 40,095,696 B；30,944 faces；4 textures（4K）            | **CC BY 4.0**                       | 视觉充足但 40 MB 过大，必须先减面/压缩纹理             |

CC BY 4.0 要求：credit 作者、链接许可证、说明是否修改；允许商业使用。  
**Sketchfab 下载 API 实际返回 401，需要登录授权下载**；因此本次没有把模型文件提交进仓库，也没有把它伪装成已集成。

### 明确排除

- Global Digital Heritage “Chinese coin”（`127a...`）：**CC BY-NC 4.0**，非商业限制，不能用于当前商业产品。
- Artec 的 `89a...` duplicate：**CC BY-SA 4.0**，share-alike，会污染项目资产策略，避免。
- Free3D / Envato / Aigei / IconScout 等：页面有验证码、付费或“free”但商业再分发权不清晰，不采用。
- 现代英镑/美元/纪念币：不应冒充中国古钱；`coin-flip` 的现代头像币已排除。

---

## 4. 推荐方案

### 首选：Three.js + 自建中国方孔钱几何/材质（当前演示路线）

**最适合当前项目的生产替换方案。**

- 继续原生 HTML/CSS/JS，单独用 Three.js 渲染 3D 舞台；不迁 React。
- Three.js r160.1 **vendored** 在 `experiments/coin3d/vendor/`，MIT，无 `package.json` 依赖变更。
- 几何使用 `ExtrudeGeometry`：
  - 外圆 + 中心方形 Hole；
  - `bevelEnabled`、多层倒角表现真实厚度和圆边；
  - 三枚独立对象/材质/旋转。
- 正反面使用高分辨率 CanvasTexture + bumpMap：方孔、内外圈、四字铭文、背面局名；古铜 PBR 材质；环境光/定向光/阴影/接触阴影。
- 自定义时间线：三枚不同弧线、独立旋转、落地回弹；最终角度由真实 API 的 `back`/`front` 选择，不提前显示。
- 六次状态机、API/知识库/AI 读取均保持现有实现。

**为什么不用完整扫描模型作为第一版**：

- 扫描模型授权可解决（CC BY 4.0），但下载需账户；模型体积/面数需要优化；
- 扫描模型只能解决“币体”，正反面文字、变爻视觉和六次状态机仍要自建；
- 自建几何可以先获得稳定的 3D 管线，再以可插拔 GLB 提升真实感，风险更低。

### 视觉增强：Artec 3D 扫描模型

在确认 CC BY 4.0 署名与下载后：

- 使用 Artec 3D `Chinese Coin` GLB 作为“真实扫描细节”层；
- 用 `gltf-transform`/Draco 优化到约 4.9 MB 以下、面数降低到移动端可接受范围；
- 用现有 `GLTFLoader`（MIT）加载；
- 将三枚克隆的最终朝向映射到真实 API faces；
- 模型正文未覆盖区域继续用自建材质/文字贴图。

**备选轻量模型**：AyoubBani `Chinese Coin`（781 KB、27k faces、无贴图）。

### 可直接复用 / 必须替换 / 不能使用

**可直接复用（保留许可声明）**

- Three.js r160.1 MIT（vendor）。
- `lifechoices` 的 MIT 代码思路/小段实现：相机、灯光、接触阴影、Cannon 落地弹跳；必须保留 MIT 版权声明。
- 现有后端 API、起卦状态机、知识库、AI；无需改动。

**必须替换**

- lifechoices 的美国 quarter 几何、美元纹理、场景；
- 任何现代纪念币/英镑/美元贴图；
- `threejs-coin` 的现代纪念币和 CDN 资源；
- 扫描模型的贴图/材质如不符合古铜与方孔钱视觉。

**不能直接使用**

- `threejs-coin`：无许可证。
- `FLIP`：无许可证 + React/R3F 大依赖。
- `coin-flip`：无许可证 + 现代币素材。
- CC BY-NC / CC BY-SA 模型（除非另行接受非商业/共享相同方式许可）。
- 未核实商业许可的 Free3D/Envato/Aigei/IconScout 素材。

---

## 5. 可运行演示（隔离）

**地址：** `http://127.0.0.1:3110/`  
**代码：** `experiments/coin3d/`  
**生产页面：** `http://127.0.0.1:3101/`（未替换、仍在运行）

演示实际测试：

| 项目                | 结果                                                             |
| ------------------- | ---------------------------------------------------------------- |
| Three.js WebGL 渲染 | 通过；三枚独立 3D 古铜币、厚度、圆边、方孔、正反面文字、PBR/阴影 |
| 真实 API            | `POST /api/iching/cast/random` 200                               |
| 后端第一组币面      | `front, back, back` → 页面显示 正/反/反                          |
| 第一爻              | 值 7 · 阳 · 静爻（与 API 响应一致）                              |
| 动画                | 三枚独立腾空/旋转/落地；落币前不显示结果                         |
| 重播                | 使用保存币面，新增 `/cast/random` 请求数 **0**                   |
| 生产页面            | `http://127.0.0.1:3101/` 仍为原版；未修改                        |
| 控制台              | 无 JS 异常；favicon 404 已修复                                   |
| 依赖                | 无新增 npm 依赖；Three.js r160.1 本地 vendor，MIT                |

截图：

- [初始页面](coin3d/01-initial.png)
- [腾空动画中](coin3d/02-tossing-mid.png)
- [落币与真实结果](coin3d/03-result.png)

---

## 6. 依赖、许可与风险

- **无新增 npm 依赖**；Three.js r160.1 本地 vendor（MIT，保留 `LICENSE-three.txt`）。
- 候选扫描模型 **未加入仓库**：Sketchfab 下载需要登录，且必须附 CC BY 署名；在下载和法务确认前不进入生产。
- CC BY 4.0 不是“无限制”：必须署名、链接许可证、注明修改；不能用 CC BY-NC。
- 3D 渲染需要 WebGL；需在真实桌面/移动设备验证 GPU/降级策略。
- 六枚/三枚克隆模型的性能、贴图大小、移动端显存需要实测；40 MB BenP5 模型不应直接上线。
- 生产替换仍是独立后续阶段；本次未改动 `apps/web` 或后端。

---

## 7. 建议的下一步（需确认后执行）

1. 确认采用 **Three.js + 自建几何 + 可选 Artec/AyoubBani 扫描模型** 的混合方案。
2. 下载所选 CC BY 模型（需 Sketchfab 登录），记录作者、模型名、UID、许可证、下载日期，加入 `ATTRIBUTION.md`。
3. 用 glTF 优化工具压到目标面数/纹理大小；保留原始文件哈希。
4. 在隔离 demo 中用 GLB 替换程序化币体，验证三枚克隆、正反面朝向、真实 API 结果。
5. 通过 MCP 截图与性能测试后，才提交生产 UI 替换；**本次不替换**。

---

## 8. 最终建议

**推荐：先采用当前演示的 Three.js 自建方孔钱方案；后续用 Artec 3D CC BY 4.0 扫描模型做视觉增强。**

理由：

- 与现有原生前端兼容，不需要 React/整套框架迁移；
- 不新增 npm 依赖，Three.js MIT 可 vendor；
- 三枚独立旋转、真实厚度/方孔/正反面、落地/回弹、API 币面对齐都已在隔离 demo 实际验证；
- 唯一 MIT 参考 `lifechoices` 可用于物理/灯光思路；
- 无许可证的 `threejs-coin`、`FLIP`、`coin-flip` 不进入代码或资产；
- 中国古钱扫描模型存在 CC BY 4.0 可选，但需登录下载、署名和针对 Web 优化；不在未确认前替换生产页面。
