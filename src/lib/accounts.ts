/**
 * Accounts are issued by admins and sign in with a username + password.
 * Supabase Auth needs an email, so each username maps to a fixed internal
 * address on a domain that never receives mail (public sign-up is disabled).
 */
export const ACCOUNT_EMAIL_DOMAIN = "players.pitchcall.app";

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_STARTING_BALANCE = 100_000_000;

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function usernameToEmail(username: string): string {
  return `${normalizeUsername(username)}@${ACCOUNT_EMAIL_DOMAIN}`;
}

export function validateUsername(username: string): string | null {
  return USERNAME_PATTERN.test(normalizeUsername(username))
    ? null
    : "Username must be 3–20 lowercase letters, numbers or underscores.";
}

export function validatePassword(password: string): string | null {
  return password.length >= MIN_PASSWORD_LENGTH ? null : `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
}
