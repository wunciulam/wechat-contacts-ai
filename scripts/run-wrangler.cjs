// DSH 沙箱下 process.argv[0] 是 DSH Helper 而非 node，yargs 会误判参数位置。
// 这里把 argv 规范成 ["node","wrangler",...真实参数] 再加载 wrangler CLI。
const real = process.argv.slice(2);
process.argv = ["node", "wrangler", ...real];
require("wrangler/wrangler-dist/cli.js");
