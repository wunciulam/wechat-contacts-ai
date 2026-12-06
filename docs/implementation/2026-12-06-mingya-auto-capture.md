# 明亚保单自动采集

## 目标

把原来的“安装扩展 → 导出 JSON → 回保宝选文件导入”缩短为：

1. 保宝点击“打开明亚并采集”。
2. 扩展打开明亚保单页，用户完成登录。
3. 页面进入保单列表后自动读取列表与详情。
4. 扩展把结果直接送回保宝，打开预览；用户确认后才保存。

浏览器不允许普通网页跨站读取明亚页面，因此仍需安装一次扩展。未安装时，保宝弹窗显示三步可视化指引、扩展管理地址和可直接下载的 1.4.0 安装包；安装后可刷新并继续检测。

## 字段

- 沿用现有列表与 `policyInfo` 详情采集，不新增写操作。
- 新增保单级“缴费银行”和“缴费账号”，来源为详情的 `renewalBankName`、`renewalBankCode`。
- 保障期间、保障到期日、险种类型沿用详情中的 `insurancePeriod`、`guaranteeEndDate/endDate`、`riskList`。
- 再次采集只更新仍由明亚来源管理的字段，保留用户后来手工修改的银行、账号和其他资料。

## 实现

- `components/MingyaCaptureDialog.tsx`：安装指引、等待登录、采集进度、失败重试。
- `App.tsx`：监听扩展回传，直接打开现有合并预览；旧 JSON 文件导入保留为次要入口。
- `tools/mingya-export-extension/background.js`：打开保单页、等待登录、启动采集、回传预览。
- `tools/mingya-export-extension/app-bridge.js`：保宝页面与扩展通信。
- `tools/mingya-export-extension/auto.js`：明亚页面 SPA 路由期间持续唤醒采集任务。
- `collector.js`：改用当前明亚页面同源 `/api/policyCenter/`，保留页面自己的授权请求头。
- `public/downloads/mingya-capture-extension-v1.4.0.zip`：应用内下载包，解压后通过“加载已解压的扩展程序”安装。

## 验证

- `npm run check:release` 通过：类型检查、131 项业务测试、105 个界面文件扫描、生产构建、55 项浏览器回归。
- 新增测试覆盖：同源接口与授权头、自动打开与回传、重复任务重新采集、缴费银行/账号与保障字段、手工修改不被后续采集覆盖。
- 桌面 1304×880、手机 390×844 检查安装指引；手机无横向溢出，底部下载操作始终可见。
- 采集回传后直接进入“明亚保单导入”预览，自动采集状态不再出现“更换文件”。
- 截图：`output/ui-regression/mingya-capture-guide-desktop.png`、`mingya-capture-guide-mobile.png`、`mingya-capture-preview-desktop.png`。

### 移动端形态与自动审计

| 模块 | 适配前 | 适配后形态 | 主要文件 | 状态 |
| --- | --- | --- | --- | --- |
| 安装指引弹窗 | 手机仍为居中卡片，底部操作随内容 | 375px 全屏工作表，标题和底部操作固定，正文独立滚动 | `WorkspaceDialog.tsx`、`MingyaCaptureDialog.tsx`、`index.css` | 已改 |
| 底部安装操作 | 下载、刷新和稍后安装分散在正文/底栏 | 三个高频动作固定在底部拇指区，适配安全区 | `MingyaCaptureDialog.tsx` | 已改 |
| 触控目标 | 默认 36px 按钮和图标 | 该弹窗内按钮、链接、关闭和说明折叠均至少 44px | `index.css` | 已改 |

自动审计使用 375×812：

- 报告：`output/mobile-audit/report.json`；摘要：`output/mobile-audit/summary.md`；截图：`output/mobile-audit/01-mingya-install-guide.png`。
- 横向溢出 0px，小于 44px 的可点击目标 0 个，小于 16px 的输入框 0 个，悬停后才出现的弹窗操作 0 个。
- 弹窗覆盖宽度和高度均为 100%。唯一提示来自后台原有、与本弹窗无关的 10 条全局 `:hover` 规则，需在任何真机走查中继续确认。
- 真机 iOS Safari、Android Chrome 和微信内置浏览器的触控、键盘与安全区尚未验证；没有使用真实明亚账号执行登录和真实保单采集。

扩展包 SHA-256：`32bd27f135b0a97079c60e3ef4e86208121263744ca88ff6e6bac187d39069b5`。

本轮未修改线上数据，也未使用真实客户账号或真实保单执行写入。
