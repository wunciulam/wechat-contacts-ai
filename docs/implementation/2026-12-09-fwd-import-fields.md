# FWD 导入字段与采集跳转修复

## 用户反馈

1. 选中投保人后名字后面出现一串数字。
2. 缴费年限要按含义合并英文与中文，不要重复造字段。
3. 金额单位有元也有美元；FWD 导入以美元为主，需要正确识别。
4. 保险征费（FWD 页面名称：當前保費徵費）、交费年限要从详情页取回。
5. 插件应能自动跳到带筛选的 FWD 保单列表页。

## 改动

### 投保人候选文案

- `components/FwdImportModal.tsx`：同名联系人的归属下拉不再拼接完整手机号，改为「合并到 姓名（手机尾号 8000）」，且仅在存在手机号时显示尾号。
- `components/PolicyFieldsForm.tsx`：投保人/被保人下拉默认只显示姓名；只有同名重名时才追加「（手机尾号 XXXX）」，不再使用 `·` 把副信息串在姓名后。

### 缴费年限与缴费方式

- `services/fwdImport.ts`：新增 `paymentTermLabel` / `paymentFrequencyLabel`，把 `5 Pay`、`5年供`、`5年繳`、`10 years` 等统一成系统现有的 `5年` / `10年`；`Annually`、`年繳` 等统一映射到现有缴费方式 `期交-年`（半年/季/月/趸交同理）。不新增字段。
- 列表行的 `payment_mode` 不再被误当成缴费年限；缴费年限优先取列表年限、详情年限，最后才从产品名（`- 5 Pay`）推导。

### 币种与金额

- 按 `coverage_currency` / 详情 `currency` 识别 USD/HKD/CNY，导入预览、保单详情、保单列表/手机卡、续期页统一按币种显示 `US$` / `HK$` / `¥`，FWD 不再默认人民币。
- `components/PolicyPaymentSummary.tsx` 增加 `policyCurrency`，`formatMoney` 支持常见币种符号。

### 保险征费与详情字段

- `services/fwdImport.ts`：递归读取详情中的嵌套字段；新增「标签 + 数值」结构识别，支持 `當前保費徵費` 等中文标签，以及 `insurance_levy` / `current_premium_levy` 等键名。
- 找不到显式征费时，用 `total_modal_premium_with_levy − coverage_premium` 差额兜底。
- 保单类型新增 `insuranceLevy`，保单详情、编辑表单、导入预览与列表显示该字段；合并更新时作为普通字段处理。
- `tools/fwd-export-extension/export.js` 的 Excel 汇总同步增加「保险征费」「缴费年限」列。

### 插件自动跳到筛选页

- `tools/fwd-export-extension/background.js`：记住最近一次带 `agent_id` 的筛选列表页（session 级，不写账号凭证到磁盘）；默认直接打开保单查询页，登录后用 `login_agent_id` 自动进入筛选列表并开始采集，不需要用户点扩展图标。
- 打开已存在的 FWD 标签页时，若可跳转也直接进入记忆的筛选页；登录页仍先让用户登录，登录后再进入筛选页。
- `tools/fwd-export-extension/query-url.js`：始终按业务规则强制 `relation=PH`（只看投保人），保留页面上的状态、location、排序等其余筛选；补齐 `policy_status_key=G1`、正式保单状态和分页默认值；清除临时 `searchSubmitTriggerOn`。
- 扩展版本 1.0.5，下载包 `/downloads/fwd-capture-extension-v1.0.5.zip`，安装后需在 `chrome://extensions` 重新加载。
- 修复停留在 FWD 首页的根因：筛选链接此前只改查询参数、没有把路径改成保单查询页；现在始终落到 `policy-and-customer-v2`。
- `agent_id` 改为直接读 `kong-token` 返回的 `data.login_agent_id`；解码 JWT 声明只保留为兜底。
- 默认打开的地址从 FWD 首页改为保单查询页，登录后自动带 agent_id 跳转并开始采集，不需要用户点扩展图标。

## 验证

- `npm run check:release` 通过：类型检查、150 项业务测试、生产构建、完整浏览器回归。
- 新增业务测试：币种识别、缴费年限英文/中文合并、详情嵌套与「标签+值」提取、重复导入稳定性。
- 新增 `tests/fwdQueryUrl.test.mjs`：记忆链接强制 `relation=PH`、保留其余筛选、非法状态被替换。
- FWD 浏览器回归新增：展开明细显示 `US$` 保费、`保险征费`、`5年`；同名归属下拉显示「陈女士（手机尾号 8000）」且不再出现完整手机号。
- 截图：`output/ui-regression/fwd-capture-preview-desktop.png`、`fwd-capture-preview-mobile.png`、`policy-edit-desktop.png`。

## 发布证据（2026-12-09）

- 正式源码：`codex/fwd-import-fields`，提交 `ffd9347`（字段修复 `8184aa5`）。
- 预览：`https://20ede3c4.baobao-46d.pages.dev`（别名 `https://fwd-import-fields.baobao-46d.pages.dev`），完整浏览器回归通过。
- 生产：`https://1bdf61e6.baobao-46d.pages.dev`，`Uploaded 0 files (24 already uploaded)`，复用预览同一构建。
- 正式资源：`main-Maxh3Y10.js`、`index-qxlsSlM0.js`、`upload-CpC5H9Ov.js`、`index-CtKUgCrY.css` 均 200；正式域名完整回归通过（导航 `domcontentloaded`，120 秒超时）。
- 扩展包 `/downloads/fwd-capture-extension-v1.0.5.zip`：339,994 字节，SHA-256 `4b9fa80a2209fd91c9a1238c93ecdf983ce1ed25051665d3e134dbcfa06fe43f`，正式域名实测一致。

## 2026-12-10 补充：扩展探活（1.0.6）

- 用户反馈：卸载扩展后保宝没有提示重新下载，而是一直等待。
- 根因：页面里的 `data-fwd-bridge` 标记在扩展卸载或重载后仍有残留，保宝只信标记，不验证扩展是否真的在线。
- 修复：弹窗发送 `FWD_BRIDGE_PING` 主动探活，1.5 秒内收到 `FWD_BRIDGE_PONG` 才算安装；桥接脚本只在 `chrome.runtime.id` 有效时回应；采集请求增加 45 秒看门狗，超时自动重新检测并回到下载指引。
- 验证：新增浏览器用例“残留标记不算已安装”；`npm run check:release` 通过；正式域名完整回归通过（导航 `domcontentloaded`，120 秒超时）。
- 发布：提交 `0c903ea`，扩展 1.0.6（340,295 字节，SHA-256 `3fc239df39633fd45adced6c3ca81faf012df024361880be254044c42f34b2a8`），预览 `https://40f31f37.baobao-46d.pages.dev`，生产 `https://159dbcb8.baobao-46d.pages.dev`。

## 2026-12-10 补充：列表自动搜索与任务恢复（1.0.7）

- 用户现象：能跳到 FWD 保单搜索页但一直转圈；手动筛选出内容后保宝仍不采集，弹窗报 `Navigation rejected.`。
- 根因：筛选链接删除了 `searchSubmitTriggerOn`，FWD 列表页不自动提交搜索；跳转被拒后任务进入 error，而 `tick` 对 error 直接退出，后续页面可用也不恢复。
- 修复：每次生成新的 `searchSubmitTriggerOn`；`tabs.update` 失败不终止任务、下次 tick 重试；error 状态下检测到有效保单列表自动恢复采集；错误态标题与中文提示修正。
- 验证：本地 `check:release` 通过；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `621b4e0`，扩展 1.0.7（340,777 字节，SHA-256 `ef8486ebd6aedb6d39ee06f958bf2a186b65a8be04422f0e8e9aa40f4d7126b6`），预览 `https://695e1d28.baobao-46d.pages.dev`，生产 `https://3159e462.baobao-46d.pages.dev`。

## 2026-12-10 补充：注入参数修复（1.0.8）

- 用户现象：FWD 页面可打开，但弹窗报 `scripting.executeScript ... Unexpected property: 'world'`。
- 根因：`chrome.scripting.executeScript` 的 `world` 必须是顶层参数，历史代码放在 `target` 内；新 Chrome 直接拒绝。
- 修复：修正 `collectorSnapshot`、`startCollector`、`exportCollector`、`sendPreview`；新增 `tests/fwdExtensionApi.test.mjs` 防止回归（world 位置、版本与下载包一致、探活协议）。
- 验证：`npm run check:release` 通过（153 项业务测试）；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `23d540a`，扩展 1.0.8（340,775 字节，SHA-256 `23939cdc381c13231784e6f9b48cf470de1011340e299cfdca866a0836039fe2`），预览 `https://aac54008.baobao-46d.pages.dev`，生产 `https://0c1868a2.baobao-46d.pages.dev`。

## 2026-12-10 补充：采集完成回传修复（1.0.9）

- 用户现象：18/18 份保单和 18 份详情都读完，弹窗仍一直转圈，没有预览。
- 根因：导出/回传阶段的长 await 可能挂住后台 `ticking` 锁；大 payload 走 `executeScript` 参数、全帧注入遇受限 iframe 都可能失败或挂起。
- 修复：预览优先经 app-bridge 消息通道回传；全帧注入失败回退主 frame；快照/导出/回传增加 15/20/30 秒超时并把挂起转成可见错误。
- 验证：`npm run check:release` 通过（154 项业务测试）；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `b07250d`，扩展 1.0.9（341,192 字节，SHA-256 `479cbb5243856669e07c8dd48ee0c7c6252dada9d9eba292977c3dc111131faf`），预览 `https://c5de3d1e.baobao-46d.pages.dev`，生产 `https://17a76db2.baobao-46d.pages.dev`。

## 2026-12-10 补充：安装指引打开扩展页（1.1.0）

- 用户反馈：希望点击 `chrome://extensions` 直接新页签跳转，并移除“复制扩展管理地址”。
- 浏览器限制：实测网页无法打开 `chrome://`（链接与 `window.open` 均被拦截）。
- 实现：改为「打开扩展管理页」；扩展在线时由扩展开新页签，未检测到时复制地址并提示粘贴到地址栏；移除复制按钮。
- 验证：`npm run check:release` 通过（156 项业务测试）；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `cb3c61c`，扩展 1.1.0（341,336 字节，SHA-256 `6a56fcbd524d9dfa9a279e8c6ffd8c29d9bacd874e95234bff7d4aa69fa529e8`），预览 `https://67fb2462.baobao-46d.pages.dev`，生产 `https://d3eeb256.baobao-46d.pages.dev`。

## 2026-12-10 补充：agent_id 占位符与筛选修复（1.1.1）

- 用户 URL 出现 `agent_id=policy_id`，页面转圈且筛选退回全选。
- 根因：从页面 HTML 正则抓 agent_id，命中模板占位符 `policy_id`；无效 id 让查询页无法加载账号数据。
- 修复：优先读 `kong-token` 的 `login_agent_id` 并校验，拒绝占位符；删除 HTML 猜测；URL 只保留 `policy_status_key=G1`，不写全部状态码；采集器内部仍按正式保单状态读取。
- 验证：157 项业务测试通过；本地完整回归通过；预览/生产 FWD 专项通过；生产完整回归受网络 `ERR_NETWORK_CHANGED` 中断，未声称通过。
- 发布：提交 `c103af9`，扩展 1.1.1（341,560 字节，SHA-256 `4613a4632362bda0e98abecc27237a0ab78742f4a14f133925cb8a6c39f29622`），预览 `https://cb1ace61.baobao-46d.pages.dev`，生产 `https://3f913b9b.baobao-46d.pages.dev`。

## 2026-12-11 补充：采集完成回传兜底（1.1.2）

- 用户现象：18/18 保单与详情读完后，弹窗一直转圈不结束；agent_id 已正确、筛选为「保單生效」。
- 根因：预览回传依赖后台轮询，轮询卡住时弹窗永远停在 collecting。
- 修复：弹窗检测到 count=total=detailDone 且 4 秒无结束时，主动发 `FWD_EXPORT_NOW` 让扩展直接导出回传；桥接/后台新增通道并加互斥与超时；状态优先取 ready 主 frame。
- 验证：158 项业务测试通过；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `51d124a`，扩展 1.1.2（341,839 字节，SHA-256 `d1d5778c59e8486e0d73298686b6ed25e478e0861041c03aca0dd138e4e061c9`），预览 `https://f01e7976.baobao-46d.pages.dev`，生产 `https://a2e1f40d.baobao-46d.pages.dev`。

## 2026-12-11 补充：批量合并与续期字段（网站端）

- 批量：预览新增「全部合并到已有客户」，处理所有单一同名候选；多候选与保险公司冲突仍人工核对。
- 缴费方式：英文频率归一为中文；重导入时含义相同直接覆盖为中文，不再冲突。
- 缴费日期：`paid_to_date` 改作下次应缴日，不再当缴费结束日；新增 `nextPayDate`，旧保单从 `fwd.nextPayDate` 回退计算；重导入时清除旧错误结束日。
- 保障期间缺失时用「至 YYYY-MM-DD」兜底；补齐投保单号 `applicationNumber`。
- 验证：161 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `a657add`，预览 `https://df18673a.baobao-46d.pages.dev`，生产 `https://80c7c40a.baobao-46d.pages.dev`，正式资源 `main-xvcfFC1u.js`；扩展仍为 1.1.2。

## 2026-12-11 补充：改为手动筛选后读取（1.1.4）

- 拼接筛选 URL 会导致 FWD 页面一直加载不出数据；按用户决定不再拼 URL。
- 扩展只打开 FWD 门户/复用现有标签页，提示用户自行筛选（如保單生效、投保人）并点「搜尋」。
- 内容脚本监听「搜尋」点击，收到点击后才开始采集；避免用页面默认筛选误抓。
- 验证：159 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）；预览域名本地导航超时未跑完。
- 发布：提交 `9802f76`，扩展 1.1.4（339,548 字节，SHA-256 `a64d0a3ef3c9aa7220fc4d6725312c2d468c2d4532b56df9d4fd03b98a5102fb`），生产 `https://72f1a76f.baobao-46d.pages.dev`，正式资源 `main-CjvCe4_7.js`。

## 2026-12-11 补充：直接打开查询页与旧标签页兼容（1.1.5）

- 默认直接打开 policy-and-customer-v2 查询页，不拼接参数。
- 复用旧 FWD 标签页时主动注入 collector/auto 脚本；已有搜索结果立即读取，否则等用户点「搜尋」。
- 查询页未识别账号时提示从 FWD 菜单重新进入。
- 验证：159 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `bedef26`，扩展 1.1.5（339,999 字节，SHA-256 `bc5b7200d45f9a7dc9fdc5bbf9a6a913800fe9e9c7565727293ba3f6d824eb6e`），生产 `https://3a9118c3.baobao-46d.pages.dev`，正式资源 `main-DO-iK94e.js`。

## 2026-12-11 补充：待核对行预览数据与导入提示

- 展开行此前按归属客户反查保单，待核对行没有归属，导致全 `—`；改为行直接携带本次采集保单。
- 底部提示未选择归属的客户数，说明确认导入为何不可用；整批导入需先处理完所有待核对客户。
- 验证：160 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `e043751`，生产 `https://acca2c30.baobao-46d.pages.dev`，正式资源 `main-CXPXRdzu.js`；扩展仍 1.1.5。

## 2026-12-11 补充：跳过未处理客户先导入

- 复核合并保存链路通过；新增「跳过剩余并导入」，已归属客户先保存，未处理客户本次跳过。
- 新增投影测试：新 FWD 保单合并到已有客户后仍保留。
- 验证：161 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `a0f5d9f`，生产 `https://e3993512.baobao-46d.pages.dev`，正式资源 `main-CQOo4obS.js`。

## 2026-12-13 补充：跳过导入安全修复

- 未选择归属时点“跳过剩余并导入”会全部跳过，导致 0 新增/0 更新却显示已导入。
- 新增 `resolveImportIssues`：单同名候选自动合并，多候选/冲突才跳过；无变更时明确报错。
- 验证：162 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `7a279fd`，生产 `https://fa47bcfc.baobao-46d.pages.dev`，正式资源 `main-dA1ufUkh.js`。

## 2026-12-14 补充：保存投影丢单修复

- 预览已全部归属但保存后新增 0、客户名下没有新保单。
- 根因：projectContacts 按续期记录投影时，孤立/重复记录可能把刚导入的保单过滤掉；成功页还显示旧计划计数。
- 修复：ensureImportedPolicies 在保存前把本次导入保单强制挂回目标客户；成功页用实际执行计划计数。
- 验证：164 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `48406d1`，生产 `https://4a4b4194.baobao-46d.pages.dev`，正式资源 `main-0GnxYGR2.js`。

## 2026-12-14 补充：数据库写入加固

- 保存顺序：原始备份 → 客户 → 续期；备份上传无超时会卡住整个保存，数据库写入不执行。
- 修复：备份 25 秒超时且不阻塞；写入客户 30 秒、保存后读取 20 秒超时；保存后从云端逐份校验保单，缺失明确报错。
- 验证：164 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `4d66856`，生产 `https://1ab19208.baobao-46d.pages.dev`，正式资源 `main-CawP3rOk.js`。

## 2026-12-14 补充：导入文案与待核对澄清

- 处理方式改为“保留已有资料，只补空缺字段 / 用 FWD 资料覆盖已有字段”，说明只影响匹配保单。
- 跳过按钮改为“跳过未选客户并导入（N）”，明确跳过=本次不导入。
- 待核对行显示具体原因；单一同名候选预览时自动合并。
- 验证：164 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `e738ad1`，生产 `https://b775c9c9.baobao-46d.pages.dev`，正式资源 `main-BKW8QRWq.js`。

## 2026-12-14 补充：分页只读第一页修复（1.1.6）

- 现象：FWD 筛选出更多保单，采集一直只有 18。
- 根因：总数读 `json.headers`，实际在 HTTP 响应头；读不到只取第一页。
- 修复：读真实响应头；无总数时翻页到空页；重复页标记不完整并停止。
- 验证：167 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `a2fb463`，扩展 1.1.6（340,325 字节，SHA-256 `26264496413c8c840fe5541deb6c7b6ed96501e38264fd41ff2792d6b4cd3bc6`），生产 `https://7d3e0a87.baobao-46d.pages.dev`，正式资源 `main-CaZhvFBu.js`。

## 2026-12-14 补充：归属选择生效与待核对反馈

- 手动归属被证件号差异拦截导致选择无效；改为手动选择优先，自动合并仅用于无冲突单候选。
- 移除处理方式下拉，默认保留已有资料、只补空缺字段。
- 待核对区域显示已选/待选；明细显示待核对份数并支持“只看待核对”。
- 验证：168 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `eb0f990`，生产 `https://877edcaa.baobao-46d.pages.dev`，正式资源 `main-Bz-W2-Ez.js`；扩展 1.1.6。

## 2026-12-14 补充：缴费结束日、首期缴费与下一次待缴行

- 导入按生效日+缴费期推算缴费结束日；详情为空时回退显示。
- 首次 FWD 导入补首期已缴记录；缴费历史顶部显示下一次待缴（含逾期天数），可直接标记已缴费。
- 修复推算结束日导致编辑草稿被判定 dirty、取消后 Esc 关不掉详情。
- 验证：170 项业务测试；本地完整回归通过；正式域名 workflows 与 FWD 专项通过；完整回归受日期键盘用例偶发阻断，未声称通过。
- 发布：提交 `f431303` + `d1adbc0`，生产 `https://248f213a.baobao-46d.pages.dev`，正式资源 `main-Cz8nfMcs.js`；扩展 1.1.6。

## 2026-12-14 补充：恢复批量合并按钮

- 撤回预览时自动合并单一同名候选，待核对列表与「全部合并到已有客户」恢复。
- 手动归属选择仍优先于证件号差异。
- 验证：170 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `e71a448`，生产 `https://671d049b.baobao-46d.pages.dev`，正式资源 `main-TCOwg5kC.js`；扩展 1.1.6。

## 2026-12-14 补充：生效日与缴费日口径

- 保障生效日期优先于签发日期；保費到期日优先作为下一次缴费日；首期缴费记生效日；缴费结束日按生效日+缴费期。
- 重导时 FWD 日期覆盖此前错误映射。
- 验证：173 项业务测试；正式域名完整回归 71 步通过（含 FWD 专项）。
- 发布：提交 `3c23702`，生产 `https://9125339b.baobao-46d.pages.dev`，正式资源 `main-BVu-T98E.js`；扩展 1.1.6。

## 2026-12-14 补充：批量合并按钮与页脚布局

- 批量按钮改为只要有待核对客户就显示；单一候选自动合并，其余提示逐个选择。
- 页脚一行不截断：覆盖移动端强制平分按钮的全局规则，提示文字独立成行。
- 「更换文件」移到标题栏图标；手机跳过按钮用短文案；补 accessibleTitle。
- 验证：173 项业务测试；正式域名完整回归 72 步通过（新增 FWD import footer layout）。
- 发布：提交 `a22cbe2`，生产 `https://7c08818f.baobao-46d.pages.dev`，正式资源 `main-Pj3yp5V1.js`；扩展 1.1.6。

## 2026-12-14 补充：生效日期字段口径（issue_date 才是保障生效日期）

- 真实字段：`issue_date` / `coverage_issue_date` = 保障生效日期，`inforce_date` = 保單簽發日期，`paid_to_date` = 保費到期日。
- 列表与详情统一按上述口径；下次缴费优先 paid_to_date；重导覆盖旧日期并移动 FWD 首期缴费。
- 真实保单缓存验证：effectiveDate 2026-03-25 → 2025-12-24，paymentEndDate 2035-12-24，nextPayDate 2026-12-24。
- 验证：176 项业务测试；预览完整回归 73 步通过；生产完整回归见记录。
- 发布：提交 `393eade`（rebase 到远程 `61afda6`），预览 `https://bc863e28.baobao-46d.pages.dev`，生产 `https://dadb4173.baobao-46d.pages.dev`，资源 `main-CNhF55q8.js`；扩展 1.1.6。

## 待办

- 尚未发布到 baobao 正式域名。
- 用户安装的扩展需要更新到 1.0.4 后才会具备自动跳转能力；Web 端字段修复随站点发布生效。
- 若真实 FWD 详情接口的征费字段既不是中英文标签也不是 `*_levy` 键名，需要用户提供一份导出 JSON 再补映射。
