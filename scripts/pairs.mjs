// One view of a world set beside ONE photograph of the same kind of thing, taken as nearly as can be from the same
// standing place, height, direction and lens, with the lab's own buttons hidden. Each pair is one small picture: ours on
// the left, the photograph in the middle, the two laid over each other at half strength on the right, and under them
// the name of the photograph, or "no reference" where there is none. It knows nothing of any world or of any
// photograph: views come from a file, and photographs from a folder named when it is run.
//   PORT=<port> WORLD=<world> STILLS=<folder of photographs> node scripts/pairs.mjs <pairs.json> <folder for pictures> [name ...]
//   pairs.json: [{ "name", "eye": [x, y, z], "at": [x, y, z], "fov": degrees (upright), "hour"?, "still"?: "folder/name"
//     (a .jpg under STILLS), "crop"?: [x0, y0, x1, y1] (the part of the photograph to show, 0 to 1), "flip"?: true
//     (the photograph mirrored left to right, where the thing stands the other way round), "says"?: "a line under it" }]
import { chromium } from "playwright"; import fs from "node:fs"; import path from "node:path";
const { PORT = 5180, WORLD = "", STILLS = "" } = process.env, [FILE, OUT, ...ONLY] = process.argv.slice(2); let bad = 0;
if (!FILE || !OUT) { console.log("pairs.mjs <pairs.json> <folder> [name ...]"); process.exit(64); }
const pairs = JSON.parse(fs.readFileSync(FILE, "utf8")).filter((v) => !ONLY.length || ONLY.includes(v.name)); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), page = await b.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(180000);
page.on("pageerror", (e) => { bad++; console.log("FAIL page error:", e.message.slice(0, 300)); });
// The lab reloads itself when one of its files is saved, and then the page has to be made ready again.
const open = async () => {
  await page.goto(`http://localhost:${PORT}/${WORLD ? `#${WORLD}` : ""}`); await page.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
  await page.addStyleTag({ content: "#gear, #panel, #rail, #touch, #note, #results, #fps, #full, #drawer { display: none !important }" });
  await page.evaluate(async () => { const q = proto; q.pause(true); q.setWeather("dry"); window.see = async (v) => { const cam = q.v.camera, eye = cam.position.clone().set(...v.eye), at = cam.position.clone().set(...v.at); q.setHour(v.hour ?? 14); /* Which way they face has to be said: without it their feet are nowhere, and every ray for them goes through the whole world. */ q.people[0].place(eye.clone().setY(eye.y - 1.6), Math.atan2(at.x - eye.x, at.z - eye.z)); /* Nor are they seen: the lens is inside their head. */ q.people[0].root.visible = false; for (let i = 0; i < 100; i++) { /* Two seconds for the eye to open to the room, then no time at all, so that nothing moves while the light gathers. */ q.tick(i < 60 ? 1 / 30 : 0); /* Their hair, which is drawn by itself. */ q.v.gpu?.extras.reach[0]?.makeEmpty(); cam.fov = v.fov ?? 60; cam.updateProjectionMatrix(); cam.position.copy(eye); cam.lookAt(at); cam.updateMatrixWorld(); if (i === 60) q.v.jump = true; q.v.render(); await q.v.finish(); if (i % 8 === 7) await new Promise((r) => setTimeout(r, 30)); } }; });
};
await open();
const data = (buf) => `data:image/jpeg;base64,${buf.toString("base64")}`, sheet = await b.newPage({ viewport: { width: 1200, height: 400 } });
for (const v of pairs) {
  const file = v.still && path.join(STILLS, `${v.still}.jpg`), still = file && fs.existsSync(file) ? fs.readFileSync(file) : null; if (v.still && !still) { bad++; console.log("FAIL no photograph", v.still); }
  // The photograph's own shape (of the part shown) is the shape our view is taken in.
  const [x0, y0, x1, y1] = v.crop ?? [0, 0, 1, 1], size = still ? await sheet.evaluate(async (src) => { const im = new Image(); im.src = src; await im.decode(); return [im.naturalWidth, im.naturalHeight]; }, data(still)) : [16, 9], shape = (size[0] * (x1 - x0)) / (size[1] * (y1 - y0)), W = shape >= 1 ? 1280 : Math.round(900 * shape), H = Math.round(W / shape);
  let ours = null; for (let go = 0; !ours; go++) { try { await page.setViewportSize({ width: W, height: H }); await page.evaluate((v) => see(v), v); ours = await page.screenshot({ type: "jpeg", quality: 90 }); } catch (e) { if (go >= 3) throw e; console.log("     again:", v.name, String(e.message).split("\n")[0].slice(0, 120)); await new Promise((r) => setTimeout(r, 4000)); await open(); } }
  const w = still ? 560 : 840, h = Math.round(w / shape), cut = (id, more = "") => `<div style="position:relative;width:${w}px;height:${h}px;overflow:hidden;${more}"><img src="${data(still)}" style="position:absolute;width:${w / (x1 - x0)}px;left:${(-x0 * w) / (x1 - x0)}px;top:${(-y0 * h) / (y1 - y0)}px;${v.flip ? "transform:scaleX(-1);" : ""}"></div>`;
  await sheet.setViewportSize({ width: still ? 3 * w : w, height: h + 22 });
  await sheet.setContent(`<body style="margin:0;background:#111;color:#ddd;font:12px sans-serif"><div style="display:flex"><img src="${data(ours)}" style="width:${w}px;height:${h}px">${still ? `${cut("s")}<div style="position:relative;width:${w}px;height:${h}px"><img src="${data(ours)}" style="position:absolute;width:${w}px;height:${h}px">${cut("o", "position:absolute;opacity:0.5")}</div>` : ""}</div><div style="padding:3px 8px;white-space:nowrap;overflow:hidden">${v.name}: ours (left)${still ? `, ${v.still}${v.flip ? " (mirrored)" : ""} (middle), both at half strength (right)` : "; no reference"}${v.says ? `. ${v.says}` : ""}</div></body>`);
  await sheet.waitForFunction(() => [...document.images].every((i) => i.complete)); let q = 74, shot = await sheet.screenshot({ type: "jpeg", quality: q }); while (shot.length > 195000 && q > 30) { q -= 8; shot = await sheet.screenshot({ type: "jpeg", quality: q }); }
  fs.writeFileSync(path.join(OUT, `${v.name}.jpg`), shot); console.log("ok   pair", v.name, `${Math.round(shot.length / 1024)} KB`, still ? v.still : "no reference");
}
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 5000))]); process.exit(bad ? 1 : 0);
