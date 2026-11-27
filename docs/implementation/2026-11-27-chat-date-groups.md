# 聊天截图日期分组与批量改期

开发分支：`codex/audio-followup-import`，工作树 `.worktrees/audio-followup-import`。基于正式域名当前构建 `assets/main-BetFRuwf.js`、`assets/index-qVQlBW7l.js`、`assets/index-AM1KCGHr.css` 对应的源码继续修改。

## 已实现

- 截图日期分隔支持完整年月日、月日、今天/昨天/前天、星期几与可见时分。完整日期直接确认；缺年、相对日期和星期日期按当前可信日期锚点推断，并显示“日期推断”，无法判断时仍保留“日期待确认”。
- 同一天内后续气泡沿用最近一次日期和时间；深夜后出现没有新日期分隔的凌晨时间时，按次日处理。
- 识别结果按旧日期到新日期排列，最新日期固定在底部；同一天消息按可见时间排列，时间缺失时保持截图顺序。
- 每个日期标题旁使用公共日期控件改期。修改某天后，该天之后的所有日期组整体平移，保留原有日期间隔；不要求逐条修改消息。
- 日期未知的消息组可直接补日期，不移动其他已有日期组。改期后自动清空已经生成的每日梗概，避免沿用过时日期内容。

## 验证

- `tests/chatTimeline.test.ts` 覆盖月日与同日继承、相对日期、跨午夜、后段整组顺延和未知日期补入。
- `tests/ui/chat-followup.js` 覆盖截图日期自动推断、日期组升序、推断标记、中间日期修改后的后续日期顺延、桌面与手机日历、手机 44px 触摸区、梗概滚动到最新日期、固定底栏、保存失败保留输入及原聊天归档流程。
- 桌面检查尺寸：1304×880；手机检查尺寸：390×844。
- `VITE_APP_ID=app_yp9dq7mofjm npm run check:release` 通过：106 项业务测试、91 个界面文件零违规、生产构建和 38 个浏览器流程全部通过。
- 截图证据：`output/ui-regression/chat-review-desktop.png`、`chat-date-groups-desktop.png`、`chat-date-groups-mobile.png`、`chat-date-calendar-mobile.png`、`chat-summary-desktop.png`、`chat-summary-mobile.png`、`chat-save-failed-mobile.png`。
- 预发布部署 `dpl_36f3K1MYyZnmtgkfs5xBCL6KiDi9` 状态 READY；带 Vercel 访问保护的真实浏览器回归通过聊天日期分组、录音导入与资料页滚动。证据：`docs/implementation/2026-11-27-chat-date-groups-preview-results.json`。

## 文案

- 日期标题只增加“日期推断”，用于提醒用户批量核对自动推断结果；直接看到完整日期时不增加说明。
- 改期入口只使用日历图标，桌面悬停或键盘聚焦出现，手机始终显示；提示文案放在可访问名称和标题中，不在界面重复解释整组顺延规则。
