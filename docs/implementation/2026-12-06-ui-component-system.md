# 公共组件体系实施

## 目标

统一同类控件的外观、触控与键盘行为，避免在业务页面重复手调标签、菜单、选择器、日期和弹窗。

## 三层结构

1. 设计令牌：`components/ui/ui-system.css`
2. 公共组件：`Tag`、`StatusBadge`、`SettingsMenu`、`Select`、`DateInput`、`WorkspaceDialog`
3. 页面布局：业务页只负责信息分组、响应式排列和动作组织

## 交互基础

- 菜单使用 Radix Dropdown Menu。
- 选择器和日期使用 Radix Popover。
- 交互原语不携带视觉主题，颜色、边框、圆角和字号继续由项目样式控制。
- 弹层挂入当前业务弹窗顶层，保证在原生模态中可点击。

## 验收

- `npm run check:types`
- `npm run check:ui`
- `npm run build`
- 账号菜单、选择器、日期、客户详情、自动保存、跟进展示与 375px 移动审计场景
