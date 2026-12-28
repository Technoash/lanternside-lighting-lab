// Shadow-frustum fitting, at runtime: it needs the finished scene (models load
// asynchronously) and it follows the player. Why, and the texel-based biases:
// docs/engine/rendering.md, "Shadows".

import * as THREE from "three";

/**
 * When the shadow map is re-rendered. `static`: when the player leaves the
 * fitted region, or the sun has turned (`setDirection`), since nothing else
 * moves. `dynamic`: every frame, for a scene with something animated in it
 * (nothing selects it yet).
 */
export type ShadowPolicy = "static" | "dynamic";

export interface ShadowFitOptions {
  /**
   * Half-width of the region kept in shadow around the player, in metres, or
   * `undefined` to cover the whole world. A world smaller than this is covered
   * whole, and then never needs re-fitting.
   */
  focusRadius?: number;
  /** Shadow map resolution, from the quality level. Sets the texel size the focus centre is snapped to. */
  mapSize: number;
  /**
   * How many maps carry a focused sun's shadow, each CASCADE_RATIO times wider
   * than the last; `focusRadius` is the nearest. 1 (the default) is one map.
   */
  cascades?: number;
}

export interface ShadowFitStats {
  /** Shadow-casting directional lights being driven. */
  lights: number;
  /** False when the world fits inside `focusRadius` and is covered whole. */
  focused: boolean;
  /** Half-width of the fitted frustum, in metres. */
  radius: number;
  /** World-space size of one shadow texel, in metres, in the nearest map — the real resolution limit. */
  texelSize: number;
  /** Maps carrying the sun's shadow. */
  cascades: number;
  /** Half-width of the widest, in metres: how far shadows reach. */
  reach: number;
}

/**
 * How far behind the focus region the light sits, so casters outside the region
 * still shadow into it. Approximate: 200 m covers a 120 m tower at the lowest
 * sun any imported map uses (36° up). Overshooting costs depth precision only.
 */
const CASTER_REACH = 200;

/**
 * Depth bias, in shadow texels rather than metres: acne scales with the texel's
 * world size, and texel sizes here span 0.7 to 11.7 cm. One texel, because the
 * normal bias does the real work. `biasFor` converts to three's units, which
 * are a fraction of the shadow camera's depth range.
 */
const DEPTH_BIAS_TEXELS = 1;

/**
 * Normal-offset bias, in shadow texels. It moves the sample point off the
 * surface rather than moving the shadow, so it suppresses acne without
 * detaching shadows from casters. Two texels: one clears a surface at 45° to
 * the light, and every imported map's sun is lower than that.
 */
const NORMAL_BIAS_TEXELS = 2;

/**
 * How far ahead of the camera the region is centred, as a share of its radius:
 * a little in the direction of view on foot, more along the way it is moving
 * at speed, where shadows used to end 37–60 m ahead (docs/design/city-art.md
 * §1.2). Behind a moving car is what nobody looks at.
 */
const WALK_LEAD = 0.15;
const DRIVE_LEAD = 0.5;
/** Speeds, m/s, between which the lead grows from on-foot to driving, and turns from the view toward the motion. */
const LEAD_SPEEDS: readonly [number, number] = [2, 25];
/** A camera faster than this between two frames was placed, not moved: no velocity is learned from it. */
const TELEPORT_SPEED = 150;

/**
 * How far a moving sun may turn before the map is re-rendered: the angle that
 * moves the shadow of a 20 m wall, with the sun 20° up, by this many texels.
 * Coarser maps re-render less often for the same look.
 */
const SUN_STEP_TEXELS = 1.5;
const SUN_STEP_PER_TEXEL = Math.sin((20 * Math.PI) / 180) ** 2 / 20;
/** A turn this large (a clock scrubbed, a light switched to the moon) re-renders at once, whatever the interval. */
const SUN_JUMP = (2 * Math.PI) / 180;
/** The shortest interval between re-renders a turning sun alone asks for, seconds. */
const SUN_INTERVAL = 0.1;

/** One authored sun: the direction it must not lose, and the cascades that carry its shadow. */
interface Tracked {
  /** The authored light: the nearest cascade, and the one whose colour and intensity the others copy. */
  light: THREE.DirectionalLight;
  /**
   * Unit vector from the scene toward the light. Captured at build and changed
   * only by `setDirection`: fitting moves `light.position`, so re-deriving the
   * direction would drift the sun.
   */
  direction: THREE.Vector3;
  /** Light-space basis perpendicular to `direction`, for texel snapping. */
  right: THREE.Vector3;
  up: THREE.Vector3;
  cascades: Cascade[];
}

/** One shadow map of a sun, covering a square `radius` metres in half-width. */
interface Cascade {
  light: THREE.DirectionalLight;
  radius: number;
  texelSize: number;
  /** The turn, radians, past which the sun has moved one of this map's shadows enough to redraw. */
  sunStep: number;
  /** Centre the current fit was built around; null before the first fit. */
  committed: THREE.Vector3 | null;
  /** The direction the map was last rendered with. */
  rendered: THREE.Vector3;
  sinceRender: number;
  /** Wants a re-render that the stagger has put off. */
  pending: boolean;
}

/** Each cascade covers this many times the one inside it: about 30, 120 and 480 m on high. */
export const CASCADE_RATIO = 4;
/** Marks the cascade lights `build` adds, so they are never mistaken for an authored light. */
export const CASCADE_TAG = "shadowCascade";

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const FALLBACK_UP = new THREE.Vector3(0, 0, 1);

/**
 * Drives every shadow-casting directional light's orthographic frustum. `build`
 * once per load, after every model has arrived; `update` every frame, and
 * invalidate the shadow map when it returns true.
 *
 * A focused world's single sun is split into cascades: the authored light
 * covers the nearest square around the camera at the finest texels, and
 * `build` adds a light per further cascade, each `CASCADE_RATIO` times wider,
 * so shadows reach hundreds of metres without a pop where one map ends. Every
 * shadow-casting directional light is a cascade of one sun as the shaders see
 * it (`installCascadeChunk`), so a world with two shadowed suns keeps one map each.
 */
export class ShadowFit {
  private tracked: Tracked[] = [];
  private extras: THREE.DirectionalLight[] = [];
  private policy: ShadowPolicy = "static";
  private contentCenter = new THREE.Vector3();
  private contentRadius = 0;
  private focused = false;
  /** The camera's smoothed horizontal velocity, learned from its positions, for the lead. */
  private readonly velocity = new THREE.Vector3();
  private lastCamera: THREE.Vector3 | null = null;
  private readonly target = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private leadShare = WALK_LEAD;
  /** Re-renders since build, of any cascade, for the dev stats. */
  renders = 0;

  constructor() {
    installCascadeChunk();
  }

  setPolicy(policy: ShadowPolicy): void {
    this.policy = policy;
    // A tightened policy must take effect now, not at the next region crossing.
    if (policy === "dynamic") {
      for (const t of this.tracked) {
        for (const c of t.cascades) {
          c.committed = null;
        }
      }
    }
  }

  /** How many maps carry the sun's shadow. */
  get cascadeCount(): number {
    return this.tracked[0]?.cascades.length ?? 0;
  }

  /**
   * Collect the lights to drive and decide how much world each covers. `root`
   * must be the finished scene.
   */
  build(root: THREE.Object3D, bounds: THREE.Box3, opts: ShadowFitOptions): ShadowFitStats {
    this.removeExtras();
    this.tracked = [];
    this.lastCamera = null;
    this.velocity.set(0, 0, 0);
    this.renders = 0;

    if (!bounds.isEmpty()) {
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      this.contentCenter.copy(sphere.center);
      this.contentRadius = Math.max(1, sphere.radius) * 1.1; // margin, so nothing sits exactly on the frustum edge
    } else {
      this.contentCenter.set(0, 0, 0);
      this.contentRadius = 1;
    }

    this.focused = opts.focusRadius !== undefined && opts.focusRadius < this.contentRadius;
    const near = this.focused ? opts.focusRadius! : this.contentRadius;

    const suns: THREE.DirectionalLight[] = [];
    root.traverse((obj) => {
      if (obj instanceof THREE.DirectionalLight && obj.castShadow && obj.userData[CASCADE_TAG] !== true) {
        suns.push(obj);
      }
    });

    // Cascades only for one focused sun, and only out to the world's own edge.
    const radii = [near];
    if (this.focused && suns.length === 1 && cascadeChunkInstalled) {
      while (radii.length < Math.max(1, opts.cascades ?? 1) && radii[radii.length - 1]! < this.contentRadius) {
        radii.push(Math.min(radii[radii.length - 1]! * CASCADE_RATIO, this.contentRadius));
      }
    }

    for (const light of suns) {
      const direction = light.position.clone().sub(light.target.position);
      // A light declared at the origin, or exactly on its target, has no
      // direction to preserve; straight down is the least surprising default.
      if (direction.lengthSq() < 1e-12) {
        direction.set(0, 1, 0);
      }
      direction.normalize();

      const t: Tracked = { light, direction, right: new THREE.Vector3(), up: new THREE.Vector3(), cascades: [] };
      basis(t);
      radii.forEach((radius, k) => {
        const cascadeLight = k === 0 ? light : this.addCascadeLight(light, root, k);
        const texelSize = (2 * radius) / opts.mapSize;
        cascadeLight.shadow.normalBias = texelSize * NORMAL_BIAS_TEXELS;
        t.cascades.push({
          light: cascadeLight,
          radius,
          texelSize,
          sunStep: texelSize * SUN_STEP_TEXELS * SUN_STEP_PER_TEXEL,
          committed: null,
          rendered: direction.clone(),
          sinceRender: 0,
          pending: true,
        });
      });
      this.tracked.push(t);
    }

    const first = this.tracked[0]?.cascades[0];
    const radius = first?.radius ?? near;
    const texelSize = first?.texelSize ?? (2 * near) / opts.mapSize;
    return { lights: this.tracked.length, focused: this.focused, radius, texelSize, cascades: radii.length, reach: radii[radii.length - 1]! };
  }

  /**
   * Turn every driven light to `direction` (unit, from the scene toward the
   * light): the day-night cycle's sun. The maps follow on a budget, in
   * `update`, rather than at once.
   */
  setDirection(direction: THREE.Vector3): void {
    for (const t of this.tracked) {
      t.direction.copy(direction).normalize();
      basis(t);
    }
  }

  /**
   * Re-aim the cascades that need it: one the camera has drifted too far
   * within, or one whose shadows the sun has moved. The nearest re-renders as
   * soon as it needs to; of the rest, at most one a frame, so a turning sun
   * never redraws every map at once. `dt` is the frame's seconds, from which
   * the camera's speed and the sun's interval are judged. Returns true when a
   * map must be re-rendered — hand that straight to `Viewer.invalidateShadows`.
   */
  update(camera: THREE.Camera, dt = 1 / 60): boolean {
    if (this.tracked.length === 0) {
      return false;
    }
    const lead = this.focused ? this.lead(camera, dt) : undefined;
    let any = false;

    for (const t of this.tracked) {
      // The maps that are not redrawn this frame sit out of a redraw it asks for.
      for (const c of t.cascades) {
        c.light.shadow.autoUpdate = true;
        if (c.light !== t.light) {
          c.light.color.copy(t.light.color);
          c.light.intensity = t.light.intensity;
          c.light.shadow.intensity = t.light.shadow.intensity;
          c.light.shadow.radius = t.light.shadow.radius;
          c.light.visible = t.light.visible;
        }
      }

      let staggered = false;
      t.cascades.forEach((c, k) => {
        c.sinceRender += dt;
        const target = lead ? this.target.copy(camera.position).addScaledVector(lead, c.radius * this.leadShare) : this.contentCenter;
        const moved = this.focused && c.committed !== null && c.committed.distanceTo(target) >= c.radius * 0.25;
        const angle = t.direction.angleTo(c.rendered);
        const turned = angle >= SUN_JUMP || (angle >= c.sunStep && c.sinceRender >= SUN_INTERVAL);
        c.pending ||= this.policy === "dynamic" || c.committed === null || moved || turned;
        const now = c.pending && (k === 0 || this.policy === "dynamic" || c.committed === null || angle >= SUN_JUMP || !staggered);
        if (!now) {
          c.light.shadow.autoUpdate = false;
          return;
        }
        if (k > 0) {
          staggered = true;
        }
        this.fit(t, c, target);
        c.rendered.copy(t.direction);
        c.committed = (c.committed ?? new THREE.Vector3()).copy(target);
        c.sinceRender = 0;
        c.pending = false;
        c.light.shadow.needsUpdate = true;
        this.renders++;
        any = true;
      });
    }
    if (!any) {
      // Nothing of ours to draw: a redraw someone else asks for draws every map.
      for (const t of this.tracked) {
        for (const c of t.cascades) {
          c.light.shadow.autoUpdate = true;
        }
      }
    }
    return any;
  }

  /** The way to lead the region, unit and horizontal, or zero standing still facing straight down; sets `leadShare`. */
  private lead(camera: THREE.Camera, dt: number): THREE.Vector3 {
    const pos = camera.position;
    if (this.lastCamera && dt > 0) {
      const vx = (pos.x - this.lastCamera.x) / dt;
      const vz = (pos.z - this.lastCamera.z) / dt;
      if (Math.hypot(vx, vz) > TELEPORT_SPEED) {
        this.velocity.set(0, 0, 0);
      } else {
        const k = 1 - Math.exp(-dt * 3);
        this.velocity.x += (vx - this.velocity.x) * k;
        this.velocity.z += (vz - this.velocity.z) * k;
      }
    }
    this.lastCamera = (this.lastCamera ?? new THREE.Vector3()).copy(pos);

    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const toward = this.ahead.set(0, 0, -1).applyQuaternion(camera.quaternion);
    toward.y = 0;
    const view = toward.length();
    if (view > 1e-6) {
      toward.divideScalar(view);
    }
    if (speed > 1e-3) {
      const w = THREE.MathUtils.smoothstep(speed, 3, 12);
      toward.multiplyScalar(1 - w).addScaledVector(this.velocity, w / speed);
    }
    const length = toward.length();
    this.leadShare = THREE.MathUtils.lerp(WALK_LEAD, DRIVE_LEAD, THREE.MathUtils.smoothstep(speed, LEAD_SPEEDS[0], LEAD_SPEEDS[1]));
    return length < 1e-6 ? toward.set(0, 0, 0) : toward.divideScalar(length);
  }

  /** Where the nearest cascade is centred. Null before the first fit. */
  get center(): THREE.Vector3 | null {
    return this.tracked[0]?.cascades[0]?.committed ?? null;
  }

  /** A light for cascade `k`, beside the authored one so the shaders meet the cascades in order. */
  private addCascadeLight(light: THREE.DirectionalLight, root: THREE.Object3D, k: number): THREE.DirectionalLight {
    const extra = new THREE.DirectionalLight(light.color, light.intensity);
    extra.name = `${light.name || "sun"} cascade ${k}`;
    extra.castShadow = true;
    extra.shadow.mapSize.copy(light.shadow.mapSize);
    extra.userData[CASCADE_TAG] = true;
    extra.matrixAutoUpdate = false;
    extra.target.matrixAutoUpdate = false;
    (light.parent ?? root).add(extra, extra.target);
    this.extras.push(extra);
    return extra;
  }

  private removeExtras(): void {
    for (const extra of this.extras) {
      extra.parent?.remove(extra, extra.target);
      extra.shadow.map?.dispose();
      extra.dispose();
    }
    this.extras = [];
  }

  /** Point one cascade's shadow camera at `target`, snapped to whole texels across the light so shadow edges do not crawl. */
  private fit(t: Tracked, c: Cascade, target: THREE.Vector3): void {
    const { direction, right, up } = t;
    const { light, radius, texelSize } = c;

    const snapped = new THREE.Vector3();
    if (this.focused) {
      const a = Math.round(target.dot(right) / texelSize) * texelSize;
      const b = Math.round(target.dot(up) / texelSize) * texelSize;
      // Only the two axes across the light matter: depth along `direction`
      // does not move the texel grid, so it is carried through unrounded.
      snapped.addScaledVector(right, a).addScaledVector(up, b).addScaledVector(direction, target.dot(direction));
    } else {
      snapped.copy(target);
    }

    // Pull the light back so everything that can cast into the region is in front of the near plane.
    const reach = this.focused ? CASTER_REACH : this.contentRadius;
    const distance = radius + reach;

    light.position.copy(snapped).addScaledVector(direction, distance);
    light.target.position.copy(snapped);

    const cam = light.shadow.camera as THREE.OrthographicCamera;
    cam.left = -radius;
    cam.right = radius;
    cam.top = radius;
    cam.bottom = -radius;
    cam.near = 0.1;
    cam.far = distance + radius;
    cam.updateProjectionMatrix();

    light.shadow.bias = biasFor(cam, texelSize);

    // Nothing updates matrices per frame, and matrixAutoUpdate is off on every
    // node of a built world, so without `updateMatrix` the new position never
    // reaches `matrixWorld` and the shadow camera stays where the light was
    // built. The light is the one thing in a built world that moves.
    light.updateMatrix();
    light.target.updateMatrix();
    light.updateMatrixWorld(true);
    light.target.updateMatrixWorld(true);
  }
}

/** Marks scenery far past the playable world (a city's backdrop ring), which no shadow is fitted to. */
const BACKDROP = /^backdrop(_|$)/;

function isBackdrop(obj: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (o.userData.backdrop === true || BACKDROP.test(o.name)) {
      return true;
    }
  }
  return false;
}

/**
 * The bounds the shadow fit covers: every mesh but the backdrop's. A ring of
 * distant scenery kilometres out would otherwise decide whether a world is
 * "small enough to cover whole" and how far the casters reach.
 */
export function shadowBounds(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  root.traverse((item) => {
    if (item instanceof THREE.Mesh && !isBackdrop(item)) {
      box.expandByObject(item);
    }
  });
  return box;
}

/**
 * The fraction of a cascade's width over which it hands over to the next, so
 * the seam between two resolutions is a blend rather than a line.
 */
const CASCADE_BLEND = 0.06;

// three's text, line by line: the npm build drops its blank lines and the source keeps them.
const DIRECTIONAL_SHADOW = linesPattern([
  "#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )",
  "directionalLightShadow = directionalLightShadows[ i ];",
  "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;",
  "#endif",
  "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );",
]);
const DIRECTIONAL_LOOP_START = linesPattern([
  "#pragma unroll_loop_start",
  "for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {",
  "directionalLight = directionalLights[ i ];",
]);

function linesPattern(lines: string[]): RegExp {
  return new RegExp(lines.map((line) => line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*"));
}

// Each shadowed directional light lights only the fragments its map is the
// finest for: its own share of what the maps nearer in did not cover, fading
// over the last CASCADE_BLEND of its square, and the last takes the rest.
// three unrolls this loop without braces, so nothing is declared at its top level.
const CASCADED_SHADOW = `		cascadeWeight = 1.0;
		#if ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		{
			#if defined( USE_SHADOWMAP )
				#if ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS - 1 )
					vec3 cascadeCoord = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w;
					vec2 cascadeEdge = min( cascadeCoord.xy, 1.0 - cascadeCoord.xy );
					float cascadeIn = smoothstep( 0.0, ${CASCADE_BLEND.toFixed(3)}, min( cascadeEdge.x, cascadeEdge.y ) ) * step( cascadeCoord.z, 1.0 );
					cascadeWeight = cascadeRemain * cascadeIn;
					cascadeRemain -= cascadeWeight;
				#else
					cascadeWeight = cascadeRemain;
				#endif
				directionalLightShadow = directionalLightShadows[ i ];
				directLight.color *= ( directLight.visible && receiveShadow && cascadeWeight > 0.0 ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
			#else
				cascadeWeight = ( UNROLLED_LOOP_INDEX == 0 ) ? 1.0 : 0.0;
			#endif
		}
		#endif
		directLight.color *= cascadeWeight;
		if ( cascadeWeight > 0.0 ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );`;

let cascadeChunkInstalled = false;

/**
 * Teach three's light loop that shadowed directional lights are cascades of
 * one sun. Global, like render/chunks.ts, so it must run before the first
 * material compiles: the ShadowFit's constructor, which the page builds before
 * any world. If three's chunk is not as expected, cascades stay off and every
 * light keeps a single map, as before.
 */
export function installCascadeChunk(): void {
  if (cascadeChunkInstalled) {
    return;
  }
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (!DIRECTIONAL_SHADOW.test(chunk) || !DIRECTIONAL_LOOP_START.test(chunk)) {
    console.warn("[shadows] three's lights_fragment_begin changed: shadows stay in one map, without cascades");
    return;
  }
  THREE.ShaderChunk.lights_fragment_begin = chunk
    .replace(DIRECTIONAL_LOOP_START, (start) => `float cascadeRemain = 1.0;\n\tfloat cascadeWeight;\n\t${start}`)
    .replace(DIRECTIONAL_SHADOW, () => CASCADED_SHADOW);
  cascadeChunkInstalled = true;
}

/**
 * The light-space axes across `direction`. Any perpendicular pair will do —
 * they only have to be *stable* for a given direction, since the snapping grid
 * is defined in them.
 */
function basis(t: Tracked): void {
  const seed = Math.abs(t.direction.dot(WORLD_UP)) > 0.999 ? FALLBACK_UP : WORLD_UP;
  t.right.crossVectors(seed, t.direction).normalize();
  t.up.crossVectors(t.direction, t.right).normalize();
}

/** `LightShadow.bias` in three's normalised depth units for `DEPTH_BIAS_TEXELS` of world distance. */
export function biasFor(cam: THREE.OrthographicCamera, texelSize: number): number {
  const range = cam.far - cam.near;
  return range > 0 ? -(texelSize * DEPTH_BIAS_TEXELS) / range : 0;
}
