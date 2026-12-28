// The Carnegie Mellon pronouncing dictionary (npm cmu-pronouncing-dictionary, ISC) as one letter a sound: node tools/words.mjs <its index.js>
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const { dictionary } = await import(pathToFileURL(path.resolve(process.argv[2])).href);
export const SOUNDS = "AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH".split(" ");
const lines = []; for (const [w, p] of Object.entries(dictionary)) { if (!/^[a-z][a-z']*$/.test(w)) continue; lines.push(w + " " + p.split(" ").map((s) => String.fromCharCode(65 + SOUNDS.indexOf(s.replace(/\d/, ""))) + (s.endsWith("1") ? "'" : "")).join("")); }
fs.writeFileSync(path.resolve(import.meta.dirname, "../public/town/words.txt"), lines.join("\n")); console.log(lines.length, "words");
