# 保宝名称统一正式发布

用户最终产品名为“保宝”，替换此前“保宝巴蒂”。登录、侧栏、浏览器标题、验收入口、产品说明标题、邮件提醒名称及其他客户端源名称均已统一。IP、指定标语“你的专属保险跟进智能助手”、465×354插画、共线排版及AI卡片样式沿用已发布版本；本次没有新增说明文字或重复品牌。字段、动作和错误反馈保留操作用途。

正式地址：https://insurance-rose-seven.vercel.app/ 。
当前部署dpl_HiWp7YiYA31w13d5RZToJx2KzbVU，READY，暂存验证后提升同一构建。唯一构建地址https://insurance-mrl4wpw2d-lamwunciu-2597s-projects.vercel.app 。前一部署dpl_Ef7g83bJQ6b46fuuTZ3xEHVj8Tng。

源码codex/baobao-name，构建提交e9af3ac，基于已合并品牌与AI样式的8b831ee。正式主脚本main-x3CrwEXJ.js；CSS仍为index-CKGq1VZu.css，其他模块index-CMoRNs-G.js、upload-BXgMCAFT.js，体现本次只改名称而未重排界面。后续从此新正式分支创建项目内工作树。

npm run check:release通过：类型、124项业务测试、102文件UI扫描零违规、规则自检、构建及44步完整本地浏览器回归。已查看1304×880桌面、390×844手机登录与侧栏截图；全量回归包含展开控件、滚动/固定操作栏、键盘及失败保留输入。

暂存真实页面名称、标题和桌面/手机对齐检查通过，独立品牌与AI卡片回归通过。正式域名HTML标题为“保宝 - 你的专属保险跟进智能助手”，主脚本与测试过的暂存构建一致，脚本/样式/IP资源HTTP200；正式站实际多宽、短屏滚动、注册门禁及独立侧栏/AI样式回归通过。已有浏览器曾缓存旧构建，使用刷新与独立访问复核后通过，未将首次旧缓存结果记为通过。

Pen现有画板及品牌组件文字已同步“保宝”并保存，未改用户已有布局和插画。无新数据库迁移、真实客户改动或密码修改；写入回归用虚拟数据及拦截请求，实际页面检查没有提交真实表单。临时暂存访问已撤销，认证临时文件已清理。小程序仅源名称同步，本次部署范围为网页与既有Vercel函数。

证据：output/baobao-name/local、staged、production、production-live；回退点为前一部署Ef7。未声称GitHub CI已运行。
