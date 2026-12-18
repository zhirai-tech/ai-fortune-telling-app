# 阶段 15B：个人资料纯本地存储与八字预填实施报告

**日期：2026-10-27**  
**项目：`E:/yijing-agent`**  
**基线：`5910615 docs: record stage15 bazi profile visualization report`**  
**结论：通过。个人资料仅保存在本地；八字计算请求只发送必要出生参数；旧历史兼容；清除资料不影响历史/收藏。**

---

## 1. 明确区分两件事

本报告严格区分：

1. **个人资料本地保存**：昵称、性别、出生地、时区、出生日期/时间等档案只写入浏览器 localStorage，不发送到后端。
2. **八字计算请求**：点击“排四柱”时，现有 `/api/bazi/chart` 仍会在网络中接收必要的出生计算参数。应用不是完全离线；八字计算依赖后端。

没有新增个人资料 API、登录、云同步或数据库存储。

---

## 2. 个人资料服务

新增统一客户端服务：

```text
apps/web/src/core/profile.js
apps/web/src/core/profile.d.ts
```

存储键：

```text
yj_personal_profile_v1
```

数据结构版本：

```text
version: 1
```

字段：

```text
name
gender
country
birthplace
timezone
birthDate
birthTime
timeKnown
updatedAt
```

规则：

- 只使用 localStorage。
- 页面进入时读取。
- 用户主动保存后更新。
- 不同算法共用一个服务，不各自维护资料。
- 未填写字段保持为空/unknown。
- 个人资料与八字历史记录分开。
- 数据格式异常返回安全错误，不清空其他记录。
- 不写日志、不埋点、不上传。

---

## 3. 页面

新增：

```text
/pages/profile.html
```

入口：

```text
我的 → 个人资料
```

页面包含：

- 称呼
- 性别
- 国家/地区
- 出生城市
- 采用时区（固定 UTC+8）
- 出生日期
- 出生时间
- 不清楚时间
- 保存到本机
- 清除个人资料

清除个人资料有确认弹窗，明确说明只删除这份档案，不删除八字/易经/塔罗历史或收藏。

### 八字页面

- 打开时从本地资料自动预填。
- 提供“保存为个人资料”按钮，保存只写 localStorage。
- 资料摘要显示姓名、性别、出生地、时区、时间精度。
- 资料修改只影响后续排盘；不修改已保存的旧八字结果。

---

## 4. 八字请求数据边界

实际浏览器捕获的 `/api/bazi/chart` 请求体：

```json
{
  "date": "1990-05-01",
  "time": "08:00",
  "timeKnown": true,
  "timezone": "Asia/Shanghai"
}
```

没有发送：

- name
- gender
- country
- birthplace
- 完整 profile 对象
- 历史/收藏等无关数据

实际保存资料和“保存为个人资料”操作没有产生 `/api/*` 请求。

---

## 5. 真实浏览器验收

### 保存与刷新

实际填写：

```text
称呼：小林
性别：女
国家：中国
城市：上海
日期：1990-05-01
时间：08:00
```

结果：

- localStorage 写入 `yj_personal_profile_v1`
- 刷新后全部字段恢复
- 没有 `/api/*` 请求

### 八字自动预填

进入八字页：

```text
date 1990-05-01
time 08:00
gender female
city 上海
timezone Asia/Shanghai
```

四柱：庚午/庚辰/丙寅/壬辰

资料摘要：

```text
小林 · 女 · 中国 · 上海 · Asia/Shanghai · 时间精确到分钟
```

### 请求字段

网络实际请求仅：

```text
date, time, timeKnown, timezone
```

没有个人资料档案。

### 清除资料

清除个人资料后：

- `yj_personal_profile_v1` 为 null
- `yj_bazi_history_v1` 仍为 1 条
- 当前八字记录未删除
- 页面提示“历史记录和收藏未改变”

### 异常资料

将个人资料写成损坏 JSON：

- 个人资料页显示“个人资料读取失败，请重新填写。”
- 八字页显示相同安全提示
- `yj_bazi_history_v1` 测试记录仍保留
- 没有清空其他数据

### 离线

- 断网时个人资料页仍可以填写并保存到 localStorage
- 八字页已加载时断网点击排盘：
  - 显示“后端 API 不可用，请检查服务是否启动。”
  - 不产生虚假命盘

### 旧记录

模拟阶段 14 八字记录（无新增资料字段）：

- 正常显示四柱
- 资料显示「性别未填写 / 出生地未填写」
- 五行图兼容
- 无报错

---

## 6. 修改/新增文件

新增：

```text
apps/web/src/core/profile.js
apps/web/src/core/profile.d.ts
apps/web/pages/profile.html
apps/web/src/pages/profile.js
apps/web/styles/profile.css
tests/unit/profile.test.ts
docs/reports/stage15b/
```

修改：

```text
apps/web/pages/me.html             个人资料入口
apps/web/pages/bazi.html           资料/保存按钮/链接
apps/web/src/pages/bazi.js         预填、保存、最小请求
apps/web/styles/bazi.css           资料操作区
apps/web/src/core/storage.js       clear-all 同时清除个人资料
apps/web/src/pages/settings.js     清空文案包含个人资料
```

没有新增后端个人资料接口，没有修改数据库。

---

## 7. 自动化测试

```text
Test Files  44 passed (44)
Tests       238 passed (238)

pnpm verify        0
pnpm data:validate 0
```

新增测试：

- 本地资料保存/读取
- 资料版本
- 损坏数据安全错误
- 清除资料只删除 profile key
- 未填写时间不伪造
- 原有八字/易经/塔罗/聊天/每日/决策回归

---

## 8. 数据与服务

- `data/iching/v1`：12/12 未变
- 外部数据集未访问
- 未清空用户 localStorage
- 测试使用隔离 context
- 未调用付费远程模型
- 3100 / 3101 / 3110 在运行

---

## 9. 未验证/限制

1. 不同设备、浏览器、站点来源之间不会自动同步。
2. 未验证真实多设备同步（设计上不提供）。
3. 时区仍固定 UTC+8；个人资料不改变八字引擎时区规则。
4. 出生地只作为本地资料，不参与真太阳时/经度修正。
5. 性别当前仅保存，不改变排盘。
6. 个人资料不是加密存储；只依赖 localStorage 同源隔离。
7. 八字计算仍需要后端网络；断网只能查看/编辑本地资料，不能完成新排盘。
8. 阶段 15 的 AI 失败重试、旧记录、图表和窄屏回归仍通过；本次未额外调用 AI。

---

## 10. Git

本阶段提交在报告提交后补充。

## 11. Git 提交

- `563991a feat(profile): keep personal profile local-only and prefill bazi`

---

## 12. 紧凑布局修正

按要求把个人资料和八字出生资料改为两列紧凑布局：

- 称呼 + 性别：同一排
- 国家/地区 + 出生城市：同一排
- 出生日期 + 出生时间：同一排
- 时区：单独一行
- 不清楚时间：放在出生时间下方，不额外占一整行

八字页面同样把出生日期与出生时间并排，资料网格保留两列。

390px 实测：

- 称呼/性别输入 y 坐标一致
- 国家/城市 y 坐标一致
- 出生日期/出生时间 y 坐标一致
- `scrollWidth=375`、`clientWidth=375`，无横向溢出

截图：

- [个人资料紧凑布局](stage15b/local-profile-compact.png)
- [八字紧凑出生资料](stage15b/bazi-compact.png)

- `1c859a4 style(profile): compact birth fields into two-column rows`
