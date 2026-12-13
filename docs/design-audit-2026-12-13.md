# 系统 UI 现状审计（2026-12-13）

范围：`components/` 全部 tsx/ts（70 个文件）+ `App.tsx` + 三个 CSS 入口。
方法：静态扫描（圆角工具类、阴影、原始灰阶、硬编码色值、原生控件、是否引用 `components/ui`）+ 规范页运行时自检。
结论口径：以 `design.md` 为唯一标准；「未组件化」指手写视觉结构或绕过 `components/ui` 的界面。

## 1. 未组件化 / 绕过公共组件

| 文件 | 现象 | 影响 |
|---|---|---|
| `components/ProductSpecModal.tsx` | 344 行，34 处 `rounded-*`、25 处 `shadow-*`，**完全不引用 `components/ui`**，自己拼弹窗/按钮/卡片 | 最大的一处手写弹窗，换肤必须重写 |
| `components/ContactDetailSidebar.tsx` | 602 行、103 处原始灰阶、**10+ 个原生 `<button>`**、原生 `<input>` | 客户详情侧栏未使用 Button/Input |
| `components/ImportModal.tsx` | 1902 行、91 灰阶、19 圆角、原生 file input | 体量最大的页面级组件（file 属允许例外） |
| `components/ContactList.tsx` | 79 灰阶、15 圆角、4 处手写卡片 | 列表页卡片与筛选未统一 |
| `components/FollowUpDashboard.tsx` | 69 灰阶、14 圆角 | 工作台旧版仪表盘 |
| `components/PolicyDashboard.tsx` | 53 灰阶、7 圆角 | 保单页卡片 |
| `components/Sidebar.tsx` | 42 灰阶、10 圆角 | 侧栏仍用原始灰阶而非 token |
| `components/ComponentAcceptancePage.tsx` | **61 处硬编码 hex** | 验收演示页，不属于业务但会污染主题 |
| `components/Logo.tsx` / `useChatMarquee.ts` | 不引用 ui 库 | Logo 属品牌资源，可保留；marquee 为逻辑钩子 |

原生控件统计：原生 `<button>` 32 处（集中在 ContactDetailSidebar）、原生 `<input>` 15 处（含 file/checkbox 允许例外）。

## 2. 规范偏离

| 维度 | 现状 | 规范 |
|---|---|---|
| 圆角 | `rounded-md` 61、`rounded-lg` 46、`rounded-xl` 31、`rounded-2xl` 11、`rounded-full` 11、`rounded-sm/3xl` 各 1 —— 同时存在 5 种圆角 | 只用 6 / 8 / 12 / 16 / 999（偶数步径） |
| 阴影 | 31 处 `shadow-*` 工具类（含 sm/md/lg/xl），多为装饰性 | 只两档：card / popover |
| 颜色 | 178 处硬编码 hex 在 `index.css`；`components` 内 66 处（61 在验收页）；**453 处 `text-/bg-/border-gray-*`** 原始灰阶 | 全部走 token（ink/muted/edge） |
| 描边 | 大量 `border-gray-100/200`，与 `--color-border-soft` 并存 | 统一 `rgba(16,24,40,.06/.07/.09/.16/.22)` |
| 动效 | 107 处 `transition-*`、19 处 `animate-*`（其中 AI 卡片 10s 呼吸、光斑） | 只保留：hover 变色 150ms、弹层进出、AI 光斑（已确认保留） |
| 间距 | 页面级 20/24 混用；卡片 16/12 混用 | 标尺 4/6/8/12/16/20/24/32 |
| 按钮 | 除公共 Button 外仍有原生 button（侧栏 10+） | 一律 Button / IconButton |

## 3. 换肤缺口（改主题时会被漏掉的地方）

| 位置 | 原因 | 处理 |
|---|---|---|
| `index.css` 178 处 hex | 部分颜色写死在规则里，未走 `@theme` token | 提炼为 token（颜色/描边/阴影） |
| 453 处 `gray-*` 工具类 | 直接使用灰阶，不读 token | 映射到 ink/muted/edge token |
| `components/ProductSpecModal.tsx` | 手写 34 圆角 + 25 阴影 | 重写为 WorkspaceDialog + 公共控件 |
| `components/ContactDetailSidebar.tsx` | 原生 button/input + 灰阶 | 换用 Button/Input/Tag |
| `components/ComponentAcceptancePage.tsx` | 61 处 hex | 演示页，改为 token 或标注「非生产」 |
| `styles.css` | 旧蓝色主题，当前未被入口引入 | 删除或标记废弃 |
| `ui-acceptance.css` | 验收页专用样式（非分层） | 并入 `@layer components` 或限定作用域 |
| `tools/*/popup.css` | 浏览器扩展弹窗样式 | 独立主题，换肤时单独处理 |
| `assets/index-*.css` / `assets/*.js` | 构建产物被提交进仓库 | 不应参与换肤，仓库清理 |
| 内联颜色 `style={{ color/background }}`（6 处） | 分类色按数据动态注入 | 保留，但必须只取分类 token |

## 4. 迁移优先级

1. **P0（换肤阻塞）**：`index.css` hex 提炼、`gray-*` 映射、`ProductSpecModal` 重写、`ContactDetailSidebar` 控件替换。
2. **P1（一致性）**：`ContactList` / `FollowUpDashboard` / `PolicyDashboard` / `Sidebar` 的卡片、圆角、灰阶统一。
3. **P2（收尾）**：验收页与扩展弹窗、构建产物清理、动效收敛。

## 5. 规范页对应

`/style-components.html` 顶部新增「系统现状」区，展示上述统计与迁移清单；「规范符合性」区对已迁移组件做运行时自检（18 项），未迁移条目不参与自检，避免假绿。
