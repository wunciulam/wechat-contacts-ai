# 设计 Token 与色阶（2026-12-09）

以 `index.css` 的 `@theme` 实际值为准；本表用于查值与理解派生规则，不另建一套。
新增界面直接引用 token 或公共类，不写死十六进制。

## 1. 颜色

### 画布与中性色

| Token / 类 | 值 | 用途 |
|---|---|---|
| `--color-canvas` / `bg-canvas` | #fafcff | 页面画布 |
| white | #ffffff | 卡片、弹窗、表格、输入底 |
| gray-50 | #fafafa | 浅底、表头、悬停 |
| gray-100 | #f5f5f5 | 槽、选中浅底、分段背景 |
| `--color-border-soft` | #e8edf5 | 画布卡片、嵌入块描边 |
| gray-200 | #e5e5e5 | 通用边框、表格线 |
| gray-300 | #d4d4d4 | 悬停边框、占位图标 |
| gray-400 | #a3a3a3 | 占位、辅助图标 |
| gray-500 | #737373 | 次要文字、辅助说明 |
| gray-600 | #525252 | 表单说明 |
| gray-700 | #404040 | 常规文字、次按钮 |
| gray-900 | #171717 | 标题、主按钮、一级 Tab 选中 |

### 七色主色（500 档）

| Token | 值 | 色相 |
|---|---|---|
| `--color-brand-sky` | #38bdf8 | 天蓝 |
| `--color-brand-blue` | #3b82f6 | 正蓝 |
| `--color-brand-indigo` | #6366f1 | 靛蓝 |
| `--color-brand-violet` | #a855f7 | 紫罗兰 |
| `--color-brand-pink` | #ec4899 | 玫粉 |
| `--color-brand-emerald` | #10b981 | 翡翠 |
| `--color-brand-amber` | #f59e0b | 琥珀 |

### 语义色

| Token | 值 | 用途 |
|---|---|---|
| `--color-accent-500 / 600` | #3b82f6 / #2563eb | 强调、链接、KPI 图标 |
| `--color-success-500 / 600` | #10b981 / #059669 | 成功、已完成 |
| `--color-danger-500 / 600` | #e11d48 / #be123c | 逾期、错误、删除 |

### 色阶派生（50–900）

不逐个定义，统一由主色混合派生，保证同色相过渡自然：

```css
/* 浅色：与白混 */
50  = color-mix(in oklab, 主色  5%, white);
100 = color-mix(in oklab, 主色 10%, white);
200 = color-mix(in oklab, 主色 22%, white);
300 = color-mix(in oklab, 主色 36%, white);
400 = color-mix(in oklab, 主色 55%, white);
500 = 主色;
/* 深色：与黑混 */
600 = color-mix(in oklab, 主色 88%, black);
700 = color-mix(in oklab, 主色 72%, black);
800 = color-mix(in oklab, 主色 56%, black);
900 = color-mix(in oklab, 主色 42%, black);
```

标签：底色 = 主色 13–16% 混白，文字 = 主色 72% 混黑。
KPI 图标淡底：语义色 9–10% 混白。
看板头部渐变：主色 14% 混白 → 白（悬停 20%）。
栏内记录块：主色 7% 混白。

## 2. 圆角

| Token | 值 | 用途 |
|---|---|---|
| `--radius-md` | 6px | 按钮、输入、分段槽 |
| `--radius-lg` | 8px | 嵌入块、表格容器 |
| `--radius-xl` | 10px | 次级容器 |
| `--radius-2xl` | 12px | 画布卡片、看板列、弹窗 |
| `rounded-full` | 9999px | 头像、圆点、胶囊（仅限已确认场景） |

## 3. 阴影

| Token | 值 | 用途 |
|---|---|---|
| `--shadow-card` | 0 1px 2px rgb(23 23 23 / .03), 0 4px 12px rgb(23 23 23 / .03) | 画布卡片 |
| `--shadow-card-hover` | 0 4px 14px rgb(23 23 23 / .05) | 可点卡片悬停 |
| 浮层 | 弹窗 shadow-2xl / popover 0 4px 16px #17171714 | 弹窗、下拉、批量条 |

规则：卡片与弹窗内部不再加卡片投影；不用 shadow 表达层级，层级靠画布/卡片/灰底三件套。

## 4. 维度

| 项 | 值 |
|---|---|
| 间距 | 4 / 8 / 12 / 16 / 20 / 24 / 32 |
| 控件高（桌面） | 输入 38、按钮 36、紧凑按钮 28（仅表格内）、标签 20 |
| 控件高（手机） | 输入/触控目标 44；分段 md 40；一级 Tab ≥44 |
| 字号 | 页面标题 18/28、弹窗标题 16/24、正文 14/20、标签与表头 12/16 |
| 字体 | "Inter","PingFang SC","Microsoft YaHei",sans-serif |

## 5. 分类色循环

看板列、管理分类弹窗、新建分类统一按顺序取色，不读用户手选旧值：

1. sky #38bdf8
2. emerald #10b981
3. amber #f59e0b
4. violet #a855f7
5. blue #3b82f6
6. pink #ec4899
7. indigo #6366f1
8. 未分类：gray-500 #737373

持久化：颜色写入分类数据（`category.color`），排序不改变颜色；新建分类取未使用的主色；旧数据在加载时归一化一次。

## 6. 使用约束

- 主操作永远纯黑；不新增彩色主按钮。
- 不新增 slate/zinc 灰阶；不混用自定义灰。
- 页面级颜色修改只改 token，不在页面写 hex。
- 新控件先检查 `components/ui` 是否已有唯一实现，没有再新增并登记到 design.md。

## 7. 表面层级（类 = 视觉约定）

| 类 | 规格 | 用途 |
|---|---|---|
| `.surface-card` | 白底 + 1px `--color-border-soft` + 12px 圆角 + `--shadow-card` | 画布上的卡片、KPI、面板、表格外层、看板列 |
| `.surface-card-interactive` | 在卡片基础上：悬停边框 gray-300 + `--shadow-card-hover`，过渡 150ms | 可进入详情的卡片 |
| `.surface-inset` | gray-50 底 + 1px gray-200 + 8px 圆角，无投影 | 弹窗内分组、步骤块、空状态、勾选容器 |
| `.surface-flat` | 白底 + 1px `--color-border-soft` + 8px 圆角，无投影 | 弹窗内表格外层、数据卡、看板列内条目 |
| 浮层 | 弹窗 12px 圆角 + shadow-2xl；popover 8px + 0 4px 16px #17171714 | 弹窗、抽屉、popover、批量条、toast |

规则：卡片与嵌入块内部不得再加卡片投影；不要用 `shadow-sm/lg/xl` 装饰；层级靠「画布 → 卡片 → 嵌入块」三层表达。

## 8. 公共控件尺寸 token

来自 `components/ui/ui-system.css` 的 `:root`：

| Token | 值 | 用途 |
|---|---|---|
| `--ui-control-height` | 38px | 桌面输入/下拉/日期 |
| `--ui-control-height-mobile` | 44px | 手机输入 |
| `--ui-button-height` | 36px | 桌面按钮 |
| `--ui-touch-target` | 44px | 手机命中区 |
| `--ui-tag-height` | 20px | 标签视觉高 |
| `--ui-tag-radius` | 4px | 标签圆角 |
| `--ui-tag-font-size` / `line-height` | 12px / 16px | 标签字号 |
| `--ui-tag-padding-inline` | 8px | 标签左右内距 |
| `--ui-tag-gap` | 4px | 标签内 gap |

## 9. 一级 Tab 与分段

| 项 | 一级 Tab（`components/ui/Tabs.tsx`） | 分段（`components/ui/Segmented.tsx`） |
|---|---|---|
| 用途 | 页面/模块切换 | 同页筛选 |
| 容器 | 无底色，文字间 gap 28（手机 18） | gray-100 槽，内距 4，圆角 6 |
| 选项 | 16px / 500，padding 10px 0 12px | `sm` 28px、`md` 32px（手机 md 40px） |
| 选中 | 黑字 600 + 2px 黑色下划线 | 白底 + 深色字 + 1px 投影 |
| 交互 | role=tab + aria-selected + 方向键 | toggle 用 aria-pressed |
| 撑满 | — | `fill` 等分撑满（登录页等） |
| 手机 | ≥44px 高 | 能放下时等分占满；放不下才滚动，滚动条隐藏 |

## 10. 页面头部

| 项 | 桌面 | 手机 |
|---|---|---|
| 高度 | 60px（padding 8/24） | 56px（padding 4/12） |
| 结构 | 一级 Tab 靠左 → 设置项 → 主操作靠右 | 菜单 + 一级 Tab + 图标操作 |
| 操作按钮 | 默认 36px，`flex:none`、不换行 | 36px 图标，5 个以内单行 |
| 禁止 | 页面标题单独占一行、按钮被压缩成竖排 | 横向溢出 |

## 11. 可视化基准

设计规范的可视化基准页：`style-guide.html` + `style-guide.tsx`（dev 地址 `/style-guide.html`，构建入口同名）。它直接引用 `index.css` 与 `components/ui` 组件渲染；token 变化页面同步变化，改了 token 需回看该页。

## 2026-12-13 组件规范（间距 / 圆角 / 高度 / 反馈）

规范值集中在 `components/ui/ui-next.css` 的 `--ds-*` 变量；本节是判断组件是否合规的唯一标准。

### 间距标尺

| Token | 值 | 用途 |
|---|---|---|
| `--ds-space-1` | 4px | 图标与文字、标签内间隙 |
| `--ds-space-2` | 6px | 标签与控件、错误提示与输入框 |
| `--ds-space-3` | 8px | 控件内图标间距、紧凑分组 |
| `--ds-space-4` | 12px | 面板内边距、卡片内边距、按钮左右 |
| `--ds-space-5` | 16px | 卡片之间、表单字段之间、弹窗底部 |
| `--ds-space-6` | 20px | 弹窗内容区边距（上限）、页面主区边距 |
| `--ds-space-7` | 24px | 页面分区间距 |
| `--ds-space-8` | 32px | 大区块分隔 |

规则：弹窗内容区上下左右一律 ≤ 20px；页面内容区 24–26px；卡片内 12–16px；字段之间 16px；标签与控件 6px。

### 圆角标尺

| Token | 值 | 用途 |
|---|---|---|
| `--ds-radius-tag` | 6px | 标签、计数角标 |
| `--ds-radius-control` | 9px | 按钮、输入框、下拉 |
| `--ds-radius-inner` | 12px | 内嵌信息块、空状态 |
| `--ds-radius-card` | 15px | 面板、卡片、KPI |
| `--ds-radius-pill` | 999px | 胶囊（仅小控件） |

### 高度标尺

| Token | 值 | 用途 |
|---|---|---|
| `--ds-height-sm` | 30px | sm 按钮、列表内联动作 |
| `--ds-height-control` | 38px | 输入框、下拉、默认按钮 |
| `--ds-height-touch` | 44px | 手机端可点区域 |

### 描边与阴影（同源于墨色 `#101828`）

| 层级 | 描边 | 阴影 |
|---|---|---|
| 面板 / 卡片 | `rgba(16,24,40,.09)` | `0 1px 2px rgba(16,24,40,.05), 0 10px 24px -18px rgba(16,24,40,.22)` |
| 内嵌块 | `rgba(16,24,40,.07)` | 无 |
| 行分隔 / 标题条 | `rgba(16,24,40,.06)` | 无 |
| 输入框 | `rgba(16,24,40,.16)` | 聚焦：墨色描边 + `0 0 0 3px rgba(16,24,40,.08)` |
| 次级按钮 | `rgba(16,24,40,.09)` | `0 1px 2px rgba(16,24,40,.05)` |
| 勾选框 | `rgba(16,24,40,.22)` | 无 |

### 状态反馈（每个可点元素都要有）

| 元素 | hover | active | 聚焦 | 禁用 |
|---|---|---|---|---|
| primary 按钮 | 背景 `#000`，上浮 1px，投影 `0 6px 16px -8px rgba(16,24,40,.55)` | 回落，投影收为 `0 1px 2px` | `0 0 0 3px rgba(16,24,40,.08)` | 40% 透明、不可点 |
| secondary 按钮 | 底 `--ds-inner`、描边转 `--ds-muted-2` | 底 `--ds-slate-100` | 同上 | 同上 |
| ghost 按钮 | 底 `--ds-slate-100` | 底 `--ds-slate-200` | 同上 | 同上 |
| 文字按钮 | 下划线（下移 3px、1.5px 粗） | 70% 透明 | 同上 | 同上 |
| 图标按钮 | 底 `--ds-slate-100` | 底 `--ds-slate-200` | 同上 | 同上 |
| 输入框 | — | — | 墨色描边 + 3px 柔光 | 50% 透明 |
| 错误输入框 | — | — | 珊瑚描边 + `0 0 0 3px rgba(225,29,72,.10)` | — |

### 颜色使用边界

1. 主操作只有黑色；语义色只用于状态与分类，不用于装饰。
2. 分类色 8 支（莓果粉/珊瑚/天青/深青/翡翠/苔绿/靛蓝/石墨），每支 7 阶；只用 `50`（浅底）、`100`（描边）、`600`（图标与日期）、`700`（文字）。
3. 琥珀色板已废止，对应位置改用苔绿；淡紫不作为首要装饰色。
4. 彩色只出现在：图标块、标签、头像、分类卡底色、KPI 标题字。其余一律中性。

### 组件符合性检查

组件预览页 `style-components.html` 会在运行时实测并给出「符合 / 不符合」：

| 组件 | 规范 |
|---|---|
| primary 按钮 | 底 `#111318`、圆角 9px、高 36px |
| secondary 按钮 | 描边 `rgba(16,24,40,.09)`、高 36px |
| 按钮反馈 | primary / secondary 必须定义 `:hover` |
| 输入框 | 高 38px、圆角 9px |
| 多行输入 | 上下 10px、左右 12px |
| 表单字段 | 标签与控件间距 6px |
| 下拉触发器 | 高 38px、圆角 9px |
| 勾选框 | 16 × 16 |
| 标签 | 高 22px、圆角 6px |
| 分段选中 | 白底、圆角 7px |
| 一级 Tab | 选中下划线 2px |
| 弹窗内容 | 上下左右 ≤ 20px |
| KPI 卡 | 白底、圆角 15px |

任何一项「不符合」都不算完成；改动组件后必须重新跑一遍预览页与 `npm run check:release`。
