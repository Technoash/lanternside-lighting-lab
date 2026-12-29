// What every kind of craft says about itself: its pieces, where people sit and hold on, its lamps, and what the physics needs.
import type * as THREE from "three";
import type { Hull } from "./hull.js";
import type { Piece, V } from "./build.js";
export type Kind = "launch" | "ski" | "canoe" | "kayak" | "dinghy" | "inflatable" | "cruiser" | "sail" | "workboat";
/** A see-through pane: its corners, in order. */ export type Pane = V[];
export interface Seat { /** Between the hip joints. */ hip: V; /** Which way they face, from the bow. */ face: number; /** How the body sits: on a seat, astride, kneeling, or standing. */ how: "sit" | "astride" | "kneel" | "stand"; feet: [V, V]; /** Leaning forward from upright. */ lean: number }
/** Something held: where the middle of the grip is, the way it runs (toward the thumb), and the way the back of the hand faces. */ export interface Grip { at: V; along: V; out: V; /** The piece it is on. */ on: string }
export interface Thrust { /** Where it pushes. */ at: V; /** Most of it, newtons. */ most: number; /** And backward. */ back: number; /** The speed at which it pushes no more. */ top: number; /** How far it swings, radians. */ swing: number; kind: "prop" | "jet" | "paddle" }
export interface Handling { mass: number; /** Middle of its weight, with whoever sits in it. */ centre: V; /** Radii of gyration: pitch, yaw, roll. */ spin: V; thrust: Thrust; /** Rolls right over, and is put right again by hand. */ capsizes: boolean; /** Side area above the water and its middle: wind. */ wind: { area: number; at: V }; /** Leans into a turn, radians at full tilt. */ bank: number; /** Drags against going ahead. */ slip: number; /** How hard it is to push sideways. */ keel: number }
export interface Lamp { at: V; colour: [number, number, number]; power: number; /** Only shows this way, if it is not all round. */ to?: V; cone?: number }
export interface Craft { kind: Kind; name: string; hull: Hull; pieces: Record<string, { piece: Piece; at: V }>; panes: Pane[]; lamps: Lamp[]; seats: Seat[]; grips: [Grip, Grip] | null; ride: Handling; /** Where lines are made fast. */ cleats: V[]; /** Where somebody steps in from: beside it, and the first place their foot goes. */ step: { from: V; onto: V }; /** What stands in the way of people: low and high corners. */ boxes: [V, V][]; paint: [number, number, number]; /** The water cannot come in: no need to keep the sea out of it. */ decked?: boolean; far?: number; /** How far the wheel or the bars lean back from lying flat, radians. */ rake?: number }
export type Made3 = THREE.BufferGeometry;
