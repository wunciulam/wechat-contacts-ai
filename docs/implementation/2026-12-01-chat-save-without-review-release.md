# 聊天记录无需强制核对即可保存：线上核验

## 当前线上版本

- 正式域名：https://insurance-rose-seven.vercel.app/
- 部署：dpl_J7p5uT31gTVh776y4VH2GATZMmBZ，READY，2026-12-01 13:57（Asia/Shanghai）。
- 正式页面资源：main-BluUBb8h.js、index-CDwXiqKS.js、upload-D8hsMyg9.js、index-c6oYr7DM.css。
- 本分支 d6ad019 的 VITE_APP_ID=app_yp9dq7mofjm 构建得到相同 main-BluUBb8h.js；功能来源 e344b08，保留此前单条日期校正 60b85f2。线上已经包含所要求功能，没有重复提升部署或切换域名。

## 行为与文案

所选消息只要有有效日期和非空正文，即可生成并保存；不再要求先点击“完成核对”，未知说话人也可保存。原文、unknown 身份和 reviewRequired 标记保留，不把未核对内容伪装成已核对。缺日期消息不会被自动补日期或混入其他日期。

未增加说明区或重排界面。“缺少日期或正文，暂不处理”用于说明被跳过项；“原文待核对”用于保留原话可信度，均有实际操作或判断作用，没有重复文案可删。

## 验证

- npm run check:release：119 项业务测试通过；公共 UI 规则自测与 93 个界面文件零违规；生产构建、全部 fixture 浏览器流程通过。
- 正式域名 tests/ui/history-import-actions.js 专项通过：三条有日期消息中，未核对 customer 原文和 unknown 原文生成并保存；无日期消息排除；保存后查看原话仍显示待核对。既有保存失败、草稿保留、桌面 1304×880 与手机 390×844 回归通过。
- 预发布 dpl_5cdwnmzroMNJUB4PHPujLTHPC1iJ READY，构建资源与正式域名相同。首次候选构建未携带固定数据标识，安全阻止保存，未提升该部署。
- 测试使用 fixture 和请求拦截，不写入真实客户记录。
- 桌面与手机截图已生成于 output/ui-regression/ 和 output/ui-current-production-chat-save/；当前模型不支持图像输入，未将这些截图计为人工视觉验收。本次没有视觉改动或新域名发布。
