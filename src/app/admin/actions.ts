"use server";

import {
  MAX_STARTING_BALANCE,
  normalizeUsername,
  usernameToEmail,
  validatePassword,
  validateUsername,
} from "@/lib/accounts";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/cricket";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const BAN_FOREVER = "876000h";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

/** Verifies the caller's session server-side and that their profile is an active admin. */
async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const svc = createAdminClient();
  const { data: profile } = await svc.from("profiles").select("role, is_disabled").eq("id", user.id).maybeSingle();
  if (!profile || (profile.role !== "admin" && profile.role !== "super_admin") || profile.is_disabled) return null;
  return { adminId: user.id, svc, isSuperAdmin: profile.role === "super_admin" };
}

function validRole(role: unknown): role is UserRole {
  return role === "player" || role === "admin" || role === "super_admin";
}

const ELEVATED: ReadonlySet<string> = new Set(["admin", "super_admin"]);

/** The role currently stored for a target account, or null if it doesn't exist. */
async function targetRole(svc: ReturnType<typeof createAdminClient>, userId: string): Promise<string | null> {
  const { data } = await svc.from("profiles").select("role").eq("id", userId).maybeSingle();
  return data?.role ?? null;
}

export async function createAccount(input: {
  username: string;
  password: string;
  startingBalance: number;
  role: UserRole;
}): Promise<ActionResult<{ userId: string; username: string; balance: number }>> {
  const ctx = await requireAdmin();
  if (!ctx) return fail("Admins only");

  const username = normalizeUsername(String(input.username ?? ""));
  const password = String(input.password ?? "");
  const balance = Number(input.startingBalance);
  const usernameError = validateUsername(username);
  if (usernameError) return fail(usernameError);
  const passwordError = validatePassword(password);
  if (passwordError) return fail(passwordError);
  if (!Number.isInteger(balance) || balance < 0 || balance > MAX_STARTING_BALANCE) {
    return fail(`Starting Game Coins must be a whole number from 0 to ${MAX_STARTING_BALANCE.toLocaleString("en-US")}`);
  }
  if (!validRole(input.role)) return fail("Role must be player, admin or super admin");
  if (ELEVATED.has(input.role) && !ctx.isSuperAdmin) {
    return fail("Only a super admin can create admin accounts");
  }

  const { data: taken } = await ctx.svc.from("profiles").select("id").eq("username", username).maybeSingle();
  if (taken) return fail(`Username "${username}" is already taken`);

  const { data: created, error } = await ctx.svc.auth.admin.createUser({
    email: usernameToEmail(username),
    password,
    email_confirm: true,
    user_metadata: { username, admin_provisioned: "true" },
  });
  if (error || !created.user) {
    return fail(error?.message?.includes("already") ? `Username "${username}" is already taken` : error?.message ?? "Could not create account");
  }

  const { error: provisionError } = await ctx.svc.rpc("admin_provision_account", {
    p_user_id: created.user.id,
    p_username: username,
    p_role: input.role,
    p_starting_balance: balance,
    p_created_by: ctx.adminId,
  });
  if (provisionError) {
    await ctx.svc.auth.admin.deleteUser(created.user.id);
    return fail(provisionError.message);
  }

  return { ok: true, data: { userId: created.user.id, username, balance } };
}

export async function resetPassword(input: { userId: string; password: string }): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!ctx) return fail("Admins only");
  if (!UUID.test(input.userId)) return fail("Invalid account");
  const passwordError = validatePassword(String(input.password ?? ""));
  if (passwordError) return fail(passwordError);
  if (!ctx.isSuperAdmin && ELEVATED.has((await targetRole(ctx.svc, input.userId)) ?? "")) {
    return fail("Only a super admin can manage admin accounts");
  }
  const { error } = await ctx.svc.auth.admin.updateUserById(input.userId, { password: input.password });
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export async function setAccountDisabled(input: { userId: string; disabled: boolean }): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!ctx) return fail("Admins only");
  if (!UUID.test(input.userId)) return fail("Invalid account");
  if (input.userId === ctx.adminId) return fail("You can't disable your own account");
  if (!ctx.isSuperAdmin && ELEVATED.has((await targetRole(ctx.svc, input.userId)) ?? "")) {
    return fail("Only a super admin can manage admin accounts");
  }

  const { error } = await ctx.svc.auth.admin.updateUserById(input.userId, {
    ban_duration: input.disabled ? BAN_FOREVER : "none",
  });
  if (error) return fail(error.message);
  const { error: flagError } = await ctx.svc.rpc("admin_set_account_flags", {
    p_user_id: input.userId,
    p_is_disabled: Boolean(input.disabled),
    p_role: null as unknown as string,
  });
  return flagError ? fail(flagError.message) : { ok: true, data: undefined };
}

export async function setAccountRole(input: { userId: string; role: UserRole }): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!ctx) return fail("Admins only");
  if (!UUID.test(input.userId)) return fail("Invalid account");
  if (!validRole(input.role)) return fail("Role must be player, admin or super admin");
  if (input.userId === ctx.adminId && input.role === "player") return fail("You can't remove your own admin role");
  if (!ctx.isSuperAdmin) {
    const current = (await targetRole(ctx.svc, input.userId)) ?? "";
    if (ELEVATED.has(input.role) || ELEVATED.has(current)) {
      return fail("Only a super admin can assign or change admin roles");
    }
  }

  const { error } = await ctx.svc.rpc("admin_set_account_flags", {
    p_user_id: input.userId,
    p_is_disabled: null as unknown as boolean,
    p_role: input.role,
  });
  return error ? fail(error.message) : { ok: true, data: undefined };
}

export async function deleteAccount(input: { userId: string }): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!ctx) return fail("Admins only");
  if (!UUID.test(input.userId)) return fail("Invalid account");
  if (input.userId === ctx.adminId) return fail("You can't delete your own account");
  if (!ctx.isSuperAdmin && ELEVATED.has((await targetRole(ctx.svc, input.userId)) ?? "")) {
    return fail("Only a super admin can manage admin accounts");
  }
  const { error } = await ctx.svc.auth.admin.deleteUser(input.userId);
  return error ? fail(error.message) : { ok: true, data: undefined };
}
