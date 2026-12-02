# 保宝巴蒂登录与品牌正式发布

正式地址：https://insurance-rose-seven.vercel.app/ 。按Pen最终465×354显示框contain等比缩小插画；桌面表单352px、双栏间距96px。名称与标语共线，IP独立一列；登录名称18/28、标语12/16，侧栏名称16/24。产品名“保宝巴蒂”，标语“你的专属保险跟进智能助手”。

## 部署与源码

- 当前部署dpl_Ef7g83bJQ6b46fuuTZ3xEHVj8Tng，READY。暂存验证后提升同一生产构建，正式域名再次复核。
- 唯一构建：https://insurance-pwungglke-lamwunciu-2597s-projects.vercel.app 。项目insurance / prj_TcH3fbiTAAUSv4FWQN3v2V3cELHY，团队team_nyy4yAgDMQwtjm3Uy33UWEgr，Vite/Node24。
- 正式源码codex/buddy-login-release。构建源码5229b9a，合并dc9decd保留已发布AI卡片2e930c9；后续提交保存构建入口与验收记录。后续从此合并分支创建项目内新工作树，避免旧分支覆盖品牌或AI卡片。
- 正式资源main-BaAdN5ES.js、index-CMoRNs-G.js、upload-BXgMCAFT.js、index-CKGq1VZu.css。HTML、脚本、样式、插画和IP资源HTTP200，主脚本与测试过的合并暂存构建一致。
- 前一正式部署dpl_AoifRj4bghJtaL91C7fnuxkNzAmv。首次品牌构建DtBD曾被该并行发布覆盖；检测后合并两边视觉改动重新发布Ef7，没有回退AI样式。

## 验证与口径

合并源码npm run check:release通过：类型、124项业务测试、102文件UI扫描零违规、规则自检、生产构建及44步完整本地浏览器回归。

合并暂存独立登录、邀请、品牌与AI卡片专项通过。正式站实际页面只读检查通过：1304×880、1024×768、984×875、390×844、390×400短屏；插画及表单比例、名称与标语左对齐、无横向溢出、白色选中项、无邀请链接注册门禁均已核对并查看截图。正式站独立账号和品牌/AI卡片fixture回归通过，涵盖登录错误输入保留、键盘顺序、侧栏/手机菜单及四光斑、blur80px、10秒动画。正式域名再次解析到Ef7。

本地全量截图检查了展开日期、手机菜单、弹窗滚动、固定操作栏与保存失败保留输入。真实页面检查没有提交真实账号或业务资料；其他写入测试均拦截请求并使用虚拟数据。没有执行新迁移、改客户或用户密码；保留已上线邀请注册及认证清理修正。

远程长共享会话及附加自动保存场景曾在reload导航处超时，没有记为通过；相关改动最终由独立浏览器专项验证，本地完整44步包含自动保存并通过。相关失败日志与独立通过结果均保留。CLI直连API曾超时，改为本机既有代理的进程级配置后成功，没有更改系统网络设置。临时暂存访问链接已撤销，认证状态临时文件已清理，归档不含访问令牌。最终部署近15分钟error/fatal日志查询无记录，不声称GitHub CI或真实客户写入已执行。

## 文案与归档

品牌和用户指定标语每个页面各出现一次；装饰IP不重复朗读，收起侧栏时保留品牌无障碍名称。没有新增宣传副标题、重复说明或装饰标签。字段、切换/提交、错误和结果反馈按用途保留；指定标语用于产品定位。

证据在output/baobao-release/merged-local、merged-staged、merged-production、merged-production-live。Pen原文档已保存，桌面/手机实机预览gHmjF/u0JTU关联正式站。回退点与并行发布经过均已记录；后续发布须保留两个分支的改动。
