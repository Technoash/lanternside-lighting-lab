// The numbers of walking, jumping and climbing that evolution may move (scripts/learn/evolve.ts). As written here they
// are what the code always had: nothing changes until something sets them. `EVOLVED` is a set that did better on courses it had never seen.
export const N = {
  follow: 0.24,
  facing: 0.2,
  aboutBack: -0.5,
  aboutFrom: 2.3,
  restAfter: 0.35,
  restStuck: 0.09,
  restBlend: 0.24,
  runFrom: 2.1,
  runLead: 5,
  runBlend: 0.1,
  runPush: 1,
  leapLead: 7,
  leapBlend: 0.12,
  leapPace: 1.3,
  leapPush: 1,
  airRate: 1,
  landKeep: 4,
  landEase: 10,
  airRise: 16,
  landSettle: 14,
  doneRun: 9,
  doneStand: 26,
  offEdge: 0.32,
  fallFrom: 0.5,
  fallBlend: 0.18,
  footFollow: 13,
  /** A face ahead is a wall only if it stands this high over the floor in front of it (m). 0: as before, measured from the body's own height. */
  stepOver: 0,
  /** With stepOver on: how far over his point a foot may be put, m. Past about 0.55 the knee folds further than a knee does. */ stepKnee: 0.6,
  /** Above 0, a fence top can be stood on: hopped on to, held, gone on from (climb.ts, walker.ts). */ thinTop: 0,
  /** Above 0, a ledge beside a wall is walked along: held on it, round its corners, hopped over its breaks (walker.ts, person.ts). */ ledgeWalk: 0,
  stairFrom: 0.1,
  stairFull: 0.4,
  pullHalf: 0.15,
  pullGo: 0.45,
  pullBase: 0.12,
  leash: 0.17,
  turnBase: 1.4,
  turnHalf: 0.14,
  seek: 0.1,
  matchBlend: 0.13,
  grip: 12,
  slowed: 0.9,
  stairSlow: 0.45,
  stairQuick: 0.3,
  closeNear: 0.85,
  hurdleFast: 0.8,
  hurdleSlow: 0.62,
  hurdleDeep: 0.5,
  vaultHigh: 1.36,
  vaultDeep: 0.3,
  vaultDeepV: 0.14,
  overHigh: 0.95,
  boundHigh: 1.02,
  boundDeep: 0.7,
  stepHigh: 0.8,
  mountRise: 0.05,
  vaultFromV: 0.16,
  climbFromRun: 1.35,
  stepFrom: 0.46,
  climbFrom: 0.44,
  edgeReach: 0.95,
  /** Faster than this toward an edge with the stick pushed, the jump key jumps; slower, it climbs down. As written, it always climbs down. */
  edgeSlow: 2.7,
  followAt: 0, // above 0: how quickly the keys are answered while he is on his way to something he is about to climb (walker.ts); elsewhere `follow`
  vaultAlong: 0, // above 0: a thin thing met at an angle is crossed along the way gone (climb.ts)
  ledgeCatch: 0, // above 0: a jump short of the far side catches its edge (climb.ts)
  leapCatch: 0, // above 0: at a walk too the key over a drop is a leap, not a climb of what is across it (climb.ts)
  stairFence: 0, // above 0: on steps the walk takes by itself, the key is for what stands at the top of them, not for the steps (climb.ts)
  backOut: 0, // above 0: the stick pulled straight back as a move over something begins calls it off (climb.ts)
  legClear: 0, // above 0: legs are lifted over a thin thing, and on a thin top the feet are put on it, not past it (climb.ts, moves.ts)
  deckGround: 0, // above 0: a vessel's deck is ground to stand and walk on (climb.ts `deck`, person.ts; app/boats.ts gives vessels a skin)
  deckCarry: 0, // above 0: whoever stands or walks on a vessel's deck goes with it, however they came aboard (climb.ts `carried`)
  deckJump: 0, // above 0: off a vessel's deck the body keeps the deck's speed until its feet are down elsewhere (walker.ts `special`)
  deckDry: 0, // above 0: whoever stands above the water, on a deck say, has none of it left about them: no swimming on dry planks (swim.ts `feel`)
  deckLand: 0, // above 0: a leap or running jump at a vessel's deck is fitted to where the deck will be, and on it the pace is what the stick asks (walker.ts `special`)
  armTrue: 0, // above 0: a climbing forearm keeps its length when its wrist is held to a place it cannot reach (reach.ts `climbs`)
  footDown: 0, // above 0: a foot that stands is taken down onto what it stands on, whatever the pose or the reach left of it in the air (person.ts)
  airWall: 0, // above 0: walls stop them in the air too, and on out of a landing (climb.ts `walled`)
  probeEvery: 0, // above 0: seconds between looks for a ledge or thin top while on open ground; 0 looks every step (walker.ts `due`)
  reachMore: 0.03,
};
export type Tunable = keyof typeof N;
/** As written, for going back. */
export const WRITTEN: Readonly<typeof N> = { ...N };
export function tune(to: Partial<typeof N> | null): void { Object.assign(N, WRITTEN, to ?? {}); }
/** What thirty generations of evolution came to (learned-movement L2): 91.2 against 87.0 on courses kept back. Not on unless asked for (learned.ts). */
export const EVOLVED: Partial<typeof N> = { airRate: 0.9290149307023006, leapPace: 1.5028767788536292, runPush: 1.1097923757125152, leapPush: 1.132123701722327, matchBlend: 0.08901193759155251, leapLead: 6.035953876431404, stairFull: 0.4790978026896985, stairFrom: 0.10310391056898464, leash: 0.12606297748520132, climbFrom: 0.48781634494941584, stairQuick: 0.34031779936291195, stairSlow: 0.381703351569314, grip: 17.437737338087175, facing: 0.14956734941575656, pullHalf: 0.1516148195441043, seek: 0.07618034367361619, footFollow: 11.884809133964053, follow: 0.15606142417170837, vaultFromV: 0.1513696998049248, turnHalf: 0.11962865547697304, hurdleFast: 0.7558332218887782, slowed: 0.995500473748782, vaultHigh: 1.6641659352533207, offEdge: 0.3180996080506333, edgeReach: 0.30251561160866824, restAfter: 0.2417198926863504 };
/** The numbers `?moves=learned` uses: the first guarded evolution (25 numbers; joints jump no more than as written), the jump key's rule at an edge, and the step-over rule. Kept-back courses, 528 goes: 92.4 against 85.7 as written. */
export const CHOSEN: Partial<typeof N> = { airRate: 0.8701936145547712, leapPace: 1.7366395089858424, runPush: 1.1493357100481794, leapPush: 1.1026363652061806, matchBlend: 0.08842264912787871, leapLead: 8.923052466559295, stairFull: 0.3327445310985132, stairFrom: 0.0975713210605888, leash: 0.11417677331942035, climbFrom: 0.5843852452612782, stairQuick: 0.36303935565203144, stairSlow: 0.4924984643386314, grip: 15.774946480645252, facing: 0.13571347089777874, pullHalf: 0.09895817707661975, seek: 0.11065507072193155, footFollow: 10.172339026109757, follow: 0.1565123514785396, vaultFromV: 0.20102276915547013, turnHalf: 0.09517581310729455, hurdleFast: 1.0389055253132395, slowed: 0.6161955003525931, vaultHigh: 1.7054626260922232, offEdge: 0.43071071495217467, restAfter: 0.25482507205512944, edgeSlow: 0.8, aboutBack: -0.377638189777864, aboutFrom: 2.5656873533230735, restStuck: 0.07733067440225325, restBlend: 0.17891433347418648, pullGo: 0.5924787653498698, pullBase: 0.1547836459277614, turnBase: 1.8212401683485355, stepOver: 0.5, climbFromRun: 1.0279023853438833, thinTop: 1, vaultAlong: 1, ledgeCatch: 1, followAt: 0.24, ledgeWalk: 1, leapCatch: 1, stairFence: 1, backOut: 1, legClear: 1, deckGround: 1, deckCarry: 1, deckJump: 1, deckDry: 1, deckLand: 1, armTrue: 1, footDown: 1, airWall: 1, stepKnee: 0.5, probeEvery: 0.25 };
