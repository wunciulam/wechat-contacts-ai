# 2026-12-09 控件与表面层级统一（已确认并写入 design.md）

分支：`codex/style-level1`。本文把本轮实际落地的东西整理成可并入 `design.md` / `设计偏好.md` 的规则候选；
用户已确认，规则已并入 design.md 与 docs/design-tokens.md；本文件保留为实施记录。

## 1. 本轮用户取舍

| 项 | 保留 | 去掉 |
|---|---|---|
| 标签 | `ui-tag`（T1 中性 + T2 六色 tone） | 旧 .tag 系列、手写 rounded-full 胶囊 |
| Tab / 分段 | SEG4：灰槽 + 白底选中 + 1px 投影 | 工作台 Tab 灰底选中、验收页 shadow 版、续期按钮式筛选、客户详情自绘 Tab |
| 按钮 | `btn-primary / secondary / ghost`（BT1–BT3） | 暂未删 `.btn-sm` / `.btn-danger`（依赖多，待定） |
| 勾选 | 公共 `Checkbox`（CB1，16px 原生 + accent 黑） | 5 组自绘勾选、图标式勾选（Button + Square/CheckSquare） |
| 表面 | 见第 2 节 | 有边无影 / 有影无边混用 |

## 1.1 配色（2026-12-09 用户选定「清透冷调」）

画布 `:root` token 已在 `index.css` 落地：

| 用途 | token | 值 |
|---|---|---|
| 画布 | `--color-canvas` | `#fafcff` |
| 细分隔线/卡片描边 | `--color-border-soft` | `#e8edf5` |
| 强调色 | `--color-accent-500 / 600` | `#3b82f6` / `#2563eb` |
| 成功 | `--color-success-500 / 600` | `#10b981` / `#059669` |
| 危险（语义保留） | `--color-danger-500` | `#e11d48` |
| 七色主色 | `--color-brand-sky/blue/indigo/violet/pink/emerald/amber` | #38bdf8 / #3b82f6 / #6366f1 / #a855f7 / #ec4899 / #10b981 / #f59e0b |

规则：

- 色阶 50–900 不逐个写死，统一用 `color-mix(in oklab, 主色 X%, white/black)` 派生：浅色 5/10/22/36/55%，深色混黑 12/28/44/58%。
- 标签底色 = 主色 13–16% 混白；文字 = 主色 72% 混黑。
- 分类看板循环顺序按「相邻不同色系」排列：sky → emerald → amber → violet → blue → pink → indigo。
- 主操作仍是纯黑，不因换色改成彩色按钮。
- 阴影随新画布调淡一档（卡片 0.03 / 悬停 0.05）。

## 2. 表面层级规则（本轮新增，待确认）

原则：**只有直接铺在画布上的独立卡片才有投影；卡片和弹窗内部的块一律无投影或直接变灰底**。
层级靠「画布 → 卡片 → 嵌入块」三级表达，不靠给每一层都加边框和阴影。

| 层级 | 类 | 规格 | 用在哪 |
|---|---|---|---|
| 画布 | `--color-canvas #f5f5f5` | 浅灰 | 页面内容区 |
| 卡片 | `.surface-card` | 白底 + 1px gray-200 + 12px 圆角 + `--shadow-card` | 列表项、KPI、面板、表格外层容器 |
| 可点卡片 | `.surface-card-interactive` | 悬停：边框 gray-300 + `--shadow-card-hover` | 可进入详情的卡片 |
| 嵌入块 | `.surface-inset` | gray-50 底 + 1px gray-200 + 8px 圆角 + 无投影 | 弹窗内分组、步骤块、空状态、勾选容器 |
| 嵌入数据区 | `.surface-flat` | 白底 + 1px gray-200 + 8px 圆角 + 无投影 | 弹窗内的表格外层、数据卡、邀请码列表 |
| 浮层 | 既有浮层阴影 | 弹窗 12px 圆角 + shadow-2xl；popover 8px + 浮层阴影 | 弹窗、抽屉、下拉、批量操作浮条 |
| 看板列 | `.surface-card` + `overflow-hidden` | 白底 + 边 + 12px + 投影；头部用规范色循环渐变 | 客户分类的每个分栏 |
| 列内条目 | `.surface-flat` | 白底 + 边 + 8px，无投影 | 分栏里的客户卡（避免阴影套阴影） |

阴影 token：

```css
--shadow-card: 0 1px 2px rgb(23 23 23 / .04), 0 4px 12px rgb(23 23 23 / .04);
--shadow-card-hover: 0 4px 14px rgb(23 23 23 / .07);
```

禁止：
- 卡片上再写 `shadow-sm/lg/xl` 或手写 box-shadow；
- 弹窗内部的块加卡片投影（会出现「框里套框」）；
- 同一页面同时出现「有边框无阴影」和「有边框有阴影」两种卡片；
- 用阴影表达层级：层级只靠白卡/灰底/边框三件套，阴影只属于「画布上的卡片」和「浮层」。

### 看板与分类色

- 分栏颜色按看板顺序循环取规范色（amber → blue → green → violet → rose），不看分类自定义颜色；未分类用中性灰。
- 分栏头部：同色系浅色渐变（顶部约 14% 混白，向下到白），悬停加深到 20%。
- 分栏内的记录块：同色最浅底（约 7% 混白），不再用左侧黑色竖杆表达强调。
- 页面顶部（标题 + Tab 行）保持白色底 + 1px 底边，内容区才是浅灰画布。

## 3. 控件统一规则

### 标签
- 唯一实现：`components/ui/Tag.tsx`，视觉 20px 高 / 4px 圆角 / 8px 内距 / 12px 字号 / 500 字重。
- 颜色只用六个业务 tone：neutral / blue / green / amber / violet / rose（另有 inverse 表示强调）。
- 同一个业务标签在列表、详情、侧栏必须同色：客户标签与意向产品统一走 `services/tagAppearance.ts` 的 `customerTagTone`。
- 可勾选的标签（批量打标签）：未选中 = 规范色 `Tag` 可点击；选中 = 同一个 `Tag` 右侧出现 ×，点 × 取消。颜色一律来自 `customerTagTone`，不再用蓝底/玫红底自绘 chip。
- 分类看板的分栏色不读分类自定义颜色，按顺序循环规范色；分类自身的颜色仍用于图标/管理页。
- 禁止：手写 `rounded-full` 胶囊、旧 `.tag*` 类、为规避语义色而新造色。

### Tab 与分段
- 两层分工：
  - **一级 Tab**（页面/模块切换）：`components/ui/Tabs.tsx`，文字 16px、选中黑字 + 2px 黑色下划线，问隔 28，手机 15px。
  - **分段筛选**（同页筛选）：`components/ui/Segmented.tsx`，灰槽 + 白底选中。
- 页面头部只保留一行：一级 Tab 靠左，时间与设置项紧随其后，主操作靠右；不再用「页面标题 + 二级 Tab」两行堆叠。
- 头部操作按钮统一用标准尺寸（36px），不使用 `size="sm"` 的紧凑按钮；手机换成等距图标，命中区 ≥36px 且不换行。
- 唯一实现：`components/ui/Segmented.tsx`（筛选）与 `components/ui/Tabs.tsx`（页面级）。
- 视觉：灰槽 `gray-100` + 白底选中 + 1px 投影；槽内距 4、圆角 6。
- 尺寸：`size="sm"`（28px，列表筛选）、`size="md"`（32px，页面级切换；手机 40px）。
- 撑满：`fill` 让选项等分容器（登录页分段、全宽筛选）。
- 手机：能放下时等宽自适应并占满宽度；放不下时横向滚动，滚动条隐藏；不出现常驻滚动条挤占高度。
- 语义：内容切换用 `kind="tab"`（role=tab + aria-selected + 方向键），筛选用 `kind="toggle"`（aria-pressed）。
- 手机命中区由容器撑到 44px，不靠放大字号。
- 禁止：用 Button 手拼 tab、用按钮式筛选、同页混用两种选中样式。

### 勾选
- 唯一实现：`components/ui/Checkbox.tsx`（16px、原生 appearance、accent-color #171717）。
- 所有「可勾选」语义都必须用它：行选择、全选、待办完成、批量选择。
- 44px 命中区用容器/label 实现，勾选框视觉恒为 16px。
- 选择框紧邻对象内容（如头像左侧），不得用头像、正文等对象本身充当选择框。
- 禁止：自绘 `appearance:none` + `::before/::after`、用图标按钮冒充勾选框、用头像充当选中框（待定，见未决项）。

### 选中态
- 同一页面只允许一种选中表达：分段=白底+投影；卡片选中=1px 黑边（`aria-pressed=true`）；勾选=原生勾。
- 禁止同一控件同时用底色 + 边框 + 投影三种方式表达选中。

## 4. 验收项（每次界面改动）

1. 桌面 1304×880、手机 390×844 各截一次，看画布/卡片/嵌入块三层是否成立；
2. 卡片是否还有手写 shadow 或「有边无影」混用；
3. 标签是否全部来自 `Tag`，同一业务标签两处是否同色；
4. Tab/分段是否全部来自 `Segmented`，选中样式是否一致；
5. 勾选是否全部来自 `Checkbox`，手机命中区 ≥44px；
6. `npm run check:types` + `npm run check:ui` 通过；发布前跑 `check:release`。

## 5. 未决项

- 按钮 `size="sm"`（46 处）与 `.btn-danger`（1 处）是否保留（本轮未动）；
- 图表/表格内滚动容器等遗留样式清理；
- 登录页分段已并入 `Segmented`（fill 撑满，手机 40px），批量打标签改为规范色 Tag + ×，保单手机端改为头像旁 Checkbox——三项已按用户要求落地，待视觉验收。

## 6. 证据

- 控件盘点页：`.oil-ui/control-audit-20261209/index.html`
- 视觉层级探索：`.oil-ui/style-explore-20261209/style-explorer.html`
- 截图：`output/style-level1/`（工作台、联系人、保单、客户详情、列表视图、手机）
