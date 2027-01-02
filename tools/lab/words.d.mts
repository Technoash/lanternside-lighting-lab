export const split: (line: string) => string[];
export const VERBS: readonly string[];
export const HELP: Record<string, Record<string, string>>;
export function ask(words: string[]): { do: string; [more: string]: unknown };
export function plain(answer: unknown): string;
