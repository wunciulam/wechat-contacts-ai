-- 2026-12-01 账号体系：注册登录、按用户隔离数据空间、邀请码注册
-- 在 Supabase Dashboard → SQL Editor 中完整执行一次。
-- 执行前建议先备份（Dashboard → Database → Backups）。
-- 详细操作步骤见 docs/implementation/2026-12-01-account-system.md。

-- ------------------------------------------------------------------
-- 1. 用户-数据空间映射：每个账号绑定一个独立 app_id
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_spaces (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  app_id TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_spaces ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_spaces_select_own" ON public.user_spaces;
CREATE POLICY "user_spaces_select_own" ON public.user_spaces
  FOR SELECT
  USING (auth.uid() = user_id);

-- ------------------------------------------------------------------
-- 2. 邀请码：仅通过安全函数读写，客户端无法直接查询
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invite_codes (
  code TEXT PRIMARY KEY,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  used_by UUID REFERENCES auth.users(id),
  used_at TIMESTAMPTZ
);

ALTER TABLE public.invite_codes ENABLE ROW LEVEL SECURITY;
-- 不建 SELECT 策略：普通客户端（anon/authenticated）都无法读表。

-- ------------------------------------------------------------------
-- 3. 注册激活：已有空间的用户直接返回；新用户必须携带未使用的邀请码
--    错误码约定（与前端映射）：
--    PT401 未登录；PT403 需要邀请码；PT409 邀请码无效或已被使用
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ensure_user_space(p_code TEXT DEFAULT NULL)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'extensions'
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_app TEXT;
  v_claimed TEXT;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION '未登录' USING ERRCODE = 'PT401';
  END IF;

  SELECT app_id INTO v_app FROM public.user_spaces WHERE user_id = v_user;
  IF FOUND THEN
    RETURN v_app;
  END IF;

  -- 上次激活中断过：邀请码已标记给本人但空间未建好，直接续建
  UPDATE public.invite_codes
     SET used_by = v_user, used_at = COALESCE(used_at, NOW())
   WHERE used_by = v_user
   RETURNING code INTO v_claimed;

  IF v_claimed IS NULL THEN
    IF p_code IS NULL OR btrim(p_code) = '' THEN
      RAISE EXCEPTION '需要邀请码' USING ERRCODE = 'PT403';
    END IF;

    UPDATE public.invite_codes
       SET used_by = v_user, used_at = NOW()
     WHERE code = btrim(p_code)
       AND used_by IS NULL
     RETURNING code INTO v_claimed;

    IF v_claimed IS NULL THEN
      RAISE EXCEPTION '邀请码无效或已被使用' USING ERRCODE = 'PT409';
    END IF;
  END IF;

  v_app := 'app_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 15);
  INSERT INTO public.user_spaces(user_id, app_id) VALUES (v_user, v_app);
  RETURN v_app;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ensure_user_space(TEXT) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.ensure_user_space(TEXT) TO authenticated;

-- ------------------------------------------------------------------
-- 4. 邀请码管理（仅限正式数据空间 app_yp9dq7mofjm 的使用者）
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_invite_codes(p_count INT DEFAULT 1, p_note TEXT DEFAULT NULL)
RETURNS SETOF TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'extensions'
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_code TEXT;
  v_i INT;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION '未登录' USING ERRCODE = 'PT401';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.user_spaces
     WHERE user_id = v_user AND app_id = 'app_yp9dq7mofjm'
  ) THEN
    RAISE EXCEPTION '仅管理员可生成邀请码' USING ERRCODE = 'PT403';
  END IF;
  IF p_count < 1 OR p_count > 50 THEN
    RAISE EXCEPTION '一次生成 1-50 个邀请码' USING ERRCODE = 'PT409';
  END IF;
  FOR v_i IN 1..p_count LOOP
    v_code := 'MC-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10));
    INSERT INTO public.invite_codes(code, note) VALUES (v_code, p_note);
    RETURN NEXT v_code;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_invite_codes()
RETURNS TABLE(code TEXT, note TEXT, created_at TIMESTAMPTZ, used_at TIMESTAMPTZ, used_email TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'extensions'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION '未登录' USING ERRCODE = 'PT401';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.user_spaces
     WHERE user_id = auth.uid() AND app_id = 'app_yp9dq7mofjm'
  ) THEN
    RAISE EXCEPTION '仅管理员可查看邀请码' USING ERRCODE = 'PT403';
  END IF;
  RETURN QUERY
    SELECT ic.code, ic.note, ic.created_at, ic.used_at, au.email
      FROM public.invite_codes ic
      LEFT JOIN auth.users au ON au.id = ic.used_by
     ORDER BY ic.created_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_invite_codes(INT, TEXT) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.list_invite_codes() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.create_invite_codes(INT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_invite_codes() TO authenticated;

-- ------------------------------------------------------------------
-- 5. app_data：删除"人人可读写"，改为按本人数据空间隔离
--    注意：老库上还有一条 "Allow access for app"（public、qual=true），
--    同样是人人可读写，必须一并删除，否则隔离不生效。
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow full access for app_data" ON public.app_data;
DROP POLICY IF EXISTS "Allow access for app" ON public.app_data;

DROP POLICY IF EXISTS "app_data_space_access" ON public.app_data;
CREATE POLICY "app_data_space_access" ON public.app_data
  FOR ALL
  USING (
    app_id IN (SELECT app_id FROM public.user_spaces WHERE user_id = auth.uid())
  )
  WITH CHECK (
    app_id IN (SELECT app_id FROM public.user_spaces WHERE user_id = auth.uid())
  );

-- ------------------------------------------------------------------
-- 6. contacts 旧表：同样按数据空间隔离；旧行先补 app_id 后可见
-- ------------------------------------------------------------------
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS app_id TEXT;

DROP POLICY IF EXISTS "Allow full access for authenticated users" ON public.contacts;

DROP POLICY IF EXISTS "contacts_space_access" ON public.contacts;
CREATE POLICY "contacts_space_access" ON public.contacts
  FOR ALL
  USING (
    app_id IN (SELECT app_id FROM public.user_spaces WHERE user_id = auth.uid())
  )
  WITH CHECK (
    app_id IN (SELECT app_id FROM public.user_spaces WHERE user_id = auth.uid())
  );

CREATE INDEX IF NOT EXISTS idx_contacts_app_id ON public.contacts(app_id);
CREATE INDEX IF NOT EXISTS idx_user_spaces_app_id ON public.user_spaces(app_id);
