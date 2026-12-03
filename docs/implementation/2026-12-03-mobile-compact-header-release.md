# 移动端紧凑页头正式发布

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
