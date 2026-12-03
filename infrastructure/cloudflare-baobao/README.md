# 保宝 Cloudflare Pages 生产入口

正式入口为 `https://baobao-46d.pages.dev/`。前端静态资源部署到 Pages；`/api/*` 由 Worker 转发到当前正式 API `insurance-rose-seven.vercel.app`，数据库仍使用现有 Supabase，不复制或迁移数据。

在仓库根目录先完成 `npm run check:release`，再执行 `npm run build`。然后运行本文件夹的 `./deploy.sh`，将 `dist` 与 API Worker 一起发布到 `baobao` 项目的 `main` 生产分支。

访问 `/__baobao_connection` 可核验 Pages Worker 响应版本；分享邀请链接的域名来自 `services/inviteLinks.ts`，测试分别覆盖链接构造和浏览器复制流程。
