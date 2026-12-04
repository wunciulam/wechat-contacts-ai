/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GEMINI_API_KEY?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_APP_ID?: string;
  readonly VITE_AUTH_BYPASS?: string;
  /** 分享邀请链接使用的正式注册地址，默认 baobao 正式域名。 */
  readonly VITE_REGISTRATION_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

