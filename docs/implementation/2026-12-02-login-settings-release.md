# 登录插画与设置菜单整合发布

基线：线上 codex/account-management，bca52ad。发布分支：codex/login-settings-release。

将 codex/login-illustration 与 codex/settings-menu 中尚未提交的目标改动复制到独立工作树整合，两个原工作树保持原样。账号体系、数据隔离和客户资料逻辑沿用基线；无需数据库迁移。

## 功能与文案检查

桌面登录左侧使用已确认的代理人与 AI 助手插画，手机隐藏插画。设置图标提供修改个人信息、邀请朋友和退出登录；改密与邀请码使用独立公共弹窗。

逐块核对可见文字用途：品牌用于识别产品；登录/注册和菜单项用于选择操作；邮箱、密码、邀请码用于输入；错误、邮件发送状态和未保存确认用于反馈及恢复。插画不加标语。移除重复的底部关闭按钮、独立退出图标；重置说明简化为“请设置新密码。”；邀请读取失败只显示错误及重试，不同时显示读取中。保留当前密码校验错误和未保存提醒，以免误丢输入。

## 本地验证

类型、120项业务测试、公共组件规范和生产构建通过；完整浏览器回归42个步骤全部通过。新增 SettingsMenu 自动被入口依赖扫描覆盖，设置专项已纳入 check:release。登录、设置专项均已通过，使用拦截请求与虚拟资料，未修改真实客户数据。

已逐张查看 login-desktop、login-mobile、login-error、register-mobile、settings-desktop-menu、settings-mobile-menu、settings-desktop-failure、settings-mobile-profile、settings-desktop-invite-scroll、settings-mobile-invite-scroll 共10张截图。尺寸1304×880、390×844；桌面插画与表单分栏，手机表单无溢出；菜单在视口内，错误保留输入，长列表正文滚动且标题关闭固定，个人信息底部取消/保存可达。键盘方向键、End、Escape、焦点恢复、未保存取消、邀请读取重试与非管理员限制通过。

## 发布验证

网页源码提交：bd0ce1d。目标项目 insurance / prj_TcH3fbiTAAUSv4FWQN3v2V3cELHY，团队 team_nyy4yAgDMQwtjm3Uy33UWEgr，框架Vite。

生产暂存部署 dpl_BPVgtnLjAfKFN6Uf7yKANMhdAxkh，构建约25秒，READY；暂存域名 https://insurance-53exwz9ui-lamwunciu-2597s-projects.vercel.app。42个浏览器步骤全部通过后提升同一构建。正式 https://insurance-rose-seven.vercel.app 已确认返回该部署，登录与设置两个专项通过，查看正式站桌面登录、手机登录、手机菜单和改密失败截图。正式域名资源 main-9V2KHtpU.js、index-B2oo_47T.js、upload-DP3EdEOU.js、index-DJokBYRJ.css 与暂存一致。前一部署 dpl_2j67ycKKCzDGLwLU9soJS15cMXhR 可供回滚。

本地与暂存均完成完整回归，正式域名完成此次变更专项。浏览器测试使用虚拟账号及拦截请求，未更改真实客户资料、密码或邀请码。未执行数据库迁移。

错误日志：发布后近15分钟该部署error/fatal无记录；项目未配置外部日志drain，未声称已建立长期监控。Vercel CLI查询最终状态曾超时，但Vercel API确认READY后才验收与提升；暂存最初OIDC访问被403拒绝，后使用临时受保护共享入口完成验收，未关闭访问保护。本地首次检查中还原构建入口引起的资源不匹配已重新构建解决，完整重跑通过。

证据归档：项目 output/login-settings-release/ 下local、staged、production目录，分别保留结果JSON、截图与日志。不存储认证令牌、浏览器登录状态或临时共享链接。
