# 2026-12-08 发布：FWD 采集插件合入最新版

## 发布范围

- 分支：`codex/fwd-latest-integration`
- 提交：`92e73ac 将 FWD 采集插件与导入功能合入最新版`
- 发布平台：Cloudflare Pages 项目 `baobao`
- 正式域名：`https://baobao-46d.pages.dev`
- 本次只更新前端与静态扩展包，未修改数据库，未重新部署 Vercel。

## 用户流程

- 「添加 / 导入」新增「FWD 采集」入口。
- 首次使用可从系统弹窗直接下载 FWD 采集助手，并查看下载、加载扩展、登录采集三步指引。
- 扩展读取已登录 FWD「保單及客戶」页面的正式保单；采集后在扩展点「导入保宝」。
- 保宝接收采集结果并显示预览；用户确认后才保存。
- 客户按投保人归属，繁体姓名与系统简体姓名匹配；同号续保按生效日期区分。
- 手机端安装指引为全屏弹窗，导入明细改为卡片，不出现横向表格。

## 部署与验证证据

- 扩展包：`/downloads/fwd-capture-extension-v1.0.1.zip`
- 扩展版本：1.0.1
- SHA-256：`83fdb819bbe1bd462b0ec327f21b8700d9dee1cd3cd29a2a7d342625f1b7078d`
- 预览：`https://503fbb64.baobao-46d.pages.dev`
- 生产部署：`https://65523e92.baobao-46d.pages.dev` → `https://baobao-46d.pages.dev`
- 生产复用同一上传目录，结果为 `Uploaded 0 files (20 already uploaded)`。
- 正式资源全部 200：`main-IR77REw3.js`、`index-PYoFgKrl.js`、
  `upload-tOtte9ck.js`、`movieAudio-CyvoDIbh.js`、`index-CW1-V5id.css`。
- 正式站点包含「FWD 采集」「FWD 保单采集」「下载 FWD 采集助手」及 v1.0.1 下载地址。
- 正式扩展包下载大小 333,243 字节，哈希与本地构建一致；`/__baobao_connection` 可达。
- 本地 `npm run check:release`：140 项业务测试通过，构建与完整浏览器回归通过。
- 预览域名完整回归 71 项通过；正式域名完整回归 71 项通过。
- FWD 专项验证：直接下载、三步安装指引、采集预览、手机卡片和横向溢出为 0。
- 明亚采集、跟进工作台长文本折叠、MOV/MP4 导入等既有流程同步通过。

## 未做

- 未使用真实 FWD 账号执行线上完整采集；扩展采集逻辑基于此前 FWD 原分支和业务夹具验证，
  正式站验证了安装下载、消息接收、导入预览与数据去重界面。
- 未点击真实客户数据的「确认合并导入」。
