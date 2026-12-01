/** Runtime switches. NEXT_PUBLIC_* values are inlined at build time. */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

const mockFlag = (process.env.NEXT_PUBLIC_USE_MOCK_DATA ?? "")
  .trim()
  .replace(/^["']|["']$/g, "")
  .toLowerCase();

/**
 * Local demo engine instead of Supabase. On only when the flag is explicitly
 * "true", or when no Supabase project is configured. A missing or malformed
 * flag on a build that has Supabase keys uses the real backend, so a deploy
 * can't silently fall back to the demo session.
 */
export const USE_MOCK_DATA =
  mockFlag === "true" || (mockFlag !== "false" && (SUPABASE_URL === "" || SUPABASE_ANON_KEY === ""));

export const DAILY_CLAIM_AMOUNT = 50;
export const DAILY_CLAIM_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const STARTER_BALANCE = 1000;
export const QUICK_STAKES = [50, 100, 250, 500] as const;
export const MAX_STAKE = 1_000_000;
