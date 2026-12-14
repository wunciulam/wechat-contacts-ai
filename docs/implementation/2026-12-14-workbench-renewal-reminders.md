# 跟进工作台续费提醒与一键复制

## 用户需求

1. 保单管理里的续费提醒入口太深，希望在跟进工作台直接看到续费保单提醒。
2. 提醒要能直接复制成可发给客户的文案，包含保险名字、保费、缴费银行、银行卡号尾号，并带温度的温馨提醒。
3. 医疗险等产品不走银行卡代扣，可能没有银行卡信息，需要提醒客户留意保险公司短信、点链接续期，不能编造银行卡或显示「缴费信息未登记」。

## 行为

- 跟进工作台「跟进线索」默认视图，在顶部统计卡下方新增「续费提醒」面板，列出未来 30 天内（含逾期）需要处理的保单。
- 一行一份保单：客户、产品/公司、缴费日或到期日与剩余天数、保费、续费方式、复制提醒。同一保单同时命中缴费与到期时优先显示缴费。
- 续费方式按数据判断：`paymentBank` 或 `paymentAccount` 有值 → 银行卡代扣，只显示和复制卡号后四位；两者都为空 → 短信链接续期，文案引导留意保险公司短信并点链接操作。
- 没有银行卡信息时不会出现「缴费信息未登记」、完整卡号或虚构的银行。
- 复制不写任何数据；成功后按钮就地变为「已复制」，1.8 秒恢复；失败提示后仍可重试。
- 面板按工作台当前可见客户过滤；保单管理原入口与「续期提醒」流程不变。

## 文案

- 问候：`{客户称呼}您好，跟您提醒一下～`；称呼取客户备注名，缺省用保单投保人，再缺省为「您好，」。
- 银行卡代扣示例：

```
陈女士您好，跟您提醒一下～

您在我这边投保的「安心百万医疗保险（家庭版）」下期保费是 ¥ 12,800.00，12月18日（周五）前从招商银行尾号 5678 的卡缴费就行。

您方便时留意一下卡内余额，别让保障因为余额不足中断～有任何问题随时找我。
```

- 短信链接续期示例：

```
陈女士您好，跟您提醒一下～

您在我这边投保的「安心百万医疗保险（家庭版）」下期保费是 ¥ 12,800.00，12月18日（周五）前需要缴存。这款续期由保险公司发短信通知，您留意一下手机短信，点短信里的链接按提示操作就行。

如果没收到短信或点进去有问题，随时找我～
```

- 到期类使用「上一期保费」「保障将在…到期，需要办理续期」，逾期类使用「已经到期了 / 缴费时间已经过了」；预计日期标「预计」，参考金额标「参考保费约」；缺金额、缺产品名、只有银行或只有尾号时分别降级，不出现空标点或 `undefined`。

## 实现

- `services/renewalReminder.ts`（新增）：`cardTail`、`renewalChannel`、`weekdayLabel`、`reminderDateLabel`、`buildRenewalReminder`，纯函数、无 React 依赖。
- `components/RenewalReminderPanel.tsx`（新增）：读取 `renewalCache` 快照并订阅更新，按工作台可见客户限定保单，`mergePolicies(快照, migrate(contacts))` 合并后用 `dueItems` 去重；本地预览模式跳过云端请求；加载失败优先用客户资料回退，无数据时可重试。
- `components/PolicyPaymentSummary.tsx`：`PaymentDate` 增加可选 `kind`，到期类显示「今天到期 / 已到期 N 天」，默认行为不变。
- `components/FollowupWorkspace.tsx`：在统计卡与「现在要处理」之间渲染面板，点击客户名复用现有客户详情打开逻辑。
- `index.css`：新增续费提醒行样式，放在 `@layer components`；手机改为「主信息 + 右侧操作」三行网格，复制按钮沿用公共 44px 触控。
- `services/previewData.ts`：示例数据同时覆盖银行卡（李先生年金）与短信链接（陈女士/张女士医疗、寿险）两种方式。
- `design.md`：记录工作台入口与两种续期话术规则。

## 验证

- 分支基于当时正式源码 `23fcb8f`（已含 FWD 采集分页修复与同名客户自动合并），避免覆盖并行的 FWD 发布。
- `npm run check:release` 通过：类型检查、179 项业务测试（新增续费文案 12 项）、生产构建、UI 合同扫描 112 文件 0 违规、完整浏览器回归 73 步。
- 最终完整回归使用 bundled Chromium（`CI=1`）：本机 Google Chrome 与并行的 FWD 发布回归争用，出现两次浏览器被关闭的环境性中断；同一份续费提醒用例在较早的 Chrome 全量回归中也已通过。功能代码与样式不区分浏览器。
- `tests/renewalReminder.test.ts`：四类文案逐字断言、预计/参考、当天、逾期、跨年、缺字段降级、尾号提取、完整卡号不出现。
- `tests/ui/renewal-reminders.js`：注入银行卡缴费、短信缴费、短信到期三条记录，断言两种续期方式标签、到期天数、完整卡号不出现在界面与复制内容；分别复制并断言话术；点击客户名打开详情；手机 390×844 检查无横向溢出、标题 16/24/600、复制按钮 ≥44px。
- 同步更新 `tests/ui/followup-future-mobile.js` 的工作台模块标题数量（4 → 5）。
- 截图已复制到主工作区 `output/release-workbench-renewal-reminders/`：`workbench-renewal-reminders-desktop.png`、`workbench-renewal-reminders-mobile.png`、`workbench-renewal-reminders-mobile-rows.png`；生产与预览回归结果分别为 `prod-results.json`、`preview-results.json`。
- 视觉走查：桌面 1304×880 与手机 390×844；核对银行卡行、短信行、到期行、已复制状态、长产品名和三条滚动。

## 未做 / 已知限制

- 没有新增「续期方式」字段或数据库迁移：是否银行卡代扣由银行/卡号有无判断；若某产品实际是银行卡代扣但未登记银行，补上后会切回银行卡话术。FWD 等来源如果没有银行字段，工作台会按短信链接续期提醒。
- 已联系/已续费都必须人工点击：已联系写入该期缴费的 contactedAt（到期类写保单级 reminderContacted）并保留提醒；已续费成功后该条移出提醒。不自动替用户确认。
- 本面板只在「跟进线索」默认视图显示，筛选其他分类时隐藏。

## 发布证据

- 预览：`https://92013256.baobao-46d.pages.dev`（别名 `https://workbench-renewal-reminders.baobao-46d.pages.dev`），完整回归 73 步通过（`UI_BASE_URL` 指向预览域名）。
- 生产：`https://e4c3c36a.baobao-46d.pages.dev` → 正式域名 `https://baobao-46d.pages.dev`；上传结果 `Uploaded 0 files (34 already uploaded)`，即复用预览同一构建。
- 正式资源：`main-CGY-nFfu.js`、`index-q_sk2qDo.js`、`upload-DG8eXpym.js`、`index-BskZ4scB.css` 全部 200；`/__baobao_connection` 返回 `{"service":"baobao",...}`；标题“保宝 - 你的专属保险跟进智能助手”。
- 正式域名完整回归 73 步通过（含 `workbench renewal reminders and copy`）。
- 未改数据库、未动真实客户数据。


## 迭代：按客户归纳、卡片滚动、已联系/已续费（2026-12-14）

- 同一客户的多份保单归为一组，组头显示客户名和「N 份保单」；组内仍一单一行，不显示产品所属公司。
- 续费提醒列表限高：桌面约 5 行（480px），手机 52vh；超过时在卡片内部滚动，不再把工作台拉长。
- 每行新增「标记已联系」「标记已续费」：已联系写 payment.contactedAt 并给到期类写保单级 reminderContacted（无迁移），行内变为「已联系」；已续费复用现有 mark_policy_installment_v1（缴费→已缴费，到期→已续保），成功后该条从提醒中移除。复制提醒仍只生成文案。
- 持久化：已续费走 RPC，保持续期与客户保单投影一致；已联系用 saveImport 一次写入 renewal_v1 与 contacts（只改状态字段），成功后更新 renewalCache 与 App 客户资料。全量政策基于完整客户列表合并，避免过滤后的工作台丢单。
- 测试更新：`tests/ui/renewal-reminders.js` 改为 6 份保单、2 个客户组，断言分组、卡片内部滚动、公司不出现、已联系状态与已续费移除；`tests/ui/setup.js` 增加 mark RPC 与 app_data 写入的 fixture 持久化。稳定了 `tests/ui/controls.js` 日期键盘操作的前置点击。合并最新 FWD 前，`npm run check:release` 通过（179 项业务测试、UI 合同 113 文件 0 违规、完整回归 73 步，bundled Chromium）。合并 `15202f2` 后：类型检查、182 项业务测试、UI 合同 113 文件 0 违规、生产构建通过；续费提醒与 FWD 采集两个浏览器用例通过。
- 截图已复制到主工作区 `output/release-workbench-renewal-reminders/`：`workbench-renewal-reminders-desktop.png`、`workbench-renewal-reminders-mobile.png`、`workbench-renewal-reminders-mobile-rows.png`。
- 预览 `https://0650c3b4.baobao-46d.pages.dev`（别名 `workbench-renewal-iter2`），资源与续费提醒用例通过。
- 生产 `https://52c83015.baobao-46d.pages.dev`；上传 `Uploaded 0 files (34 already uploaded)` 复用预览构建；正式资源 `main-DnfL14FC.js`、`index-D9A-yzK0.js`、`upload-CXuwzjjg.js`、`index-C3bM9rzH.css` 均 200；正式域名完整回归 73 步通过（含 `workbench renewal reminders and copy`）。
- 并行发布风险：首次部署后被 `codex/fwd-import-fields` 的 `f431303` 覆盖；已合并该分支最新 `15202f2` 并重新部署恢复。之后 FWD 分支若再次单独发布，需要基于本合并提交，否则续费提醒会再次消失。
- 未改数据库结构、未动真实客户数据。
