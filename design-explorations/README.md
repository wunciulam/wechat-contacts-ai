# 设计探索交接（换肤 / 视觉规范）

> 给接手的设计 Agent：先读完这一页，再动手。
> 本目录与分支 `codex/design-exploration` 只做**探索与打磨**，不发布、不合并进功能线。
> 最后更新：2026-12-14

## 用户当前的态度（2026-12-14 原话归纳）

- 这一轮换肤「效果很差」，**不是最终版本**。
- 设计规范（`design.md`、`style-guide`）和这些探索风格**要保留**，换一个 Agent 继续打磨。
- **目前不想把这套皮肤落实到正式版。** 任何改动只停留在本分支，不发预览、不发生产。

## 分支里有什么

| 内容 | 位置 | 性质 |
|---|---|---|
| 设计规范（配色 token、表面层级、控件规格、列表/表格规则） | `design.md`、`style-guide.tsx` → `style-guide.html` | 规范，可继续完善 |
| 组件预览页（用真实 token 渲染的 Button/Tag/Input/Select 等） | `style-components.tsx` → `style-components.html`、`ui-acceptance.css` | 预览页，其中 12-12 的「新版组件样式」提交时标注**待用户确认后再并入生产** |
| 典型页面样张（全部联系人 / 保单管理 / 客户详情，v1→v3） | `style-pages-v3.html`，截图 `screenshots/style-pages*` | 静态样张 |
| 风格探索稿 v2～v22（工作台、扩展色板、两个面板等） | `html/style-exploration-v*.html`，截图 `screenshots/style-explore/` | 静态探索稿，每版独立可开 |
| 换肤覆盖层 v2（磨砂导航 + 弥散光斑 + 时间轴） | `components/ui/skin-overlay-preview.css`，截图 `screenshots/skin-preview/` | **未被任何页面引用**，仅用于截图试验 |
| 已应用到真实组件的「清透冷调」改动（12-09～12-13） | `components/*`、`index.css`、`App.tsx` | 真实代码，但**用户不满意，不发布** |

规范本身的原则（摘自 `design.md`）：中性面负责结构，分类色只负责身份与状态；语义色必须配文字；同一列要么都有容器要么都没有；日期 YYYY-MM-DD、金额两位小数。这些是用户已确认过的约束，继续沿用。

## 与功能线的关系（重要）

- 本分支从 12-09 的 `codex/fwd-capture-fix` 分出，**不含** FWD 12-10 之后的 47 个修复、续费提醒等功能。
- 功能最新在 `origin/codex/fwd-import-fields`（线上也基于它）。
- **不要**把本分支合并进功能线发布；也**不要**从本分支发线上。要在真实页面上试皮肤，用本分支本地起服务看效果即可。
- 如果将来用户确认某套皮肤要上线，再把本分支合并进当时的功能最新分支，解决 `index.css` 冲突后走正常发布流程。

## 怎么继续探索

1. 新开 worktree：`git fetch origin && git worktree add .worktrees/design-exploration codex/design-exploration`（或直接用现有 `.worktrees/design-exploration`）。
2. 先看 `screenshots/` 里的现状，特别是 `skin-preview/real-*.png`（覆盖层套在真实页面上的效果）和 `final-review/`，判断哪些方向值得延续。
3. 新探索稿编号接续 `html/style-exploration-v23.html` 起；每版一个独立 HTML，能直接双击打开。
4. 规范改动写进 `design.md`，并同步 `style-guide`。
5. 提交信息写清是哪一版、改了什么方向；提交后 `git push`。
6. 产出截图放 `screenshots/<版本>/`，不要放到仓库其他位置。

## 下一步建议（供参考，非用户指令）

- 用户反馈「效果很差」但未具体指出。接手后先拿 2～3 个差异明显的方向做成对比稿，请用户指出喜欢/不喜欢的点，再收敛。
- 覆盖层 v2 的磨砂与光斑方向偏重装饰，与规范「中性面负责结构」有张力，打磨时注意取舍。
