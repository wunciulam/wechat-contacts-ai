# 2026-12-04 恢复浏览器回归与桌面登录品牌块修正

## 浏览器回归此前为何跑不完

正式版 2026-12-03 的记录写过“浏览器全量回归在 Harness 沙箱内因 playwright-cli
守护进程 argv 丢失未跑完”。本次定位到根因并修复。

根因：`npm run check:ui:browser` 通过
`spawn(process.execPath, [cliDaemon.js, sessionName, ...])` 启动守护进程。
在 DSH 桌面沙箱里 `process.execPath` 是 DSH Desktop Helper 而非 node，
commander 解析 `process.argv` 时切片位置与预期不符，把
`cliDaemon.js` 本身当成一个位置参数，报
`too many arguments. Expected 1 argument but got 2: ...cliDaemon.js, <session>`，
守护进程退出，客户端随后报 `Could not start the session`。

修复（仅本地 node_modules，不进入仓库，安装依赖后需重做）：
把 `node_modules/playwright-core/lib/entry/cliDaemon.js` 末尾改为

```js
const __i = process.argv.findIndex((a) => a.endsWith("cliDaemon.js"));
const __rest = __i >= 0 ? process.argv.slice(__i + 1) : process.argv.slice(2);
void program.parseAsync(["node", "cliDaemon.js", ...__rest]);
```

要点：必须给 `parseAsync` 传一个“前两位是占位符”的显式数组。传
`process.argv.slice(2)` 会被再次切片而丢掉会话名，导致所有会话都落到
`default`，同样起不来。新工作树 `npm install` 后需要重新应用。

修复后 `npm run check:ui:browser` 的 40 余步全部可跑通，
这是近期第一次完整通过。

## 桌面登录残留品牌块

用户批注要求：桌面登录不显示品牌块，保宝 IP／名称／标语只在手机出现一次。

原实现把品牌块常驻 DOM，只在 CSS 里对桌面 `display:none`；而回归断言
`getByText('你的专属保险跟进智能助手').count() === 0` 统计的是文本节点，
隐藏元素同样计入，所以一直失败。这正是回归此前从未完整跑过而没被发现的原因。

修正：`components/AuthGate.tsx` 改为按视口条件渲染（<1024px 才渲染品牌块），
并监听 `matchMedia` 的 change 事件以响应宽度切换；手机端断言补
`waitFor({state:'visible'})`，避免视口切换与 React 状态更新之间的竞态。

验证：`npm run check:release` 全绿——类型检查、125 项业务测试、
102 文件 UI 契约扫描零违规、生产构建、完整浏览器回归全部通过。
