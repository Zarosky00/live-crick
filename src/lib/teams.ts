export interface TeamMeta {
  name: string;
  short: string;
  /** Tailwind classes for the team badge. */
  badge: string;
}

const TEAMS: Record<string, TeamMeta> = {
  Australia: { name: "Australia", short: "AUS", badge: "bg-yellow-400/15 text-yellow-300 ring-yellow-400/30" },
  England: { name: "England", short: "ENG", badge: "bg-sky-400/15 text-sky-300 ring-sky-400/30" },
  "New Zealand": { name: "New Zealand", short: "NZ", badge: "bg-zinc-300/15 text-zinc-200 ring-zinc-300/30" },
  "South Africa": { name: "South Africa", short: "SA", badge: "bg-emerald-400/15 text-emerald-300 ring-emerald-400/30" },
  India: { name: "India", short: "IND", badge: "bg-blue-400/15 text-blue-300 ring-blue-400/30" },
  Pakistan: { name: "Pakistan", short: "PAK", badge: "bg-green-500/15 text-green-300 ring-green-500/30" },
  "West Indies": { name: "West Indies", short: "WI", badge: "bg-rose-400/15 text-rose-300 ring-rose-400/30" },
  "Sri Lanka": { name: "Sri Lanka", short: "SL", badge: "bg-indigo-400/15 text-indigo-300 ring-indigo-400/30" },
};

export function teamMeta(name: string): TeamMeta {
  return (
    TEAMS[name] ?? {
      name,
      short: name.slice(0, 3).toUpperCase(),
      badge: "bg-slate-400/15 text-slate-200 ring-slate-400/30",
    }
  );
}

export function matchLabel(teamA: string, teamB: string): string {
  return `${teamMeta(teamA).short} vs ${teamMeta(teamB).short}`;
}
