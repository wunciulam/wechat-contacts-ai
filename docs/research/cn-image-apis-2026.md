# 中国大陆直连图像生成 API 价格与能力调研（截至 2026-11-26）

> 所有价格均取自官方文档页（标注 URL）。汇率按 1 USD ≈ 7.15 CNY 折算，仅供比较。
> 关键结论：**Seedream 5.0 flash（0.12 元/张）是目前唯一同时满足"¥0.03 以下 + 官方中文排版能力强 + 支持参考图人物一致性"的档位。**

---

## 0. 速查：按单价排序（每张输出图，人民币）

| 排名 | 厂商 / 模型 | 单价（元/张） | ≈USD | 计费口径 | 图生图/人物一致性 | 中文大字渲染 |
|---|---|---|---|---|---|---|
| 1 | 百度千帆 `musesteamer-air-image` | **0.05** | $0.007 | 按张 | 未知（需验证） | 未知（需验证） |
| 2 | 阿里百炼 `wanx2.0-t2i-turbo` | **0.04** | $0.006 | 按张 | 不支持（纯 t2i） | 差（老模型） |
| 3 | 智谱 `CogView-4` | **0.06** | $0.008 | 按次 | 不支持（纯 t2i） | 中（首个支持汉字的开源模型） |
| 4 | 火山方舟 `doubao-seedream-5-0-flash` | **0.12** | **$0.017** | 按张（输入图免费） | ✅ 单图/多图生图 + 交互编辑 | **强** |
| 5 | 腾讯混元 `文生图轻量版` | **0.099** | $0.014 | 按张 | 未验证 | 中 |
| 6 | 阿里百炼 `qwen-image-2.1-turbo` | **0.10** | $0.014 | 按张 | ✅ t2i + i2i/编辑 | **强** |
| 7 | 阿里百炼 `z-image-turbo`（关 prompt_extend） | **0.10** | $0.014 | 按张 | 未验证 | 中强（中英双语渲染） |
| 8 | 硅基流动 `Tongyi-MAI/Z-Image-Turbo` | **0.10** | $0.014 | 按张 | 不支持（纯 t2i） | 中强 |
| 9 | 智谱 `GLM-Image` | **0.10** | $0.014 | 按次 | ❌ 仅文本（≤1000字符） | **极强**（开源 SOTA） |
| 10 | 即梦 `图片生成4.0 / 4.6` | **0.22** | $0.031 | 按张数 | ✅ 图生图3.0智能参考 | 强 |
| 11 | 火山方舟 `doubao-seedream-5-5` | **0.13**（P≤2.61M）/ 0.23（P>2.61M） | $0.018–0.032 | 按张 + 输入 0.05/张 | ✅ 2–10 参考图 + 多轮编辑 + RGBA | **最强** |
| 12 | 腾讯混元 `Hy Image 3.5 preview` | **0.15**（2K）/ 0.20（4K） | $0.021–0.028 | 按张 | ✅ 编辑一致性 | 强（官方主打"文字渲染"） |
| 13 | 阿里百炼 `qwen-image-3.0` | **0.18**（1K和2K同价） | $0.025 | 按输入+输出张 | ✅ | **极强**（10px 小字/12 国语言） |
| 14 | 火山方舟 `doubao-seedream-5-0-pro` | **0.30**（P≤2.61M）/ 0.60 | $0.042 | 按张 + 输入 0.02 | ✅ | 强 |
| 15 | 火山方舟 `doubao-seedream-4-0` | 0.20 | $0.028 | 按张（输入免费） | ✅ 2–14 参考图 + 组图 | 强 |
| 16 | 阿里百炼 `qwen-image-3.0-pro` | 0.25（1K）/ 0.50（2K） | $0.035–0.070 | 按张 | ✅ | 最强 |
| 17 | MiniMax `MiniMax-H3-Image` 标准版 | 0.1430（1K）/ 0.1531（2K）/ 0.4522（4K, 限时5折 0.2261） | $0.020–0.063 | **按 token** | ✅ 1–16 参考图 | 强 |
| 18 | MiniMax `image-01`（旧） | 0.025 | $0.0035 | 按张 | ✅ | 中 |
| 19 | 快手可灵 `Kling Image 4.0` | $0.063（2K）/ $0.094（4K）/ $0.157（8K）+ 输入 $0.003/张 | | 按张 | ✅ 最多 10 参考图 + 具名主体 | 中（英文示例好，中文未验证） |
| 20 | 快手可灵 `Kling Image 3.0` / `O1` | $0.028（1K/2K） | | 按张 | ✅ | 中 |
| 21 | 快手可灵 `Kling Image 2.1` t2i | $0.014 | | 按张 | ❌ t2i | 中 |

---

## 1. 字节跳动 · 豆包 Seedream（火山方舟 Ark）— ⭐ 主推

**官方来源**
- 价格：[火山方舟 模型价格](https://docs.volcengine.com/docs/82379/1544106)（图片生成模型章节，页面最近更新 2026-11-24 15:16）
- API：[图片生成 API](https://docs.volcengine.com/docs/ark/image-generation-api)
- 模型列表：[模型列表](https://docs.volcengine.com/docs/ark/model-list)
- 提示词指南：[Seedream 4.0-5.0 提示词指南](https://docs.volcengine.com/docs/ark/seedream-4-0-5-0-prompt-guide)

**⚠️ 重要更正：Seedream 4.5 已不在方舟模型列表中。** 截至 2026-11-26，官方模型列表仅有 4 个图像模型：
`doubao-seedream-5-5-261028`、`doubao-seedream-5-0-pro-260628`、`doubao-seedream-5-0-flash-260915`、`doubao-seedream-4-0-260415`。没有 "5.0 lite" 或 "4.5" 型号。**"lite" 档位 = `seedream-5-0-flash`。**

**官方价格表（图片生成模型，P = 单张输出图总像素）**

| 模型名称 | 输入图单价（元/张） | 输出图单价（元/张） |
|---|---|---|
| `doubao-seedream-5-5` | 0.05 | P ≤ 2.61M：**0.13**；2.61M < P ≤ 4.63M：**0.23** |
| `doubao-seedream-5-0-pro` | 首张免费，第 2 张起 0.02 | 单图生成场景：P ≤ 2.61M **0.30**，P > 2.61M **0.60**；图层拆分场景：P ≤ 2.61M 0.15，P > 2.61M 0.30 |
| `doubao-seedream-5-0-flash` | **免费** | **0.12** |
| `doubao-seedream-4-0` | **免费** | 0.20 |

计费公式：`单次请求费用 = Σ(每张输入图 × 输入单价) + Σ(每张输出图 × 对应档位输出单价)`。审核未通过的图片不计费。

**能力**
- **Seedream 5.5**：多轮连续编辑（保持未编辑区域像素一致性）、坐标/框选/箭头精准局部编辑、原生 RGBA 透明图、图层拆分（1 底图 + 最多 99 图层，含富文本 OCR 字体/颜色/粗体信息）、文生图 + 单图生图 + 多参考图生图（2–10 张）。**不支持组图、不支持流式。**
- **Seedream 5.0 pro / flash**：交互编辑、图层拆分（1 底图 + 最多 16 图层）、文生图 + 单图生图 + 多参考图生图（2–10 张）。不支持组图/流式。
- **Seedream 4.0**：唯一支持**组图**（`sequential_image_generation: auto`，最多 15 张）；多参考图生图最多 14 张。
- 提示词语言：全模型支持中英文；5.5 / 5.0 pro / 5.0 flash 额外支持俄/阿拉伯/泰/韩/日/德/法/西/葡/越/印尼/马来语。中文提示词建议 ≤300 字。

**API**
```
POST https://ark.cn-beijing.volces.com/api/v3/images/generations
```
- 鉴权：API Key（[ark.volcengine.com/region:cn-beijing/apiKey](https://ark.volcengine.com/region:cn-beijing/apiKey)），长效。
- SDK：官方 `volcengine-python-sdk[ark]`，也兼容 OpenAI SDK 风格（base_url + api_key）。
- 模型 ID 可用 Model ID（如 `doubao-seedream-5-0-flash-260915`）或 Endpoint ID。

**中文文字渲染**：官方提示词指南明确要求「将要生成的文字内容放在**双引号**中」以提高准确度。Seedream 系列在中文海报/大字标题场景表现强。

**免费额度**：新用户注册火山引擎即得免费推理试用额度（[免费推理额度](https://docs.volcengine.com/docs/ark/free-inference-quota)）。⚠️ 该文档写明免费额度**仅抵扣按 token 后付费产生的在线推理费用**（即 LLM 文本模型），未列出图像生成模型的张数额度。第三方索引（[AI 优惠聚合器](https://buguoshixc.github.io/ai-deals-aggregator/deal/d6aaee8c7379/)，采集自 volcengine.com/product/ark）记载「火山方舟免费额度（图像生成）：50 张」，来源为官方产品页。**图像免费额度张数以控制台为准（未在价格文档中直接列出）**。

**注册要求**：火山引擎账号；**需实名认证**才能开通付费模型推理服务并充值（免费额度耗尽后调用会失败，需实名认证 + 手动开通服务）。支持支付宝/微信/对公转账，无需海外支付。

---

## 2. 即梦 Jimeng / Dreamina（火山引擎视觉）— ✅ 有公开 API（已验证）

**官方来源**：[即梦AI-图像生成计费说明](https://docs.volcengine.com/docs/jimeng-ai/jimeng-ai-image-generation-billing-instructions?lang=zh)（更新 2026-03-31；Markdown 版：`https://docs.volcengine.com/docs/zh/jimeng-ai/jimeng-ai-image-generation-billing-instructions.md`）

**结论：即梦并非纯 consumer-only。** 官方文档站 `docs.volcengine.com/docs/jimeng-ai/` 有独立的「接口文档」章节（图片生成4.0-接口文档、图片生成4.6-接口文档），并有独立的计费页，说明**即梦有自有的公开 API 产品线**（区别于方舟 Ark 上的 Seedream 模型）。

**官方价格表（元/图）**

| 类型 | 能力 | 计费方式 | 价格（元/图） |
|---|---|---|---|
| 即梦AI-图像生成3.0系列 | 文生图2.1（下线中）、图生图3.0智能参考、文生图3.0、文生图3.1、AI营销商品图3.0 | 按调用次数（单次出图1张） | **0.2** |
| 即梦AI-图片生成4.0系列 | 图片生成4.0、素材提取(POD按需定制)、素材提取(商品提取) | 按生成张数（单次有概率出图多张） | **0.22** |
| | 交互编辑inpainting | 按调用次数（单次出图1张） | 0.2 |
| | 智能超清 | 按调用次数（单次出图1张） | 0.4 |
| | 图片生成4.6 | 按生成张数 | **0.22** |

- **免费状态：体验额度 200 次，并发限制 1。**（官方明示）
- 次数资源包：3.0 系列 10万次 = 18,000 元（0.18/次）、50万次 = 80,000 元（0.16/次），有效期 1 年，可叠加购买。
- 并发扩充：500 元/并发/日 或 10,000 元/并发/月（3.0/4.0 系列）；inpainting/智能超清/图片生成4.6 暂不支持付费扩充。
- 欠费策略：欠费起 2 小时内仍可用，24 小时未补缴则资源释放不可恢复。
- 只有调用成功（正常返回图片）才计费。

**能力**：图生图3.0智能参考 ✅、图片生成 4.0/4.6 档位（多图出图）✅。

**注册要求**：火山引擎账号 + 实名认证 + 开通「视觉」服务；国内直连，支付宝/微信充值。

**注意**：官方文档自己写「最新价格信息，以控制台实际接入为准」。

---

## 3. 阿里 · 百炼 / Model Studio（通义万相 Wanx + Qwen-Image）

**官方来源**
- 计费总表（含免费额度）：[模型计费 - help.aliyun.com](https://help.aliyun.com/zh/model-studio/billing)
- 单模型页：[qwen-image-3.0](https://help.aliyun.com/zh/model-studio/qwen-image-3.0)、[qwen-image-3.0-pro](https://help.aliyun.com/zh/model-studio/qwen-image-3.0-pro)、[qwen-image-2.1-turbo](https://help.aliyun.com/zh/model-studio/qwen-image-2.1-turbo)、[z-image-turbo](https://help.aliyun.com/zh/model-studio/z-image-turbo)、[wan2.7-image](https://help.aliyun.com/zh/model-studio/wan2-7-image)
- 模型清单：[图像生成模型列表](https://www.alibabacloud.com/help/zh/model-studio/model-list-image-generation)

**华北2（北京）价格表 — 元/张，90 天有效免费额度**

| 模型 ID | 输出分辨率 | 输入单价 | 输出单价 | 免费额度 |
|---|---|---|---|---|
| `qwen-image-3.0` | 1K | 0.02 | **0.18** | 输入输出共 **10 张** |
| `qwen-image-3.0` | 2K | 0.02 | **0.18** | 同上 |
| `qwen-image-3.0-pro` | 1K | 0.02 | 0.25 | 输入输出共 **10 张** |
| `qwen-image-3.0-pro` | 2K | 0.02 | 0.50 | 同上 |
| `qwen-image-2.1-pro` | — | — | 0.25 | 10 张 |
| `qwen-image-2.1-turbo` | — | — | **0.10** | 10 张 |
| `qwen-image-2.0-pro` | — | — | 0.50 | 无 |
| `qwen-image-2.0` | — | — | 0.20 | 无 |
| `z-image-turbo` | — | — | **0.10**（prompt_extend=false）/ 0.20（=true） | **100 张** |
| `wan2.7-image-pro` | — | — | 0.50 | 50 张 |
| `wan2.7-image` | — | — | 0.20 | 50 张 |
| `wan2.6-image` | — | — | 0.20 | 无 |
| `wan2.6-t2i` | — | — | 0.20 | 无 |
| `wan2.2-t2i-plus` | — | — | 0.20 | 无 |
| `wan2.2-t2i-flash` | — | — | 0.14 | 无 |
| `wan2.1-t2i-turbo` | — | — | 0.14 | 无 |
| `wanx2.1-t2i-turbo` | — | — | 0.14 | 无 |
| `wanx2.0-t2i-turbo` | — | — | **0.04** | 无 |
| `wanx-v1` | — | — | 0.16 | 无 |
| `qwen-mt-image`（翻译） | — | — | 0.003 | 100 张 |
| `qwen-mt-image-2.0` | — | — | 0.004 | 100 张 |

免费额度规则：**仅华北2（北京）地域有免费额度**，有效期自开通百炼/模型发布/申请通过之日起 **90 天**（取较晚者）。计费规则：按输入图像张数 + 成功生成图像张数计费，请求失败不产生费用也不消耗免费额度。

**其他地域**（国际 / 全球）：`qwen-image-3.0` 输出 0.224826 元/张；`qwen-image-2.1-turbo` 0.113362；`qwen-image-3.0-pro` 1K 0.299768 / 2K 0.562065；`z-image-turbo` 0.110089 / 0.220177。（美国站对应美元价：`qwen-image-3.0` 1K/2K 生成 $0.024754/张，1K/2K 输入 $0.00275/张。）

**能力**
- `qwen-image-3.0`（更新 2026-10-19）：官方描述「**文字渲染稳定：10px 小字、12 国语言、多种字体原生渲染**，信息图和界面直接可用」「批量产出趁手」。输入 Image+Text，RPM 20。
- `qwen-image-3.0-pro`：RPM 5，2K 翻倍价（0.50）。
- `z-image-turbo`：Tongyi-MAI 6B，**中英文双语文本渲染**+稳健指令遵循，8 NFE 少步蒸馏。`prompt_extend=true` 会翻倍到 0.20 元。
- `wan2.7-image`：图生图/编辑，50 张免费额度。
- 全系列支持图生图/图像编辑；`qwen-mt-image` 系列专做图中文字翻译（0.003–0.004 元/张，100 张免费）——**这是修图后错别字的极低成本补救方案**。

**API**
```
POST https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation
```
- 鉴权：`DASHSCOPE_API_KEY` 环境变量（百炼控制台 → API-KEY 管理）。
- SDK：官方 `dashscope` Python/Java SDK，也提供 OpenAI 兼容端点 `https://dashscope.aliyuncs.com/compatible-mode/v1`。
- **必须指定 `X-DashScope-Region: cn-beijing`**（或用 intl 域名）否则 404。

**注册要求**：阿里云账号 + **实名认证**（中国站强制）；支付宝/微信/对公充值。百炼按量后付费。

---

## 4. 阿里 · 通义万相（独立于百炼的 Wanx API）

- `wanx2.1-t2i-plus` / `wanx-v1` 等早期 Wanx 系列在百炼上以按张计费（见上表）。
- 旧 `wanx` 服务端点仍存在但**已被 wan2.x / qwen-image 取代**，新项目不建议直接用。
- ⚠️ 用户提到的「Qwen-VL」是**视觉理解**模型（看图说话），不是图像生成模型，不适用本任务。

---

## 5. 快手 · 可灵 Kling Image（可图 Kling AI）

**⚠️ 重要发现：可灵（Kling）图像 API 的官方定价页是 `kling.ai`（海外站），人民币站未见独立图像计费页。** `kling.ai` 本身是中国公司（快手）海外产品，**中国大陆直连通常不稳定/需特殊网络**。国内可用路径：通过 **apimodels.app 等聚合商**（其文档明确写"和可灵海外版(kling.ai)API 的价目表一致"），或通过火山方舟/硅基流动等转售。

**官方来源**：[Kling Image 定价页（LLM markdown 版）](https://kling.ai/document-api/pricing/base/image.md)

| 模型 | 功能 | 输入（参考图/主体） | 输出分辨率 | 输出单价 |
|---|---|---|---|---|
| Kling Image 4.0 | 单图/组图 (T2I, I2I) | 0.8 units **$0.003**/张（1 个主体 = 1 张） | 2K | 16 units **$0.063**/张 |
| Kling Image 4.0 | 同上 | 同上 | 4K | 24 units **$0.094**/张 |
| Kling Image 4.0 | 同上 | 同上 | 8K | 40 units **$0.157**/张（JPEG） |
| Kling Image 4.0 | 长图·网页设计 | 同上 | 1K / 2K | $0.549 / $0.596 |
| Kling Image 4.0 | 长图·电商详情页 | 同上 | short 1K/2K | $0.235 / $0.282 |
| Kling Image 4.0 | 长图·电商详情页 | 同上 | medium 1K/2K | $0.470 / $0.549 |
| Kling Image 4.0 | 长图·电商详情页 | 同上 | long 1K/2K | $0.784 / $0.862 |
| **Kling Image 3.0** / **Kling Image 3.0 Omni** | T2I, I2I | 无 | 1K、2K | **$0.028**/张 |
| Kling Image 3.0 Omni | T2I, I2I | 无 | 4K | $0.056/张 |
| **Kling Image O1** | T2I, I2I | 无 | 1K、2K | **$0.028**/张 |
| **Kling Image 2.1** | Text-to-Image | 无 | 1K、2K | **$0.014**/张 |
| Kling Image 2.1 | Image-to-Image | 无 | 1K、2K | $0.028/张 |
| Kling Image 2.1 | Multi-image to Image | 无 | 1K、2K | $0.056/张 |
| General | AI Multi-Shot | — | 1K | $0.07/次 |
| General | Outpainting | 无 | 1K | $0.028/张 |

计算示例（官方）：Kling Image 4.0，2 张参考图 + 1 个主体，输出 4 张 2K 组图 = $0.003×3 + $0.063×4 = **$0.261**。

**能力**：
- Kling Image 4.0：`aspect_ratio` 支持 auto, 1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 21:9；**无 1K**，只能 2K/4K/8K；2K/4K 输出 PNG，8K 输出 JPEG。**不支持透明背景、遮罩、seed、反向提示词。**
- 参考图 `image_urls` 最多 10 个（与 `elements` 合计），提示词中用 `@image_1` 引用。
- **具名主体 `elements`**（`{name, image_urls(2–4张), tag, description}`）用于跨图保持人物/商品一致，提示词中写 `@Mia`；name 可用汉字，1–20 字符；试用区只开参考图，主体必须走 API。
- 组图 `mode: series`，n = 2–10，输出前后连贯。
- 异步：返回 taskId → 轮询 GET `?task_id=` 或 `callback_url` webhook。实测 2K 单图约 51 秒，长图 1K 电商页约 101 秒（第三方 2026-11-19 实测）。
- 长图 `kling-image-4.0-long`：`skill: ecommerce`（`length`: short/medium/long）或 `skill: webpage`（`style_image`/`subject_image`），每次 1 张，不分图层，**文字事后改不了**。

**注册要求**：kling.ai 需海外支付方式（信用卡）。国内直连存疑。**若需人民币+支付宝，走 apimodels.app 或其他聚合商。**

---

## 6. 百度 · 千帆 / 文心一格

**官方来源**：[模型服务计费 - 百度千帆](https://cloud.baidu.com/doc/qianfan/s/wmh4sv6ya)（更新 2026-11-11）

**图像生成价格**

| 模型 | 服务内容 | 单价 | 规格 |
|---|---|---|---|
| `musesteamer-air-image` | 推理服务 | **0.05 元/张** | 1024×1024 |
| `qwen-image` | 推理服务 | 0.25 元/张 | 1024×1024 |

**图像编辑**

| 模型 | 单价 |
|---|---|
| `qwen-image-edit` | 0.3 元/张 |

**其他相关**：视频生成走「蒸汽机 Air」积分制（1 元/积分）；`MuseSteamer-Air-I2V` 图生视频 5 秒 = 1 积分 = 1 元；`ERNIE-Wizshot-ME`（文心一镜微表情）0.7 元/次。

**能力 / 局限**
- `musesteamer-air-image` 是**蒸汽机 Air 系列的图片模型**，走积分制体系，模型能力文档稀少，**中文文字渲染质量与图生图能力未在官方文档中说明（unverified）**。
- `qwen-image` 是百炼同名模型在千帆上的转售，规格写死 1024×1024，**没有 3:4 比例控制说明**。
- ⚠️ **重要更正**：百度千帆当前公开的图像生成价格表里**没有 `ERNIE-Image` / `ERNIE-Image-Turbo` / 文心一格独立计费项**。文心一格（aistudio.baidu.com）已是免费消费级网页产品，其 API 能力已并入千帆的上述两个模型。**如果目标是"文心一格"的画质，官方已无独立付费 API 档位。**

**API**：千帆 v2 OpenAI 兼容 `POST https://qianfan.baidubce.com/v2/images/generations`；另有千帆原生 `POST /v2/images/generations`（`model: musesteamer-air-image`）。API Key 在千帆控制台创建。
**注册**：百度智能云账号 + **实名认证**（企业或个人）；支付宝/微信充值；国内直连。

---

## 7. 腾讯 · 混元生图 / Hy Image

**官方来源**
- [混元生图计费概述](https://cloud.tencent.com.cn/document/buy-guide/1729/105925)（更新 2026-04-27）
- [Hy Image3.5 preview 官方活动页](https://cloud.tencent.com/act/pro/hyimage35preview)
- [Hy Image 3.5 API 文档](https://cloud.tencent.com/document/product/1823/135745)

**⚠️ 重要更正：混元大模型正迁移到 [TokenHub](https://console.cloud.tencent.com/tokenhub)。原混元平台「不再新增模型能力，并停止支持新购模型服务」**，新项目直接上 TokenHub。

**混元生图（旧平台）价格**

| 接口 | 免费额度 | 1000张 | 1万张 | 10万张 | 100万张 | 1000万张 | 后付费 |
|---|---|---|---|---|---|---|---|
| 混元生图 | **50 次** | 400元 | 3500元 | 30000元 | 280000元 | 2500000元 | **0.5 元/张** |
| 文生图轻量版 | **50 次** | **99元** | 900元 | 8500元 | 80000元 | 600000元 | **0.099 元/张**（1万+ 0.094，10万+ 0.088，100万+ 0.066） |

结算顺序：赠送免费包 > 预付费资源包 > 后付费。**免费包和预付费耗尽后不会自动转后付费**，需在控制台手动开通后付费，否则报错。混元生图默认 1 并发；并发叠加包 500元/并发/天、10000元/并发/月。

**Hy Image 3.5 preview（TokenHub，新主力）**

| 分辨率 | 价格 |
|---|---|
| 2K | **¥0.15/张** |
| 4K | **¥0.20/张** |

官方页信息：分辨率 1K–4K，单张生成速度约 20 秒；主打「出色的文字渲染与多样化风格表现」「更精准的图文渲染能力」「更稳定的编辑一致性」。三种接入方式：大模型服务平台 TokenHub（OpenAI Key / Token 计费，OpenAI 兼容协议）、媒体处理 MPS（云 API / Skills，按元/张）、云点播 VOD。模型 ID：`hy-image-v3.5-preview`。

**能力**：混元生图有「提交混元生图任务」和「提交混元生图（多轮对话）任务」两个接口，共享资源包——**多轮对话式编辑**是它对人物一致性最有价值的能力。文生图轻量版是独立的纯 t2i 轻量接口。

**注册**：腾讯云账号 + **实名认证**；微信/QQ 扫码登录；人民币充值，国内直连。

---

## 8. 智谱 GLM-Image / CogView-4（BigModel 开放平台）

**官方来源**
- [GLM-Image 模型文档](https://docs.bigmodel.cn/cn/guide/models/image-generation/glm-image)
- [CogView-4 模型文档](https://docs.bigmodel.cn/cn/guide/models/image-generation/cogview-4)
- [图像生成 API](https://docs.bigmodel.cn/api-reference/模型-api/图像生成) / [图像生成(异步)](https://docs.bigmodel.cn/api-reference/模型-api/图像生成异步)

**价格**

| 模型 | 价格 | 输入模态 | 输出模态 |
|---|---|---|---|
| **GLM-Image** | **0.1 元/次** | 文本（最大输入 1000 字符） | 图像 |
| **CogView-4** | **0.06 元/次** | 文本 | 图像 |

**GLM-Image 能力（官方描述，最适合中文海报）**
- 架构：独创「自回归 + 扩散解码器」混合，9B 自回归（指令理解/全局构图）+ 7B DiT 扩散解码器（含 **Glyph Encoder 文本编码器**，专治"提笔忘字"）。
- **中文文字渲染是最大优势**：官方引用榜单——CVTG-2K 多区域文字生成 Word Accuracy **0.9116**、NED **0.9557**；LongText-Bench **英文 0.9524 / 中文 0.9788**，覆盖招牌/海报/PPT/对话框 8 类文字密集场景。
- 官方场景列表含「**社交媒体图文**：适用于制作封面设计与版式结构较为复杂的社交媒体图文内容，支持灵活排版与多样化表达」——正是小红书封面场景。
- 多格图画场景「可有效保持整体画风与主体形象的一致性」。
- 分辨率：1:1、3:4、4:3、16:9 等；推荐尺寸 1280×1280、**1088×1472（3:4）**、1056×1568、1472×1088、1728×960、960×1728；自定义 512–2048px，长宽均需为 32 的整数倍。**原生 3:4 支持，是小红书封面比例的天然契合。**
- **❌ 关键限制：输入模态仅文本（≤1000 字符），不支持参考图 → 无法做图生图/人物一致性。** 异步接口（`图像生成(异步)`）也仅支持 GLM-Image。
- 输出是图片 URL，需自行下载。
- 首个国产芯片（昇腾 Atlas 800T A2）全流程训练的 SOTA 多模态生成模型。

**CogView-4**：智谱首个支持生成汉字的开源文生图模型，中英双语任意长度输入，任意分辨率。纯 t2i。

**API**：`POST https://open.bigmodel.cn/api/paas/v4/images/generations`（模型 `cogview-4` / `glm-image`）。API Key 在 [bigmodel.cn/usercenter/proj-mgmt/apikeys](https://bigmodel.cn/usercenter/proj-mgmt/apikeys) 创建。⚠️ API Key 分产品类型管理（个人套餐/团队套餐/模型标准 API 互不通用）。
**注册**：智谱开放平台账号；充值需实名认证；支付宝/微信；国内直连。

---

## 9. MiniMax 图像生成 API

**官方来源**
- 国际站定价：[MiniMax Pricing Overview](https://platform.minimax.io/docs/pricing/overview)
- 国内站定价：[定价概览 - minimaxi.com](https://platform.minimaxi.com/docs/pricing/overview)
- [图片生成指南](https://platform.minimaxi.com/docs/guides/image-generation)
- [账户相关（充值方式）](https://platform.minimaxi.com/docs/faq/about-account)

**⚠️ 重要更正：MiniMax 新图像模型是 `MiniMax-H3-Image`（不是 image-01）。`image-01` / `image-01-live` 是"历史模型"。**

**国内平台（platform.minimaxi.com）价格 — 按 token 计费**

| 模型 | 文本输入 (元/M tok) | 图片输入 (元/M tok) | 图片输出 (元/M tok) |
|---|---|---|---|
| MiniMax-H3-Image 标准版 | 15 | 10 | 25 |
| MiniMax-H3-Image-Highspeed 极速版 | 15 | 20 | 50 |

**单张生成费用参考（元/张，官方给的测算值）**

| 场景 | 输出规格 | 标准版 | 极速版 |
|---|---|---|---|
| 文生图 | 1K (1024×1024) | **0.1430** | 0.2319 |
| 文生图 | 2K (2048×2048) | **0.1531** | 0.2380 |
| 文生图 | 4K (4096×4096) | 0.4522 → **限时5折 0.2261** | 0.8550 → 0.4275 |
| 图片编辑（1 张参考图） | 1K | 0.1744 | 0.2978 |
| 图片编辑（1 张参考图） | 2K | 0.1747 | 0.3011 |
| 图片编辑（3 张参考图） | 1K | 0.2346 | 0.3982 |
| 图片编辑（3 张参考图） | 2K | 0.2746 | 0.4003 |
| 历史 `image-01` / `image-01-live` | — | **0.025 元/张** | — |

- **4K 生图限时 5 折**：最终交付图片宽×高 ≥ 1660 万像素（即 ≥ 16.6MP）时整次请求 5 折。
- 国际站对应美元价：标准版 1K 文生图 $0.02179、2K $0.02333、4K $0.06879（限时5折 $0.03439）；1 张参考图 1K→1K $0.02654；3 张参考图 1K→1K $0.03563。
- Prompt 增强模型 `H3-Image-Context-IR`：输入 15 元/M tokens（国际站 $2.30/M）。

**能力**
- 文生图：`POST /v1/images/generations`（仅 prompt）。
- **图片编辑：`POST /v1/images/edits`（prompt + 1~16 张参考图）** ← 人物一致性的关键入口。
- 输出尺寸两种方式二选一：`size` 传 "宽x高"，**或** `aspect_ratio` + `area`（1K/2K/4K，默认 4K）。`aspect_ratio` 支持 1:3 ~ 3:1 的任意比例（X:Y 为 1~300 整数），**3:4 直接可用**。
- Prompt ≤ 32000 字符；单次 1~10 张；输出格式 jpeg/png/webp；返回 URL（有效期 24 小时）或 b64_json。
- **不支持：预览图、局部编辑（mask）、透明背景。**

**注册要求（国内站）**：**支持支付宝或微信在线充值**，也支持对公汇款（仅企业）。**必须实名认证**（发票抬头须与实名认证主体名称一致）。国内直连 `api.minimaxi.com`。

---

## 10. 硅基流动 SiliconFlow（聚合商）

**官方来源**
- [图片生成指南（中文）](https://docs.siliconflow.cn/docs/userguide/capabilities/images)
- [创建图片生成请求 API](https://docs.siliconflow.com/en/api-reference/images/images-generations)
- 单模型价格页：`https://www.siliconflow.cn/models/<urlencoded model id>`
- [快速上手（API Key 获取）](https://docs.siliconflow.cn/docs/userguide/quickstart)

**⚠️ 重要更正：SiliconFlow 中国站当前图像模型目录中已没有 FLUX 系列**（`black-forest-labs/FLUX.1-schnell`、`FLUX.2-pro`、`FLUX.2-flex`、`FLUX-1.1-pro`、`FLUX.1-Kontext-*` 的 CN 模型页均 404）。它们只出现在英文 API 参考文档的 schema 枚举里（可能仅国际站可用）。SiliconFlow **不是**最便宜的中文生图聚合商——它只是模型众多。

**CN 站当前图像模型与价格（人民币/张，官方模型页"在线推理价格"）**

| Model ID | 价格 | 备注 |
|---|---|---|
| `Kwai-Kolors/Kolors` | **免费 / 图片** | 快手可图；文生图。**免费但质量/文字能力一般，仅适合草稿** |
| `Tongyi-MAI/Z-Image-Turbo` | **¥0.10 / 图片** | 6B，中英文双语文本渲染，8 NFE |
| `Tongyi-MAI/Z-Image` | ¥0.30 / 图片 | 未蒸馏全量版，支持 CFG/负向提示词 |
| `Qwen/Qwen-Image` | ¥0.30 / 图片 | 20B，Qwen 原生 |
| `Qwen/Qwen-Image-Edit` | ¥0.30 / 图片 | **图生图** |
| `OpenMOSS-Team/MOSS-Image` | ¥0.30 / 图片 | 5B，4K tokens prompt，**中英文文字渲染 + 结构化布局控制**，发布日期 2026-10-16 |
| `MiniMaxAI/MiniMax-H3` | ¥0.50 / 秒 | 这是视频模型，非生图 |

**免费模型（官方定价页标注"免费"）**：Hunyuan-MT-7B、Xing4.0-29B、PaddleOCR-VL、bge-m3/bge-reranker-v2-m3/bge-large-zh/en、**Kolors 文生图**、XingChenGSR/XingChenASR、SenseVoiceSmall。（来源：SiliconFlow 官方定价页 `siliconflow.cn/pricing`，经 [AI 优惠聚合器](https://buguoshixc.github.io/ai-deals-aggregator/deal/d8d0ba522315/) 收录，数据更新 2026-09-22）

**API**
```
POST https://api.siliconflow.cn/v1/images/generations
```
- 鉴权：`Authorization: Bearer YOUR_API_KEY`，在 [cloud.siliconflow.cn/account/ak](https://cloud.siliconflow.cn/account/ak) 创建。
- OpenAI SDK 兼容（`base_url="https://api.siliconflow.cn/v1"`）；图片结果 URL **仅 1 小时有效**，必须及时下载。
- 参考图以 base64 data URI 传入（`image` 字段）。
- 分辨率枚举：Qwen-Image 用 `1140x1472`（3:4）、`928x1664`（9:16）、`1328x1328` 等；FLUX/Z-Image 用 `768x1024`（3:4）、`576x1024`（9:16）、`1024x576`（16:9）。

**注册要求**：手机号或邮箱注册；**充值/开票需实名认证**（不实名不能充值、不能开发票）。支付宝/微信；国内直连 `api.siliconflow.cn`。

---

## 11. 火山引擎 Ark 平台其他图像模型

- **Seedream 系列**见第 1 节，已是 Ark 的全部图像模型（4 个型号）。
- 3D 生成（`doubao-seed3d-2.0` 2.40 元/次、`Hyper3d-Gen2` 1.80、`Hitem3d-2.0` 5.80/10.15/8.70/13.05）——非图像生成，与封面任务无关。
- Ark 平台**不托管**即梦模型（那是独立的「视觉」产品线），也不托管 Kling / 混元 / 智谱。

---

## 12. 针对"小红书 3:4 封面 + 大字中文标题 + 保留人物身份"的排名

### 🥇 第一梯队（推荐实际使用）

**1. 火山方舟 `doubao-seedream-5-0-flash` — 0.12 元/张（$0.017）** ⭐ 综合最优
- **唯一同时满足三要素**：¥0.13 以下 + 官方一手中文排版能力强 + 支持参考图人物一致性。
- 输入图**免费**（5.0 flash 输入单价 = 免费）→ 传 1 张人物照做图生图，总成本仍是 **0.12 元/张**。
- 支持交互编辑（坐标/框选/箭头）→ 生成后可精修标题区域、人物位置；支持图层拆分（1 底图 + 16 图层）。
- 单图生图 + 多参考图生图（2–10 张）→ 可同时锁定人物 + 构图风格。
- 3:4：`size`/`aspect_ratio` 由 `width`/`height` 参数控制（Ark 用像素参数，可直接给 1080×1440 或 1152×1536）。
- 免费额度：官方产品页记载图像生成免费额度 50 张（控制台为准）。
- 风险：flash 档位在极端长文本/密集小字上不如 pro，但**单个大标题**（8–14 字）是它的强项。

**2. 火山方舟 `doubao-seedream-5-5` — 0.13 元/张（P ≤ 2.61M）** ⭐ 质量最优（近乎同价）
- 3:4 封面常用 1080×1440 ≈ 1.56M px → 落在 P ≤ 2.61M 档，**0.13 元/张**。
- 输入图 0.05 元/张（传 1 张人物照 = 0.05 + 0.13 = **0.18 元/张**）。
- 多轮连续编辑 + 保持未编辑区域像素一致性（改标题不动人物）+ 原生 RGBA + 图层拆分（99 层 + 富文本 OCR，可反解出标题的字体/颜色/粗体）。
- **提示词要点**：文字必须放双引号内；中文 prompt ≤ 300 字。

**3. 阿里百炼 `qwen-image-2.1-turbo` — 0.10 元/张** ⭐ 最低成本的"强中文"档
- 官方定位为「专业文字渲染 1k token 指令支持」。输入不限文字张数（RPM 120 远高于 qwen-image-3.0 的 20）。
- 支持图生图/编辑。
- 免费额度 10 张（90 天）。
- 若要更高质量可升到 `qwen-image-3.0` 0.18 元/张（1K/2K **同价**，输入另 0.02），官方称 **10px 小字、12 国语言、多种字体原生渲染**——这是全表里对"大字标题 + 排版"描述最硬的官方承诺。

### 🥈 第二梯队

**4. 腾讯 `Hy Image 3.5 preview` — 0.15 元/张（2K）/ 0.20 元/张（4K）**
- 官方活动页明确主打「更精准的图文渲染能力」「更稳定的编辑一致性」——**正是封面需求**。3:4 支持。
- 走 TokenHub，OpenAI 兼容协议，轻量集成。
- 缺点：单张约 20 秒；中文渲染的实际表现在官方文档中无量化数据（需实测）。

**5. 智谱 `GLM-Image` — 0.10 元/次**
- **中文文字渲染是全表最强**（官方引 LongText-Bench 中文 0.9788、CVTG-2K NED 0.9557），且原生支持 3:4（1088×1472 推荐尺寸）。
- 官方场景列表直指"社交媒体图文 / 封面设计"。
- **致命限制：仅文本输入（≤1000 字符），不支持参考图 → 人物身份无法保留。** 只有在"用文字描述人物"或"已有底图、另加文字"的流程里才适用。

**6. 即梦 `图片生成4.0/4.6` — 0.22 元/张**
- 独立 API 产品线，200 次免费体验额度，图生图 3.0 智能参考。
- 比 Seedream 贵近一倍，中文排版/一致性未拿到官方量化数据。

### 🥉 第三梯队 / 不推荐用于本场景

- **硅基流动 `Z-Image-Turbo` ¥0.10 / `MOSS-Image` ¥0.30**：便宜、但 Z-Image-Turbo 纯 t2i 无参考图；MOSS-Image 主打"中英文文字渲染 + 结构化布局"（¥0.30 偏高）。`Kolors` 免费可做批量草稿筛选。
- **快手 Kling Image 3.0 / O1 $0.028、2.1 $0.014**：价格有优势且支持具名主体（`elements` 跨图人物一致），但**官方人民币站无独立计费页、kling.ai 需海外支付**，国内直连不稳。`elements` 的 2–4 张多角度照 + `@name` 机制在人物一致性上设计得很好，如果能通过合规聚合商接入，值得作为备选。
- **百度千帆 `musesteamer-air-image` 0.05 元/张**：全表最便宜的付费档，但**文档极少、1024×1024 固定、文字渲染与图生图能力均 unverified**，且锁死 1:1 比例。**仅建议作为一次性试验，不建议作为生产依赖。**
- **MiniMax H3-Image 标准版 0.143 元（1K）/ 0.1531 元（2K）**：价格与 Seedream flash 相当，**支持 1–16 张参考图**（人物一致性解决方案完整），aspect_ratio 支持 3:4。但计费按 token（实际随 prompt 长度浮动）、单张 24 小时 URL 有效期。国际站有 50% 折扣价（$0.0218）。**如果需要 16 张参考图做强一致性，值得对比测试。**
- **火山方舟 `doubao-seedream-4-0` 0.20 元/张**：唯一支持**组图**（最多 15 张前后连贯）——做"一组封面"时有用。

---

## 13. 关键实操建议

### 真正的"lite / fast"档位，<$0.05/张 的只有 4 个

| 模型 | 价格 | 是否 <$0.05 | 中文大字质量 |
|---|---|---|---|
| 阿里 `wanx2.0-t2i-turbo` | 0.04 元 | ✅ | ❌ 老模型，纯 t2i，不支持参考图 |
| 百度 `musesteamer-air-image` | 0.05 元 | ✅ | ⚠️ unverified，锁 1024×1024 |
| 智谱 `CogView-4` | 0.06 元 | ⚠️ 刚过线 | ⚠️ 中（首个支持汉字的开源模型），纯 t2i |
| **火山 `seedream-5-0-flash`** | **0.12 元** | **❌ 超线** | **✅ 强** |

**核心洞察：真正的"<$0.05 且能保住中文大字 + 人物身份"的档位在中国大陆公开 API 里几乎不存在。** 低于 0.06 元的档位全部是纯文生图老模型（无法传人物照片）。**0.12 元的 Seedream 5.0 flash 实际上是"可用下限"**，只比 $0.05 的理论线高出约 $0.010。

同时，**Seedream 5.5 在 2K 档只比 5.0 flash 贵 0.01 元/张**（0.13 vs 0.12）——如果输入图也算钱，5.5 加输入图 = 0.18，5.0 flash = 0.12，差距才是 0.06。**若质量优先选 5.5，成本优先选 5.0 flash。**

### 推荐工作流

1. **主生成**：`doubao-seedream-5-0-flash`（或 5.5），`size` 直接给 3:4 像素（1080×1440 或 1152×1536），传 1–2 张人物参考图（输入免费）。提示词里**标题用双引号包裹**，例如：标题为"「三步搞定留学文书」"，并写明"3:4 竖版，小红书封面风格，大号黑体标题位于画面上方三分之一"。
2. **精修标题**：用 5.5 的**交互编辑**（坐标/框选/箭头）或**图层拆分 + 富文本 OCR** 修正错别字、调整标题字号位置——因为模型渲染的汉字仍可能出错。
3. **兜底改字**：若标题仍错，用阿里 `qwen-mt-image` **0.003 元/张**（100 张免费额度）做图中文字翻译/替换，这是全表最便宜的补救手段。
4. **批量草稿筛选**：硅基流动 `Kwai-Kolors/Kolors` 免费版出草稿，定稿再用 Seedream。

### 计费口径提醒（容易踩坑）

- **Seedream / 阿里百炼 / 腾讯 / 百度**：按**张**计费（部分叠加"输入图张数"），失败/审核不通过的图**不计费**。
- **MiniMax H3-Image / GLM-Image / CogView-4**：按 **token** 或"次"计费，实际金额随 prompt 长度浮动；MiniMax 官方给的是"示意测算值"。
- **Kling**：按张 + 每个参考图 $0.003 累加。
- **硅基流动**：按张。
- 提醒：**Seedream 5.0 pro 的"图层拆分场景"比"单图生成场景"便宜一半**（0.15 vs 0.30），如果只是要图层，指定拆分场景。

### 未验证项（明确标注，未猜测）

1. **百度 `musesteamer-air-image` 的中文文字渲染质量与是否支持图生图** —— 官方计费页只有价格和 1024×1024 规格，无能力说明。
2. **各厂商图像模型的免费额度张数**：阿里百炼（qwen-image-3.0 输入输出共 10 张、z-image-turbo 100 张、wan2.7-image 50 张）和腾讯（混元生图 50 次、文生图轻量版 50 次）、即梦（200 次）均有官方明文。**火山方舟图像模型的免费额度**只在第三方索引的官方产品页抓取中见到"50 张"，价格文档本身只写了 token 型免费额度，**以控制台开通管理页为准**。
3. **可灵是否有人民币站直连计费页** —— 未找到；`kling.ai` 为海外站。
4. **智谱 GLM-Image / CogView-4 的免费额度** —— 官方模型页未列，**unverified**。
5. **MiniMax 国内站的免费额度** —— 定价页未列，**unverified**。
6. **Seedream 各档位在 3:4 + 12 字以上中文标题的实际出错率** —— 官方无量化数据，需自建测试集实测。
