export interface Fault { file?: string; line: number; column: number; says: string }
export type Maps = Record<string, { file: string; mappings: string }>;
export type Compiled = { ok: false; faults: Fault[] } | { ok: true; js: string; others: Record<string, string>; text: string; maps: Maps };
export class Core { constructor(ts: unknown, libs: Record<string, string>, core: string); types(text: string): void; sources(main: string, texts: Map<string, string>): Compiled; condition(src: string, event?: string): Fault[]; own(name: string, texts: Map<string, string>): Fault[] }
export const asks: (text: string) => string[];
export const trace: (at: string | undefined, maps: Maps | undefined) => { file: string; line: number; column: number } | null;
