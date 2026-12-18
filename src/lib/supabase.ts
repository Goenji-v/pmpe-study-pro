import {
  createClient,
} from "@supabase/supabase-js";

export const SUPABASE_PUBLIC_URL =
  import.meta.env
    .VITE_SUPABASE_URL;

export const SUPABASE_PUBLIC_KEY =
  import.meta.env
    .VITE_SUPABASE_ANON_KEY;

if (
  !SUPABASE_PUBLIC_URL ||
  !SUPABASE_PUBLIC_KEY
) {
  throw new Error(
    "As variáveis do Supabase não foram configuradas no arquivo .env."
  );
}

if (import.meta.env.VITE_STUDY_PRO_STAGING_GUARD === "1" &&
    SUPABASE_PUBLIC_URL !== "https://isjzyyoqvftrltkctanw.supabase.co") {
  throw new Error("Prévia bloqueada: banco de staging obrigatório.");
}

export const supabase =
  createClient(
    SUPABASE_PUBLIC_URL,
    SUPABASE_PUBLIC_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }
  );
