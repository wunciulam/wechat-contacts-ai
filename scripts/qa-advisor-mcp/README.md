# 隔离测试：Agent 工作台

仅在一次性 Linux 验收目录运行，不安装到生产服务器，不使用生产项目或客户密钥。测试在回环 IP 上启动真实 PostgreSQL、GoTrue、PostgREST 与 workerd，用合成顾问、无外发的登录流程、临时口令和随机本地端口创建旧授权并模拟原位升级。限额用合成计数预置边界，然后通过真实 RPC/SDK 验证；不需要发送数百条请求。测试中的「legacy」是功能测试的一条旧授权，不是既有真实用户的凭证。

建一个只供测试使用且有写权限的目录，把本目录的两个脚本复制进去；QA_REPO_DIR 指向包含本提交和旧迁移的完整仓库。准备路径：

- pg/usr/lib/postgresql/17/bin/{initdb,postgres,psql} 以及 pg/usr/share/postgresql/17（含 pgcrypto、uuid-ossp、对应 lib）。验收环境：PostgreSQL 17.10，非 root 运行。
- bin/auth：官方 Supabase Auth v2.199.0；bin/postgrest：官方 PostgREST v14.8。取对应平台的官方发布包，验证官网校验和；不要使用第三方打包或生产凭据。
- deps：在此临时目录安装 `@modelcontextprotocol/sdk@1.30.0` 与 `miniflare@4.20251202.0`；Node 24、Python 3；预留四个 localhost 随机端口。
- 在测试目录运行 `QA_REPO_DIR=/绝对路径/候选仓库 python3 fixture-v2.py`。脚本只接自己的临时回环数据库，并在退出时关闭测试进程；并非远程生产冒烟程序。完整日志、冻结 SHA256、平台准备说明也随交付 ZIP 附上。

其它测试：安装隔离 devDependencies（`@electric-sql/pglite@0.6.4`、Playwright Chromium），设置 MCP_TEST_PREFIX 为临时 npm 前缀，在仓库运行：
```sh
node --experimental-strip-types scripts/test-agent-readmodel.mjs
node scripts/test-agent-actions.mjs
node scripts/check-agent-scopes-ui.mjs
npm run check:release
```
官网规则的差异对账直接调用当前分支 services/renewal.ts，与私有 SQL 的提醒日期/类型、预估属性核对；覆盖的是已列的代表性用例，并不是对所有历史数据证明一致。UI 用真实浏览器+合成客户端数据，服务端 E2E 分别测试真实后端。不包含真实 WorkBuddy 商店、手机微信、线上真客户或生产压测。

**规模验证**：`readmodel-benchmark.py` 在临时回环 PostgreSQL 内创建 200 名合成客户、500 张权威保单及它们在客户名下的 500 条重复投影、1,500 条跟进/待办。填写 BB_PG_BIN 和 BB_PG_SHARE 的本机安装目录；对照旧版本可用 BB_READMODEL_SQL 指向旧文件。见 `readmodel-before*.txt` 与 `readmodel-after.txt`。优化版冷启动后再测三次的中位数：概览 137 ms、含到期待办的客户 146 ms、续期保单 125 ms、指定客户 74 ms、指定客户跟进详情 24 ms；同机旧版概览 6.36 s。安装后没有增加或重建生产业务索引。以上是隔离实例执行时间，不是公网延迟保证或所有规模 SLA。
