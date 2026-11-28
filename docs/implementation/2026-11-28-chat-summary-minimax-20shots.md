# 每日梗概、MiniMax 与 20 张截图导入

基线为线上提交 `d23a86a`，继续沿用“客户详情 → 跟进 → 导入聊天”和“AI 设置”的现有界面与交互。

## 实现

- 每日梗概限制为 2–3 句、最多约 100 个汉字，只保留结果、明确约定、拒绝、关键回应和待跟进事项。同一天的长聊天分段后再次合并，减少重复和过程叙述。
- AI 设置新增 DeepSeek 与 MiniMax 订阅切换。MiniMax 支持国际和大陆接口，模型可选 `MiniMax-M3.1-Flash`、`MiniMax-M3`。
- 每位使用者都能自行填写、测试、保存并切换提供商，不再需要管理员开启。密钥保存在当前浏览器，AI 请求时临时交给服务端完成当前任务，服务端不持久化访客密钥。
- 文本分析、截图识别和录音转录都跟随当前设备选中的提供商和模型；刷新或重新打开页面后仍保留本机设置。
- 一次最多添加 20 张聊天截图；超出部分明确提示未添加。截图识别最多并行 3 个工作流，单张失败可单独重试，成功结果保留。

## 文案与界面

- 每日梗概不再呈现三餐、寒暄、重复确认和空泛解释。
- AI 设置删除了提供商下拉框下方重复的提供商名称，只保留配置状态；服务范围说明只出现一次。
- AI 设置保留一条必要的隐私说明，明确密钥保存在当前浏览器、服务端不保存，避免用户误以为配置属于共享数据空间。
- 20 张上限、识别进度和失败信息分别保留，避免并发识别时数量提示被进度状态清除。

## 验证

- `npm run check:types`：通过。
- `npm run check:business`：116 项通过。
- `npm run check:ui`：93 个界面文件、0 违规。
- `VITE_APP_ID=app_yp9dq7mofjm npm run build`：通过。
- `npm run check:ui:browser`：全部 fixture 流程通过，包括日期分组、批量顺延、每日梗概、AI 提供商切换、20 张上限、录音导入和保存失败恢复。
- 视觉截图位于 `output/ui-regression/`，已检查桌面 1304×880 和手机 390×844 的设置、超限提示、梗概编辑与固定底栏。
- 使用线上相同数据空间 `app_yp9dq7mofjm` 重建预览 `dpl_FN1YDgSapXrktwBKxrSF3Ft9KKPp`，完整浏览器回归通过。
- 从已验证预览提升生成正式部署 `dpl_7LGap7iPTY8LW6gpCygVwT7RE1F4`，状态 READY，正式域名已切换并通过完整浏览器回归。
- 正式域名 `https://insurance-rose-seven.vercel.app/api/ai-settings` 返回 `editable: true`、`storage: "device"`，提供 DeepSeek 与 MiniMax 切换且不包含任何 API Key。
- 正式域名当前资源为 `main-CFE9aLTi.js`、`index-CDwXiqKS.js`、`index-c6oYr7DM.css`、`upload-D8hsMyg9.js`。
- 修复大段聊天生成每日梗概时，AI 返回字符串含未转义换行、尾随逗号或额外说明导致整批报“分析格式有误”的问题。解析器会修复常见 JSON 格式偏差；仍无效时自动重试一次，不再直接丢弃整批结果。
- 格式修复专项测试、聊天导入浏览器回归、类型检查、116 项业务测试、UI 规则检查和生产构建均通过。预览 `dpl_4wR3KNEd49ebAhah7YvbzNFeUVXf` 与正式部署 `dpl_D6qosDgWTMTqnL7jCgSRPQkAzYTv` 均为 READY，正式域名聊天导入回归通过。

当前环境没有真实 MiniMax 订阅 Key，因此 MiniMax 的三类接口只完成模拟请求和错误处理验证，未声称真实账号联调成功。
