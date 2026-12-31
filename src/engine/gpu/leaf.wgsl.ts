// A house plant's leaf: one sheet thick, seen from both sides, with a waxy face and a dull paler back, and light coming
// through it. How a leaf passes light on is the bounce pass's (passes.wgsl.ts); it knows one by a roughness of its own.
/** Material.more.z of it. */
export const LEAF_SHEET = 121;
/** One step of the picture's 255 that nothing else sits on: see LEAF_ROUGH in surfaces.wgsl.ts, which is a dull leaf's. */
export const WAXY_ROUGH = 0.44118;
/** Where the world's shader calls it, on what does not move and is drawn from both sides. */
export const LEAF_USE = /* wgsl */ `if (more == ${LEAF_SHEET}) {
    // Darker and lighter in patches, as wide as a fingertip; the back paler and greyer; and a sheet lets through more yellow than it throws back.
    let k_ = saturate(1.0 - size * 160.0); let p_ = v.own * 55.0; let blot_ = smooth3(p_); let e_ = 0.35; let g_l = vec3f(smooth3(p_ + vec3f(e_, 0.0, 0.0)), smooth3(p_ + vec3f(0.0, e_, 0.0)), smooth3(p_ + vec3f(0.0, 0.0, e_))) - blot_;
    /* A leaf is given back what passes through a whole crown (1.7 in the bounce pass); one leaf in a room is not. */ c = mix(c, vec3f(dot(c, vec3f(0.3, 0.6, 0.1))), 0.2) * 0.5 * (0.88 + 0.24 * mix(0.5, blot_, k_)); if (!front) { c = mix(c, vec3f(dot(c, vec3f(0.3, 0.6, 0.1))), 0.22) * 1.35; }
    n = normalize(n - (g_l - n * dot(g_l, n)) * 0.22 * k_);
  }`;
