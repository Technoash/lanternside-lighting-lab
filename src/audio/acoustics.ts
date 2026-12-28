// What the town does to sound on its way. The engine asks, and never knows how the answer was found:
// today a stub, later rays through `town.cast`. What that needs is in docs/AUDIO.md, "Putting rays behind it".
import type { Vec3 } from "./model/math.js";

export interface Path {
  /** 0 clear, 1 nothing gets through but a dull murmur. */ blocked: number;
  /** How far the sound really travels, never less than the straight line. */ metres: number;
  /** Where it seems to come from, such as a doorway. Null is from the thing itself. */ via: Vec3 | null;
}
export interface Room {
  /** For a sound to die away by 60 dB. */ seconds: number; /** 1 is a living room, 2 a hall. */ size: number; /** Hz where the reverb goes dull. */ damping: number;
  /** 0 to 1: how much of what is around you sends sound back. */ enclosed: number;
}
export interface Acoustics {
  /** Once a frame, before anything is asked. Spend a budget of rays here and answer from what is known. */ step(listener: Vec3, now: number): void;
  /** Called every frame for every sound with a place, so it must be cheap. The engine smooths the answer. */ path(id: number, from: Vec3, size: number, listener: Vec3): Path;
  /** That sound has ended. */ forget(id: number): void;
  room(): Room;
}
export const ROOMS: Record<"open" | "street" | "room" | "hall", Room> = {
  open: { seconds: 0.3, size: 1.6, damping: 4000, enclosed: 0.08 }, street: { seconds: 1.1, size: 2, damping: 5000, enclosed: 0.35 }, room: { seconds: 0.45, size: 0.7, damping: 6500, enclosed: 0.9 }, hall: { seconds: 2.6, size: 2.2, damping: 4500, enclosed: 1 },
};
/** One wall for everything and one room, both set by hand. */
export class SetByHand implements Acoustics {
  blocked = 0; place: Room = ROOMS.street;
  step(): void {}
  path(_id: number, from: Vec3, _size: number, to: Vec3): Path { return { blocked: this.blocked, metres: Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z), via: null }; }
  forget(): void {}
  room(): Room { return this.place; }
}
