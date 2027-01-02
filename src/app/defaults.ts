// What the lab opens with when the address asks for nothing, and how to ask for the other.
//   #lanternside   the sample town, where a town of one's own is on the machine
//   ?moves=old     everybody moves as written, without what was learned (town/learned.ts)
/** The town to start in, wherever its files are: public/v3 stays out of the repository. Without it, the sample town. */ export const TOWN = "v3";
/** The way of moving. */ export const MOVES = "learned";
/** The ways of moving that an address asks for: `old`, `learned`, or parts of it, with commas between. */
export const movesIn = (search: string): string => new URLSearchParams(search).get("moves") || MOVES;
/** Made towns whose files are under public/, by folder: vite.config.ts looks as it starts. A game started by the lab command is told by it. */
declare const MADE_TOWNS: string[] | undefined;
export const made = (): string[] => (typeof MADE_TOWNS === "undefined" ? [] : MADE_TOWNS);
