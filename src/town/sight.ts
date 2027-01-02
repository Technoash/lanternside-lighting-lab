// The lists of what can be seen (lists.ts), as the game asks them: fetched a square at a time, and each block and prop they name given a number.
// A place's list is joined with those of the places beside it. Where there is no list the answer is null, and all is drawn, as by distance.
import { blockOf } from "./blocks.js";
import { type Index, read, suits, unsqueeze } from "./lists.js";
import type { Manifest } from "./types.js";

/** What a list could name and none does: never on, so not drawn. */ const UNLISTED = 0x40000000;
/** Seconds ahead that are looked at, nearest first. */ const AHEAD = [0.5, 1, 2, 3];
export class Sight {
  private index: Index | null = null; private readonly squares = new Map<string, Map<number, Int32Array> | "coming">();
  /** A tile's blocks, by the number of the block. */ private readonly blocks = new Map<string, Map<number, number>>(); private next = 0;
  /** Tiles that are no longer as they were when the lists were made. */ private readonly stale = new Set<string>(); /** Those the lists were made from. */ private readonly made = new Set<string>(); private waiting = false; /** The last answer, and what it was for. */ private key = ""; private answer: { now: Set<number>; soon: Set<number> } | null = null;
  /** Goes up when a square arrives. */ version = 0;
  constructor(private readonly manifest: Pick<Manifest, "protos" | "tiles">, private readonly url: (path: string) => string) {
    void this.open().catch(() => { /* No lists: everything is drawn by distance. */ });
  }
  private async open(): Promise<void> {
    const r = await fetch(this.url("sight/index.json")); if (!r.ok) return; const x = (await r.json()) as Index; if (!suits(x, this.manifest)) return;
    const hash = new Map(this.manifest.tiles.map((t) => [t.name, t.hash])); for (const [name, h] of x.tiles) this.made.add(name); for (const [name, h] of x.tiles) if (hash.get(name) !== h) this.stale.add(name); this.index = x;
  }
  /** How many tiles are not as the lists were made from. */ get spoilt(): number { return this.stale.size; }
  /** A tile that has had something added. */ spoil(tile: string): void { this.stale.add(tile); }
  /** The number of a block of a tile (a prop's is below zero); undefined where the lists cannot say, and it is drawn. */
  block(tile: string, no: number): number | undefined { return this.stale.has(tile) || !this.made.has(tile) ? undefined : (this.blocks.get(tile)?.get(no) ?? UNLISTED); }
  static prop(i: number): number { return -i - 1; }
  private square(name: string): Map<number, Int32Array> | null {
    const s = this.squares.get(name); if (s) return s === "coming" ? null : s; const file = this.index!.files[name]; if (!file) return null; this.squares.set(name, "coming");
    void (async () => {
      const r = await fetch(this.url(`sight/${file}`)); if (!r.ok) return; const l = read(await unsqueeze(new Uint8Array(await r.arrayBuffer())));
      const ids = Int32Array.from({ length: l.block.length + l.prop.length }, (_, i) => {
        if (i >= l.block.length) return Sight.prop(l.prop[i - l.block.length]!);
        const tile = this.index!.tiles[l.tile[i]!]![0]; let m = this.blocks.get(tile); if (!m) this.blocks.set(tile, (m = new Map())); let id = m.get(l.block[i]!); if (id === undefined) m.set(l.block[i]!, (id = this.next++)); return id;
      });
      const places = new Map<number, Int32Array>(); for (let c = 0; c + 1 < l.start.length; c++) places.set(blockOf(l.cells[c * 3]!, l.cells[c * 3 + 1]!, l.cells[c * 3 + 2]!), Int32Array.from(l.things.subarray(l.start[c]!, l.start[c + 1]!), (t) => ids[t]!));
      this.squares.set(name, places); this.version++;
    })().catch((e: Error) => console.error("sight:", e.message));
    return null;
  }
  private place(i: number, j: number, k: number): Int32Array | undefined {
    const { cell, square } = this.index!; const name = `${Math.floor((i * cell[0]!) / square)}_${Math.floor((k * cell[2]!) / square)}`, s = this.square(name); if (!s && this.index!.files[name]) this.waiting = true; /* not here yet */ return s?.get(blockOf(i, j, k));
  }
  private joined(x: number, y: number, z: number, into: Set<number>): boolean {
    const c = this.index!.cell, i = Math.floor(x / c[0]!), j = Math.floor(y / c[1]!), k = Math.floor(z / c[2]!); this.waiting = false; const own = this.place(i, j, k);
    for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++) { const l = this.place(i + dx, j + dy, k + dz); if (l) for (const t of l) into.add(t); }
    return !!own && !this.waiting;
  }
  /** What can be seen from about here, and from where the eye is going; null where there is no list to go by. */
  from(x: number, y: number, z: number, vx: number, vy: number, vz: number): { now: Set<number>; soon: Set<number> } | null {
    if (!this.index) return null;
    // The same places give the same answer, until a square arrives or a tile is spoilt.
    const c = this.index.cell, moving = Math.hypot(vx, vy, vz) > 0.5, at = (t: number): string => `${Math.floor((x + vx * t) / c[0]!)},${Math.floor((y + vy * t) / c[1]!)},${Math.floor((z + vz * t) / c[2]!)}`, key = `${this.version};${this.stale.size};${at(0)};${moving ? AHEAD.map(at).join(";") : ""}`;
    if (key === this.key) return this.answer; this.key = key; this.answer = null; const now = new Set<number>(), soon = new Set<number>(); if (!this.joined(x, y, z, now)) return null;
    if (moving) for (const t of AHEAD) this.joined(x + vx * t, y + vy * t, z + vz * t, soon);
    return (this.answer = { now, soon });
  }
}
