// Every face of a wheel and of the well behind it looks outward. One that looks in is not drawn, and what shows instead (the far side of the tyre) can pass for a wheel.
//   npx esbuild scripts/carshape.ts --bundle --platform=node --format=esm --outfile=/tmp/carshape.mjs && node /tmp/carshape.mjs
import * as THREE from "three";
import { makeCar, WHEELS, type CarPart } from "../src/town/car.js";
let wrong = 0, seen = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
/** Calls back with each triangle's middle and which way it looks. */
const each = (parts: CarPart[], f: (mid: THREE.Vector3, n: THREE.Vector3, mat: string) => void): void => { for (const p of parts) { const a = p.geometry.getAttribute("position").array; for (let i = 0; i < a.length; i += 9) { A.fromArray(a, i); B.fromArray(a, i + 3); C.fromArray(a, i + 6); const n = B.clone().sub(A).cross(C.clone().sub(A)); if (n.length() > 1e-9) f(A.clone().add(B).add(C).divideScalar(3), n.normalize(), p.mat); } } };
const say = (ok: boolean, what: string): void => { seen++; if (!ok) { wrong++; if (wrong < 9) console.log("looks in:", what); } };
for (const kind of ["saloon", "hatch", "tall"] as const) {
  const car = makeCar(kind);
  each(car.wheel, (m, n, mat) => { const r = Math.hypot(m.y, m.z), tread = r > 0.216, out = tread ? n.x * Math.sign(m.x) * (Math.abs(m.x) > 0.08 ? 1 : 0) + (n.y * m.y + n.z * m.z) / r : n.x * m.x; if (tread || Math.abs(n.x) > 0.5) say(out > 0, `${kind} wheel, ${mat}, ${r.toFixed(2)} m from the middle`); });
  each(car.body, (m, n, mat) => { if (mat === "car.dark" && Math.abs(Math.abs(m.x) - 0.5) < 1e-3 && Math.abs(n.x) > 0.99 && WHEELS.some((w) => Math.hypot(m.z - w[2], m.y - 0.31) < 0.4)) say(n.x * m.x > 0, `${kind} well`); });
}
console.log(`${seen} faces, ${wrong} looking in`); process.exitCode = wrong ? 1 : 0;
