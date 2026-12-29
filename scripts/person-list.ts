// Eight invented people for the sheet, from seeds and a few settings each: esbuild this, run it, and give its file to person.mjs.
import { put, surprise, write, type Sex } from "../src/town/folk/describe.js";
const who: { seed: number; sex: Sex; wear: string; groom: string; set: Record<string, number> }[] = [
  { seed: 11, sex: "f", wear: "shorts", groom: "long", set: { tone: 78, warm: 15, kinlips: 85, kinwide: 0, kinlong: 0, age: 5, full: -10, iris: 6, hairlight: 3, hairred: 0, grey: 0, freckles: 0, lipred: 0 } },
  { seed: 12, sex: "m", wear: "linen", groom: "sidepart", set: { tone: 14, kinlong: 80, kinwide: 0, kinlips: 0, age: 88, full: 25, iris: 88, hairlight: 40, grey: 85, stubble: 20, ruddy: 55 } },
  { seed: 23, sex: "f", wear: "skirt", groom: "bob", set: { tone: 38, warm: 25, kinwide: 90, kinlong: 0, kinlips: 0, innerfold: 60, age: 30, full: 20, iris: 8, hairlight: 2, hairred: 0, grey: 0, freckles: 0, ruddy: 0 } },
  { seed: 34, sex: "m", wear: "tee", groom: "curls", set: { tone: 64, warm: 20, kinlips: 40, kinlong: 45, kinwide: 0, age: 12, full: -35, iris: 14, hairlight: 6, hairred: 0, grey: 0, stubble: 75, ruddy: 0 } },
  { seed: 45, sex: "f", wear: "tank", groom: "ponytail", set: { tone: 5, kinlong: 60, kinwide: 0, kinlips: 0, age: 8, full: 35, iris: 68, hairlight: 62, hairred: 95, freckles: 60, freckledark: 50, ruddy: 45, grey: 0, lipred: 0 } },
  { seed: 56, sex: "m", wear: "shirt", groom: "buzz", set: { tone: 92, warm: 5, kinlips: 80, kinlong: 0, kinwide: 0, age: 55, full: 55, iris: 4, hairlight: 2, hairred: 0, grey: 30, stubble: -50, freckles: 0, ruddy: 0 } },
  { seed: 67, sex: "f", wear: "dress", groom: "bun", set: { tone: 56, warm: 25, kinlong: 65, kinwide: 20, kinlips: 0, age: 85, full: 10, iris: 18, hairlight: 14, grey: 80, hairred: 0, freckles: 0, ruddy: 0, lipred: 45, liphue: 30 } },
  { seed: 78, sex: "m", wear: "gym", groom: "crop", set: { tone: 46, warm: 30, kinwide: 85, kinlong: 0, kinlips: 0, innerfold: 40, age: 22, full: -20, iris: 10, hairlight: 2, hairred: 0, grey: 0, stubble: -30, freckles: 0, ruddy: 0 } },
];
console.log(JSON.stringify(who.map((w) => { const f = surprise(w.seed, w.sex); for (const [k, x] of Object.entries(w.set)) put(f, k, x); return { text: write(f), wear: w.wear, groom: w.groom }; })));
