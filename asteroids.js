// ── ASTEROID STORM ──────────────────────────────────────────────────
// A procedural-level hazard system: while the ball is in motion, menacing
// asteroids rain out of the sky at sharp near-vertical angles. They come in
// assorted sizes and chunky (all-obtuse) polygon shapes.
//
//   • Hit the BALL  → it's vaporised (returns to its last rest, like lava).
//   • Hit the GROUND → a volume-conserving CRATER: a dish punched down in the
//                      middle, ringed by raised rims, so the course gets more
//                      and more cratered as you play but never loses its bulk.
//
// Only armed on levels that ship `asteroidStorm: true` (see makeAsteroidStormLevel
// in levels.js). Wired into the game like the missile: asteroidsTick() runs each
// physics tick, drawAsteroids() runs in the render foreground.
//
// ╔══════════════════════════════════════════════════════════════════╗
// ║  TWEAK THE FEEL HERE — every knob for the storm lives in AST.     ║
// ╚══════════════════════════════════════════════════════════════════╝
const AST = {
  // ── Cadence — asteroids only SPAWN while the ball is moving ──────────
  // Gap (in 60Hz ticks) before the next asteroid. A random value in
  // [min,max] is rolled after each spawn → bursts and lulls fall out for free.
  spawnMinTicks:   68,    // ≈1.04s — soonest the next one appears
  spawnMaxTicks:   300,   // ≈5.0s  — longest calm stretch (the lulls)
  clusterChance:   0.2,  // chance a spawn fires a simultaneous salvo…
  clusterExtraMax: 2,     // …of up to this many extra (→ 2–3 raining at once)
  maxConcurrent:   6,     // hard ceiling on asteroids in the air at once
  intensityRamp:   1.5,   // storm intensifies across the course: gaps shrink to
                          // 1/this by the final hole. Set 1 for a flat cadence.

  // ── Where they come from / how they fall ─────────────────────────────
  spawnHeight:  240,   // px above the top of the view they appear (out of sight)
  spawnSpread:  0.12,  // spawn-x margin beyond each screen edge (× screen width)
  // Lead bias — when the ball is moving fast, rain asteroids AHEAD of it so the
  // storm falls into your path (dodging matters) instead of all landing behind you.
  // Scales with horizontal ball speed; symmetric (biases left when racing left too).
  leadEnable:    true,
  leadFullSpeed: 8,    // ball speed (px/tick) at which the lead bias is fully on
  leadAmount:    0.2, // at full speed, slide the spawn band this fraction of a
                       // screen-width toward your heading
  leadReach:     0.3, // …and extend its leading edge this many screen-widths further
                       // off-screen ahead (rocks incoming from beyond the view edge)
  maxTiltDeg:   24,    // max lean from straight-down (0 = vertical). "nearish vertical"
  speedMin:     7,     // initial fall speed (px/tick)
  speedMax:     11,
  gravity:      0.12,  // downward acceleration while falling (the menacing speed-up)
  spinMax:      0.08,  // max tumble spin (radians/tick)

  // ── Size range ───────────────────────────────────────────────────────
  rMin:     12,   // smallest asteroid "radius"
  rMax:     52,   // largest (big ones crater hard and are scarier)
  sizeBias: 1.6,  // >1 skews toward smaller; big rocks are rarer

  // ── Lethality ────────────────────────────────────────────────────────
  ballHitFactor: 0.80, // ball is vaporised within (ballRadius + asteroidRadius×this).
                       // <1 is slightly forgiving so deaths feel fair, not cheap.

  // ── Crater (down in the middle, hills on the sides, volume conserved) ─
  // Each impact rolls its own depth↔width shape. craterDepthFactor/RadiusFactor
  // define the DEEPEST-narrowest crater (depthMul = 1); craterDepthMin/ShapeBias
  // then spread most impacts toward shallower-and-wider. Width compensates inversely
  // with depth, so the excavated volume stays ~constant — a shallow crater is just
  // the same scoop spread out flatter.
  craterDepthFactor:  1.4,  // DEEPEST dish depth at centre ≈ asteroidRadius × this
  craterRadiusFactor: 3.8,  // half-width at that deepest setting ≈ asteroidRadius × this
  craterDepthMin:     0.5, // shallowest crater = this fraction of the full depth
                            // (and ~1/this times wider). 1 = no variance (all deep & narrow).
  craterShapeBias:    1.5,  // >1 skews most impacts toward the shallow-wide end, so the
                            // full-depth narrow crater is the rare exception. 1 = uniform.
  rimReach:           3.5,   // profile width in σ. Bigger = wider, lower rims spread
                             // further out; smaller = tighter rims hugging the dish.
  craterSegments:     46,    // vertices across the crater (smoothness)
  craterTaper:        0.16,  // outer fraction of the span that eases back to flat

  // ── Lava pools — a chance a big crater fills with molten rock ─────────
  // Only the larger impacts (from big asteroids) can pool lava, and only some of
  // those do. A pooled crater becomes a glowing hazard: touch it and the ball is
  // detonated (reusing the game's lava system), and it bubbles fire-spits like any
  // other lava. Pools sit in the dish, well below the rim, so they can't overflow.
  lavaChance:    0.33,  // chance a large-enough crater pools lava (0 = never)
  lavaMinRadius: 38,   // only asteroids ≥ this radius can leave a lava pool
  lavaFill:      0.6,  // how full the dish gets (fraction of its centre depth)
  lavaMinSpan:   70,   // skip pools narrower than this (px) — no slivers
  lavaHoleClear: 130,  // keep molten pools at least this far from a cup
  lavaMinGap:    500,  // minimum px between any two lava pool centres

  // ── Embedded meteors — a chance a HUGE impact leaves its rock lodged ──
  // Only the biggest asteroids qualify, and only some of those actually stick —
  // same "occasional, not dense" spirit as the lava pools. A stuck one places a
  // real `meteor` OBJECT (defined in objects.js), half-buried in the crater it
  // just punched: it collides like any solid prop and the terrain (drawn over
  // objects) hides its buried half. Independent of the lava roll — on rare
  // doubles you get a still-cooling boulder sitting right in its own lava pool.
  meteorChance:    0.28,  // chance a large-enough impact embeds a meteor (0 = never)
  meteorMinRadius: 40,    // only asteroids ≥ this radius can leave one (near AST.rMax)
  meteorScaleFrac: 1.55,  // meteor world-radius ≈ asteroidRadius × this (÷ its def base radius
                          // gives the object scale) — bigger than the rock so it reads chunky
  meteorBuryFrac:  0.42,  // fraction of the rock's radius sunk below the ground (higher = more buried)
  meteorHoleClear: 120,   // keep meteors at least this far from a cup
  meteorMinGap:    340,   // minimum px between any two embedded-meteor centres

  // ── Drama ────────────────────────────────────────────────────────────
  telegraph:      true, // draw a glowing target on the ground under each falling rock
  telegraphRange: 520,  // px above ground at which the target starts to show
  trailLen:       9,    // length of each asteroid's fiery wake (history points)
  flashTicks:     30,   // impact flash / shockwave lifetime
  debrisCount:    14,   // rock-chunk + ember particles flung up per ground impact
  vaporParticles: 26,   // particles in the ball-vaporise burst
  shakeFactor:    0.5,  // screen-shake added per impact (× asteroid radius)
  shakeMax:       16,   // ceiling on shake magnitude (px)
  shakeDecay:     0.86, // per-tick shake falloff (closer to 1 = longer rumble)

  // ── Backdrop — a distant starfield + occasional shooting stars ────────
  // Pure decoration, screen-locked (no parallax — this is the "sky itself",
  // not a receding layer), sitting far behind everything including clouds.
  // Distinct from the real falling asteroids: thin, shallow-angle, fast
  // streaks that cross the sky and fade — no impact, no ground contact.
  starCount:        150,  // stars scattered across the sky band
  starBandTop:      -900, // px above the terrain baseline where the band starts
  starBandHeight:   1100, // px tall the star band is
  starTwinkleSpeed: 1.2,  // per-star twinkle rate multiplier
  shootingMinTicks: 90,   // ≈1.5s — soonest gap between shooting stars
  shootingMaxTicks: 420,  // ≈7s — longest calm gap
  shootingSpeed:    13,   // px/tick streak speed
  shootingLen:      150,  // tail length (px)
  shootingTiltMin:  14,   // shallow streak angle, degrees below horizontal
  shootingTiltMax:  38,
};

// ── Live state ───────────────────────────────────────────────────────
// Each asteroid: { x,y, vx,vy, r, cr, rot, spin, verts, trail, hitBall, seed, glow }
const asteroids   = [];
let   _astSpawnTimer = 0;
const _astFlashes = [];   // { x, y, r, life, maxLife }
const _astDebris  = [];   // { x, y, vx, vy, rot, spin, life, maxLife, size, ember }
// Screen-shake, applied by the camera transform in draw() via fxShakeOffset().
const fxShake = { mag: 0 };
let   _astTerrainDirty = false;  // coalesce many craters in one tick into one rebuild

// Backdrop: a lazily-built, seed-stable starfield (rebuilt only if the level
// changes), plus a small population of live shooting-star streaks.
let   _astStarsCache = null;   // { seed, stars:[{x,y,r,phase,speed}] }
const _astShooters = [];       // { x, y, vx, vy, life, maxLife }
let   _astShootTimer = 0;

// True only on a level that has armed the storm.
function _astArmed() {
  return typeof currentLevel !== 'undefined' && currentLevel && currentLevel.asteroidStorm;
}

// Called from loadLevel() on EVERY load. Embedded meteors are real placed
// objects, so they're already wiped when placedObjects is rebuilt on load —
// nothing to clear for them here; this just drops the seed-keyed starfield
// cache so the next Asteroid Storm rebuilds its own sky.
function asteroidsReset() {
  _astStarsCache = null;
}

// ── Shape: a chunky convex polygon (every interior angle obtuse) ──────
// Vertices are spread evenly around a circle with only mild radius/angle jitter,
// which keeps the outline convex and spike-free — a believable lump of rock.
function makeAsteroidPoly(r) {
  const n = 7 + Math.floor(Math.random() * 4);   // 7–10 sides
  const base = Math.random() * Math.PI * 2;
  const verts = [];
  for (let i = 0; i < n; i++) {
    const ang = base + (i / n) * Math.PI * 2 + (Math.random() - 0.5) * (Math.PI / n) * 0.6;
    const rad = r * (0.80 + Math.random() * 0.20);
    verts.push([Math.cos(ang) * rad, Math.sin(ang) * rad]);
  }
  return verts;
}

// Next spawn delay (ticks), shortened toward the end of the course by intensityRamp.
function _astNextDelay() {
  let lo = AST.spawnMinTicks, hi = AST.spawnMaxTicks;
  if (AST.intensityRamp > 1 && typeof WORLD_WIDTH === 'number' && WORLD_WIDTH > 0) {
    const prog = Math.max(0, Math.min(1, ball.x / WORLD_WIDTH));
    const k = 1 / (1 + (AST.intensityRamp - 1) * prog);
    lo *= k; hi *= k;
  }
  return lo + Math.random() * (hi - lo);
}

function spawnAsteroid() {
  if (asteroids.length >= AST.maxConcurrent) return;
  // Size — skewed toward the smaller end.
  const r = AST.rMin + Math.pow(Math.random(), AST.sizeBias) * (AST.rMax - AST.rMin);
  // Rain down across the view (plus a margin), so rocks fall around wherever the
  // camera — and thus the ball — currently is.
  let left  = camera.x - W * AST.spawnSpread;
  let right = camera.x + W * (1 + AST.spawnSpread);
  // When the ball is moving fast, slide the whole spawn band toward its heading and
  // extend the leading edge off-screen ahead — so the storm falls into your path
  // rather than all landing behind you. f ramps 0→1 with horizontal speed.
  if (AST.leadEnable && Math.abs(ball.vx) > 0.01) {
    const f = Math.min(1, Math.abs(ball.vx) / AST.leadFullSpeed);
    const shift = Math.sign(ball.vx) * W * AST.leadAmount * f;
    left  += shift;
    right += shift;
    if (ball.vx > 0) right += W * AST.leadReach * f;   // extend further right
    else             left  -= W * AST.leadReach * f;   // …or further left
  }
  const x = left + Math.random() * (right - left);
  const y = camera.y - AST.spawnHeight - Math.random() * 80;
  // Velocity — fast, near-vertical, slight random lean (always downward).
  const speed = AST.speedMin + Math.random() * (AST.speedMax - AST.speedMin);
  const tilt  = (Math.random() * 2 - 1) * AST.maxTiltDeg * Math.PI / 180;
  const verts = makeAsteroidPoly(r);
  let cr = 0;
  for (const v of verts) cr = Math.max(cr, Math.hypot(v[0], v[1]));
  asteroids.push({
    x, y,
    vx: Math.sin(tilt) * speed,
    vy: Math.cos(tilt) * speed,
    r, cr,
    rot:  Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * AST.spinMax,
    verts,
    trail: [],
    hitBall: false,
    seed: Math.random() * 6.28,
    glow: Math.random(),
  });
}

// ── Crater: volume-conserving "Mexican hat" (Ricker) displacement ─────
// Adds a relative displacement on top of the CURRENT surface (so craters stack
// on craters). The Ricker wavelet (1−u²)·e^(−u²/2) is +1 at the centre (push the
// ground DOWN, +y) and dips negative out at the rims (push UP, −y); its integral
// is ~0, so volume is naturally near-balanced. We then rescale the rim (uplift)
// samples so the lifted volume EXACTLY equals the excavated dish — volume in ==
// volume out. Interior vertices are replaced with a fresh dense strip, so any
// overhang inside the span is also flattened (same trick the missile uses).
function _asteroidCrater(cx, depth, R) {
  if (typeof baseTerrain === 'undefined' || !baseTerrain || baseTerrain.length < 2) return;
  const pts = baseTerrain;
  const x0 = Math.max(pts[0][0], cx - R);
  const x1 = Math.min(pts[pts.length - 1][0], cx + R);
  if (x1 - x0 < 4) return;

  // Pre-impact surface height at x (reads the live, possibly-already-cratered floor).
  const yAt = (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][0] <= x) lo = m; else hi = m; }
    const t = (x - pts[lo][0]) / ((pts[hi][0] - pts[lo][0]) || 1);
    return pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t;
  };

  const sigma = R / AST.rimReach;
  const STEP  = Math.max(5, (2 * R) / AST.craterSegments);
  const taperStart = 1 - AST.craterTaper;

  // Sample the raw wavelet, tapering the outer band to 0 for a seamless rejoin.
  const xs = [], raw = [];
  for (let x = x0; x <= x1 + 0.5; x += STEP) {
    const u = (x - cx) / sigma;
    let d = (1 - u * u) * Math.exp(-u * u / 2);
    const q = Math.min(1, Math.abs(x - cx) / R);
    if (q > taperStart) {
      const tt = Math.min(1, (q - taperStart) / AST.craterTaper);
      d *= 1 - tt * tt * (3 - 2 * tt);   // smoothstep 1→0
    }
    xs.push(Math.min(x, x1)); raw.push(d);
  }

  // Balance the books: scale uplift so lifted volume == excavated volume.
  let dish = 0, rim = 0;
  for (const d of raw) { if (d > 0) dish += d; else rim -= d; }
  const k = rim > 1e-6 ? dish / rim : 1;

  const strip = [];
  for (let i = 0; i < xs.length; i++) {
    const d = raw[i] >= 0 ? raw[i] : raw[i] * k;
    strip.push([xs[i], yAt(xs[i]) + depth * d]);
  }

  // Splice the strip in over the old interior vertices.
  let start = pts.findIndex(p => p[0] >= x0);
  if (start < 0) start = pts.length;
  let end = start;
  while (end < pts.length && pts[end][0] <= x1) end++;
  pts.splice(start, end - start, ...strip);
  _astTerrainDirty = true;
}

// ── Embed a meteor OBJECT, half-buried in the crater it just punched ──────
// Pushes a real `meteor` prop (poly type, defined in objects.js) into
// placedObjects: it collides via the standard object pipeline and the terrain,
// drawn AFTER objects, occludes its buried half — so it reads as a rock lodged
// in the ground. Reads the freshly-cratered baseTerrain for its resting height
// (the global rebuild is deferred, but the crater strip is already spliced in).
// Returns true if one was placed.
function _asteroidEmbedMeteor(cx, r) {
  if (typeof placedObjects === 'undefined' || typeof cacheOneObject !== 'function') return false;
  if (typeof holes !== 'undefined' && holes.some(h => Math.abs(h.x - cx) < AST.meteorHoleClear)) return false;
  // Space them out — no clustering (matches the lava-pool spacing rule).
  for (const o of placedObjects) {
    if (o.defId === 'meteor' && Math.abs(o.x - cx) < AST.meteorMinGap) return false;
  }
  const def = (typeof OBJECT_DEF_BY_ID !== 'undefined') ? OBJECT_DEF_BY_ID['meteor'] : null;
  if (!def) return false;

  // World radius we want, → object scale via the def's own base radius.
  const worldR = r * AST.meteorScaleFrac;
  let baseR = 0;
  for (const v of def.verts) baseR = Math.max(baseR, Math.hypot(v[0], v[1]));
  const scale = worldR / (baseR || 30);

  const groundY = (typeof baseTerrain !== 'undefined' && baseTerrain.length >= 2)
    ? _proceduralGroundYAt(baseTerrain, cx)
    : (typeof terrainYAt === 'function' ? terrainYAt(cx) : 600);
  // Sink it so ~meteorBuryFrac of the rock is below the surface (terrain hides it).
  const y = groundY + worldR * AST.meteorBuryFrac;

  const obj = { defId: 'meteor', x: cx, y, angle: Math.random() * Math.PI * 2, scale };
  placedObjects.push(obj);
  cacheOneObject(obj);
  return true;
}

// ── Impacts ──────────────────────────────────────────────────────────
function vaporiseBall(srcX, srcY) {
  if (typeof waterRespawn !== 'undefined' && waterRespawn.pending) return;
  spawnVaporiseBurst(ball.x, ball.y);
  if (typeof SFX !== 'undefined') SFX.play('ballVaporize');
  // Reuse the shared kill-and-respawn machinery (explosion flash + 1s hold +
  // return to last rest). Falls back gracefully if enemies.js isn't present.
  if (typeof killboxRespawn === 'function') killboxRespawn();
}

function asteroidImpact(a, x, groundY) {
  // Roll this crater's shape: depthMul in [craterDepthMin, 1], skewed toward the
  // shallow end. Width compensates (÷depthMul) so the excavated volume stays ~constant
  // — most impacts are shallower-but-wider, with the full-depth narrow crater rare.
  const t        = Math.pow(Math.random(), AST.craterShapeBias);
  const depthMul = AST.craterDepthMin + t * (1 - AST.craterDepthMin);
  const depth = a.r * AST.craterDepthFactor * depthMul;
  const R     = a.r * AST.craterRadiusFactor / depthMul;
  _asteroidCrater(x, depth, R);
  _astFlashes.push({ x, y: groundY, r: a.r * AST.craterRadiusFactor * 1.4, life: AST.flashTicks, maxLife: AST.flashTicks });
  spawnImpactDebris(x, groundY, a.r);
  fxShake.mag = Math.min(AST.shakeMax, fxShake.mag + a.r * AST.shakeFactor);
  if (typeof SFX !== 'undefined') {
    const sz = (a.r - AST.rMin) / Math.max(1, AST.rMax - AST.rMin); // 0..1
    SFX.play('asteroidImpact', { gain: 0.7 + sz * 0.6, rate: 1.18 - sz * 0.4 });
  }

  // A large enough crater may pool molten rock left by the strike.
  if (a.r >= AST.lavaMinRadius && Math.random() < AST.lavaChance) {
    const body = _craterLavaBody(x, depth, R);
    if (body && typeof waterBodies !== 'undefined') {
      waterBodies.push(body);
      if (typeof SFX !== 'undefined') SFX.play('lavaBurst');
    }
  }

  // Rarely, a HUGE impact doesn't fully disintegrate — its rock stays lodged in
  // the crater it just punched, permanently studding the course with real meteor
  // props. Independent of the lava roll above (see AST.meteorChance's comment).
  if (a.r >= AST.meteorMinRadius && Math.random() < AST.meteorChance) {
    if (_asteroidEmbedMeteor(x, a.r) && typeof SFX !== 'undefined') {
      SFX.play('thunk', { gain: 0.65, rate: 0.55 });
    }
  }
}

// Build a lava pool nestled in the dish just carved at cx (depth/R as passed to
// _asteroidCrater). Reads the freshly-mutated baseTerrain directly (the crater is
// already spliced in; the global rebuild is deferred to end-of-tick, but the floor
// shape it needs is in place). Fills to lavaFill of the dish's centre depth and
// walks out to each shoreline; returns null unless it forms a proper contained
// basin clear of any cup. The body is { y, xMin, xMax, type:'lava' } — exactly what
// the existing liquid render/physics expect.
function _craterLavaBody(cx, depth, R) {
  if (typeof baseTerrain === 'undefined' || baseTerrain.length < 2) return null;
  if (typeof holes !== 'undefined' && holes.some(h => Math.abs(h.x - cx) < AST.lavaHoleClear)) return null;
  if (typeof waterBodies !== 'undefined' && waterBodies.some(b => b.type === 'lava' && Math.abs(((b.xMin + b.xMax) / 2) - cx) < AST.lavaMinGap)) return null;
  const yAt = x => _proceduralGroundYAt(baseTerrain, x);
  const bottomY  = yAt(cx);                 // deepest point of the dish
  const surfaceY = bottomY - AST.lavaFill * depth;   // fill partway up the dish
  const STEP = 6;
  // Walk each way until the floor climbs back through the surface (the shore).
  let xMin = cx, leftShore = false;
  for (let g = 0; g < 4000 && xMin > cx - R; g++) {
    if (yAt(xMin - STEP) <= surfaceY) { leftShore = true; break; }
    xMin -= STEP;
  }
  let xMax = cx, rightShore = false;
  for (let g = 0; g < 4000 && xMax < cx + R; g++) {
    if (yAt(xMax + STEP) <= surfaceY) { rightShore = true; break; }
    xMax += STEP;
  }
  if (!leftShore || !rightShore) return null;       // open-ended → would spill
  if (xMax - xMin < AST.lavaMinSpan) return null;
  return { y: surfaceY, xMin, xMax, type: 'lava' };
}

function spawnImpactDebris(x, y, r) {
  const n = Math.round(AST.debrisCount * (0.6 + r / AST.rMax));
  for (let i = 0; i < n; i++) {
    const ang  = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9; // upward fan
    const spd  = 3 + Math.random() * (4 + r * 0.18);
    const life = 28 + Math.random() * 34;
    _astDebris.push({
      x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 1.5,
      rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.4,
      life, maxLife: life, size: 2 + Math.random() * (3 + r * 0.12),
      ember: Math.random() < 0.5,
    });
  }
}

function spawnVaporiseBurst(x, y) {
  for (let i = 0; i < AST.vaporParticles; i++) {
    const ang  = Math.random() * Math.PI * 2;
    const spd  = 2 + Math.random() * 7;
    const life = 18 + Math.random() * 22;
    _astDebris.push({
      x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 2,
      rot: 0, spin: 0, life, maxLife: life, size: 2 + Math.random() * 3, ember: true,
    });
  }
  _astFlashes.push({ x, y, r: 120, life: AST.flashTicks, maxLife: AST.flashTicks });
}

// ── Per-tick update ──────────────────────────────────────────────────
function asteroidsTick() {
  if (!_astArmed()) {
    // Left the storm (or never in it): make sure nothing lingers.
    if (asteroids.length)  asteroids.length  = 0;
    if (_astFlashes.length) _astFlashes.length = 0;
    if (_astDebris.length)  _astDebris.length  = 0;
    fxShake.mag = 0;
    return;
  }

  const hardPause = game.menuOpen ||
    (typeof teState !== 'undefined' && teState.active) ||
    (typeof holeAnim !== 'undefined' && holeAnim.state);

  _astTerrainDirty = false;

  // Spawn only while the ball is genuinely in play and moving.
  const storming = !hardPause &&
    !(typeof waterRespawn !== 'undefined' && waterRespawn.pending) &&
    !ball.resting;
  if (storming) {
    if (_astSpawnTimer <= 0) {
      spawnAsteroid();
      if (Math.random() < AST.clusterChance) {
        const extra = 1 + Math.floor(Math.random() * AST.clusterExtraMax);
        for (let i = 0; i < extra; i++) spawnAsteroid();
      }
      _astSpawnTimer = _astNextDelay();
    } else {
      _astSpawnTimer--;
    }
  }

  // Advance live asteroids. They keep falling even once the ball comes to rest,
  // so a flurry already in the air rains itself out rather than freezing.
  if (!hardPause) {
    for (let i = asteroids.length - 1; i >= 0; i--) {
      const a = asteroids[i];
      a.vy += AST.gravity;
      a.x  += a.vx;
      a.y  += a.vy;
      a.rot += a.spin;
      a.trail.push([a.x, a.y]);
      if (a.trail.length > AST.trailLen) a.trail.shift();

      // Ball collision → vaporise. The rock then keeps falling and still craters.
      if (!a.hitBall && !ball.resting &&
          !(typeof waterRespawn !== 'undefined' && waterRespawn.pending)) {
        const dx = ball.x - a.x, dy = ball.y - a.y;
        const rr = ball.radius + a.cr * AST.ballHitFactor;
        if (dx * dx + dy * dy <= rr * rr) {
          a.hitBall = true;
          vaporiseBall(a.x, a.y);
        }
      }

      // Ground collision → crater + impact FX.
      const groundY = terrainYAt(a.x);
      if (groundY < Infinity && a.y + a.cr * 0.55 >= groundY) {
        asteroidImpact(a, a.x, groundY);
        asteroids.splice(i, 1);
        continue;
      }
      // Fell past the floor or wandered out of the world → retire quietly.
      const floor = groundY < Infinity ? groundY : 1e9;
      if (a.y > floor + 400 || a.x < -1200 || a.x > (typeof WORLD_WIDTH === 'number' ? WORLD_WIDTH + 1200 : 1e9)) {
        asteroids.splice(i, 1);
      }
    }
  }

  // One terrain rebuild per tick no matter how many craters landed this tick.
  if (_astTerrainDirty && typeof rebuildTerrain === 'function') {
    rebuildTerrain();
    _unstickBallFromTerrain();
  }

  // Decay the screen shake.
  fxShake.mag = fxShake.mag > 0.05 ? fxShake.mag * AST.shakeDecay : 0;

  // Backdrop: advance shooting stars regardless of hardPause state (they're
  // pure sky decoration, same treatment as the ambient clouds/birdie).
  _astBackdropTick();
}

// Random shake offset for the camera transform (null when at rest). Read by draw().
function fxShakeOffset() {
  if (fxShake.mag <= 0.05) return null;
  return [(Math.random() * 2 - 1) * fxShake.mag, (Math.random() * 2 - 1) * fxShake.mag];
}

// A crater's rim can uplift the ground right through the ball's current
// position (fully embedding it) — a shallow penetration push-out was never
// built to recover a ball buried under a sudden large-scale terrain rewrite,
// so instead we just check directly: if the ball's bottom now sits below the
// freshly-rebuilt surface, relocate it to just above that surface. Velocity is
// left completely untouched — this corrects POSITION only. (The mirror case —
// a crater excavating the ground out from under a resting ball, leaving it
// floating — is already handled fine by the existing mid-air-rest grace.)
function _unstickBallFromTerrain() {
  if (typeof ball === 'undefined' || typeof terrainYAt !== 'function') return;
  const surfY = terrainYAt(ball.x);
  if (!(surfY < Infinity)) return;
  const embed = (ball.y + ball.radius) - surfY;
  if (embed > 1) ball.y = surfY - ball.radius;
}

// ── Drawing ──────────────────────────────────────────────────────────
function drawAsteroids() {
  if (!_astArmed()) return;
  if (AST.telegraph) for (const a of asteroids) drawAsteroidTelegraph(a);
  for (const a of asteroids) drawAsteroidTrail(a);
  for (const a of asteroids) drawAsteroidBody(a);
  drawAsteroidFlashes();
  drawAsteroidDebris();
}

// A foreshortened "target" on the ground where a rock is headed — faint when far,
// hot and bold as it closes in. Both menacing and fair (telegraphs the danger).
function drawAsteroidTelegraph(a) {
  const groundY = terrainYAt(a.x);
  if (!(groundY < Infinity)) return;
  const dy = groundY - a.y;
  if (dy <= 0) return;
  const prox = 1 - dy / AST.telegraphRange;     // 0 far → 1 about to hit
  if (prox <= 0) return;
  // Lead the marker to the (approx) landing spot along the rock's slant.
  const tt = a.vy > 0.1 ? dy / a.vy : 0;
  const lx = a.x + a.vx * tt * 0.6;
  const lgy = terrainYAt(lx);
  const gy = lgy < Infinity ? lgy : groundY;
  const rad = a.cr * (1.1 + (1 - prox) * 1.6);
  ctx.save();
  ctx.globalAlpha = 0.12 + prox * 0.5;
  ctx.strokeStyle = 'rgba(255,80,40,1)';
  ctx.lineWidth = 1.5 + prox * 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.ellipse(lx, gy, rad, rad * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.25 + prox * 0.55;
  ctx.fillStyle = 'rgba(255,170,70,0.9)';
  const dot = 3 + prox * 4;
  ctx.beginPath();
  ctx.ellipse(lx, gy, dot, dot * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAsteroidTrail(a) {
  if (a.trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 1; i < a.trail.length; i++) {
    const f = i / a.trail.length;                 // 0 tail → 1 head
    ctx.strokeStyle = `rgba(255, ${Math.floor(120 + f * 110)}, 40, ${(f * 0.5).toFixed(3)})`;
    ctx.lineWidth = a.cr * (0.45 + f * 1.05);
    ctx.beginPath();
    ctx.moveTo(a.trail[i - 1][0], a.trail[i - 1][1]);
    ctx.lineTo(a.trail[i][0], a.trail[i][1]);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAsteroidBody(a) {
  const flick = 0.75 + 0.25 * Math.sin(performance.now() * 0.02 + a.seed);
  const heading = Math.atan2(a.vy, a.vx);
  ctx.save();
  ctx.translate(a.x, a.y);

  // Heat haze — a soft radial glow around the whole rock.
  const gr = ctx.createRadialGradient(0, 0, a.cr * 0.3, 0, 0, a.cr * 2.1);
  gr.addColorStop(0, `rgba(255,140,50,${(0.30 * flick).toFixed(3)})`);
  gr.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.arc(0, 0, a.cr * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Charred rock body (tumbling).
  ctx.save();
  ctx.rotate(a.rot);
  ctx.beginPath();
  ctx.moveTo(a.verts[0][0], a.verts[0][1]);
  for (let i = 1; i < a.verts.length; i++) ctx.lineTo(a.verts[i][0], a.verts[i][1]);
  ctx.closePath();
  ctx.fillStyle = '#241c17';
  ctx.fill();
  ctx.strokeStyle = '#0d0a08';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Glowing magma cracks across the face.
  const v = a.verts, mid = (v.length / 2) | 0;
  ctx.strokeStyle = `rgba(255,${Math.floor(110 + flick * 70)},45,0.85)`;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(v[0][0] * 0.4, v[0][1] * 0.4);
  ctx.lineTo(v[mid][0] * 0.5, v[mid][1] * 0.5);
  ctx.moveTo(0, 0);
  ctx.lineTo(v[1][0] * 0.6, v[1][1] * 0.6);
  ctx.stroke();
  ctx.restore();

  // Molten leading edge — a bright hot rim on the side facing travel.
  ctx.save();
  ctx.rotate(heading);
  ctx.strokeStyle = `rgba(255,236,150,${(0.85 * flick).toFixed(3)})`;
  ctx.lineWidth = a.cr * 0.32;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, a.cr * 0.92, -0.7, 0.7);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawAsteroidFlashes() {
  for (let i = _astFlashes.length - 1; i >= 0; i--) {
    const fl = _astFlashes[i];
    if (--fl.life <= 0) { _astFlashes.splice(i, 1); continue; }
    const t = fl.life / fl.maxLife;   // 1 → 0
    const grow = 1 - t;
    ctx.save();
    ctx.globalAlpha = t;
    ctx.strokeStyle = `rgba(255,170,90,${t.toFixed(3)})`;
    ctx.lineWidth = 7 * t + 1;
    ctx.beginPath();
    ctx.arc(fl.x, fl.y, fl.r * grow, 0, Math.PI * 2);
    ctx.stroke();
    const core = fl.r * 0.5 * Math.min(1, grow * 2.4);
    const g = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, Math.max(1, core));
    g.addColorStop(0,   `rgba(255,250,225,${t.toFixed(3)})`);
    g.addColorStop(0.5, `rgba(255,150,55,${(t * 0.8).toFixed(3)})`);
    g.addColorStop(1,   'rgba(120,30,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fl.x, fl.y, Math.max(1, core), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawAsteroidDebris() {
  if (!_astDebris.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = _astDebris.length - 1; i >= 0; i--) {
    const p = _astDebris[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.28; p.vx *= 0.98; p.vy *= 0.99; p.rot += p.spin;
    if (--p.life <= 0) { _astDebris.splice(i, 1); continue; }
    const t = p.life / p.maxLife;
    if (p.ember) {
      const sp = Math.hypot(p.vx, p.vy), an = Math.atan2(p.vy, p.vx);
      ctx.globalAlpha = t;
      ctx.strokeStyle = t > 0.5 ? 'rgba(255,220,90,1)' : 'rgba(255,110,40,1)';
      ctx.lineWidth = Math.max(0.6, p.size * t);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - Math.cos(an) * Math.min(sp * 0.8, 9), p.y - Math.sin(an) * Math.min(sp * 0.8, 9));
      ctx.stroke();
    } else {
      ctx.globalAlpha = Math.min(1, t * 1.5);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = '#2a211a';
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.82);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ── Embedded rocks — drawn on the TERRAIN layer (see game-render.js, right
// before drawIslands), NOT in the foreground pass above with the live falling
// asteroids. The heightmap already carries the correct bump shape (so
// collision + occlusion by nearer terrain are automatically right); this only
// re-textures that span as charred, cooled rock instead of plain ground.
// ── Meteor OBJECT art (called from drawObjects for a `meteor` poly prop) ──
// The caller has already translated/rotated/scaled into the object's local
// space, so we draw the def's polygon at origin. A cooled, charred boulder:
// dark faceted body, a couple of dim residual magma cracks, and a subtle top
// highlight to catch the sky. Occlusion of its buried half is free (terrain is
// painted over the objects pass).
function drawMeteorObject(obj, def) {
  const v = def.verts;
  if (!v || v.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(v[0][0], v[0][1]);
  for (let i = 1; i < v.length; i++) ctx.lineTo(v[i][0], v[i][1]);
  ctx.closePath();
  ctx.fillStyle = (typeof nightShade === 'function') ? nightShade(def.color || '#2a221c') : (def.color || '#2a221c');
  ctx.fill();
  ctx.strokeStyle = def.stroke || '#100b08';
  ctx.lineWidth = 2 / (obj.scale ?? 1);
  ctx.stroke();

  // Faint cooled magma veins across the face (seeded off the object so each rock
  // is a little different without needing per-instance geometry).
  const mid = (v.length / 2) | 0;
  ctx.strokeStyle = 'rgba(120,60,30,0.45)';
  ctx.lineWidth = 1.4 / (obj.scale ?? 1);
  ctx.beginPath();
  ctx.moveTo(v[0][0] * 0.35, v[0][1] * 0.35);
  ctx.lineTo(v[mid][0] * 0.45, v[mid][1] * 0.45);
  ctx.moveTo(0, 0);
  ctx.lineTo(v[1][0] * 0.55, v[1][1] * 0.55);
  ctx.stroke();

  // A soft top highlight (upper-left facet catching the light).
  ctx.fillStyle = 'rgba(180,168,150,0.14)';
  ctx.beginPath();
  ctx.moveTo(v[0][0] * 0.7, v[0][1] * 0.7);
  for (let i = 1; i < Math.min(4, v.length); i++) ctx.lineTo(v[i][0] * 0.7, v[i][1] * 0.7);
  ctx.closePath();
  ctx.fill();
}

// ── Backdrop — a distant starfield + occasional shooting stars ──────────
// Pure decoration: screen-locked (no parallax — this reads as the sky itself),
// drawn first so everything (clouds, terrain, the storm) sits in front of it.
function _astBuildStars(seed) {
  if (_astStarsCache && _astStarsCache.seed === seed) return _astStarsCache;
  let s = Math.floor(Math.abs(seed)) % 2147483647; if (s <= 0) s = 1;
  const rand = () => { s = (s * 48271) % 2147483647; return (s - 1) / 2147483646; };
  const base = (typeof TERRAIN_BASE_Y !== 'undefined') ? TERRAIN_BASE_Y : 600;
  const worldW = (typeof WORLD_WIDTH === 'number' && WORLD_WIDTH > 0) ? WORLD_WIDTH : 60000;
  const stars = [];
  for (let i = 0; i < AST.starCount; i++) {
    stars.push({
      x: rand() * worldW,
      y: base + AST.starBandTop + rand() * AST.starBandHeight,
      r: 0.6 + rand() * 1.5,
      phase: rand() * Math.PI * 2,
      speed: 0.5 + rand() * 1.5,
    });
  }
  _astStarsCache = { seed, stars };
  return _astStarsCache;
}

function _astSpawnShooter() {
  const L = camera.x - 200, R = camera.x + W + 200;
  const goingRight = Math.random() < 0.5;
  const tiltDeg = AST.shootingTiltMin + Math.random() * (AST.shootingTiltMax - AST.shootingTiltMin);
  const tilt = tiltDeg * Math.PI / 180;
  const base = (typeof TERRAIN_BASE_Y !== 'undefined') ? TERRAIN_BASE_Y : 600;
  const y = base + AST.starBandTop + Math.random() * AST.starBandHeight * 0.7;
  const x = goingRight ? L : R;
  const dir = goingRight ? 1 : -1;
  _astShooters.push({
    x, y,
    vx: dir * Math.cos(tilt) * AST.shootingSpeed,
    vy: Math.sin(tilt) * AST.shootingSpeed,
    life: 0, maxLife: 70,
  });
}

// Called every tick the storm is armed (regardless of hardPause — same "ambient
// sky never freezes" treatment as the clouds/birdie).
function _astBackdropTick() {
  if (_astShootTimer <= 0) {
    _astSpawnShooter();
    _astShootTimer = AST.shootingMinTicks + Math.random() * (AST.shootingMaxTicks - AST.shootingMinTicks);
  } else {
    _astShootTimer--;
  }
  for (let i = _astShooters.length - 1; i >= 0; i--) {
    const sh = _astShooters[i];
    sh.x += sh.vx; sh.y += sh.vy; sh.life++;
    if (sh.life > sh.maxLife || sh.x < camera.x - 400 || sh.x > camera.x + W + 400) {
      _astShooters.splice(i, 1);
    }
  }
}

function drawAsteroidBackdrop() {
  if (!_astArmed()) return;
  if (typeof game !== 'undefined' && game.menuOpen) return;
  const seed = (typeof currentLevel !== 'undefined' && currentLevel && currentLevel.seed) || 1;
  const cache = _astBuildStars(seed);
  const t = performance.now() / 1000;
  const viewL = camera.x - 40, viewR = camera.x + W + 40;

  ctx.save();
  for (const st of cache.stars) {
    if (st.x < viewL || st.x > viewR) continue;
    const tw = 0.5 + 0.5 * Math.sin(t * AST.starTwinkleSpeed * st.speed + st.phase);
    ctx.globalAlpha = 0.35 + tw * 0.55;
    ctx.fillStyle = '#fff2d8';
    ctx.beginPath();
    ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Shooting stars — a bright head with a fading comet-tail along its heading.
  ctx.lineCap = 'round';
  for (const sh of _astShooters) {
    const k = sh.life / sh.maxLife;
    const fade = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4);
    if (fade <= 0.01) continue;
    const sp = Math.hypot(sh.vx, sh.vy) || 1;
    const tx = sh.x - (sh.vx / sp) * AST.shootingLen;
    const ty = sh.y - (sh.vy / sp) * AST.shootingLen;
    const grad = ctx.createLinearGradient(sh.x, sh.y, tx, ty);
    grad.addColorStop(0, `rgba(255,250,235,${fade})`);
    grad.addColorStop(1, 'rgba(255,250,235,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sh.x, sh.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,245,${fade})`;
    ctx.beginPath();
    ctx.arc(sh.x, sh.y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
