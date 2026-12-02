# 设置菜单与独立账号界面

起点：codex/account-management，bca52ad。开发分支：codex/settings-menu。

## 行为

- 侧栏只保留设置图标，点击显示修改个人信息、邀请朋友、退出登录三项菜单。
- 个人信息显示当前邮箱及现有改密功能；未新增邮箱修改业务。密码与邀请码不再同时显示。
- 仅进入邀请界面时读取邀请码；保留管理员生成权限，非管理员提示联系管理员。读取失败可重试。
- 手机从菜单进入表单时关闭导航抽屉；菜单沿用公共 popover 定位，支持方向键、Home、End、Escape、Tab及外部点击关闭。
- 改密失败保留输入，保存期间阻止关闭和重复提交，取消未保存修改需确认；主保存按钮置于公共固定操作栏。

## 文案审查

删除账号界面底部重复的关闭按钮，仅保留标题栏关闭图标；移除侧栏独立退出图标，将操作收进菜单。邀请码加载失败不再同时显示读取中。菜单三项、密码字段、邀请状态、错误与未保存确认用于操作和结果辨识，予以保留。

## 验证

类型检查、业务测试、组件规则扫描及生产构建通过。新增 tests/ui/settings-menu.js，并纳入 check:release，更新旧退出测试入口。

初次执行 npm run check:release 时，本地测试服务器被环境拒绝（listen EPERM 127.0.0.1）。随后出现新的完整回归结果 output/ui-regression/results.json（2026-12-02），passed=true。设置专项无页面错误，按需读取、独立弹窗、键盘、保存失败保留输入、手机、邀请读取重试与非管理员限制全部通过。

已逐张检查六张实际截图：settings-desktop-menu.png、settings-mobile-menu.png、settings-desktop-failure.png、settings-mobile-profile.png、settings-desktop-invite-scroll.png、settings-mobile-invite-scroll.png。桌面1304×880和手机390×844菜单在可视范围，三项清晰；密码与邀请界面分开，失败提示保留输入且保存按钮可达；30行邀请列表正文可滚动，标题与关闭按钮固定可见。

尚未提交或部署预发布，未切换正式域名，未核验线上新版本。本地通过不代表已发布。

后续状态：本文件以上为开发时记录；已整合到 codex/login-settings-release，并完成发布。最终验收与部署见 2026-12-02-login-settings-release.md。
