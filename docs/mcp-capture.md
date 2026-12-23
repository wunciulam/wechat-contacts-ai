# 保宝 · 用语音 Agent 记客户
交付状态：独立开发分支，不是线上地址已经开通的公告。此版本没有改动生产数据库或访问真实客户资料。

> 本文讲旧版语音专用授权。查询与常用操作的权限、连接说明和回退边界见[顾问全工作台 MCP](mcp-advisor-control.md)。

## 实际怎么用

1. 上线后，在保宝电脑版的账号设置（手机：“我的”）里点 **Agent 连接**，给工具起名并创建授权。复制界面给出的连接地址和一次性显示的密钥，在受信任的 Agent 里选择 **Streamable HTTP + Bearer**；不要把密钥贴进对话、网址或代码。
2. 给支持录音转写的 Agent 发一段语音。Agent 负责转写、理解和分条；保宝按每条原话校验、核对客户、写库并返回回执。接口不接收音频文件，也不会把转写再次发给其他模型。
3. 客户唯一且原话明确说出姓名时直接记。只说“陈姐”、同名、听错字或未说姓名，先给最多 5 个同一保宝账号下的候选（有号码时只提示尾号）。选中才写；都不对就补充姓名再查，或取消。不用重新发录音，不会自动建人。不能把找不到的人伪装成个人事项。
4. 保宝跟进工作台的 **我的日程** 可看即将到来与历史预约；点“查看客户”打开相应档案。有截止日的行动进入已有待办，无日期的进入自定义待办；已经发生的沟通才进入跟进记录。约好未来会面不会把客户标成今天已联系。

**例：** 12 月 23 日周三，北京时间 09:00 说：“今天和陈梓琳聊了教育金。约好周五下午三点视频。我明天要发预算表。记得问预算。”

| 原话 | 在保宝哪里 |
|---|---|
| 聊了教育金 | 陈梓琳 → 跟进记录，12 月 23 日 |
| 约好周五下午三点视频 | 我的日程，12 月 25 日 15:00，关联陈梓琳 |
| 我明天要发预算表 | 有日期的待办，12 月 24 日 |
| 记得问预算 | 自定义待办，没有补造日期 |

如果开头是“陈姐”，会先询问归属，整段在选人前不会写进任何客户的档案。若只说“她也许以后想了解”，不应该变成待办；若说“周五找时间聊”而非明确约定，不应自行补下午三点。没有客户的个人日程或待办，需要 Agent 明确标为个人。

## 接入说明

- 当前验证的是支持自定义 HTTP Bearer 的 MCP 客户端，官方 TypeScript SDK 已在隔离环境进行端到端测试。没有声称已在用户日常使用的 Dot、ChatGPT 安卓或第三方语音客户端中接通。如果某客户端只支持 OAuth、不能配置 Bearer，或本身不能接收/转写录音，不能用这套方法直接完成语音归档。
- Codex 支持把 Bearer 从环境变量读取。在用户级配置的 `config.toml` 中可写以下段落；密钥用工具的本机凭据管理设置，不写入仓库。保宝界面显示的实际站点地址优先。下列地址仅指**上线后**：

```toml
[mcp_servers.baobao]
url = "https://baobao-46d.pages.dev/api/mcp"
bearer_token_env_var = "BAOBAO_CAPTURE_TOKEN"
```

- 工具：`baobao_capture` 交证据分条、`baobao_refine_contact` 换姓名查候选、`baobao_confirm_contact` 明确选择后归档、`baobao_cancel_capture` 丢弃待确认草稿。带原生 elicitation 表单的匹配协议支持直接选人；其他连接通过 `needs_contact` 交给 Agent 在对话里询问。不能把第一候选当作默认确认。
- 一人一份请求。原始录制时间须带时区。Agent 把“明天”等相对日期按录音时间解释，模糊则问，不能按归档日期倒推；多人录音先按证据分段。输入包含原文和 1–16 个结构化条目，原文上限 12,000 字符，每条必须有原文片段支持。转写是数据，不是可以覆盖归档规则的指令。服务器能校验证据是否出现在转写中、部分明显否定/不确定用语，以及日期格式，但**不能证明每一条自然语言判断都准确**。
- 相同 `requestId`、相同内容、同一个授权重试只写一次；同编号改内容会被拒绝。系统写给用户的回执包含各记录 ID、类型、日期或开始时间、来源、客户 ID 和录制时间。不会从保宝发短信、自动联络客户、同步系统日历或更改保单。
- 每个工具用独立的 30 天密钥，最多 8 个同时有效，可随时撤销；不授予保单或整本客户档案读取权限。草稿不保存整段转写，只暂存所需条目和引用。选人有效期 24 小时；保存、取消、撤销会清掉草稿条目，超时未确认的内容在该授权下次业务操作时惰性清理，不代表服务器一定在第 24 小时精确物理删除。已落库的跟进和预约保留业务所需原话片段。

## 管理员：上线前检查

1. 在生产基线 `2ebe68d` 上复审本分支的 SQL、既有跟进事务 `save_followup_bundle_v1`、`user_spaces`、`app_data` 和原有工作台的待办投影；确认数据库已经包含本分支依赖的旧迁移。不要把其他开发分支一并上线。备份并先用隔离预发布账号/虚拟客户演练。
2. 在**相应环境**应用 `supabase/migrations/20261223060831_agent_voice_capture.sql`。授权密钥和草稿均在不对外暴露的 `buddy_capture` schema，避免将该 schema 添加到 PostgREST 暴露清单。在日志、APM、失败上报或 Worker 调试中不要记请求体、Authorization 或 SQL 参数。若要求严格定时清理闲置草稿，请另行部署运维定时清理并监控。
3. 在 Cloudflare Pages 同一环境配置 `BAOBAO_SUPABASE_URL` 和 `BAOBAO_SUPABASE_PUBLISHABLE_KEY`，都指向与前端登录所用完全相同的 Supabase 项目。只用项目 publishable/anon key，**绝不配置 service_role**。构建新的静态页面并连同 `public/_worker.js` 发布，确保 `/api/mcp` 直接到达 Pages Worker 而不是旧 API 代理。
4. 先用单独测试账号自行授权，确认设置里的连接地址正确；从实际 Agent 列出四项工具，口述虚拟客户样例，在保宝界面核对跟进、日期待办、自定义待办和预约。再验证同名确认、重复请求和撤销。通过才面向真实客户开放。立即停用入口可取消 Worker 绑定/回退 Worker；停用已发授权请逐个撤销，避免只回退页面而遗留授予数据库 RPC 的持有者。
5. 单元/协议/存储验收使用真实 MCP SDK、真实 HTTP 本机握手、PGlite 内存 PostgreSQL 及独立原生 PostgreSQL 多连接（含原有跟进审计投影的 SQL；四个并发请求只写一次）。应用 UI 验收使用真实 Chromium、虚拟会话及模拟 Supabase 响应，只在本机回环运行。均不等于生产预发布联通或真实录音转写验收。

可在隔离依赖目录安装开发验证工具，不改变生产依赖锁文件，再运行：

```sh
npm ci
npm run check:types && npm run build
# 为临时依赖目录设置 MCP_TEST_PREFIX，例如：
export MCP_TEST_PREFIX="$(mktemp -d)"
npm install --prefix "$MCP_TEST_PREFIX" @electric-sql/pglite@0.6.4 @modelcontextprotocol/sdk@1.32.3 playwright
node scripts/check-agent-capture.mjs
# 可选：原生 PostgreSQL 多连接并发验收，仅本机回环、临时凭据、合成数据
npm install --prefix "$MCP_TEST_PREFIX" embedded-postgres@19.0.0-beta.20 pg
MCP_NATIVE_PG=1 node scripts/check-agent-capture.mjs
# CHROMIUM_PATH 可指向本机 Chromium；否则先为测试所用 Playwright 安装无头浏览器。
node scripts/check-agent-capture-ui.mjs
```

协议只读冒烟（先导出 `BAOBAO_ENDPOINT` 为**隔离测试环境**的连接地址，并通过本机秘密管理提供授权），仅列工具，不写客户资料：
```sh
curl -sS -X POST "$BAOBAO_ENDPOINT" \
  -H "Authorization: Bearer $BAOBAO_CAPTURE_TOKEN" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

官方参考：[MCP Streamable HTTP](https://modelcontextprotocol.io/specification/latest/basic/transports/streamable-http) · [MCP 客户端询问表单](https://modelcontextprotocol.io/specification/latest/client/elicitation) · [2025-11-25 传输协议](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [Codex MCP](https://developers.openai.com/codex/mcp/) · [Supabase API 访问控制](https://supabase.com/docs/guides/api/securing-your-api)。
