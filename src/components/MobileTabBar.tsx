"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn, Radio, Ticket, Trophy, Zap, type LucideIcon } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthDialog } from "@/hooks/useAuthDialog";
import { usePredictionSlip } from "@/hooks/usePredictionSlip";
import { usePredictions } from "@/hooks/usePredictions";
import { isActiveRoute, navTransition } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { AccountSheet } from "./AccountSheet";
import { Avatar } from "./Avatar";

function TabIcon({ icon: Icon, active, badge }: { icon: LucideIcon; active: boolean; badge?: number }) {
  return (
    <span className="relative flex h-8 w-12 items-center justify-center">
      <Icon
        className={cn("size-5 transition-colors duration-300", active ? "text-white" : "text-zinc-500")}
        strokeWidth={active ? 2.25 : 1.75}
        aria-hidden
      />
      {badge ? (
        <span className="absolute right-1 top-0 min-w-4 rounded-full bg-white px-1 text-center font-mono text-[9px] font-bold leading-4 text-zinc-950 ring-2 ring-obsidian animate-pop">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </span>
  );
}

function TabLabel({ active, children }: { active: boolean; children: string }) {
  return (
    <span className="flex flex-col items-center">
      <span className={cn("text-[10px] font-medium transition-colors", active ? "text-white" : "text-zinc-500")}>{children}</span>
      <span
        aria-hidden
        className={cn("mt-0.5 size-1 rounded-full bg-accent transition-[opacity,scale] duration-300", active ? "scale-100 opacity-100" : "scale-0 opacity-0")}
      />
    </span>
  );
}

function TabLink({
  pathname,
  href,
  label,
  icon,
  badge,
}: {
  pathname: string | null;
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}) {
  const active = pathname !== null && isActiveRoute(pathname, href);
  return (
    <Link
      href={href}
      transitionTypes={pathname === null ? undefined : navTransition(pathname, href)}
      aria-current={active ? "page" : undefined}
      className="pressable flex flex-col items-center justify-center pt-1"
    >
      <TabIcon icon={icon} active={active} badge={badge} />
      <TabLabel active={active}>{label}</TabLabel>
    </Link>
  );
}

interface TabBarItemsProps {
  accountOpen: boolean;
  onAccount: () => void;
}

/** `pathname` is null in the static shell of routes with unknown params (e.g. a match page). */
function TabBarItems({ pathname, accountOpen, onAccount }: TabBarItemsProps & { pathname: string | null }) {
  const { user, loading } = useAuth();
  const { openAuth } = useAuthDialog();
  const { active } = usePredictions();
  const { selection, drawerOpen, setDrawerOpen } = usePredictionSlip();
  const accountActive = accountOpen || (pathname !== null && isActiveRoute(pathname, "/admin"));

  return (
    <div className="mx-auto grid h-16 max-w-lg grid-cols-5 px-1">
      <TabLink pathname={pathname} href="/" label="Live" icon={Radio} />
      <TabLink pathname={pathname} href="/predictions" label="Picks" icon={Zap} badge={active.length} />

      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        aria-label={selection ? "Open prediction slip, 1 selection" : "Open prediction slip"}
        aria-expanded={drawerOpen}
        className="pressable flex flex-col items-center justify-end pb-[calc(0.5rem+3px)]"
      >
        <span
          className={cn(
            "relative -mt-5 flex size-12 items-center justify-center rounded-2xl bg-white text-zinc-950 ring-4 ring-obsidian transition-shadow duration-500",
            selection
              ? "shadow-[0_0_0_1px_rgb(208_240_76/0.7),0_8px_28px_-6px_rgb(208_240_76/0.45)]"
              : "shadow-[0_8px_24px_-10px_rgb(0_0_0/0.9)]",
          )}
        >
          <Ticket className="size-5" strokeWidth={2.25} aria-hidden />
          {selection ? (
            <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-accent font-mono text-[10px] font-bold text-zinc-950 ring-2 ring-obsidian animate-pop">
              1
            </span>
          ) : null}
        </span>
        <span className={cn("mt-1 text-[10px] font-medium", selection ? "text-white" : "text-zinc-500")}>Slip</span>
      </button>

      <TabLink pathname={pathname} href="/leaderboard" label="Ranks" icon={Trophy} />

      <button
        type="button"
        onClick={() => (user ? onAccount() : openAuth())}
        disabled={loading}
        aria-haspopup="dialog"
        className="pressable flex flex-col items-center justify-center pt-1 disabled:opacity-60"
      >
        {user ? (
          <span className="flex h-8 w-12 items-center justify-center">
            <Avatar name={user.username} className={cn("size-6 text-[9px]", accountActive && "ring-white/60")} />
          </span>
        ) : (
          <TabIcon icon={LogIn} active={false} />
        )}
        <TabLabel active={accountActive}>{user ? "Account" : "Sign in"}</TabLabel>
      </button>
    </div>
  );
}

function TabBarItemsWithPath(props: TabBarItemsProps) {
  return <TabBarItems pathname={usePathname()} {...props} />;
}

/** Fixed bottom navigation for phones and tablets (hidden from lg up). */
export function MobileTabBar() {
  const [accountOpen, setAccountOpen] = useState(false);
  const items = { accountOpen, onAccount: () => setAccountOpen(true) };

  return (
    <>
      <nav
        aria-label="Primary"
        className="glass pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line lg:hidden"
        style={{ viewTransitionName: "tab-bar" }}
      >
        {/* The pathname read is its own Suspense leaf so the bar prerenders on routes with dynamic params. */}
        <Suspense fallback={<TabBarItems pathname={null} {...items} />}>
          <TabBarItemsWithPath {...items} />
        </Suspense>
      </nav>
      <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} />
    </>
  );
}
