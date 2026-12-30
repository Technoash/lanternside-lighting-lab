// Talking. Words become sounds (Carnegie Mellon's dictionary, or rules for what it lacks), sounds become a line of mouth
// shapes in time, each leaning into its neighbours as real mouths do. The browser's own voice says it; every word it
// reports puts the mouth's clock right. With no voice, the mouth still says it, silently.
import { SHAPES, type Face, type Look } from "./face.js";
import type { Person } from "./person.js";
const SOUNDS = "AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH".split(" ");
const RAW: Record<string, Look> = {
  aa: { jaw: 0.76, lower: 0.12 }, ae: { jaw: 0.56, wide: 0.35, lower: 0.14, upper: 0.12 }, ah: { jaw: 0.44, lower: 0.09 }, ao: { jaw: 0.56, funnel: 0.35, pucker: 0.31 }, eh: { jaw: 0.41, wide: 0.3, lower: 0.11 }, er: { jaw: 0.24, pucker: 0.43, funnel: 0.22 }, ih: { jaw: 0.24, wide: 0.3, lower: 0.1 }, iy: { jaw: 0.15, wide: 0.55, smile: 0.1, lower: 0.12, upper: 0.1 }, uh: { jaw: 0.27, pucker: 0.53 }, uw: { jaw: 0.15, pucker: 1.1 },
  shut: { press: 0.5 }, lip: { upper: 0.34, press: 0.22, jaw: 0.07 }, teeth: { jaw: 0.17, lower: 0.1, upper: 0.1 }, tip: { jaw: 0.11, lower: 0.12, upper: 0.1, wide: 0.12 }, hiss: { jaw: 0.05, lower: 0.15, upper: 0.14, wide: 0.25 }, hush: { jaw: 0.12, pucker: 0.6, funnel: 0.4 }, back: { jaw: 0.24, lower: 0.05 }, r: { jaw: 0.15, pucker: 0.53 }, w: { jaw: 0.07, pucker: 1.02 }, rest: {},
};
/** As people talk to one another, not to a hall: the jaw goes a finger's breadth, and it is the upper teeth that show. */
const GO: Look = { jaw: 0.58, lower: 0.42, upper: 0.80, wide: 0.85, pucker: 0.80, funnel: 0.80 }, A: Record<string, Look> = Object.fromEntries(Object.entries(RAW).map(([n, l]) => [n, Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v * (GO[k as keyof Look] ?? 1)]))]));
/** Each sound: its mouth (two for a glide), how long in seconds, and how firmly it holds against its neighbours. */
const SAY: Record<string, [string[], number, number]> = {
  AA: [["aa"], 0.13, 1], AE: [["ae"], 0.13, 1], AH: [["ah"], 0.08, 0.7], AO: [["ao"], 0.13, 1], AW: [["aa", "uw"], 0.17, 1], AY: [["aa", "iy"], 0.17, 1], EH: [["eh"], 0.1, 0.9], ER: [["er"], 0.12, 0.9], EY: [["eh", "iy"], 0.14, 0.9], IH: [["ih"], 0.075, 0.7], IY: [["iy"], 0.11, 0.9], OW: [["ao", "uw"], 0.15, 1], OY: [["ao", "iy"], 0.18, 1], UH: [["uh"], 0.08, 0.8], UW: [["uw"], 0.12, 1],
  B: [["shut"], 0.07, 3.2], P: [["shut"], 0.085, 3.2], M: [["shut"], 0.075, 3.2], F: [["lip"], 0.09, 2.2], V: [["lip"], 0.065, 2.2], TH: [["teeth"], 0.08, 1], DH: [["teeth"], 0.045, 0.8], T: [["tip"], 0.065, 0.6], D: [["tip"], 0.055, 0.6], N: [["tip"], 0.06, 0.6], L: [["tip"], 0.065, 0.7], S: [["hiss"], 0.095, 1.1], Z: [["hiss"], 0.075, 1.1], SH: [["hush"], 0.1, 1.4], ZH: [["hush"], 0.08, 1.4], CH: [["hush"], 0.1, 1.4], JH: [["hush"], 0.085, 1.4], K: [["back"], 0.075, 0.4], G: [["back"], 0.06, 0.4], NG: [["back"], 0.07, 0.4], HH: [["back"], 0.05, 0.25], R: [["r"], 0.065, 0.9], W: [["w"], 0.065, 1.6], Y: [["iy"], 0.05, 0.7],
};
let words: Promise<Map<string, string>> | null = null;
const dictionary = (): Promise<Map<string, string>> => (words ??= fetch(new URL("town/words.txt", document.baseURI).href).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); const m = new Map<string, string>(); for (const l of (await r.text()).split("\n")) { const i = l.indexOf(" "); if (i > 0) m.set(l.slice(0, i), l.slice(i + 1)); } return m; }).catch(() => { words = null; return new Map<string, string>(); }));
/** Near enough, for names and new words: what the letters usually say. */
const RULES: [RegExp, string][] = ["tion=SH AH N", "ough=AO", "igh=AY", "tch=CH", "sch=S K", "ch=CH", "sh=SH", "th=TH", "ph=F", "wh=W", "ck=K", "ng=NG", "qu=K W", "ee=IY", "ea=IY", "oo=UW", "ou=AW", "ow=OW", "oi=OY", "oy=OY", "ai=EY", "ay=EY", "au=AO", "aw=AO", "ar=AA R", "er=ER", "ir=ER", "ur=ER", "or=AO R", "a=AE", "b=B", "c=K", "d=D", "e=EH", "f=F", "g=G", "h=HH", "i=IH", "j=JH", "k=K", "l=L", "m=M", "n=N", "o=AA", "p=P", "r=R", "s=S", "t=T", "u=AH", "v=V", "w=W", "x=K S", "y=IY", "z=Z"].map((r) => { const [a, b] = r.split("=") as [string, string]; return [new RegExp(`^${a}`), b]; });
const guess = (w: string): string[] => { const out: string[] = []; let s = w.replace(/([^aeiou])e$/, "$1").replace(/([b-df-hj-np-tv-z])\1/g, "$1"); while (s) { const r = RULES.find(([a]) => a.test(s)); if (!r) { s = s.slice(1); continue; } s = s.slice(r[0].exec(s)![0].length); out.push(...r[1].split(" ")); } return out; };
const NUMBERS = "zero one two three four five six seven eight nine".split(" ");
interface Key { at: number; long: number; firm: number; mouth: Look }
interface Word { at: number; char: number; stress: number }
export interface Line { text: string; keys: Key[]; words: Word[]; end: number }
/** Words to a line of mouths in time. */
export async function sound(text: string): Promise<Line> {
  const dict = await dictionary(), keys: Key[] = [], spoken: Word[] = []; let t = 0.06; const small = /^(a|an|the|of|to|and|in|is|it|at|on|i|you|we|he|she|they|for|or|but|as|be|that|this|with|was|are|my|your)$/;
  for (const m of text.matchAll(/[A-Za-z']+|\d|[.,!?;:—-]/g)) {
    const raw = m[0]; if (/[.,!?;:—-]/.test(raw)) { const long = /[.!?]/.test(raw) ? 0.42 : 0.2; keys.push({ at: t + long / 2, long, firm: 0.9, mouth: A.rest! }); t += long; continue; }
    const w = /\d/.test(raw) ? NUMBERS[Number(raw)]! : raw.toLowerCase().replace(/^'+|'+$/g, ""), code = dict.get(w) ?? dict.get(w.replace(/'s$/, "")), list = code ? [...code].reduce<{ s: string; loud: boolean }[]>((l, c) => { if (c === "'") l[l.length - 1]!.loud = true; else l.push({ s: SOUNDS[c.charCodeAt(0) - 65]!, loud: false }); return l; }, []) : guess(w).map((s) => ({ s, loud: false })); let loudAt = -1;
    const start = t; for (const { s, loud } of list) { const say = SAY[s]; if (!say) continue; const [mouths, base, firm] = say, big = !small.test(w), long = base * (loud && big ? 1.22 : 1); if (loud && big && loudAt < 0) loudAt = t + long * 0.4; mouths.forEach((n, i) => { const part = long / mouths.length, k = loud && big ? 1.22 : small.test(w) ? 0.72 : 0.94; keys.push({ at: t + part * (i + 0.5), long: part, firm: firm * (i ? 0.8 : 1), mouth: Object.fromEntries(Object.entries(A[n]!).map(([a, b]) => [a, b * k])) }); }); t += long; }
    spoken.push({ at: start, char: m.index, stress: loudAt }); t += 0.012;
  }
  return { text, keys, words: spoken, end: t + 0.15 };
}
const HERS = /karen|samantha|catherine|victoria|moira|tessa|serena|zira|female|aria|jenny|natasha/i, HIS = /lee|daniel|alex|gordon|oliver|tom|fred|david|mark|male|guy|william|james/i;
function voice(sex: "f" | "m"): SpeechSynthesisVoice | null {
  const all = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang)), mine = all.filter((v) => (sex === "f" ? HERS.test(v.name) : HIS.test(v.name) && !/female/i.test(v.name))), near = (l: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined => l.find((v) => v.localService && /AU/.test(v.lang)) ?? l.find((v) => v.localService) ?? l[0]; return near(mine) ?? near(all) ?? null;
}
/** One person's mouth, and the voice that goes with it. */
export class Speaker {
  line: Line | null = null; private t = 0; private heard = false; private waited = 0; private over = 0; private readonly out = new Float32Array(16); private done: (() => void) | null = null; private utter: SpeechSynthesisUtterance | null = null; private stress = 0; private nudge = 0; private browsed = 0; private silent = true;
  constructor(readonly me: Person, readonly face: Face) {}
  /** Say it; the promise ends when they have. */
  async say(text: string, aloud = true): Promise<void> {
    this.stop(); const line = await sound(text); if (!line.keys.length) return; this.line = line; this.t = -0.1; this.heard = false; this.waited = 0; this.over = 0; this.stress = 0; this.nudge = 0; this.silent = true;
    if (aloud && "speechSynthesis" in window) { const u = new SpeechSynthesisUtterance(text), v = voice(this.me.sex); if (v) { u.voice = v; u.lang = v.lang; } u.rate = 1; u.pitch = this.me.sex === "f" ? 1.05 : 0.92; const own = (): boolean => this.utter === u; this.silent = false;
      u.onstart = () => { if (own()) { this.heard = true; this.t = 0; } }; u.onboundary = (e) => { if (!own() || (e.name && e.name !== "word")) return; const w = line.words.find((x) => Math.abs(x.char - e.charIndex) < 2); if (w) this.nudge = w.at - this.t; }; u.onend = () => { if (own()) { this.utter = null; if (this.t < line.end - 0.25) this.over = 1; } }; u.onerror = () => { if (own()) { this.utter = null; this.silent = true; } }; this.utter = u; speechSynthesis.speak(u); }
    await new Promise<void>((r) => (this.done = r));
  }
  stop(): void { if (this.utter) { this.utter = null; speechSynthesis.cancel(); } this.line = null; const d = this.done; this.done = null; d?.(); }
  step(dt: number): void {
    const { line, out, face, me } = this, d = Math.min(dt, 0.1); let on = 0; const aim = SCRATCH.fill(0);
    if (line) {
      // Wait for the voice to begin, but not for ever: a browser with none says nothing about it.
      if (!this.silent && !this.heard) { this.waited += d; if (this.waited > 2.5) { this.silent = true; if (this.utter) { this.utter = null; speechSynthesis.cancel(); } } }
      if (this.silent || this.heard) { const pull = this.nudge * (1 - Math.exp(-14 * d)); this.nudge -= pull; this.t += Math.max(0.15 * d, d + pull); }
      if (this.t >= 0 && !this.over) {
        on = 1; const lead = this.t + 0.045; let total = 0.12; // A mouth is in place a moment before its sound.
        for (const k of line.keys) { const far = Math.abs(lead - k.at); if (far > 0.32) continue; const w = k.firm * Math.exp(-Math.pow(far / (0.030 + k.long * 0.42), 1.7)); total += w; for (const s in k.mouth) aim[INDEX[s]!]! += k.mouth[s as keyof Look]! * w; } for (let i = 0; i < 16; i++) aim[i]! /= total;
        while (this.stress < line.words.length && line.words[this.stress]!.at < this.t) { const w = line.words[this.stress++]!; if (/^ha\b/i.test(line.text.slice(w.char))) face.show("laugh", 1.1, 0.8); if (w.stress >= 0 && (this.stress % 3 === 1 || line.words.length < 4)) { this.browsed = 1; face.stress(); } }
      }
      if (this.over || (this.t > line.end && (!this.utter || this.t > line.end + 3))) { this.stop(); }
    }
    // The head goes down a little on what matters; what the brows do is the face's own business (Face.stress).
    this.browsed *= Math.exp(-5.5 * d); const push = this.browsed * (1 - this.browsed) * 4; me.beat += (push * on - me.beat) * (1 - Math.exp(-16 * d)); 
    for (let i = 0; i < 16; i++) { out[i]! += (aim[i]! - out[i]!) * (1 - Math.exp(-(aim[i]! > out[i]! ? 34 : 26) * d)); face.speech[i] = out[i]!; } face.talk += (on - face.talk) * (1 - Math.exp(-7 * d)); me.walker.talking = face.talk;
  }
}
const SCRATCH = new Float32Array(16), INDEX: Record<string, number> = Object.fromEntries(SHAPES.map((s, i) => [s, i]));
/** Something for them to say to each other: 0 is her, 1 is him. */
export const CHAT: [0 | 1, string][] = [
  [0, "So, this is the new place they opened on the corner?"], [1, "That's the one. Good coffee, and you can sit out here in the sun."], [0, "Beautiful. I was going to walk down to the beach after this, before the wind picks up."],
  [1, "Mind if I come along? I've been stuck inside all week."], [0, "Of course not! But you're buying the coffee."], [1, "Ha, fair enough. What would you like?"], [0, "A flat white, please. And maybe a piece of that chocolate cake."],
];
