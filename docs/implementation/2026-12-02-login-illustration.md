# 登录页插画与组件规范

基线：codex/account-management，bca52ad；开发分支：codex/login-illustration。

使用用户确认的最初版代理人与 AI 助手插画，资源 public/images/login-assistant.png。桌面在左侧展示插画，右侧保留账号表单；1024px 以下隐藏装饰插画，表单单列。继续复用 Button、Field、Input，不增加独立控件或主题。登录、注册、邀请码激活和密码重置的业务请求保持原逻辑。补充注册确认邮件通知的可见反馈，以及错误 alert 和重置邮件 status。

文案：重置页“这是重置密码链接，请设置新密码。”精简为“请设置新密码。”；不添加插画标语、重复功能说明。保留邮箱、密码、邀请码、重置邮件动作与错误消息，分别用于输入、操作与失败重试。

验证：npm run check:release 中类型检查、业务测试、98 文件 UI 规范扫描及生产构建通过；git diff --check 通过。浏览器回归在启动本地 HTTP 服务时遭遇 listen EPERM 127.0.0.1，未能运行，不能声称桌面/手机视觉验收完成。tests/ui/account.js 已加入桌面1304×880、手机390×844插画响应式、截图、失败输入保留、键盘顺序及注册滚动检查，待运行。

未发布、未操作真实客户数据。仍需完成浏览器检查、查看截图后交付验收；任何发布须先验证预发布版本。

后续状态：本文件以上为开发时记录；已整合到 codex/login-settings-release，并完成发布。最终验收与部署见 2026-12-02-login-settings-release.md。
