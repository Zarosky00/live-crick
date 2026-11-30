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

const FALLBACK_BADGES = [
  "bg-teal-400/15 text-teal-300 ring-teal-400/30",
  "bg-fuchsia-400/15 text-fuchsia-300 ring-fuchsia-400/30",
  "bg-orange-400/15 text-orange-300 ring-orange-400/30",
  "bg-cyan-400/15 text-cyan-300 ring-cyan-400/30",
  "bg-lime-400/15 text-lime-300 ring-lime-400/30",
  "bg-violet-400/15 text-violet-300 ring-violet-400/30",
];

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function abbreviate(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length >= 2) return words.map((w) => w[0]).join("").slice(0, 4).toUpperCase();
  return name.slice(0, 3).toUpperCase();
}

/** Display metadata for a team. `short` overrides the code (the real-data feed supplies one). */
export function teamMeta(name: string, short?: string | null): TeamMeta {
  const known = TEAMS[name];
  if (known) return short ? { ...known, short: short.toUpperCase() } : known;
  return {
    name,
    short: (short || abbreviate(name)).toUpperCase().slice(0, 5),
    badge: FALLBACK_BADGES[hash(name) % FALLBACK_BADGES.length],
  };
}

export function matchLabel(teamA: string, teamB: string, shortA?: string | null, shortB?: string | null): string {
  return `${teamMeta(teamA, shortA).short} vs ${teamMeta(teamB, shortB).short}`;
}
