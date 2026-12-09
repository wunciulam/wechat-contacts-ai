# FWD 采集与导入体验修复

## 目标

修复用户反馈的三个问题：

1. 已安装插件时，在保宝点击“FWD 采集”应直接打开 FWD 正式保单查询页，自动筛选正式保单、只看投保人，不需要手动导出再导入。
2. 导入预览遇到数据库已有同名联系人时，应可以选择合并到已有联系人，而不是只能“跳过/忽略”；全部处理完即可导入，不再需要全部忽略。
3. 提高保单详情抓取率，并把详情里的保费、缴费方式、保障到期日等字段补进预览。

## 改动

- `components/FwdCaptureDialog.tsx`：检测浏览器是否已安装采集助手（`fwdBridge`）。已安装时自动请求打开 FWD 正式保单查询页并展示采集进度；未安装时保留可直接下载的三步安装指引，移动端全屏弹窗、底部固定下载动作。
- `tools/fwd-export-extension/`：补回自动采集链路（`background.js`、`app-bridge.js`、`auto.js`），manifest 升级到 1.0.2，新增 storage 权限与保宝桥接内容脚本。打开 FWD 后从当前登录会话、查询链接或令牌声明识别 `agent_id`，再自动应用 `relation=PH`、`policy_status_key=G1` 筛选；详情接口增加重试。
- `services/fwdImport.ts`：同名或身份匹配到多位客户时，允许选择合并到已有联系人，也保留“建立独立客户”；相同保单号但保险公司不一致的冲突仍要求人工选择归属。详情字段映射补充保费、缴费方式、缴费期间、保障期间、缴费结束日、保障到期日、币种等回退来源。
- `components/FwdImportModal.tsx`：候选联系人选项始终显示；只要有未处理的归属选择就保持“确认合并导入”禁用，用户逐个选择合并/建新/跳过后再保存。
- `index.css`：移动端 FWD 采集弹窗内 `summary` 触控目标至少 44px。
- `public/downloads/fwd-capture-extension-v1.0.2.zip`：更新后的扩展包。

## 验证

- `npm run check:types`、`npm run check:business`（142 项通过）、`npm run build` 通过。
- `npm run check:ui:browser` 全量通过，含新增“FWD automatic capture and install guide”用例（已安装桥接时不显示安装指引）。
- 新增业务测试：同名候选人可合并、可建立独立客户；`detail.info` 补全保费/缴费方式/保障到期日。

## 上线产物

- 分支：`codex/fwd-capture-fix`
- 扩展包：`/downloads/fwd-capture-extension-v1.0.2.zip`
- SHA-256：`6690fba5fd9512bde564a275288c9dc8c725fec278bf32aebb13c938ab5a8b1b`

## 发布证据

- Cloudflare Pages 项目：`baobao`；正式域名：`https://baobao-46d.pages.dev`。
- 预览部署：`https://a47e2de3.baobao-46d.pages.dev`，别名 `https://codex-fwd-capture-fix.baobao-46d.pages.dev`。
- 生产部署：`https://cf345ef7.baobao-46d.pages.dev`，上传结果 `Uploaded 0 files (21 already uploaded)`，复用预览同一份构建。
- 预览与正式域名资源完全一致：`main-Be5nW0Jt.js`、`index-DrFM9yQC.js`、`upload-Dzz7D24p.js`、`index-CDD4rzdf.css`。
- 正式域名完整浏览器回归全部通过，含 FWD 已安装直接打开、安装指引、导入预览、手机卡片和 375px 无横向溢出。
- 正式域名扩展包返回 HTTP 200、338,649 字节，SHA-256 与本地一致；`/__baobao_connection` 正常返回 API 网关信息。
