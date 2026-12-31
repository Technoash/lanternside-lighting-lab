// L4. Two sets of joints on the game's own body, side by side: what was recorded and what the body with weight did with it
// (written by learned-movement/py/l4_show.py). Seen from the side, the camera still. No graphics card.
//   node node_modules/.cache/show.mjs <shown.json> <out.mp4 | out.png>
import fs from "node:fs"; import { spawnSync } from "node:child_process";
import { Look, person, sheet, Skin, v3, Yard } from "../yard.js";
import { type Body, Frames, N, type Take } from "./clips.js";
const [file, out = "shown.mp4"] = process.argv.slice(2), d = JSON.parse(fs.readFileSync(file!, "utf8")) as { sex: "f" | "m"; ref: { local: number[][]; root: number[][] }; sim: { local: number[][]; root: number[][] } };
const yard = new Yard(), p = await person(d.sex, yard), sole = p.body.head.sole, body: Body = { sex: d.sex, joints: p.body.head.skeleton as never, toes: [sole[0]![1]!, sole[1]![1]!], heels: [sole[0]![0]!, sole[1]![0]!] }, skin = new Skin(p), F = new Frames(body);
const takeOf = (s: { local: number[][]; root: number[][] }): Take => ({ name: "", kind: "jump", made: false, n: s.local.length, local: new Float32Array(s.local.flat()), root: new Float32Array(s.root.flat()), feet: new Uint8Array(s.local.length) });
const A = takeOf(d.ref), B = takeOf(d.sim), W = 360, H = 400, look = new Look(W, H, yard.touch), n = Math.max(A.n, B.n), mid = v3(A.root[0]!, 1.1, (A.root[2]! + A.root[(A.n - 1) * 4 + 2]!) / 2);
const draw = (t: Take, i: number): Uint8Array => { F.at(t, Math.min(i, t.n - 1)); const S = body.joints; for (let b = 0; b < N; b++) { const a = S[b]!.at; p.bones[b]!.compose(F.J[b]!.clone().sub(v3(a[0], a[1], a[2]).applyQuaternion(F.Q[b]!)), F.Q[b]!, v3(1, 1, 1)); } look.aim(mid.clone().add(v3(5.2, 0.2, 0)), mid, 3.0); return look.frame(skin).slice(); };
if (out.endsWith(".png")) { const shots: Uint8Array[] = [], many = 12; for (const t of [A, B]) for (let k = 0; k < many; k++) shots.push(draw(t, Math.round((k / (many - 1)) * (n - 1)))); sheet(out, shots, W, H, many); }
else { const raw = `${out}.rgb`, fd = fs.openSync(raw, "w"), row = new Uint8Array(W * 2 * H * 3); for (let i = 0; i < n; i++) { const a = draw(A, i), b = draw(B, i); for (let y = 0; y < H; y++) { row.set(a.subarray(y * W * 3, (y + 1) * W * 3), y * W * 6); row.set(b.subarray(y * W * 3, (y + 1) * W * 3), y * W * 6 + W * 3); } for (let k = 0; k < 2; k++) fs.writeSync(fd, row); /* half speed: a jump is over in a second */ }
  fs.closeSync(fd); const k = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W * 2}x${H}`, "-r", "30", "-i", raw, "-vf", "drawtext=text='recorded':x=12:y=12:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.5,drawtext=text='the body with weight (half speed)':x=372:y=12:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.5", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "28", out]); if (k.status !== 0) console.log(String(k.stderr)); fs.unlinkSync(raw); }
console.log(out, n, "frames");
