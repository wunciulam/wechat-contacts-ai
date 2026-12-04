# 2026-12-04 发布：AI 待办、密码显隐、依据折叠、回归恢复

## 发布目标（用户新要求）

用户明确要求：**以后每次发布都发到 baobao 域名**，即 Cloudflare Pages 项目
`baobao`，正式域名 `https://baobao-46d.pages.dev`。生产分支为 `main`。

部署方式（本机已验证）：
1. `npm run build` 产出 `dist/`；
2. 把 `dist/` 内容与 `_worker.js` 一起放入上传目录（`_worker.js` 把 `/api/*`
   转发到 `https://insurance-rose-seven.vercel.app`，静态资源本地返回）；
3. 先 `pages deploy <dir> --branch <预览分支>`，对预览域名跑完整浏览器回归；
4. 再把**同一份目录**用 `--branch main` 发布到生产，核对正式域名资源哈希与预览一致。

注意：wrangler 的 bin 会重新 spawn，在 DSH 沙箱下同样受 argv 错位影响，
需用 `node --require ./scripts/argv-preload.cjs node_modules/wrangler/wrangler-dist/cli.js ...`
调用（脚本已提交在 `scripts/argv-preload.cjs`）。

## 本次合并内容

发布分支 `codex/release-20261204`，基于 `codex/fix-login-brand-desktop`，
合并 `codex/followup-ai-todo-rework`、`codex/invite-password-toggle`、
`codex/summary-quote-collapse`。

功能：
- AI 从跟进历史自动生成待办，逐条可“创建待办”或“忽略”；忽略项按客户记在当前
  浏览器并随下次分析发给模型，避免反复推荐。“当前判断”“建议行动”保持常驻。
- 登录/注册/重置密码支持显示与隐藏密码；邀请链接进入独立注册视图。
- AI 判断依据长文本默认折叠 5 行，可展开全文。
- 桌面登录不再渲染品牌块（品牌只在手机出现一次），修复回归断言。

## 部署与验证证据

- 预发布：`https://44e6580c.baobao-46d.pages.dev`（别名 `preview-20261204`），
  完整浏览器回归 50 步全部通过。
- 生产：`https://6213e3f0.baobao-46d.pages.dev` → 正式域名 `https://baobao-46d.pages.dev`。
  上传结果 “Uploaded 0 files (16 already uploaded)”，即复用预发布同一份构建。
- 正式域名核对：HTTP 200；标题“保宝 - 你的专属保险跟进智能助手”；
  资源 `main-Cii5pxUV.js`、`index-Dm2Wjw6w.js`、`upload-BXIULC9j.js`、
  `index-CipO4_sT.css` 四个全部 200，且与预发布域名资源列表逐字一致；
  `/__baobao_connection` 返回 {"service":"baobao"} 证明 `/api` 网关可达。
- 正式域名完整浏览器回归 50 步全部通过（同一套用例，含 AI 待办生成、忽略、
  依据折叠、账号与邀请、手机页头等）。
- 正式域名真实截图：`output/release-20261204/prod-login-desktop.png`（1304×880，
  无品牌块、密码显隐按钮可见）、`prod-login-mobile.png`（390×844，品牌只出现一次、
  无横向溢出）。

## 未做与风险

- 未用真实账号登录正式域名做人工业务走查；验证基于浏览器回归的拦截请求与真实
  登录页截图，未改动真实客户数据。
- 忽略记录是设备级（当前浏览器）存储，换设备或清缓存会重置；如需跨设备需另开
  `save_followup_bundle_v1` 迁移并做回滚验证。
- 未修改数据库、未发布数据库迁移。
