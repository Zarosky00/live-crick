/** Runtime switches. NEXT_PUBLIC_* values are inlined at build time. */
export const USE_MOCK_DATA = process.env.NEXT_PUBLIC_USE_MOCK_DATA !== "false";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const DAILY_CLAIM_AMOUNT = 500;
export const DAILY_CLAIM_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const STARTER_BALANCE = 1000;
export const QUICK_STAKES = [50, 100, 250, 500] as const;
export const MAX_STAKE = 1_000_000;
