// ── CLOUDS ───────────────────────────────────────────────────────────
// A sparse drift of solid, collidable clouds high in the sky — above the
// gravity-increase line (params.ceilingY) and above the birdie. They cruise
// slowly leftward (~half the birdie's speed) and act as soft obstacles: a ball
// flown very high bonks off them (low bounce, but enough to arrest momentum), so
// you can't simply loft the ball over the whole course at altitude. They render
// BEHIND terrain and objects (and behind the birdie), and are skipped on enclosed
// cave levels (rock ceiling, no open sky).
//
// Tuning knobs — all here:
const CLOUD_SPEED   = 0.5;  // px/tick leftward
const CLOUD_BOUNCE  = 0.35;  // restitution on the ball (low)
const CLOUD_DAMP    = 0.6;   // fraction of momentum kept on contact (arrests it)
const CLOUD_GAP     = 800;   // nominal horizontal spacing — keeps them sparse
const CLOUD_MARGIN  = 500;   // spawn/cull distance beyond the viewport edges
const CLOUD_ALT_MIN = 150;    // min px above the gravity line
const CLOUD_ALT_MAX = 400;   // max px above the gravity line (higher = deeper sky)
const CLOUD_SIZE    = 1.4;   // overall size multiplier (scales puff radii & spread)
const CLOUD_SINK_DELAY   = 28;  // ticks settled on top of a cloud before it phases through
const CLOUD_SETTLE_SPEED = 1.4; // speed below which a top contact counts as "settling"

let clouds = [];
let _cloudsSeeded = false;
// Settle-then-sink bookkeeping. Once the ball has rested on top of a cloud for
// CLOUD_SINK_DELAY ticks it latches into _cloudPhasing and falls straight through
// (so it can never get permanently stuck up there); cleared once it's clear of all
// clouds. The frame guard advances the timer only once per physics tick, since
// collideClouds runs several times per tick inside the sub-step loop.
let _cloudPhasing     = false;
let _cloudSettleTicks = 0;
let _cloudPhaseFrame  = -1;
// Edge detector so the achievement "cloud hit" fires once per encounter (entering a
// cloud) rather than every sub-step the ball lingers inside one.
let _cloudWasInContact = false;

// Build a lumpy silhouette: a row of overlapping circles, fattest in the middle,
// drooping slightly at the edges. Returns { puffs:[{dx,dy,r}], halfW }.
function _cloudShape() {
  const scale = (0.8 + Math.random() * 0.9) * CLOUD_SIZE; // size variety × global size knob
  const n = 3 + Math.floor(Math.random() * 3);   // 3..5 lobes
  const spacing = 32 * scale;
  const x0 = -((n - 1) / 2) * spacing;
  const puffs = [];
  for (let i = 0; i < n; i++) {
    const edge = (n > 1) ? Math.abs(i - (n - 1) / 2) / ((n - 1) / 2) : 0; // 0 mid → 1 edge
    const r = (30 - 13 * edge) * scale * (0.85 + Math.random() * 0.3);
    const dy = (4 * edge + (Math.random() * 2 - 1) * 4) * scale;          // edges sit lower
    puffs.push({ dx: x0 + i * spacing, dy, r });
  }
  return { puffs, halfW: Math.abs(x0) + 30 * scale };
}

function _cloudSpawnAt(x) {
  const { puffs, halfW } = _cloudShape();
  const y = params.ceilingY - (CLOUD_ALT_MIN + Math.random() * (CLOUD_ALT_MAX - CLOUD_ALT_MIN));
  clouds.push({ x, y, halfW, puffs });
}

// Clear + flag for reseed. Called on level load; the actual seeding happens lazily
// in cloudsTick once the camera/canvas are sized.
function cloudsReset() {
  clouds = [];
  _cloudsSeeded = false;
  _cloudWasInContact = false;
}

function _cloudsSeed() {
  const left = camera.x - CLOUD_MARGIN, right = camera.x + W + CLOUD_MARGIN;
  for (let x = left + Math.random() * CLOUD_GAP; x < right; x += CLOUD_GAP * (0.7 + Math.random() * 0.7)) {
    _cloudSpawnAt(x);
  }
  _cloudsSeeded = true;
}

function cloudsTick() {
  if (!currentLevel) return;
  // No clouds in enclosed caves (rock ceiling overhead), nor on levels that opt
  // out (`noClouds`) — e.g. the vertical Spire, whose collidable clouds drifting
  // horizontally through the narrow climbing shaft would just be in the way.
  if (currentLevel.noClouds) { clouds = []; _cloudsSeeded = true; return; }
  if (typeof ceiling !== 'undefined' && ceiling && ceiling.length > 0) { clouds = []; _cloudsSeeded = true; return; }
  if (W <= 0) return;                 // canvas not sized yet
  if (!_cloudsSeeded) _cloudsSeed();

  for (const c of clouds) c.x -= CLOUD_SPEED;

  // Cull clouds that have drifted off the left edge.
  for (let i = clouds.length - 1; i >= 0; i--) {
    if (clouds[i].x + clouds[i].halfW < camera.x - CLOUD_MARGIN) clouds.splice(i, 1);
  }

  // Keep a sparse population topped up by spawning off the right.
  const left = camera.x - CLOUD_MARGIN, right = camera.x + W + CLOUD_MARGIN;
  const target = Math.max(2, Math.round((right - left) / CLOUD_GAP));
  let guard = 0;
  while (clouds.length < target && guard++ < 8) {
    let rx = -Infinity;
    for (const c of clouds) if (c.x > rx) rx = c.x;
    const base = (rx === -Infinity) ? right : Math.max(right, rx + CLOUD_GAP);
    _cloudSpawnAt(base + Math.random() * CLOUD_GAP * 0.5);
  }
}

// Ball vs clouds — accurate per-puff test, so the collision matches the visible
// fluff exactly (no bonking off empty sky). The catch with per-puff is the ball
// can rattle between overlapping lobes or settle and stick, so: the moment the
// ball is slowed to a near-stop while in contact (arrested/settled), we latch a
// global "phase through" — the ball then ignores ALL clouds until it is completely
// free of them, falling straight out. Fast hits still get a low-bounce arrest;
// only once it's actually settled does it sink through. Returns true if it
// resolved a hit. Called from the physics sub-step loop so a fast ball can't tunnel.
function collideClouds() {
  if (!clouds.length || ball.resting) return false;
  const r = ball.radius;
  // Deepest-penetrating puff across ALL clouds, plus whether we touched anything.
  let bestPen = 0, bestNx = 0, bestNy = -1, contact = false;
  for (const c of clouds) {
    if (Math.abs(c.x - ball.x) > c.halfW + r + 40) continue;
    for (const p of c.puffs) {
      const dx = ball.x - (c.x + p.dx), dy = ball.y - (c.y + p.dy);
      const rr = r + p.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      contact = true;
      const d = Math.sqrt(d2) || 0.0001;
      const pen = rr - d;
      if (pen > bestPen) { bestPen = pen; bestNx = dx / d; bestNy = dy / d; }
    }
  }
  if (!contact) {
    // Free of every cloud — drop the phase latch (once per tick) and re-arm the
    // achievement edge detector so the next cloud counts as a fresh encounter.
    if (_physicsFrameId !== _cloudPhaseFrame) {
      _cloudPhaseFrame = _physicsFrameId;
      _cloudSettleTicks = 0;
      _cloudPhasing = false;
    }
    _cloudWasInContact = false;
    return false;
  }
  // Rising edge: just entered a cloud — count it once for the cloud achievements.
  if (!_cloudWasInContact) {
    _cloudWasInContact = true;
    if (typeof Ach !== 'undefined') Ach.fire('cloud');
  }
  // Latched: ignore all clouds entirely until the ball is clear of them.
  if (_cloudPhasing) return false;

  const speed = Math.hypot(ball.vx, ball.vy);

  // Settle timer (advanced once per physics tick): while the ball is slow and still
  // touching a cloud it's effectively settled — count up, and latch phase-through
  // after CLOUD_SINK_DELAY. A clean fast bounce leaves contact before the count
  // matters; a genuine settle/rattle trips it and sinks the ball out.
  if (_physicsFrameId !== _cloudPhaseFrame) {
    _cloudPhaseFrame = _physicsFrameId;
    if (speed < CLOUD_SETTLE_SPEED) {
      if (++_cloudSettleTicks > CLOUD_SINK_DELAY) _cloudPhasing = true;
    } else {
      _cloudSettleTicks = 0;
    }
  }
  if (_cloudPhasing) return false;

  // Resolve against the deepest puff: push out, then bounce + bleed momentum.
  // Gentle (no bounce) once slow so a settling ball sits calmly instead of jittering.
  ball.x += bestNx * bestPen;
  ball.y += bestNy * bestPen;
  const vn = ball.vx * bestNx + ball.vy * bestNy;
  if (vn < 0) {
    const bounce = (speed < CLOUD_SETTLE_SPEED) ? 0 : CLOUD_BOUNCE * ballStat(selectedBall, 'bounce');
    const newVn = -vn * bounce;
    ball.vx += (newVn - vn) * bestNx;
    ball.vy += (newVn - vn) * bestNy;
    ball.vx *= CLOUD_DAMP;
    ball.vy *= CLOUD_DAMP;
  }
  return true;
}

function drawClouds() {
  if (!clouds.length) return;
  const viewL = camera.x - 60, viewR = camera.x + W + 60;

  // Cartographies restyles the clouds as woodcut prints: a flat paper-toned
  // mass with a single ink contour around the OUTER silhouette, inverting with
  // the course's day/night print swap. The contour is built as a two-layer
  // union — every puff filled in the line colour, then every puff refilled
  // slightly smaller in the paper colour — so where puffs overlap, the interior
  // arcs are painted out and only the outline of the whole mass survives.
  // Collision silhouette identical; only the paint changes.
  const _carto = (typeof currentLevel !== 'undefined') && currentLevel && currentLevel.cartography;
  if (_carto) {
    const dl = (typeof dayNightDaylight === 'function') ? dayNightDaylight() : 1;
    const mix = (a, b) => Math.round(a + (b - a) * dl);
    const CONTOUR = 1.8;   // px thickness of the silhouette line
    const fill = `rgba(${mix(38,236)},${mix(34,229)},${mix(28,213)},0.96)`;   // paper by day, dark card at night
    const line = `rgba(${mix(210,32)},${mix(192,29)},${mix(156,24)},0.85)`;   // ink by day, pale gold-cream at night
    for (const c of clouds) {
      if (c.x + c.halfW < viewL || c.x - c.halfW > viewR) continue;
      // Layer 1: the union at full size, in the contour colour.
      ctx.fillStyle = line;
      for (const p of c.puffs) {
        ctx.beginPath();
        ctx.arc(c.x + p.dx, c.y + p.dy, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Layer 2: the union inset by the contour width, in the paper colour —
      // leaves a clean single outline hugging the outer silhouette.
      ctx.fillStyle = fill;
      for (const p of c.puffs) {
        ctx.beginPath();
        ctx.arc(c.x + p.dx, c.y + p.dy, Math.max(1, p.r - CONTOUR), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  for (const c of clouds) {
    if (c.x + c.halfW < viewL || c.x - c.halfW > viewR) continue;
    // Soft grey underside first, nudged down so it peeks below the white body.
    ctx.fillStyle = 'rgba(196, 206, 222, 0.85)';
    for (const p of c.puffs) {
      ctx.beginPath();
      ctx.arc(c.x + p.dx, c.y + p.dy + p.r * 0.28, p.r * 0.96, 0, Math.PI * 2);
      ctx.fill();
    }
    // White body on top.
    ctx.fillStyle = 'rgba(248, 250, 253, 0.96)';
    for (const p of c.puffs) {
      ctx.beginPath();
      ctx.arc(c.x + p.dx, c.y + p.dy, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
