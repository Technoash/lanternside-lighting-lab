// How large the rays' tables are made: what the town that is loaded says it needs, everything else that can be out at once,
// and room to spare, up to what the card allows and what a link can count. Nothing here is a size chosen by hand for one town.
import { ATLAS_WIDTH, LINK_TEXELS } from "./format.js";

/** Bytes in a row of each table. */
export const ROW = { tri: ATLAS_WIDTH * 8, node: ATLAS_WIDTH * 16, instance: 256 * 64 };
export const NODES_PER_ROW = ATLAS_WIDTH / 2, INSTANCES_PER_ROW = 256, TRIANGLES_PER_ROW = ATLAS_WIDTH / 3;
/** What no card can better: a leaf's link has 26 bits for the texel a triangle starts at, and an instance keeps its root as a float, which is exact up to 2^24. */
export const MOST = { tri: LINK_TEXELS / ATLAS_WIDTH, node: 2 ** 24 / NODES_PER_ROW };
/** Rows for all that isn't the town: every vehicle, boat, aircraft, weapon and animal, the crowd, the police and two people changing clothes take 1,939 and 461 when all are out at once (scripts/room.ts). */
const REST = { tri: 2400, node: 600, things: 4096 };
/** A town can be made again while it stands, with more in it than its list says. */
const SPARE = 1.25;
/** Nodes for each triangle of the town: 0.29 to 0.32 in the towns there are, and never above 0.40 in one thing. */
const NODES_EACH = 0.36;

export interface Need { /** Of the town's tiles and of one of each prop. */ triangles: number; /** Props standing in it. */ things: number; /** Tiles and kinds of props, each of which may leave part of a row empty. */ pieces: number }
export interface Card { /** The longest side of a texture. */ side: number; /** The most bytes a shader can be given in one buffer, or none if there is no such card. */ bytes: number }
export interface Fit { tri: number; node: number; /** Of the node rows, how many the tree over everything that stands still has. */ top: number; instance: number; /** What there is not room for, in words; empty if there is room for all of it. */ short: string[] }
interface Spec { meshes: { i: number[] }[] }
const inside = (s: Spec): number => s.meshes.reduce((n, m) => n + m.i[2]! / 3, 0);
/** What a town needs, by its own list. `held`: how many tiles are ever there at once; the largest are counted. */
export function needOf(m: { tiles: Spec[]; protos: { near: Spec; at: unknown[] }[] }, held: number): Need {
  const tiles = m.tiles.map(inside).sort((a, b) => b - a).slice(0, held);
  return { triangles: Math.ceil([...tiles, ...m.protos.map((p) => inside(p.near))].reduce((n, t) => n + t, 0)), things: m.protos.reduce((n, p) => n + p.at.length, 0), pieces: tiles.length + 1 };
}
const said = (n: number): string => `${(n / 1e6).toFixed(1)} million`;
/** `movers`: places kept for what moves. */
export function fit(need: Need, card: Card, movers: number): Fit {
  const short: string[] = [], things = Math.ceil(need.things * SPARE) + need.pieces + REST.things;
  const cap = (what: string, want: number, most: number, row: number, each: number): number => {
    const bytes = Math.floor(card.bytes / row), rows = Math.min(want, most, card.side, bytes);
    if (rows < want) short.push(`room for ${said(rows * each)} ${what}, and this town may need ${said(want * each)}: ${rows === most ? "a link can count no more" : rows === card.side ? `this card's textures are ${card.side} long at most` : `this card gives a shader ${Math.floor(card.bytes / 1048576)} MB in one piece`}`);
    return rows;
  };
  // The tree over n things has n - 1 nodes, and the tree over the tiles' trees no more than there are tiles.
  const top = Math.ceil((things + need.pieces) / NODES_PER_ROW), rows = (n: number, per: number): number => Math.ceil((n * SPARE) / per) + need.pieces;
  return { tri: cap("triangles", rows(need.triangles, TRIANGLES_PER_ROW) + REST.tri, MOST.tri, ROW.tri, TRIANGLES_PER_ROW), node: cap("boxes", 1 + top + rows(need.triangles * NODES_EACH, NODES_PER_ROW) + REST.node, MOST.node, ROW.node, NODES_PER_ROW), top, instance: cap("things", Math.ceil((things + movers) / INSTANCES_PER_ROW), card.side, ROW.instance, INSTANCES_PER_ROW), short };
}
