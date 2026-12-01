# 账号体系实现：注册登录与按用户隔离数据空间

分支 `codex/account-system`，基于正式源码 `codex/chat-summary-minimax-20shots`（2ff5181）。

## 功能范围

- 邮箱 + 密码注册/登录/退出/忘记密码（重置邮件）。
- 邀请码注册制：没有邀请码无法注册成功，避免任何人自助建号。
- 每个账号绑定独立数据空间（`app_id`）：`user_spaces` 表映射用户与空间。
- 现有正式数据空间 `app_yp9dq7mofjm` 保持不变，本人账号绑定该空间后继续使用全部现有客户、保单、跟进数据。
- 未登录（本地预览、验收页）仍回退 `VITE_APP_ID`，开发流程不变。

## 代码改动

- `migrations/20261201_account_system.sql`：`user_spaces`、`invite_codes`、`ensure_user_space` RPC、邀请码管理 RPC、`app_data`/`contacts` RLS 从"人人可读写"改为按本人空间读写。`contacts` 表补 `app_id` 列（旧行为 NULL，需手动绑定，见下文步骤）。
- `services/appSpace.ts`：登录后按用户持久化空间 id；所有数据服务（跟进、保单、缓存、3 个 AI client、AI 设置）从硬编码 `VITE_APP_ID` 改为动态 `resolveSpaceId()`。
- `services/authService.ts` + `services/authErrorText.ts`：认证流程与中文错误映射；换账号登录自动清掉上一账号的本地缓存（通讯录、分类、跟进日报等），避免数据串页。
- `components/AuthGate.tsx`：登录/注册/邀请码激活三态界面，全部使用公共控件（Input/Field/Button）。
- `App.tsx`：登录门卫。原主应用改名 `MainApp`，外层 wrapper 管理登录状态。
- `components/Sidebar.tsx`：底部显示当前邮箱与退出按钮（手机折叠模式只留图标）。
- `api/*.ts`：服务端 appId 校验放宽为任意合法空间格式（原只认 `VITE_APP_ID`）；`renewal-email` 定时任务优先用 `SUPABASE_SERVICE_ROLE_KEY` 绕过新 RLS。
- 测试：`tests/accountAuth.test.ts`（错误映射）、`tests/ui/account.js`（退出→登录界面→手机宽度→错密码→缺邀请码→重登回主应用），已注册进浏览器回归。

## 界面文案删减记录

- 登录页只保留标题、登录/注册页签、必填输入、主按钮、错误提示、重置邮件入口。没有加任何"账号安全""多人协作"之类的介绍文字。
- 邀请码激活页唯一说明文字是"尚未绑定数据空间，输入邀请码完成激活"，用于解释为什么还要再输一次码；没有重复的页签、邮箱、密码字段。
- 侧栏只加邮箱和退出图标，没有加"当前账号"标签。

## 上线步骤（顺序必须严格）

1. **先执行数据库迁移，再部署新前端。** 未执行 SQL 前部署，登录门卫会让所有旧用户（包括你本人）被挡在外面。
   - Supabase Dashboard → Database → Backups 先做一次备份。
   - Dashboard → SQL Editor 完整执行 `migrations/20261201_account_system.sql`。
2. Supabase Dashboard → Authentication → Providers → Email：把 **Confirm email 关掉**（没配 SMTP，开启会让注册卡在确认邮件上）。配好 SMTP 后可再打开。
3. 注册你本人的账号（用邀请码激活）：
   - 先在 SQL Editor 造一个邀请码：
     ```sql
     select public.create_invite_codes(1, '本人账号');
     ```
   - 在网页注册页用该码注册。
   - 回到 SQL Editor，把你绑到现有正式数据空间（把 `<你的邮箱>` 换成注册邮箱）：
     ```sql
     update public.user_spaces us
        set app_id = 'app_yp9dq7mofjm'
       from auth.users au
      where au.email = '<你的邮箱>' and us.user_id = au.id;
     ```
   - 然后把旧 contacts 行补上空间归属（一次性）：
     ```sql
     update public.contacts set app_id = 'app_yp9dq7mofjm' where app_id is null;
     ```
   - 刷新网页，确认全部客户、保单、跟进数据还在。
4. Vercel 项目环境变量加 `SUPABASE_SERVICE_ROLE_KEY`（Dashboard → Project Settings → Database → Service role secret）。保单续期邮件定时任务靠它读库；不加会在新 RLS 下拿不到数据。
5. 部署到 Vercel 预览域名验证登录、注册、数据可见后再切正式域名。

## 给别人开通账号

用绑定 `app_yp9dq7mofjm` 的账号登录网页后执行（或直接在 SQL Editor 执行，Dashboard 登录身份即可）：

```sql
select public.create_invite_codes(1, '给某某');
select * from public.list_invite_codes();
```

新用户拿码注册后自动获得独立数据空间，互相看不到数据。每个新账号的 API Key 配置（AI 设置）互不可见，且按各自空间存储。

## 需要验证的风险点（上线后人工确认）

- `save_followup_v1`、`save_customer_profile_v1`、`commit_mingya_import_v2`、`delete_selected_policies_v1` 等是 SECURITY DEFINER RPC，函数体看不到。上线后在另一个新账号里试一次保存/删除，确认写不进你的空间；若能写，需在函数内补 `app_id` 归属校验。
- 新账号首登时若网络异常，会按"未激活"处理并要求邀请码；重新登录即可，已绑定用户不再走 RPC。

## 本地验证记录

- `npm run check:release` 通过（119 个业务测试、UI 静态契约 0 违规、构建成功、浏览器回归全部场景 PASS）。
- 登录页截图走查：桌面 1304×880、手机 390×844 无溢出，注册页含邀请码字段，视觉沿用黑白灰体系（`output/ui-regression/login-desktop.png`、`login-mobile.png`、`signup-mobile.png`）。
