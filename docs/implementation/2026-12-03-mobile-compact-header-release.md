# 移动端紧凑页头正式发布

## 页头恢复修正（2026-12-03）

- 修正提交：`283f6bf`，分支 `codex/mobile-header-actions-inline`，基于已发布的移动页头版本。
- 手机与窄平板（390×844、700×844）：跟进记录页头左侧保留菜单和唯一标题，右侧同一行展示 AI 设置、导入录音、导入聊天、更新线索四个图标操作；桌面端继续显示四个文字按钮。联系人与保单页的移动标题仍由应用页头显示，搜索保留为右侧按钮。
- `npm run check:release` 通过：类型检查、124 项业务测试、102 文件 UI 合同扫描、构建及完整浏览器回归。新增专项验证四操作可见、单行对齐、无手机宽度溢出，并检查700px断点。
- 手机、700px、桌面截图：`output/ui-regression/mobile-workbench-actions.png`、`output/ui-regression/tablet-workbench-actions.png`、`output/ui-regression/desktop-workbench-actions.png`。三张截图均已检查；1304px保留标题和四个桌面文字按钮并排。
- Vercel 暂存构建 `dpl_EDoBGfZ4N1uVAmkkkLg1yYtttGyY` READY，并将同一构建提升至 production；正式域名 `insurance-rose-seven.vercel.app` 返回 HTTP 200，正式页面引用资源 `main-D7zKflVP.js`、`index-DuPRPQrP.js`、`upload-BilzOw3D.js`、`index-BLKJJPCc.css`。Vercel 正式站手机页头专项通过。
- Cloudflare Pages 预览 `https://codex-mobile-header-actions.baobao-46d.pages.dev` 与正式站手机专项通过。生产部署 `806e9470-9e14-45d7-96a5-6035bbc98544`，环境 Production、分支 `main`；正式域名 `baobao-46d.pages.dev` 返回 HTTP 200，引用与 Vercel 相同的四个资源文件。
- 文案与密度复核：撤回此前把四项操作收进菜单导致标题/操作入口消失的处理。当前页头只显示一个模块标题；四个图标按钮保留各自的无障碍名称和悬停标题，供识别与操作。联系人/保单的常驻搜索框压缩为搜索按钮，没有新增说明或重复标签。

## 发布结果

- 正式地址：https://insurance-rose-seven.vercel.app/
- 源码分支：`codex/mobile-compact-header`，提交 `99ebd67`，基于正式源码 `90398c5`。
- 暂存生产构建：`dpl_HgRkm1FcXLCp88WzEkFudWN3EE4M`，状态 READY；暂存地址 `https://insurance-7dyc24idb-lamwunciu-2597s-projects.vercel.app`。
- 已将同一暂存构建提升至正式环境，无重建。Vercel 别名映射 `insurance-rose-seven.vercel.app` 状态 completed；正式域名已核实指向该构建。
- Cloudflare Pages 项目 `baobao`：先部署预览 `https://46ec6e68.baobao-46d.pages.dev`，手机回归通过；再将同一份已构建的 `dist` 发布至生产分支 `main`。正式部署 `da757974-e6b5-49a2-806f-27a96d70763d`，源码标记 `fa81b04`。Wrangler 确认部署环境 Production、分支 main，正式域名手机回归通过。
- 正式域名返回 HTTP 200，产品标题正确。正式 HTML/CSS/JS资源：`main-CRyeFtWg.js`、`index-BI12P8x1.js`、`upload-CNlUJQBl.js`、`index-DFLRNV80.css`。正式 CSS 含 `page-header-compact-mobile`；JS 含搜索展开/关闭和工作台操作菜单文案。

## 验证

- 发布前 `npm run check:release` 全部通过：类型检查、124 项业务测试、102 文件 UI 合同扫描（零违规）、生产构建和完整浏览器回归。
- 手机 390×844 在正式域名执行手机页头专项回归，通过搜索展开、保单操作和工作台菜单三项；测试使用虚拟数据与拦截请求，没有更改真实客户数据。
- Cloudflare 预览和正式域名均执行同一手机页头专项回归，三项通过；生产上传复用了预览上传的15个构建文件。
- 已查看手机搜索、保单页头、工作台菜单截图，归档于 `output/mobile-compact-header-release/`。
- 没有数据库迁移。

## 文案删减

手机端移除应用标题下重复的模块标题，并将常驻搜索框收为搜索按钮；保留应用顶栏唯一标题、搜索框占位、操作按钮无障碍名称和菜单中的操作名称，以便识别页面、完成搜索和执行操作。
