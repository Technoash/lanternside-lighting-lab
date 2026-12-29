// Every kind of surface with a painter of its own is told from the others by one number. Weapons and boats once had the
// same one, and the boats came out in the weapons' colours: nothing failed, it was only wrong to look at.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".ts") ? [join(dir, e.name)] : []));
const text = files("src").map((f) => readFileSync(f, "utf8"));

test("no two kinds of surface share a number", () => {
  const used = new Set<string>(), value = new Map<string, number>(), ranges: [string, string][] = [];
  for (const t of text) {
    for (const m of t.matchAll(/\bmore (?:==|!=|>=|<=) \$\{([A-Z_]+)\}/g)) used.add(m[1]!);
    for (const m of t.matchAll(/\bmore >= \$\{([A-Z_]+)\} && more <= \$\{([A-Z_]+)\}/g)) ranges.push([m[1]!, m[2]!]);
    for (const m of t.matchAll(/export const ((?:[A-Z_]+ = \d+(?:, )?)+);/g)) for (const n of m[1]!.matchAll(/([A-Z_]+) = (\d+)/g)) value.set(n[1]!, Number(n[2]));
  }
  for (const name of ["BOAT", "ARMS", "CAR_SIDE", "CRAFT_HULL"]) assert.ok(used.has(name), `${name} was not found: has the way it is written changed?`);
  const whose = new Map<number, string>();
  for (const name of used) { const n = value.get(name); assert.ok(n !== undefined, `${name} has no number`); assert.equal(whose.get(n), undefined, `${name} and ${whose.get(n)} are both ${n}`); whose.set(n, name); }
  for (const [a, b] of ranges) for (const [n, name] of whose) if (n > value.get(a)! && n < value.get(b)!) assert.equal(name.split("_")[0], a.split("_")[0], `${name} (${n}) lies between ${a} and ${b}`);
});
