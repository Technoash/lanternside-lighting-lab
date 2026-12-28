import * as THREE from "three";
import { openGpu } from "../engine/gpu/device.js";
import { Viewer } from "../engine/viewer.js";
import { ProbeCache } from "../engine/lighting/probes.js";
import { leafTexture } from "../town/details.js";
import { makeCar } from "../town/car.js";
import { Face } from "../town/face.js";
import { CHAT, Speaker } from "../town/speech.js";
import { library } from "../town/motion.js";
import { bodies, heads, Person } from "../town/person.js";
import { Town, type Mode } from "../town/town.js";
import type { Manifest } from "../town/types.js";
import { Controls, type Move } from "./controls.js";
import { benchmark } from "./bench.js";
import { Car, Traffic } from "./vehicles.js";
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const say = (t: string): void => { $("load").textContent = t; };
const DOWN = new THREE.Vector3(0, -1, 0);

/** How far below the eyes the longest hair can get, blown about. */
const REACH = new THREE.Vector3(0.42, 0.72, 0.42);
async function start(): Promise<void> {
  say("Fetching the town…");
  const res = await fetch(new URL("town/town.json", document.baseURI)); if (!res.ok) throw new Error(`The town file did not load (${res.status}).`);
  const manifest = (await res.json()) as Manifest, gpu = await openGpu(), v = new Viewer($("stage"), manifest.lamps, leafTexture(), typeof gpu === "string" ? null : gpu), gl = v.renderer.getContext();
  const town = new Town(manifest, v.rays, v.surface, v.glassMaterial, Math.min(16, v.renderer.capabilities.getMaxAnisotropy()), () => new Worker(new URL("../town/tile.worker.ts", import.meta.url), { type: "module" }));
  v.roots.keep(town.root); v.addGlass(town.glass); town.onChange = (a, b) => v.probes.touch(a, b);
  // The creek, the ponds and the sea.
  const water = town.material("water"); for (const w of manifest.water) { const s = new THREE.Shape(); for (let i = 0; i < w.pts.length; i += 2) { const x = Math.max(-1500, Math.min(1500, w.pts[i]!)), z = w.pts[i + 1]!; if (i) s.lineTo(x, -z); else s.moveTo(x, -z); } const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(g.getAttribute("position").count * 4).fill(255), 4, true)); const m = new THREE.Mesh(g, water[v.settings.mode]); m.position.set(...(w.at as [number, number, number])); m.updateMatrixWorld(); m.userData.pair = water; m.receiveShadow = true; town.root.add(m); (town as unknown as { drawn: Set<THREE.Mesh> }).drawn.add(m); }

  const parts = makeCar(), placed = { body: v.rays.place(parts.bodyRays.structure, parts.bodyRays.quant)!, wheel: v.rays.place(parts.wheelRays.structure, parts.wheelRays.quant)! };
  const car = new Car(v, parts, placed, new THREE.Color().setRGB(0.55, 0.035, 0.03)), cars = [car], roads = manifest.roads.filter((r) => r.line.length > 40).sort((a, b) => b.line.length - a.line.length), traffic = new Traffic(roads.map((r) => r.line));
  [[0.03, 0.12, 0.3], [0.6, 0.6, 0.58], [0.04, 0.05, 0.05], [0.5, 0.36, 0.05], [0.1, 0.22, 0.12], [0.35, 0.36, 0.38]].forEach((c, i) => { const x = new Car(v, parts, placed, new THREE.Color().setRGB(c[0]!, c[1]!, c[2]!)); cars.push(x); traffic.add(x, i, 60 + i * 55, 8 + (i % 3) * 2, i % 2 === 1); });
  for (const c of cars) v.roots.keep(c.root);
  const controls = new Controls(v.renderer.domElement); let hour = 16.4, speed = 0, paused = false;

  const ground = (x: number, z: number, from = 90): number => { const h = town.cast(new THREE.Vector3(x, from, z), DOWN, 200); return h ? from - h.distance : 5; };
  const room = (name: string): (() => boolean) => () => {
    // Stand under one of the building's ceiling lights, facing the longest view.
    const b = manifest.buildings.find((x) => x.name === name)!, r = b.rect!, cx = (r[0]! + r[1]!) / 2, cz = (r[2]! + r[3]!) / 2; let best: { p: THREE.Vector3; yaw: number; score: number } | null = null;
    for (const l of manifest.lamps) { if (!l.inside || l.at[0]! < r[0]! || l.at[0]! > r[1]! || l.at[2]! < r[2]! || l.at[2]! > r[3]! || l.at[1]! > b.baseY + 5) continue; const top = new THREE.Vector3(l.at[0], l.at[1]! - 0.25, l.at[2]), g = town.cast(top, DOWN, 6); if (!g || g.distance < 1.9) continue; const p = top.clone(); p.y -= g.distance - 1.62; let near = 9, far = 0, yaw = 0; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, h = town.cast(p, new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)), 14), d = h?.distance ?? 14; near = Math.min(near, d); if (d > far) { far = d; yaw = a; } } const score = near * 3 + far - Math.hypot(p.x - cx, p.z - cz) * 0.05; if (!best || score > best.score) best = { p, yaw, score }; }
    if (!best) return false; v.camera.position.copy(best.p); controls.yaw = best.yaw; controls.pitch = -0.1; move("walk"); return true;
  };
  const stand = (x: number, z: number, tx: number, tz: number, h?: number, pitch = -0.03): (() => boolean) => () => { v.camera.position.set(x, ground(x, z) + 1.66, z); controls.yaw = Math.atan2(-(tx - x), -(tz - z)); controls.pitch = pitch; move("walk"); if (h !== undefined) setHour(h); return true; };
  const park = (): boolean => { const [x, z] = [11.75, 224.48]; car.root.position.set(x, ground(x, z), z); car.heading = Math.atan2(-(12.49 - x), -(229.42 - z)) + Math.PI; car.speed = 0; car.settle(town, 1); move("drive"); return true; };
  // Off to one side of a face, and how far. They go back to where they stand first.
  const portrait = (k: number, off: number, away: number): boolean => { const p = people[k]; if (!p) return false; home(); const a = p.yaw + off; v.camera.position.set(p.eyes.x + Math.sin(a) * away, p.eyes.y - 0.03, p.eyes.z + Math.cos(a) * away); controls.yaw = a; controls.pitch = -0.02; move("fly"); extra("person", true); return true; };
  const meet = (): boolean => { if (people.length < 2) return false; home(); const h = people[0]!.at.clone().add(people[1]!.at).multiplyScalar(0.5), a = facings[0]! - 0.02; v.camera.position.set(h.x + Math.sin(a) * 2.5, h.y + 1.35, h.z + Math.cos(a) * 2.5); controls.yaw = a; controls.pitch = -0.13; move("fly"); extra("person", true); return true; };
  const places: Record<string, () => boolean> = {
    "The people": meet, "Her, close": () => portrait(0, -0.3, 0.66), "Him, close": () => portrait(1, 0.35, 0.68),     "The car": park, "High Street": stand(-150, 78, -100, 76.4), "The Anchor pub": room("The Anchor"), "Copper Kettle café": room("Copper Kettle"), "The mall": () => { v.camera.position.set(-28, 18.7, -115); controls.yaw = 1.57; controls.pitch = -0.1; move("walk"); return town.cast(v.camera.position, DOWN, 6) !== null; }, "Library": room("Merrowport Library"), "Over the town": () => { v.camera.position.set(60, 95, 330); controls.yaw = 0.45; controls.pitch = -0.38; move("fly"); return true; },
  };
  const near: Record<string, [number, number]> = { "The people": [24.2, 214], "Her, close": [24.2, 214], "Him, close": [24.2, 214], "The car": [12, 224], "High Street": [-150, 78], "The Anchor pub": [-174, 192], "Copper Kettle café": [-39, 69], "The mall": [-28, -115], Library: [-95, 108], "Over the town": [60, 330] };
  let going = 0; const go = async (name: string): Promise<void> => { const id = ++going, at = near[name]!; v.camera.position.set(at[0], 20, at[1]); controls.cut(); const tile = `${String.fromCharCode(65 + Math.floor((at[0] + 400) / 100))}${Math.floor((at[1] + 400) / 100) + 1}`; while (!town.tiles.has(tile) && id === going) { town.stream(v.camera.position); await new Promise((r) => setTimeout(r, 60)); } // A big building spans tiles: its lamp may be in one that has come and its floor in one that hasn't.
    let there = false; for (let i = 0; i < 400 && id === going && !(there = places[name]!()); i++) { v.camera.position.set(at[0], 20, at[1]); town.stream(v.camera.position); await new Promise((r) => setTimeout(r, 60)); }
    if (id !== going) return; if (!there) note("That room isn't open in this build."); controls.cut(); v.reset(); };
  const note = (t: string): void => { $("note").textContent = t; $("note").hidden = !t; if (t) setTimeout(() => { if ($("note").textContent === t) $("note").hidden = true; }, 5000); };
  const press = (box: string, value: string): void => { for (const b of $(box).querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.value === value)); };
  function move(m: Move): void { controls.mode = m; controls.cut(); press("move", m); }
  function setHour(h: number): void { hour = ((h % 24) + 24) % 24; $<HTMLInputElement>("hour").value = String(hour); const m = Math.floor((hour % 1) * 60); $("clock").textContent = `${String(Math.floor(hour)).padStart(2, "0")}:${String(m).padStart(2, "0")}`; }
  const bounds = new THREE.Box3(new THREE.Vector3(-420, -10, -420), new THREE.Vector3(420, 100, 420));
  const setMode = (m: Mode): void => { town.setMode(m); for (const c of cars) c.setMode(m); v.setMode(m, bounds); showPerson(); press("mode", m); $("detail").hidden = m === "maps"; };
  // "game": 67%, and never more than 1.2 million pixels.
  const setScale = (s: number | "game"): void => { v.settings.scale = s === "game" ? 0.67 : s; v.settings.cap = s === "game" ? 1.2e6 : 0; v.resize(); press("scale", String(s)); };
  // Two people by the road, facing the camera's place for them. They are for WebGPU alone: hair and faces are moved on the card.
  const people: Person[] = [], faces: Face[] = [], speakers: Speaker[] = [], facings = [-0.75, -0.95], spots = [new THREE.Vector3(24.2, 0, 214), new THREE.Vector3(24.75, 0, 214.52)]; const showPerson = (): void => { for (const p of people) p.root.visible = v.settings.person && v.settings.backend === "webgpu" && v.settings.mode === "rays"; };
  const home = (): void => { people.forEach((p, k) => { p.place(spots[k]!, facings[k]!); p.step(0, { x: 0, y: 0 }); }); v.jump = true; };
  /** Somebody changes clothes or hair: whatever is new is loaded, then both go to the card as one lot. */
  const dress = async (k: number, what: "wear" | "groom", name: string): Promise<void> => { await people[k]![what](name); const x = v.gpu!; if (what === "wear") { x.people.set(bodies(people)); people[k]!.step(0, { x: 0, y: 0 }); } else await x.extras.setHair(heads(people[0]!.hair, people[1]!.hair)); showPerson(); v.jump = true; press(`${what}${k}`, name); };
  for (const k of [0, 1]) for (const what of ["wear", "groom"] as const) $(`${what}${k}`).addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button"); if (b && people[k]) void dress(k, what, b.value).catch((x: Error) => note(`That did not load: ${x.message}`)); });
  const extra = (n: string, on: boolean): void => { const s = v.settings; if (n === "haze") s.haze = on ? 0.0014 : 0; if (n === "camera") s.camera = on; if (n === "glow") s.glow = on ? 0.09 : 0; if (n === "wet") { s.wet = on ? 1 : 0; v.reset(); } if (n === "person") { s.person = on; showPerson(); v.reset(); } $("extras").querySelector(`[value=${n}]`)!.setAttribute("aria-pressed", String(on)); };
  const setBackend = (b: string): void => { v.settings.backend = b === "webgpu" && v.gpu ? "webgpu" : "webgl"; press("backend", v.settings.backend); $("glonly").hidden = v.settings.backend === "webgpu"; $("smart").hidden = $("film").hidden = $("talk").hidden = v.settings.backend !== "webgpu"; showPerson(); setRate(v.settings.smart ? "smart" : v.settings.bounceRate); };
  // "smart": every kind of ray, not only the bounce, goes where the light has not settled. WebGL has no way to make that list, so there it is a quarter.
  const setRate = (r: number | "smart"): void => { v.settings.smart = r === "smart"; v.settings.bounceRate = r === "smart" ? 4 : (r as 1 | 2 | 4); v.reset(); press("rate", r === "smart" && v.settings.backend === "webgl" ? "4" : String(r)); };
  const setUpscaler = (u: string): void => { v.settings.upscaler = u as "fsr3" | "simple"; v.reset(); press("upscaler", u); };
  const wire = (box: string, f: (value: string) => void): void => { $(box).addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button"); if (b) f(b.value); }); };
  $("places").innerHTML = Object.keys(places).map((n) => `<button value="${n}">${n}</button>`).join("");
  wire("mode", (x) => setMode(x as Mode)); wire("upscaler", setUpscaler); wire("scale", (x) => setScale(x === "game" ? x : Number(x))); wire("backend", setBackend); wire("extras", (x) => extra(x, $("extras").querySelector(`[value=${x}]`)!.getAttribute("aria-pressed") !== "true")); wire("wind", (x) => { v.settings.wind = Number(x); press("wind", x); }); wire("hair", (x) => { v.settings.hair = x.split(",").map(Number) as [number, number, number]; press("hair", x); }); wire("rate", (x) => setRate(x === "smart" ? x : Number(x))); wire("move", (x) => { const who = people[x === "her" ? 0 : x === "him" ? 1 : -1]; if (who) { extra("person", true); controls.yaw = who.yaw + Math.PI; controls.pitch = -0.12; } if (x === "walk" && controls.mode === "drive") { v.camera.position.copy(car.root.position).add(new THREE.Vector3(Math.cos(car.heading) * -1.9, 1.7, Math.sin(car.heading) * 1.9)); controls.yaw = car.heading; } move(x as Move); }); wire("places", (x) => void go(x)); wire("speed", (x) => { speed = Number(x); press("speed", x); }); $("hour").addEventListener("input", (e) => setHour(Number((e.target as HTMLInputElement).value)));
  $("view").addEventListener("change", (e) => { v.settings.view = Number((e.target as HTMLSelectElement).value); v.reset(); });
  $("block").addEventListener("click", async () => { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(v.camera.quaternion).setY(0).normalize(), p = v.camera.position.clone().addScaledVector(d, 24), y = ground(p.x, p.z, v.camera.position.y + 1), t0 = performance.now(); const n = await town.addBlock({ min: [p.x - 4, y - 0.5, p.z - 4], max: [p.x + 4, y + 14, p.z + 4] }); note(n ? `Tile ${n} changed: rebuilt off the main thread in ${Math.round(performance.now() - t0)} ms.` : "That ground isn't loaded yet."); });
  $("clear").addEventListener("click", () => void town.clearBlocks()); $("hide").addEventListener("click", () => { const p = $("panel"), shut = p.classList.toggle("shut"); $("hide").textContent = shut ? "Show controls" : "Hide controls"; $("hide").setAttribute("aria-expanded", String(!shut)); });
  for (const b of document.querySelectorAll<HTMLButtonElement>("#pad button")) { b.addEventListener("pointerdown", (e) => { e.preventDefault(); controls.keys.add(b.value); }); for (const t of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(t, () => controls.keys.delete(b.value)); }

  // Talking: one line for one of them, or a chat between the two, turned half toward each other.
  let chatting = 0; const quiet = (): void => { chatting++; speakers.forEach((s) => s.stop()); faces.forEach((f) => (f.regard = null)); };
  const speak = async (k: number, text: string): Promise<void> => { const s = speakers[k]; if (!s || !text.trim()) return; quiet(); extra("person", true); note(text); await s.say(text); };
  const chat = async (): Promise<void> => { if (speakers.length < 2) return; quiet(); const mine = chatting; if (!faces.some((_, k) => people[k]!.at.distanceTo(v.camera.position) < 6)) await go("The people"); extra("person", true); people.forEach((p, k) => { p.place(spots[k]!, facings[k]! + (k ? -0.55 : 0.55)); faces[k]!.regard = people[1 - k]!.eyes; }); v.jump = true; for (const [k, text] of CHAT) { if (chatting !== mine) return; note(text); await speakers[k]!.say(text); await new Promise((r) => setTimeout(r, 260)); } if (chatting === mine) quiet(); };
  $("words").addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") void speak(controls.mode === "him" ? 1 : 0, ($("words") as HTMLInputElement).value); }); $("words").addEventListener("keyup", (e) => e.stopPropagation());
  $("talk").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button"); if (!b) return; if (b.value === "chat") void chat(); else if (b.value === "stop") quiet(); else void speak(Number(b.value), ($("words") as HTMLInputElement).value || (b.value === "0" ? "Hello! I'm not much of a talker yet, but I'm working on it." : "Good to see you. Lovely evening for a walk, isn't it?")); });

  const tick = (dt: number, first = false): void => {
    if (speed && !paused) setHour(hour + (dt * speed) / 60); v.setTime(hour); controls.update(dt, v.camera, car, town); if (people.length) { controls.act(dt, v.camera, people, town); faces.forEach((f, k) => { speakers[k]!.step(dt); f.step(dt, v.camera.position, v.faces); people[k]!.body.head.eyes.forEach((e, i) => v.faces.set(e, 48 + (k * 2 + i) * 4)); }); const x = v.gpu!.extras; x.min.setScalar(1e9); x.max.setScalar(-1e9); people.forEach((p, k) => { p.step(dt, faces[k]!.gaze); p.write(v.bones); v.heads.set(p.bones[4]!.elements, k * 16); x.min.min(p.eyes); x.max.max(p.eyes); }); x.min.sub(REACH); x.max.addScalar(0.32); } v.dt = Math.min(1 / 30, Math.max(1 / 240, dt || 1 / 60)); traffic.step(dt, town);
    const on = v.day.lightsOn; for (const c of cars) { c.lights = on; c.pose(0); c.commit(first); } v.rays.updateMovers(people.flatMap((p) => p.instances()).concat(cars.filter((c) => c.root.position.distanceTo(v.camera.position) < 260).flatMap((c) => c.instances())));
    v.lights.setDynamic([...cars].sort((a, b) => a.root.position.distanceTo(v.camera.position) - b.root.position.distanceTo(v.camera.position)).slice(0, 4).flatMap((c) => c.beams())); town.stream(v.camera.position); town.cullProps(v.camera.position);
  };
  say("Placing trees and street furniture…"); setHour(hour); v.setTime(hour); await Promise.all([town.loadProps(), town.loadFar()]);
  say("Building the ground under you…"); v.camera.position.set(12, 8, 224); while (!["E7", "E6", "D7"].every((t) => town.tiles.has(t))) { town.stream(v.camera.position); say(`Loading and building tiles: ${town.progress[0]} ready…`); await new Promise((r) => setTimeout(r, 40)); }
  if (v.gpu) { say("Bringing the people in…"); try { const lib = await library(); for (const k of [0, 1]) { spots[k]!.y = ground(spots[k]!.x, spots[k]!.z, 40); const p = new Person(k, k ? "m" : "f", town, v.rays, lib); await p.wear(k ? "tee" : "tank"); await p.groom(k ? "crop" : "long"); people.push(p); faces.push(new Face(p)); speakers.push(new Speaker(p, faces[k]!)); town.root.add(p.root); } v.gpu.people.set(bodies(people)); await v.gpu.extras.setHair(heads(people[0]!.hair, people[1]!.hair)); home(); press("wear0", "tank"); press("wear1", "tee"); press("groom0", "long"); press("groom1", "crop"); } catch (e) { console.error(e); for (const p of people) town.root.remove(p.root); people.length = faces.length = 0; $("extras").querySelector<HTMLButtonElement>("[value=person]")!.disabled = true; } }
  park(); setMode("rays"); setScale("game"); setUpscaler(v.settings.upscaler); setBackend("webgpu"); setRate("smart"); extra("haze", true); extra("glow", true); extra("camera", true); extra("wet", false); extra("person", people.length > 0); press("wind", "1.6"); press("hair", v.settings.hair.join()); press("speed", "0"); tick(0.016, true); say("Compiling shaders. The first time takes a few seconds…"); await new Promise((r) => setTimeout(r, 30));
  if (v.gpu) try { await v.gpu.ready(); } catch (e) { console.error(e); v.gpu.lost = `Its shaders did not compile here (${(e as Error).message.slice(0, 160)}).`; }
  const noGpu = typeof gpu === "string" ? gpu : v.gpu!.lost; if (noGpu) { setBackend("webgl"); $<HTMLButtonElement>("backend").querySelector("button")!.disabled = true; $("nogpu").textContent = noGpu; $("nogpu").hidden = false; }
  v.render(); const err = gl.getError(); if (err) console.warn("gl", err); $("load").parentElement!.hidden = true; $("panel").hidden = false; if (innerWidth < 640 || innerHeight < 480) $("hide").click();

  let last = performance.now(), ema = 16, shown = 0;
  const loop = (now: number): void => {
    if (paused) { last = now; requestAnimationFrame(loop); return; } const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); ema += (now - last - ema) * 0.06; last = now; tick(dt); v.render();
    if (now - shown > 400) { shown = now; if (v.gpu?.lost && v.settings.backend === "webgpu") { setBackend("webgl"); note("WebGPU stopped, so this is WebGL now. Reload to try again."); } const g = [...v.passTimes.entries()], sum = g.reduce((a, [, b]) => a + b, 0), rs = v.renderSize, [a, b] = town.progress; $("fps").textContent = `${(1000 / ema).toFixed(0)} fps`; $("gpu").textContent = g.length ? `${sum.toFixed(1)} ms GPU` : "GPU timer not offered by this browser"; $("size").textContent = `Drawn ${rs.x}×${rs.y}, shown ${v.renderer.domElement.width}×${v.renderer.domElement.height}`; $("bars").innerHTML = g.map(([n, ms]) => `<div><span>${n}</span><i style="width:${Math.min(100, (ms / 12) * 100)}%"></i><b>${ms.toFixed(1)}</b></div>`).join(""); $("town").textContent = `${a} of ${b} tiles in the rays, ${(v.rays.triangles / 1e6).toFixed(2)}M triangles, ${v.rays.staticInstances.toLocaleString()} placements. ${((v.onGpu ? v.gpu!.world.drawn.triangles : v.renderer.info.render.triangles) / 1e6).toFixed(2)}M drawn in ${v.onGpu ? v.gpu!.world.drawn.calls : v.renderer.info.render.calls} calls. ${ProbeCache.count.toLocaleString()} light probes, ${v.probes.waiting.toLocaleString()} waiting. Tiles built: ${town.built.tiles} (${town.built.cached} from cache), ${Math.round(town.built.ms)} ms in all.`; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  $("bench").addEventListener("click", async () => { paused = true; $("bench").setAttribute("disabled", ""); $("results").hidden = false; const before = { ...v.settings }, h = hour, s = speed; speed = 0;
    try { await benchmark({ v, town, tick, go, setMode, setScale, setHour, setBackend, extra, controls }, $("results")); } catch (e) { $("results").textContent = `The test stopped: ${(e as Error).message}`; } finally { setMode(before.mode); setScale(before.cap ? "game" : before.scale); setUpscaler(before.upscaler); v.settings.split = before.split; v.settings.shared = before.shared; setBackend(before.backend); setRate(before.smart ? "smart" : before.bounceRate); setHour(h); speed = s; $("bench").removeAttribute("disabled"); paused = false; } });
  Object.assign(window, { proto: { v, town, car, controls, go, setMode, setScale, setHour, setUpscaler, setBackend, setRate, extra, people, faces, speakers, speak, chat, dress, home, tick, pause: (p: boolean) => { paused = p; } } });
}
start().catch((e: Error) => { console.error(e); say(`This couldn't start: ${e.message}`); $("load").parentElement!.classList.add("bad"); });
