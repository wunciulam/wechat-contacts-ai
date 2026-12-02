# 分享链接邀请注册正式发布

正式地址：https://insurance-rose-seven.vercel.app/ 。产品名称“保险buddy”一并上线。新登录视觉仍为生图候选，本次未替换登录插画或布局。

## 部署

- 项目 insurance / prj_TcH3fbiTAAUSv4FWQN3v2V3cELHY；团队 team_nyy4yAgDMQwtjm3Uy33UWEgr；Vite，Node24。
- 生产暂存及最终正式部署：dpl_CPoHwfR2UdMDkcuKmRzTXs2ziZYy，READY；构建约37秒，含上传共49秒。
- 唯一构建地址：https://insurance-q5fov6gqb-lamwunciu-2597s-projects.vercel.app 。44步浏览器回归和真实Auth/页面注册通过后，提升同一构建；正式域名再次完成真实注册与手机复测。
- 网页构建提交 b971e55；发布源码分支 codex/invite-share-links-release，包括后续认证参数回写清理修正和发布测试脚本。
- 前一部署 dpl_BPVgtnLjAfKFN6Uf7yKANMhdAxkh。
- 正式域名资源 main-5LPPH_-q.js、index-DZIjQ-WA.js、upload-Bd3ZbN6M.js、index-DxbZ8W5i.css；HTTP200，页面title为“保险buddy - 客户管理系统”；Vercel Alias核实指向新部署。

## 数据库

项目 ulgqiixqaxxgodyowrep，发布前保存函数定义、数据指纹及回退脚本。已应用invite_share_links与strip_registration_invitation_metadata。远端实际版本分别为20261202072723、20261202073255，本地迁移文件已按远端版本对齐，避免后续重复执行。

真实Auth会在插入后再次合并注册metadata，因此补充BEFORE UPDATE清理邀请凭据；实测新账号的invite_token未保存在账号资料内，普通nickname字段保留。两项迁移及本地数据库集成测试已覆盖同一行为。公开RPC为invoker，私有表不能由普通/匿名客户端直读。

回退资料：/Users/apple/.codex/backups/insurance-20261202-share-links/，保留baseline.json及rollback.sql。回退须协调前一网页构建；不能仅退前端而保留不兼容的新注册门禁。

## 实际验证

- 既有124项业务测试、102个UI文件零违规；待发布实际构建44步完整浏览器回归通过。生产settings-menu与invite-links两项拦截回归通过，含复制失败、完整URL、无旧列表/填码、短屏固定操作栏及旧账号激活重试。
- 真实Supabase Auth：缺失/伪造链接的直接signup请求被阻止；同链接创建两位API测试账号，独立空间且不能读管理员app_data；普通账号不能分享邀请，旧邀请码RPC已关闭；密码登录无需再次提供邀请。
- 待发布页面和正式域名各创建一位临时账号，完成真实注册、自动登录、手机菜单、邀请权限、退出及无链接阻止注册。另建一位账号验证Auth回写后的凭据清理。
- 5位临时账号及各自空间/测试数据、临时邀请链接已清理。清理后账号1、空间1、app_data153行，与发布前一致；空间映射及业务数据指纹均一致，没有改动既有客户资料。
- 桌面1304×880、手机390×844及短屏390×360截图已查看。真实生产截图在live-production，完整交互与复制反馈截图在staged-fixtures。截图中的测试邮件均为临时测试身份。
- 近15分钟新部署Vercel日志无error/fatal。Supabase原3项公开特权RPC告警已消失；既有密码保护设置未改，无策略RLS的INFO属于禁止客户端直读的邀请表设计。

## 文案与范围

移除邀请码输入、历史未使用/已使用列表、邮箱/日期和批量生成动作。邀请界面只保留三步图示、完整链接与复制操作；“独立数据空间”说明用于明确好友不会共享邀请者的客户资料。成功提示放底栏，不遮挡短屏关闭；错误保留输入和重试。

邀请分享权限延续既有管理员规则。未公开发送任何邀请或消息；测试环境确认邮件自动确认开启，真实注册测试未发送确认邮件。没有更改用户密码、正式域名名称或登录视觉候选。

证据归档：项目output/invite-share-links-release/。不归档临时访问/刷新令牌、密码或受保护共享链接。
