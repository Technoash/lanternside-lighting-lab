// One of the lab's web workers, run as a Node thread.
import { parentPort, workerData } from "node:worker_threads";
const g = globalThis; g.self = g; g.location = new URL("http://lab/"); g.postMessage = (d, t) => parentPort.postMessage(d, Array.isArray(t) ? t : t?.transfer);
g.fetch = async (u) => { const { readFileSync } = await import("node:fs"), { default: path } = await import("node:path"); const at = path.normalize(path.join(process.env.LAB_FILES, decodeURIComponent(new URL(String(u), "http://lab/").pathname))); if (!at.startsWith(process.env.LAB_FILES)) throw new Error("outside"); return new Response(readFileSync(at)); };
const heard = []; g.addEventListener = (k, f) => { if (k === "message") heard.push(f); }; parentPort.on("message", (data) => { g.onmessage?.({ data }); for (const f of heard) f({ data }); });
const early = []; const keep = (d) => early.push(d); parentPort.on("message", keep); await import(workerData.file); parentPort.off("message", keep);
