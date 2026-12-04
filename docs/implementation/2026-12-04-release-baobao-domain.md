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

## 第二轮：忽略匹配容错（最终上线版本）

真实端到端验证发现：模型会把已忽略的待办换个说法（如把“发送医疗险对比表”写成
“在2026-12-05前发送医疗险对比表给客户”），精确比较会漏掉，用户仍会看到同一条。
修正为归一化（去空白与标点）后的包含匹配，双向包含且过短字符串不参与判断，
避免误伤其他待办。

最终部署：
- 预发布 `https://8f01dcbb.baobao-46d.pages.dev`，完整回归 50 步通过。
- 生产 `https://314082cb.baobao-46d.pages.dev` → 正式域名 `https://baobao-46d.pages.dev`，
  “Uploaded 0 files (16 already uploaded)” 复用同一构建。
- 正式域名资源：`main-BAeLh5GK.js`、`index-B1RcSS4i.js`、`upload-BJPICXPB.js`、
  `index-CfoPa2dF.css`，四个全部 200，且与预发布资源列表逐字一致。
- 正式域名完整回归 50 步通过（含 AI generated todo list、AI evidence long-text collapse）。
- 线上真实 AI 端到端（合成数据，未用真实客户）：`/api/followup-ai` 经 baobao 网关
  返回 stage、blocker、nextAction 与 todos；传入已忽略项后模型不再生成该条，
  仅生成“整理家庭保障清单”。
- `/api` 上游为 Vercel 项目 `insurance`，已用同一提交部署并别名到
  `https://insurance-rose-seven.vercel.app`，因此服务端提示词改动已生效。
- 本次为前端改动，第二轮未重新部署 Vercel。


## 第三轮：跟进记录按实际溢出折叠

用户反馈“跟进记录过长折叠的效果没有做”。复现后确认：折叠逻辑存在，但触发条件是
字符数 220，与窄栏实际行数不对应。实测 164 字渲染 6 行、204 字渲染 8 行都不折叠，
只有 ≥220 字才折叠，所以看起来“没做”。

改为按实际溢出判定：始终裁剪到 5 行，用 `scrollHeight - clientHeight` 判断是否
溢出，再决定是否显示“展开全文”；用 ResizeObserver 跟随宽度变化（手机/桌面/面板
宽度切换）。展开态不再重新测量，保留折叠态结论，保证“收起”按钮常驻。

新增回归用例 `tests/ui/long-text-fold.js`：短记录不折叠、164 字与 320 字记录必须
折叠且有展开按钮、展开后不被裁剪、收起后重新裁剪、手机宽度仍折叠且不横向溢出。

最终部署：
- 预发布 `https://0ead3469.baobao-46d.pages.dev`，完整回归 52 步通过。
- 生产 `https://ffd0c805.baobao-46d.pages.dev` → 正式域名 `https://baobao-46d.pages.dev`，
  “Uploaded 0 files (16 already uploaded)” 复用同一构建。
- 正式域名资源：`main-Btk17KBF.js`、`index-B1RcSS4i.js`、`upload-BJPICXPB.js`、
  `index-CfoPa2dF.css`，全部 200，与预发布逐字一致。
- 正式域名完整回归 52 步通过（含 long record fold by overflow）。
- 本次为纯前端改动，未重新部署 Vercel；`/api` 与上一轮一致。

## 第四轮：工作台客户卡片的最近跟进记录折叠

用户截图反馈工作台“本月重点跟进”列里的客户卡片，最近一条跟进记录整段展开没有折叠。
定位到 `components/ContactCard.tsx` 直接把 `latestRecord.content` 整段渲染。

改动：
- `ExpandableText` 增加可选 `className`，让调用方保留原有字号与字重。
- `ContactCard` 用 `ExpandableText lines={3}` 渲染最近记录，卡片内按 3 行折叠。
- 同时修掉一个交互缺陷：卡片整体可点击（点开客户详情）且绑定了拖拽，点“展开全文”
  会顺带打开详情弹窗并触发拖拽。现已在记录区域阻止 click 与 pointerdown 冒泡。
- 新增 `tests/ui/card-text-fold.js`：卡片长记录折叠、展开不被裁剪、收起复原、
  折叠后卡片高度受限、手机宽度不横向溢出。

最终部署：
- 预发布 `https://26cb21a3.baobao-46d.pages.dev`（首次运行在早期一步偶发超时，
  重试后完整回归 54 步通过）。
- 生产 `https://7b2edfef.baobao-46d.pages.dev` → 正式域名 `https://baobao-46d.pages.dev`，
  “Uploaded 0 files (16 already uploaded)” 复用同一构建。
- 正式域名资源：`main-CiSPcC5-.js`、`index-C7jHchGU.js`、`upload-DajidpZa.js`、
  `index-CfoPa2dF.css`，全部 200，与预发布逐字一致。
- 正式域名完整回归 54 步通过（含 long record fold by overflow 与 contact card record fold）。
- 纯前端改动，未重新部署 Vercel。
