# 明亚保单自动采集

## 目标

把原来的“安装扩展 → 导出 JSON → 回保宝选文件导入”缩短为：

1. 保宝点击“打开明亚并采集”。
2. 扩展打开明亚工作台；未登录时停留在工作台登录页，用户完成登录。
3. 扩展自动点开工作台顶部“保单”，再切换到保单页里的“保单”分类，读取列表与详情。
4. 扩展把结果直接送回保宝，打开预览；用户确认后才保存。

浏览器不允许普通网页跨站读取明亚页面，因此仍需安装一次扩展。未安装时，保宝弹窗显示三步可视化指引、扩展管理地址和可直接下载的 1.5.0 安装包；安装后可刷新并继续检测。

## 字段

- 沿用现有列表与 `policyInfo` 详情采集，不新增写操作。
- 新增保单级“缴费银行”和“缴费账号”，来源为详情的 `renewalBankName`、`renewalBankCode`。
- 保障期间、保障到期日、险种类型沿用详情中的 `insurancePeriod`、`guaranteeEndDate/endDate`、`riskList`。
- 再次采集只更新仍由明亚来源管理的字段，保留用户后来手工修改的银行、账号和其他资料。

## 实现

- `components/MingyaCaptureDialog.tsx`：安装指引、等待登录、采集进度、失败重试。
- `App.tsx`：监听扩展回传，直接打开现有合并预览；旧 JSON 文件导入保留为次要入口。
- `tools/mingya-export-extension/background.js`：打开工作台、等待登录、识别授权 iframe、切换到“保单”分类、启动采集并回传预览。
- `tools/mingya-export-extension/app-bridge.js`：保宝页面与扩展通信。
- `tools/mingya-export-extension/auto.js`：明亚工作台、登录页和保单页持续唤醒后台任务。
- `collector.js`：从实际 `pageList` 请求识别 `/pms-1.0/api/policyCenter/` 等接口前缀，保留页面自己的授权请求头。
- `public/downloads/mingya-capture-extension-v1.5.0.zip`：应用内下载包，解压后通过“加载已解压的扩展程序”安装。

1.5.0 修复了三个导致“登录后采集不动”的问题：

- 不再把工作台生成的授权保单地址当作普通 URL 参数解析；授权参数位于 `#` 后的查询串中。
- 不再导航离开工作台，而是在授权 iframe 内直接采集，避免丢失 `erpToken/appToken`。
- 页面脚本不再读取内容脚本无权访问的 `chrome.storage.session`，改为定时通知后台自行判断任务状态。
- 导入预览的防冲突校验先对“成交客户”派生标签做同等归一化，避免页面自动标签与云端原始标签被误判为两份不同数据；其他客户资料变化仍会阻止导入。

## 验证

- `npm run check:release` 通过：类型检查、132 项业务测试、105 个界面文件扫描、生产构建、完整浏览器回归。
- 新增测试覆盖：工作台授权 iframe、保单分类切换、XHR 列表请求监听、动态接口前缀、自动回传、缴费银行/账号与保障字段、手工修改不被后续采集覆盖。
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
- 弹窗范围复测：`output/mobile-audit/mingya-dialog-scope.json`。弹窗覆盖 375×812，横向溢出 0px，小于 44px 的可点击目标 0 个，小于 16px 的输入框 0 个；正文可滚动，底部最后一个操作 bottom=796px，仍在 812px 视口内。
- 自动审计将当前打开的原生 modal 作为被测范围，排除已 inert 的背景控件：失败 0 项、警告 1 项；警告来自页面原有 10 条全局 `:hover` 规则，与本弹窗无关。
- 真机 iOS Safari、Android Chrome 和微信内置浏览器的触控、键盘与安全区尚未验证。

真实账号只读验证：从保宝发起后，扩展在工作台内自动打开“保单”、切换到保单分类并完成列表与详情读取，随后成功打开保宝导入预览；没有点击“确认合并导入”。详情字段存在性检查确认缴费银行、缴费账号、保障期间、到期日和险种已进入归一化后的保单数据。真实账号各自的字段为空时仍保持为空，不推断网站没有提供的值。

本轮未修改线上数据，也没有写入真实客户或保单。预览只做只读打开，未执行合并保存。

扩展包 SHA-256：`7132d1c976a7684aaec276e546d5064c51017c90391d3b9ff3b1a0526c10fba6`。
