export interface TeamMeta {
  name: string;
  short: string;
}

const SHORT_CODES: Record<string, string> = {
  Australia: "AUS",
  England: "ENG",
  "New Zealand": "NZ",
  "South Africa": "SA",
  India: "IND",
  Pakistan: "PAK",
  "West Indies": "WI",
  "Sri Lanka": "SL",
};

function abbreviate(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length >= 2) return words.map((w) => w[0]).join("").slice(0, 4).toUpperCase();
  return name.slice(0, 3).toUpperCase();
}

/** Display metadata for a team. `short` overrides the code (the real-data feed supplies one). */
export function teamMeta(name: string, short?: string | null): TeamMeta {
  const code = short || SHORT_CODES[name] || abbreviate(name);
  return { name, short: code.toUpperCase().slice(0, 5) };
}

export function matchLabel(teamA: string, teamB: string, shortA?: string | null, shortB?: string | null): string {
  return `${teamMeta(teamA, shortA).short} vs ${teamMeta(teamB, shortB).short}`;
}
