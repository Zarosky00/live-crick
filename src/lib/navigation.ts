/** Top-level routes in tab order. Used to pick a slide direction between pages. */
const ROUTE_ORDER = ["/", "/predictions", "/leaderboard", "/admin"] as const;

/** Match pages sit one level below the Live tab. */
const MATCH_PREFIX = "/match/";

export function matchHref(matchId: string): string {
  return `${MATCH_PREFIX}${encodeURIComponent(matchId)}`;
}

function isMatchPage(pathname: string): boolean {
  return pathname.startsWith(MATCH_PREFIX);
}

export function isActiveRoute(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || isMatchPage(pathname);
  return pathname === href || pathname.startsWith(`${href}/`);
}

function routeIndex(pathname: string): number {
  for (let i = ROUTE_ORDER.length - 1; i >= 0; i -= 1) {
    if (isActiveRoute(pathname, ROUTE_ORDER[i])) return i;
  }
  return -1;
}

/**
 * View-transition type for a navigation. Opening a match slides forward;
 * leaving it slides back unless the destination tab is further right.
 */
export function navTransition(from: string, to: string): string[] | undefined {
  if (from === to) return undefined;
  const fromMatch = isMatchPage(from);
  const toMatch = isMatchPage(to);
  if (toMatch && !fromMatch) return ["nav-forward"];
  if (fromMatch && !toMatch) return [routeIndex(to) > 0 ? "nav-forward" : "nav-back"];
  if (fromMatch && toMatch) return undefined;
  const a = routeIndex(from);
  const b = routeIndex(to);
  if (a === -1 || b === -1 || a === b) return undefined;
  return [b > a ? "nav-forward" : "nav-back"];
}
