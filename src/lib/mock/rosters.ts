export interface Roster {
  batters: readonly string[];
  bowlers: readonly string[];
}

/** Same rosters as `private.team_rosters` in the Supabase simulator. */
export const ROSTERS: Record<string, Roster> = {
  Australia: {
    batters: ["Travis Head", "Mitchell Marsh", "Josh Inglis", "Glenn Maxwell", "Marcus Stoinis", "Tim David", "Cameron Green", "Pat Cummins", "Mitchell Starc", "Adam Zampa", "Josh Hazlewood"],
    bowlers: ["Mitchell Starc", "Pat Cummins", "Josh Hazlewood", "Adam Zampa", "Cameron Green"],
  },
  England: {
    batters: ["Phil Salt", "Jos Buttler", "Ben Duckett", "Harry Brook", "Liam Livingstone", "Jacob Bethell", "Sam Curran", "Adil Rashid", "Jofra Archer", "Mark Wood", "Reece Topley"],
    bowlers: ["Jofra Archer", "Mark Wood", "Adil Rashid", "Sam Curran", "Reece Topley"],
  },
  "New Zealand": {
    batters: ["Devon Conway", "Rachin Ravindra", "Kane Williamson", "Daryl Mitchell", "Glenn Phillips", "Tom Latham", "Mitchell Santner", "Matt Henry", "Lockie Ferguson", "Trent Boult", "Ish Sodhi"],
    bowlers: ["Trent Boult", "Matt Henry", "Lockie Ferguson", "Mitchell Santner", "Ish Sodhi"],
  },
  "South Africa": {
    batters: ["Quinton de Kock", "Aiden Markram", "Temba Bavuma", "Rassie van der Dussen", "Heinrich Klaasen", "David Miller", "Marco Jansen", "Keshav Maharaj", "Kagiso Rabada", "Anrich Nortje", "Tabraiz Shamsi"],
    bowlers: ["Kagiso Rabada", "Anrich Nortje", "Marco Jansen", "Keshav Maharaj", "Tabraiz Shamsi"],
  },
  India: {
    batters: ["Rohit Sharma", "Shubman Gill", "Virat Kohli", "Suryakumar Yadav", "Rishabh Pant", "Hardik Pandya", "Ravindra Jadeja", "Axar Patel", "Kuldeep Yadav", "Jasprit Bumrah", "Mohammed Siraj"],
    bowlers: ["Jasprit Bumrah", "Mohammed Siraj", "Hardik Pandya", "Kuldeep Yadav", "Ravindra Jadeja"],
  },
  Pakistan: {
    batters: ["Babar Azam", "Mohammad Rizwan", "Fakhar Zaman", "Saim Ayub", "Iftikhar Ahmed", "Shadab Khan", "Imad Wasim", "Shaheen Afridi", "Naseem Shah", "Haris Rauf", "Abrar Ahmed"],
    bowlers: ["Shaheen Afridi", "Naseem Shah", "Haris Rauf", "Shadab Khan", "Abrar Ahmed"],
  },
  "West Indies": {
    batters: ["Brandon King", "Shai Hope", "Nicholas Pooran", "Shimron Hetmyer", "Rovman Powell", "Andre Russell", "Jason Holder", "Romario Shepherd", "Akeal Hosein", "Alzarri Joseph", "Gudakesh Motie"],
    bowlers: ["Alzarri Joseph", "Jason Holder", "Andre Russell", "Akeal Hosein", "Gudakesh Motie"],
  },
  "Sri Lanka": {
    batters: ["Pathum Nissanka", "Kusal Mendis", "Kusal Perera", "Charith Asalanka", "Dhananjaya de Silva", "Kamindu Mendis", "Wanindu Hasaranga", "Dunith Wellalage", "Maheesh Theekshana", "Matheesha Pathirana", "Dilshan Madushanka"],
    bowlers: ["Matheesha Pathirana", "Dilshan Madushanka", "Maheesh Theekshana", "Wanindu Hasaranga", "Dunith Wellalage"],
  },
};

export const TEAM_NAMES = Object.keys(ROSTERS);
