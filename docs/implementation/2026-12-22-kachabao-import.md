# 咔嚓保个人订单导入 · 本地候选

## 同一套入口和视觉

在“添加 / 导入”中选择采集来源；三个来源共用插画、标题、副标题、主按钮的入口布局。三家复用 PolicyCaptureUI 的弹窗外壳、安装向导、状态卡与固定操作栏；已有文件的备用操作折叠展示。明亚和 FWD 的启动策略、版本和下载保持不变。咔嚓保只检测，不会自动授权或自动采集。桌面以 FWD 的弹窗为准，手机全屏，内容独立滚动。

三个来源的确认页共用 PolicyImportReviewUI 的统计项、归属核对行与保存回执。咔嚓保保单明细支持搜索、逐条展开、分页、筛选待核对。未处理的归属冲突阻止确认。自动采集明确区分列表/导出/未进入本次预览的数量；手动 CSV 明确不与当前官网列表核对。

## 1.0.2 采集边界

旧版在安装前已打开的文档或在站内切入订单页时无消息接收器。只在保宝发起且浏览器原生确认后，扩展向精确订单页发版本握手，必要时用 scripting 在其顶层文档确保静态脚本可用，不刷新用户页面或更改原筛选。无持久客户数据、无密码或凭据读取。

同一个官方筛选下的导出并不总与列表等长。只采个人投保订单、投保完成、全部续保类型、不限日期。按列表真实页长迭代直到完整；按稳定订单号、投保人、产品名、完成状态与官方 CSV 一一核对；再读取完整列表并比较集合与身份是否稳定。缺少列表订单、重复订单号、状态不对、身份冲突、缺权限、接口异常或采集期间变化均阻断，不返回部分结果。仅存在于导出的完成订单只提示数量，不加入导入。网站未显示或缺少的信息由用户核对；不推断缴费状态或缴费日期。

## 自测

- 业务和静态检查：`npm run check:types && npm run check:ui && npm run check:business && npm run build`
- 浏览器集成：`node tests/kacha-extension-browser.cjs`（隔离 Chromium、合成订单），`node tests/kacha-extension-health-browser.cjs`。
- 4197 非生产预览：`node tests/kachabao-detection-browser.cjs`、`node tests/kachabao-installed-app-browser.cjs`、`node tests/kachabao-workflow-browser.cjs`、`node tests/ui/kachabao-capture-parity.cjs`（1304×880、390×844，屏蔽外部流量）。
- 保留仓库 `check:ui:browser` 原场景并加入新来源入口验收。浏览器实测与真实账号是两种验证：模拟通过不等于线上数据库已写入或已发布。
