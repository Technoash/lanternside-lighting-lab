// Real steps to walk up and down, drawn, lit and solid: for the scripts, in the page. window.lay(proto, [rise, tread, up, landing, down]) puts them in front
// of whoever is played, on a flat stretch, and stands them a metre and a half before the first. One step up and a long landing is a kerb.
export const laying = () => {
  /** The nearest open, level stretch: 15 m long eastward, with room beside it for a camera and nothing overhead. */
  window.level = (q, p) => {
    const g = p.ground, V = (x, y, z) => p.at.clone().set(x, y, z), up = V(0, 1, 0), sides = [V(1, 0, 0), V(0, 0, 1), V(0, 0, -1)]; for (let r = 4; r < 90; r += 3) for (let i = 0, n = Math.ceil(r * 2); i < n; i++) {
      const x0 = p.at.x + Math.cos((i / n) * 6.283) * r, z0 = p.at.z + Math.sin((i / n) * 6.283) * r, y0 = g.under(V(x0, 0, z0), p.at.y + 3, 6); if (y0 === null) continue; let ok = true;
      for (let k = 0; ok && k <= 10; k++) for (const z of [-1.3, 0, 1.3]) { const y = g.under(V(x0 + k * 1.5, 0, z0 + z), y0 + 2.5, 5); if (y === null || Math.abs(y - y0) > 0.05) { ok = false; break; } }
      for (let k = 0; ok && k <= 5; k++) { const a = V(x0 + k * 3, y0 + 0.9, z0); if (q.town.cast(a, up, 30) || sides.some((d) => q.town.block(a, d, 3.4))) ok = false; } if (ok) return V(x0, y0, z0); } return null;
  };
  window.lay = async (q, [rise, tread, up, landing, down]) => {
    const p = q.people[q.controls.mode === "him" ? 1 : 0], t = q.town, o = (window.lane ??= window.level(q, p)).clone(), y = p.ground.under(o.clone(), o.y + 3, 12) ?? o.y, boxes = []; o.y = y; let x = o.x + 1.5;
    const box = (long, h) => { boxes.push({ min: [x, y - 0.3, o.z - 1.3], max: [x + long, y + h, o.z + 1.3] }); x += long; }; for (let i = 1; i < up; i++) box(tread, i * rise); box(tread + landing, up * rise); for (let i = up - 1; i > up - down && i > 0; i--) box(tread, i * rise);
    // All at once: a block at a time would build each tile again for every step. Each goes to the tile its middle is in.
    const names = new Set(); for (const b of boxes) { const n = t.nameAt((b.min[0] + b.max[0]) / 2, o.z); names.add(n); t.extras.set(n, [...(t.extras.get(n) ?? []), b]); } for (const n of names) await t.load(t.tiles.get(n).spec);
    p.place(o, Math.PI / 2); q.controls.yaw = q.controls.follow.yaw = Math.PI * 1.5; q.controls.follow.cut(); q.v.jump = true; return { at: o.toArray(), names: [...names] };
  };
};
