// Printed goods and lit signs, on things that stand still. A label, a packet, a price ticket is one of 96 small pictures
// (goods.ts), all drawn for this town and named after nobody. A corner's tint says where on the picture it lies and which:
// red across, green up, blue its number. Seen from far off a picture is its own average, so a shelf keeps its colour.
/** Material.more.z of each: a printed thing, a printed board lit from behind, a sign lit in the colour of its corners. */
export const GOODS_PRINT = 122, GOODS_LIT = 123, SIGN_LIT = 124;
/** What a ray is told of a lit one (Hit.data), and how bright it is: a third or so of a ceiling's lamp, day and night. */
export const LIT_DATA = 10, LIT_POWER = 2.2;
/** Wrappers of film are the pictures that shine more than this; they have folds. */
const FILM = "0.27";
/** Where the world's shader calls it, on what does not move. Needs smooth3. */
export const GOODS_USE = /* wgsl */ `let goodsX_ = dpdx(v.tint.rg) * exp2(F.lens.w); let goodsY_ = dpdy(v.tint.rg) * exp2(F.lens.w);
  if (more == ${GOODS_PRINT} || more == ${GOODS_LIT}) {
    let print_ = textureSampleGrad(goods, rich, clamp(v.tint.rg, vec2f(0.002), vec2f(0.998)), i32(v.tint.b * 255.0 + 0.5), goodsX_, goodsY_); c = print_.rgb; rough = print_.a;
    let folds_ = 1.0 - smoothstep(0.002, 0.006, size);
    if (rough < ${FILM} && folds_ > 0.0) { let p_ = v.own * 85.0; let h_ = smooth3(p_); let e_ = 0.3; let g_f = vec3f(smooth3(p_ + vec3f(e_, 0.0, 0.0)), smooth3(p_ + vec3f(0.0, e_, 0.0)), smooth3(p_ + vec3f(0.0, 0.0, e_))) - h_; n = normalize(n - (g_f - n * dot(g_f, n)) * 0.55 * folds_); }
  }
  if (more == ${GOODS_LIT} || more == ${SIGN_LIT}) { g_ = ${LIT_POWER}; }`;
/** For emissionOf (light.wgsl.ts): the same light as a ray meets it. */
export const LIT_RAY = /* wgsl */ `if (h.kind == 0u && h.data == ${LIT_DATA}u) { return h.albedo * ${LIT_POWER}; }`;
