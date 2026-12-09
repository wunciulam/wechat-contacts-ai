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

## 6. 使用约束

- 主操作永远纯黑；不新增彩色主按钮。
- 不新增 slate/zinc 灰阶；不混用自定义灰。
- 页面级颜色修改只改 token，不在页面写 hex。
- 新控件先检查 `components/ui` 是否已有唯一实现，没有再新增并登记到 design.md。
