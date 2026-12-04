# 2026-12-04 修复：分享邀请链接指向 baobao 正式域名

## 问题

应用已发布到 https://baobao-46d.pages.dev ，但"邀请朋友"弹窗里复制出来的链接
仍是 `https://insurance-rose-seven.vercel.app/#invite=...`。好友点开会跳到 Vercel
旧站点，与正式域名不一致，分享出去的品牌也是旧的。

根因：`services/inviteLinks.ts` 的 `REGISTRATION_URL` 写死了 Vercel 域名。
2026-12-04 那次发布只更换了前端部署位置（Cloudflare Pages），没有同步替换
前端源码里这个常量，因此线上 `main-0TcjBHBn.js` 中仍带有
`https://insurance-rose-seven.vercel.app/`。

## 改动

- `services/inviteLinks.ts`：`REGISTRATION_URL` 改为 `https://baobao-46d.pages.dev/`，
  并允许用 `VITE_REGISTRATION_URL` 覆盖，避免以后再写死某一次发布域名。
  业务测试在 Node 下运行没有 `import.meta.env`，读取时做了容错。
- `api/renewal-email.ts`：每日提醒邮件里的"打开系统"地址同步为正式域名。
- `tools/mingya-export-extension/popup.js` 与 `manifest.json`：明亚导出扩展打开
  应用的地址和 host 授权同步为正式域名。
- `vite-env.d.ts`：补充 `VITE_REGISTRATION_URL` 类型。
- `tests/inviteLinks.test.ts`：更新域名断言，并新增漂移守卫用例——上述四个文件
  中只要再次出现旧站点字符串，测试即失败。
- `tests/ui/invite-links.js`：复制内容断言同步为正式域名。

`_worker.js` 里的 `ORIGIN` 保持指向 Vercel：那是 `/api/*` 的后端来源，与前端
对外域名无关，前端与后端本就分属两个部署。

## 验证

- `npm run check:types` 通过。
- `npm run check:business` 128 项通过（改前 127 项，新增 1 项漂移守卫）。
- 生产构建产物中 `insurance-rose-seven` 引用为 0，`baobao-46d.pages.dev` 为 1 处。
- `npm run check:ui:browser` 54 步全部通过（含"分享链接邀请与注册"流程），
  桌面 1304×880 与手机 390×844 截图确认弹窗内链接显示正式域名。
- 预发布 `https://de7c94a4.baobao-46d.pages.dev`：真实浏览器打开"邀请朋友"
  弹窗，读到的链接为 `https://baobao-46d.pages.dev/#invite=...`，无旧站点；
  `/__baobao_connection` 返回 `{"service":"baobao"}`，`/api` 网关可达。
- 生产 `https://baobao-46d.pages.dev`：上传显示 "Uploaded 0 files (16 already
  uploaded)"，即复用预发布同一份构建；资源为 `main-B443Cces.js`、
  `index-BLU3_V15.js`、`upload-BkZYBOcc.js`、`index-CipO4_sT.css`，与预发布
  逐字一致；正式域名真实浏览器读到同样的 baobao 邀请链接，并用该链接打开
  `/#invite=<token>` 成功进入"使用邮箱注册"视图（邮箱、密码、注册按钮可见，
  地址栏已移除令牌）。

## 未能完成的验证与原因

对线上域名的完整浏览器回归（`UI_BASE_URL` 指向 pages.dev）跑不完，失败点是
`page.reload` / `page.goto` 等待 `load` 超时，不是断言失败。原因是 pages.dev
上的 1.7MB `main-*.js` 经 CDN 取回需要约 17~23 秒，超过脚本 20~30 秒的导航
超时。实测生产域名上**未改动的旧构建**同样耗时 17~23 秒并同样超时，说明这是
既有的网络状况，不是本次改动引入。因此正式域名的验证改为：逐个资源核对 HTTP
状态与内容、用真实浏览器直接打开邀请弹窗读链接、再用该链接走完注册入口。
本地构建的 54 步回归全部通过。

## 未做

- 未改数据库、未改真实客户数据、未改任何账号密码。
- 未改 `/api` 后端来源；明亚导出扩展需要重新打包分发才能带上新域名，
  已改源码但未重新发布扩展。
