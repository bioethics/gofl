// Spatial index for terrain segments — a map of bucketIdx → [segIdx, ...].
// All terrain queries become O(segments-per-bucket) instead of O(N) per call.
// Rebuilt by buildTerrainIndex() whenever the terrain polyline changes.
const TERRAIN_BUCKET_W = 256;
const terrainBuckets = new Map();
function buildTerrainIndex() {
  terrainBuckets.clear();
  for (let i = 0; i < terrain.length - 1; i++) {
    const x1 = terrain[i][0], x2 = terrain[i + 1][0];
    const lo = Math.floor(Math.min(x1, x2) / TERRAIN_BUCKET_W);
    const hi = Math.floor(Math.max(x1, x2) / TERRAIN_BUCKET_W);
    for (let b = lo; b <= hi; b++) {
      let bucket = terrainBuckets.get(b);
      if (!bucket) { bucket = []; terrainBuckets.set(b, bucket); }
      bucket.push(i);
    }
  }
}

// Returns the terrain y at a given x. When terrain has overhangs (non-monotone x),
// multiple segments can span the same x — we return the topmost (smallest y) surface,
// which is what the ball lands on when falling from above.
function terrainYAt(x) {
  let minY = Infinity;
  const bucket = terrainBuckets.get(Math.floor(x / TERRAIN_BUCKET_W));
  if (!bucket) return minY;
  for (const i of bucket) {
    const [x1, y1] = terrain[i];
    const [x2, y2] = terrain[i + 1];
    const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
    if (x >= lo && x <= hi && Math.abs(x2 - x1) > 1e-10) {
      const t = (x - x1) / (x2 - x1);
      const y = y1 + (y2 - y1) * t;
      if (y < minY) minY = y;
    }
  }
  return minY;
}

// Slope of the terrain at x — returns slope of the topmost segment at that x.
function terrainSlopeAt(x) {
  let minY = Infinity, bestDx = 1, bestDy = 0;
  const bucket = terrainBuckets.get(Math.floor(x / TERRAIN_BUCKET_W));
  if (!bucket) return [bestDx, bestDy];
  for (const i of bucket) {
    const [x1, y1] = terrain[i];
    const [x2, y2] = terrain[i + 1];
    const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
    if (x >= lo && x <= hi && Math.abs(x2 - x1) > 1e-10) {
      const t = (x - x1) / (x2 - x1);
      const y = y1 + (y2 - y1) * t;
      if (y < minY) {
        minY = y;
        const dx = x2 - x1, dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        bestDx = dx / len; bestDy = dy / len;
      }
    }
  }
  return [bestDx, bestDy];
}

// Finds the terrain surface the ball is actually resting on — the highest-y (lowest
// on screen) surface at x whose y is ≤ ballBottom. This prevents overhangs from
// pulling the ball upward: we only collide with the floor beneath us, not a ceiling.
// Returns { y, tx, ty, isGrass }; y=Infinity means no surface found.
//
// Void liquids never carve the real terrain heightmap — a void's [xMin,xMax] is
// simply the natural basin that was already submerged below its chosen water
// line (that's how the span was found), so the REAL ground under a void is
// always deeper than the void's surface, everywhere across that span. Actual
// collision (collideTerrain) already knows to ignore it, but ground drag /
// stopFloor / repulsor / fan fields all read the floor through THIS function —
// without this guard they'd catch the ball on that phantom submerged ground the
// moment it fell past it, which reads as being mysteriously "caught" inside an
// otherwise-open shaft. So: no floor at all across a void's span, full stop.
function terrainFloorInfo(x, ballBottom) {
  if (typeof waterBodies !== 'undefined') {
    for (const w of waterBodies) {
      if (w.type === 'void' && x >= w.xMin && x <= w.xMax) return { y: Infinity, tx: 1, ty: 0, surface: 0 };
    }
  }
  let bestY = -Infinity, bestIdx = -1;
  const bucket = terrainBuckets.get(Math.floor(x / TERRAIN_BUCKET_W));
  if (!bucket) return { y: Infinity, tx: 1, ty: 0, surface: 0 };
  for (const i of bucket) {
    const [x1, y1] = terrain[i];
    const [x2, y2] = terrain[i + 1];
    const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
    if (x >= lo && x <= hi && Math.abs(x2 - x1) > 1e-10) {
      const t = (x - x1) / (x2 - x1);
      const y = y1 + (y2 - y1) * t;
      if (y <= ballBottom && y > bestY) { bestY = y; bestIdx = i; }
    }
  }
  if (bestIdx < 0) return { y: Infinity, tx: 1, ty: 0, surface: 0 };
  const [x1, y1] = terrain[bestIdx];
  const [x2, y2] = terrain[bestIdx + 1];
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  return { y: bestY, tx: dx / len, ty: dy / len, surface: terrain[bestIdx][2] || 0 };
}

// Closest point on segment (ax,ay)-(bx,by) to point (px,py).
function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-10) return { x: ax, y: ay };
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return { x: ax + t * dx, y: ay + t * dy };
}

// Per-segment circle test: finds the deepest-penetrating terrain segment and
// resolves it (push out + bounce). Called inside the physics sub-step loop so
// fast-moving balls can't tunnel through thin segments. Handles overhangs:
// ceilings push ball down, walls push horizontally — direction comes from the
// closest-point normal, not a "where is the floor" lookup.
function collideTerrain() {
  // Void pits: below the surface the floor drops away into a sheer shaft. There's
  // no floor collision (the ball falls through), but the rim edges are SOLID
  // vertical walls so the ball can't drift out sideways and end up under the
  // terrain — it can only fall straight down (or be flapped back up out the top).
  // checkVoidHazard() destroys + respawns it once it falls past VOID_DEATH_DEPTH.
  const _void = ballInVoidBelowSurface();
  if (_void) {
    if (_void.xMax - _void.xMin <= ball.radius * 2 + 1) return false; // too narrow to wall
    const wallBounce = params.bounce * ballStat(selectedBall, 'bounce') * 0.5;
    if (ball.x - ball.radius < _void.xMin) {
      ball.x = _void.xMin + ball.radius;
      if (ball.vx < 0) ball.vx = -ball.vx * wallBounce;
      return true;
    }
    if (ball.x + ball.radius > _void.xMax) {
      ball.x = _void.xMax - ball.radius;
      if (ball.vx > 0) ball.vx = -ball.vx * wallBounce;
      return true;
    }
    return false;
  }
  // The cube resolves terrain per-corner with real torque — its own path below.
  if (isCubeBall()) return collideCubeTerrain();
  let bestPen = 0, bestNx = 0, bestNy = -1, bestSurface = 0, bestSegTy = 0;
  const r = ball.radius;
  // Ball spans at most a couple of buckets — duplicate visits across buckets
  // don't break correctness because we keep the deepest penetration.
  const bMin = Math.floor((ball.x - r) / TERRAIN_BUCKET_W);
  const bMax = Math.floor((ball.x + r) / TERRAIN_BUCKET_W);
  for (let b = bMin; b <= bMax; b++) {
    const bucket = terrainBuckets.get(b);
    if (!bucket) continue;
    for (const i of bucket) {
      const [ax, ay] = terrain[i];
      const [bx, by] = terrain[i + 1];
      if (Math.max(ax, bx) < ball.x - r || Math.min(ax, bx) > ball.x + r) continue;
      if (Math.max(ay, by) < ball.y - r || Math.min(ay, by) > ball.y + r) continue;
      const cp = closestPointOnSegment(ball.x, ball.y, ax, ay, bx, by);
      const cdx = ball.x - cp.x, cdy = ball.y - cp.y;
      const dist2 = cdx * cdx + cdy * cdy;
      if (dist2 >= r * r) continue;
      const dist = Math.sqrt(dist2);
      const pen = r - dist;
      if (pen > bestPen) {
        bestPen = pen;
        if (dist < 1e-5) { bestNx = 0; bestNy = -1; }
        else { bestNx = cdx / dist; bestNy = cdy / dist; }
        const sdx = bx - ax, sdy = by - ay;
        bestSegTy = sdy / (Math.hypot(sdx, sdy) || 1);
        bestSurface = terrain[i][2] || 0;
      }
    }
  }
  if (bestPen <= 0) return false;

  ball.x += bestNx * bestPen;
  ball.y += bestNy * bestPen;

  const vn = ball.vx * bestNx + ball.vy * bestNy;
  if (vn < 0) { // moving into surface — bounce
    const surfaceBounce = bestSurface === 1 ? params.grassBounce
                        : bestSurface === 2 ? params.iceBounce
                        : bestSurface === 9 ? RUBBER_BOUNCE
                        : params.bounce;
    const bounceFactor = surfaceBounce * ballStat(selectedBall, 'bounce');
    const newVn = -vn * bounceFactor;
    const dvn = newVn - vn;
    ball.vx += dvn * bestNx;
    ball.vy += dvn * bestNy;

    // Impact sound: louder/higher with approach speed; timbre varies by surface.
    const _imp = -vn;
    if (_imp > 0.6) {
      const _f = Math.min(1, _imp / 12);
      const _snd = bestSurface === 1 ? 'bounceSoft' : bestSurface === 2 ? 'bounceIce' : 'bounce';
      SFX.play(_snd, { gain: 0.25 + 0.75 * _f, rate: 0.9 + 0.5 * _f });
      if (typeof Ach !== 'undefined') Ach.contact(bestSurface === 2 ? 'ice' : bestSurface === 1 ? 'grass' : 'terrain');
    }

    const speed = Math.hypot(ball.vx, ball.vy);
    if (Math.abs(newVn) < 1.5 && speed > 0) {
      const newSpeed = Math.max(0, speed - params.rollDec);
      ball.vx *= newSpeed / speed;
      ball.vy *= newSpeed / speed;
    }
  }

  // Rest only on roughly-horizontal floor surfaces (normal points up).
  // Active repulsor pads are excluded; shutdown pads can be rested on.
  if (bestNy < -0.5) {
    const _restSlope = bestSurface === 2 ? 0.087 : bestSurface === 1 ? 1.0 : 0.643;
    const _repulsorBlocking = bestSurface === 3 && !repulsorHover.shuttingDown;
    if (!_repulsorBlocking &&
        Math.hypot(ball.vx, ball.vy) < params.restSpeed &&
        Math.abs(bestSegTy) < _restSlope) {
      ball.vx = 0; ball.vy = 0;
      ball.resting = true;
    }
  }
  return true;
}

// ─── CUBE vs TERRAIN — rigid-body corner contacts ───────────────────
// The cube is a true 2D rigid body against terrain: each of its four corners is
// tested against nearby segments, and contacts are resolved with an impulse at
// the contact point — which means real torque. A corner landing converts fall
// speed into spin, the cube topples downhill because the support force acts
// off-centre, friction makes it tumble rather than skate, and it settles flat
// on whatever face gravity wins. Everything else in the engine (objects, clouds,
// water, holes) still sees the bounding circle, which keeps this surgical.
//
// Unit mass; square inertia I = side²/12 · 2 = (2hs)²/6 = (2/3)hs².
//
// SLEEP HYSTERESIS — a cube balanced on an edge sits in a self-sustaining rocking
// limit cycle (gravity tips it onto a corner, the contact impulse tips it back)
// whose residual speed/spin never quite fall under the instant-rest gates below,
// so it "vibrates forever". Real rigid-body engines solve this with a sleep timer:
// once the body stays low-energy for a stretch of consecutive ticks, force it to
// rest. The thresholds are loose enough to catch the rock (spd≈0.25, spin≈0.05)
// yet a genuinely tumbling cube (spd>1, spin>0.18) resets the counter every tick,
// so it never sleeps mid-roll.
const CUBE_SLEEP_SPD   = 0.6;   // px/tick linear speed under which a tick counts as "calm"
const CUBE_SLEEP_SPIN  = 0.09;  // rad/tick angular speed under which a tick counts as "calm"
const CUBE_SLEEP_TICKS = 40;    // consecutive calm, grounded ticks before forced sleep
const CUBE_SNAP_TOL    = 0.3;   // rad: snap angle flat on sleep only if within this of a face
let _cubeRestT = 0;             // calm-tick counter (reset on shot / level load)

function collideCubeTerrain() {
  const hs = ball.radius * 0.86;       // half-side — matches the drawn sprite
  const I  = (2 / 3) * hs * hs;
  const rc = 1.5;                      // corner contact radius (slightly rounded corners)
  let touched   = false;
  let restNy    = 0;                   // most-upward contact normal seen this resolve
  let soundImp  = 0, soundSurface = 0;

  // Up to four passes; each resolves only the deepest corner contact, then
  // re-derives the corners (the push-out and torque move the other three).
  // A flat face landing (two corners) converges in two alternating passes.
  for (let pass = 0; pass < 4; pass++) {
    const cos = Math.cos(ball.angle), sin = Math.sin(ball.angle);
    let best = null;

    for (let c = 0; c < 4; c++) {
      const lx = (c === 1 || c === 2) ? hs : -hs;
      const ly = (c >= 2) ? hs : -hs;
      const rx = lx * cos - ly * sin;
      const ry = lx * sin + ly * cos;
      const px = ball.x + rx, py = ball.y + ry;

      const bMin = Math.floor((px - rc - 2) / TERRAIN_BUCKET_W);
      const bMax = Math.floor((px + rc + 2) / TERRAIN_BUCKET_W);
      for (let b = bMin; b <= bMax; b++) {
        const bucket = terrainBuckets.get(b);
        if (!bucket) continue;
        for (const i of bucket) {
          const [ax, ay] = terrain[i];
          const [bx, by] = terrain[i + 1];
          const sdx = bx - ax, sdy = by - ay;
          const slen2 = sdx * sdx + sdy * sdy;
          if (slen2 < 1e-6) continue;
          const t = ((px - ax) * sdx + (py - ay) * sdy) / slen2;

          let pen, nx, ny;
          if (t <= 0 || t >= 1) {
            // Corner-vs-terrain-vertex: radial push-out from the endpoint.
            const ex = t <= 0 ? ax : bx, ey = t <= 0 ? ay : by;
            const ddx = px - ex, ddy = py - ey;
            const d = Math.hypot(ddx, ddy);
            if (d >= rc || d < 1e-5) continue;
            pen = rc - d; nx = ddx / d; ny = ddy / d;
          } else {
            // Face contact: signed distance along the segment's outward normal,
            // so a corner that crossed the line within a substep still resolves
            // (negative distance = buried → bigger push-out).
            const slen = Math.sqrt(slen2);
            nx = sdy / slen; ny = -sdx / slen;   // outward (up for floors)
            const sd = (px - (ax + sdx * t)) * nx + (py - (ay + sdy * t)) * ny;
            if (sd >= rc) continue;
            if (sd < -hs) continue;              // far past the line — wrong face, skip
            pen = rc - sd;
          }
          if (!best || pen > best.pen) {
            best = { pen, nx, ny, rx, ry, surface: terrain[i][2] || 0 };
          }
        }
      }
    }

    if (!best) break;
    touched = true;
    const { pen, nx, ny, rx, ry, surface } = best;

    // Positional correction — move the whole body out along the contact normal.
    ball.x += nx * pen;
    ball.y += ny * pen;

    // Velocity of the contact point = linear + rotational (ω × r).
    const cvx = ball.vx - ball.spin * ry;
    const cvy = ball.vy + ball.spin * rx;
    const vn  = cvx * nx + cvy * ny;
    if (vn < 0) {
      // Cubes deaden on impact — half the ball's restitution, capped well under 1.
      const surfaceBounce = surface === 1 ? params.grassBounce
                          : surface === 2 ? params.iceBounce
                          : surface === 9 ? RUBBER_BOUNCE
                          : params.bounce;
      const e  = Math.min(0.8, surfaceBounce * ballStat(selectedBall, 'bounce') * 0.55);
      const rn = rx * ny - ry * nx;
      const j  = -(1 + e) * vn / (1 + (rn * rn) / I);
      ball.vx   += j * nx;
      ball.vy   += j * ny;
      ball.spin += (rx * (j * ny) - ry * (j * nx)) / I;

      // Coulomb friction at the contact — this is what turns slide into tumble.
      const tx = -ny, ty = nx;
      const cvt = cvx * tx + cvy * ty;
      const rt  = rx * ty - ry * tx;
      let jt = -cvt / (1 + (rt * rt) / I);
      const mu  = surface === 2 ? 0.04 : surface === 1 ? 0.7 : 0.45;
      const cap = mu * Math.abs(j);
      if (jt >  cap) jt =  cap;
      if (jt < -cap) jt = -cap;
      ball.vx   += jt * tx;
      ball.vy   += jt * ty;
      ball.spin += (rx * (jt * ty) - ry * (jt * tx)) / I;

      if (-vn > soundImp) { soundImp = -vn; soundSurface = surface; }
    }
    if (ny < restNy) restNy = ny;
  }

  if (!touched) return false;

  // One clack per resolve, scaled by the hardest impact (mirrors the circle path).
  if (soundImp > 0.8) {
    const _f = Math.min(1, soundImp / 12);
    const _snd = soundSurface === 1 ? 'bounceSoft' : soundSurface === 2 ? 'bounceIce' : 'bounce';
    SFX.play(_snd, { gain: 0.25 + 0.75 * _f, rate: 0.8 + 0.4 * _f });
    if (typeof Ach !== 'undefined') Ach.contact(soundSurface === 2 ? 'ice' : soundSurface === 1 ? 'grass' : 'terrain');
  }

  // Rest, fast path: supported from below, barely translating, barely rotating.
  // The cube has cleanly settled onto a face this very tick.
  const _spd = Math.hypot(ball.vx, ball.vy);
  if (restNy < -0.6 && _spd < params.restSpeed * 1.6 && Math.abs(ball.spin) < 0.015) {
    ball.vx = 0; ball.vy = 0; ball.spin = 0;
    ball.resting = true;
    _cubeRestT = 0;
    return true;
  }

  // Rest, slow path (sleep hysteresis): a cube rocking in its limit cycle never
  // trips the fast path. Count consecutive calm, grounded ticks; once it holds
  // calm long enough, force it to sleep. A real tumble (high spd/spin) zeroes the
  // counter every tick, so this can't freeze a cube mid-roll.
  if (restNy < -0.5 && _spd < CUBE_SLEEP_SPD && Math.abs(ball.spin) < CUBE_SLEEP_SPIN) {
    if (++_cubeRestT >= CUBE_SLEEP_TICKS) {
      ball.vx = 0; ball.vy = 0; ball.spin = 0;
      // Snap to the nearest flat face so it settles square — but only if it's
      // already close to one (don't yank a cube genuinely balanced on a corner).
      const snap = Math.round(ball.angle / (Math.PI / 2)) * (Math.PI / 2);
      if (Math.abs(ball.angle - snap) < CUBE_SNAP_TOL) ball.angle = snap;
      ball.resting = true;
      _cubeRestT = 0;
    }
  } else {
    _cubeRestT = 0;
  }
  return true;
}

// Spatial index for the Underground ceiling polyline — mirror of the terrain
// index above. Empty (and every ceiling query a cheap no-op) on non-cave levels.
const ceilingBuckets = new Map();
function buildCeilingIndex() {
  ceilingBuckets.clear();
  for (let i = 0; i < ceiling.length - 1; i++) {
    const x1 = ceiling[i][0], x2 = ceiling[i + 1][0];
    const lo = Math.floor(Math.min(x1, x2) / TERRAIN_BUCKET_W);
    const hi = Math.floor(Math.max(x1, x2) / TERRAIN_BUCKET_W);
    for (let b = lo; b <= hi; b++) {
      let bucket = ceilingBuckets.get(b);
      if (!bucket) { bucket = []; ceilingBuckets.set(b, bucket); }
      bucket.push(i);
    }
  }
}

// Ceiling collision — same closest-point push-out + bounce as collideTerrain,
// but the ceiling is solid rock with no surface types and nothing rests against
// it (the normal points downward, away from any floor). No-op when ceiling is
// empty. Called from the same sub-step loop so fast shots can't tunnel through.
function collideCeiling() {
  if (ceiling.length < 2) return false;
  let bestPen = 0, bestNx = 0, bestNy = 1, bestIdx = -1;
  const r = ball.radius;
  const bMin = Math.floor((ball.x - r) / TERRAIN_BUCKET_W);
  const bMax = Math.floor((ball.x + r) / TERRAIN_BUCKET_W);
  for (let b = bMin; b <= bMax; b++) {
    const bucket = ceilingBuckets.get(b);
    if (!bucket) continue;
    for (const i of bucket) {
      const [ax, ay] = ceiling[i];
      const [bx, by] = ceiling[i + 1];
      if (Math.max(ax, bx) < ball.x - r || Math.min(ax, bx) > ball.x + r) continue;
      if (Math.max(ay, by) < ball.y - r || Math.min(ay, by) > ball.y + r) continue;
      const cp = closestPointOnSegment(ball.x, ball.y, ax, ay, bx, by);
      const cdx = ball.x - cp.x, cdy = ball.y - cp.y;
      const dist2 = cdx * cdx + cdy * cdy;
      if (dist2 >= r * r) continue;
      const dist = Math.sqrt(dist2);
      const pen = r - dist;
      if (pen > bestPen) {
        bestPen = pen;
        bestIdx = i;
        if (dist < 1e-5) { bestNx = 0; bestNy = 1; }
        else { bestNx = cdx / dist; bestNy = cdy / dist; }
      }
    }
  }
  if (bestPen <= 0) return false;

  // Surface painted on the contacted ceiling segment (1 grass · 2 ice · 5 death).
  const surf = (bestIdx >= 0 && ceiling[bestIdx] && ceiling[bestIdx][2]) || 0;
  if (surf === 5 && !ball.resting && typeof killboxRespawn === 'function') { killboxRespawn(); return true; }

  ball.x += bestNx * bestPen;
  ball.y += bestNy * bestPen;

  const vn = ball.vx * bestNx + ball.vy * bestNy;
  if (vn < 0) { // moving into the rock — bounce
    const surfaceBounce = surf === 1 ? params.grassBounce : surf === 2 ? params.iceBounce : surf === 9 ? RUBBER_BOUNCE : params.bounce;
    const bounceFactor = surfaceBounce * ballStat(selectedBall, 'bounce');
    const newVn = -vn * bounceFactor;
    const dvn = newVn - vn;
    ball.vx += dvn * bestNx;
    ball.vy += dvn * bestNy;
    const _imp = -vn;
    if (_imp > 0.6) SFX.play('thunk', { gain: Math.min(1, 0.3 + _imp / 12), rate: 0.9 + Math.min(1, _imp / 12) * 0.4 });
  }
  return true;
}

// Floating-island collision. Each island (game-setup.js `islands`) is a closed
// world-space polygon; we collide the ball against each exactly like a poly
// OBJECT — deepest-edge push-out + bounce/drag via resolveObjectCollision — so
// the ball bounces off the sides and can land & rest on the flat top. Returns
// true if an island is currently SUPPORTING the ball (upward-facing contact),
// which step() folds into `supportedByObject` so it can come to rest up there.
const ISLAND_DEF = { bounce: 0.45, drag: 0.978 }; // terrain-like feel
function collideIslands() {
  const _isles = typeof runtimeIslands !== 'undefined' ? runtimeIslands
               : typeof islands !== 'undefined' ? islands : null;
  if (!_isles || _isles.length === 0) return false;
  const r = ball.radius;
  let supported = false;
  for (const poly of _isles) {
    if (poly.length < 3) continue;
    // Broad-phase bbox cull (islands are small vertex counts, cheap to bound).
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of poly) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
    if (ball.x + r < minX || ball.x - r > maxX || ball.y + r < minY || ball.y - r > maxY) continue;
    const res = circlePolyCollide(ball.x, ball.y, r, poly);
    if (!res.hit) continue;
    // Surface painted on the contacted edge (vertex i carries edge i→i+1's type).
    const surf = (res.edge >= 0 && poly[res.edge] && poly[res.edge][2]) || 0;
    if (surf === 5) {                                   // death — back to the tee
      if (!ball.resting && typeof killboxRespawn === 'function') { killboxRespawn(); return supported; }
    }
    const def = surf === 1 ? { bounce: params.grassBounce, drag: params.grassDrag }
              : surf === 2 ? { bounce: params.iceBounce,   drag: params.iceDrag }
              : surf === 9 ? { bounce: RUBBER_BOUNCE,       drag: RUBBER_DRAG }
              : ISLAND_DEF;
    if (resolveObjectCollision(def, res)) supported = true;
  }
  return supported;
}

// --- CAMERA ---
// World coords → screen coords: subtract camera.x, camera.y.
// Camera eases toward the ball so following feels smooth, not jerky.
const camera = { x: 0, y: 0 };
function updateCamera() {
  // Attract-mode backdrop: the camera is parked on a hand-picked random section
  // of the course (see ensureMenuBackdrop). Hold it there rather than easing back
  // to the frozen tee ball.
  if (typeof game !== 'undefined' && game.attractMode) return;
  // While a missile is in flight the camera chases it instead of the ball — you're
  // piloting the missile, so that's where the action is. Centred a touch low so you
  // can see ahead of a climbing missile.
  if (typeof missile !== 'undefined' && missile) {
    const mtx = missile.x - W * 0.5;
    const mty = missile.y - H * 0.45;
    camera.x += (mtx - camera.x) * 0.12;
    camera.y += (mty - camera.y) * 0.12;
    return;
  }
  // Just detonated — linger on the blast for ~1 s before easing back to the ball.
  if (typeof missileCamHold !== 'undefined' && missileCamHold.timer > 0) {
    missileCamHold.timer--;
    const htx = missileCamHold.x - W * 0.5;
    const hty = missileCamHold.y - H * 0.45;
    camera.x += (htx - camera.x) * 0.12;
    camera.y += (hty - camera.y) * 0.12;
    return;
  }
  // A tee glider in flight gets the same chase treatment as a missile…
  if (typeof plane !== 'undefined' && plane) {
    const ptx = plane.x - W * 0.5;
    const pty = plane.y - H * 0.45;
    camera.x += (ptx - camera.x) * 0.12;
    camera.y += (pty - camera.y) * 0.12;
    return;
  }
  // …and a linger on the freshly planted (or soggily lost) tee after it lands.
  if (typeof planeCamHold !== 'undefined' && planeCamHold.timer > 0) {
    planeCamHold.timer--;
    const htx = planeCamHold.x - W * 0.5;
    const hty = planeCamHold.y - H * 0.6;
    camera.x += (htx - camera.x) * 0.12;
    camera.y += (hty - camera.y) * 0.12;
    return;
  }

  // Vertical tower levels (the Spire): follow the ball DIRECTLY — centred
  // horizontally in the narrow shaft, biased low so the climb above stays in
  // view. Skips the terrain-anchored lift below, whose cap would otherwise let
  // the ball fly off the top of a tall spire once it climbed past ~0.45·H.
  if (typeof currentLevel !== 'undefined' && currentLevel && currentLevel.vertical) {
    camera.x += ((ball.x - W * 0.5) - camera.x) * 0.10;
    camera.y += ((ball.y - H * 0.6) - camera.y) * 0.10;
    return;
  }

  // Horizontal: ball is biased toward 40% from left so we see ahead of it.
  const targetX = ball.x - W * 0.4;
  // Vertical: track the terrain surface the ball is on, not the topmost surface.
  // terrainYAt returns the topmost (ceiling) surface, which snaps the camera up
  // when the ball is under an overhang. terrainFloorInfo with a large margin
  // finds the floor closest to the ball from below — identical to terrainYAt on
  // open terrain, but correctly ignores overhang ceilings.
  const floor = terrainFloorInfo(ball.x, ball.y + ball.radius + H);
  const groundY = floor.y < Infinity ? floor.y : terrainYAt(ball.x);

  // Camera lift on high drives: when the ball climbs well above the terrain,
  // pan the camera upward by half the ball's altitude. The terrain anchor stays
  // dominant for short hops (the first ~60 px of altitude don't move the camera),
  // and the lift is capped so a wild near-orbit doesn't reduce the terrain to a
  // strip at the bottom of the screen.
  const heightAboveGround = Math.max(0, groundY - ball.y);
  const liftRaw = Math.max(0, heightAboveGround - 60) * 0.5;
  const liftMax = H * 0.45;
  const lift    = Math.min(liftRaw, liftMax);
  let targetY = (groundY - lift) - H * 0.7; // terrain sits at 70% down the screen (minus the lift)

  // Void pits: FOLLOW the ball down the shaft (so you can see it fall and time a
  // flap out), keeping it around mid-screen — but stop descending once it sinks
  // into the deep slow zone, so the view frames the escapable part rather than
  // chasing to pure black. Beyond that the ball slips off the bottom to its doom.
  const _vw = ballInVoidBelowSurface();
  if (_vw) {
    const followY = Math.min(ball.y, _vw.y + VOID_SLOW_DEPTH + 140);
    targetY = followY - H * 0.5;
  }

  const ease = 0.08;
  camera.x += (targetX - camera.x) * ease;
  camera.y += (targetY - camera.y) * ease;
}

// ─── BALL SELECTION ──────────────────────────────────────────────
// The ball CATALOG (BALL_TYPES), the per-ball stat system (ballStat /
// effectiveRadius), unlock/purchase helpers (isBallUnlocked / buyBall) and the
// custom-ball mutator all live in balls.js (loaded before this file). Here we
// only track which ball is in play and apply its size to the live ball radius.
let selectedBall = BALL_TYPES[0];

function setSelectedBall(id) {
  const t = BALL_TYPES.find(b => b.id === id);
  if (!t || !isBallUnlocked(t)) return;
  selectedBall = t;
  ball.radius = effectiveRadius(t);
  Save.set('settings.ball', t.id);
}

// --- BALL ---
const ball = {
  x: 0, y: 0,
  vx: 0, vy: 0,
  radius: effectiveRadius(BALL_TYPES[0]),
  resting: true, // sitting on terrain, ready to be hit
  // Rotation — only meaningful for the cube ball, harmless for circles.
  // `angle` is the current visual rotation (radians); `spin` is angular velocity
  // (radians/tick), kicked up by drives and bounces so the cube tumbles jankily.
  angle: 0,
  spin: 0,
};

// True when the ball in play is a physics-cube (square shape, tumbling rotation).
// Both the dedicated Cube catalog ball (shape:'cube') and a custom ball that has
// acquired the 'cube' special via mutation get full cube physics.
function isCubeBall() {
  return !!(selectedBall && (selectedBall.shape === 'cube' || ballSpecial(selectedBall, 'cube') > 0));
}

// Cube rotation integrator. All the interesting rotational forces now come from
// collideCubeTerrain's real corner impulses — this just advances the angle from
// spin each tick and applies light air resistance to the rotation. No-op for
// round balls. (Walls and objects still hit the bounding circle; they don't
// torque the cube, which in practice reads fine — terrain is where cubes live.)
function cubeTick() {
  if (!isCubeBall()) return;
  if (ball.resting) { ball.spin = 0; return; }
  ball.angle += ball.spin;
  ball.spin  *= 0.996;   // light aerodynamic spin decay
}

// Restore previous ball choice if the player picked one in a prior session.
const savedBall = Save.get('settings.ball');
if (savedBall) setSelectedBall(savedBall);

// --- STROKE COUNTER ---
// `strokes` counts swings taken in the current run (informational, shown on hole-complete).
// Distinct from `game.shots` below, which is the *budget* — a depleting per-run resource.
let strokes = 0;

// Canonical starting shop prices (STARTING_PRICES) now live in shop.js, derived
// from SHOP_CONFIG so prices, multipliers, sale categories and appearance
// frequency are all configured in one data table. shop.js loads before this file.

// --- GAMEPLAY STATE (shots / slams / flaps / money / shop prices) ---
// Persistent across runs (R or restart-from-shop only restores the per-run counters
// to their *totals*; money and prices carry over). Wiped only on full page reload.
const game = {
  // Per-run depleting counters (reset to *Total when the run resets):
  shots: 3,    shotsTotal: 3,
  slams: 0,    slamsTotal: 0,
  flaps: 0,    flapsTotal: 0,
  missiles: 0, missilesTotal: 0,   // controllable demolition missiles (lifetime tally; firing is forced post-shop)
  planes: 0,   planesTotal: 0,     // tee gliders (lifetime tally; firing is forced post-shop)
  armedExotic: null,               // null | 'missile' | 'glider' — bought an exotic; must be fired at the next tee
  // Persistent upgrades:
  driveLevel: 0,      // 0–7 (DRIVE_MAX); each level: +20% force, +3.5° inaccuracy cone
  superSlamLevel: 0,  // 0 = no super slam; 1–5 increase charge time & force
  superFlapLevel: 0,  // 0 = no super flap; 1–5 increase sustained-lift duration
  money: 0,
  saleCategory: null, // category on sale this shop visit (null = no sale); a sale
                      // discounts every item sharing this category
  saleDiscount: 0,    // fraction off: 0.10 / 0.25 / 0.33 / 0.50
  shopFreqHidden: null, // Set of item ids not offered this visit (frequency roll)
  gems: 0,              // "rubies" (◆) — earned per first-sink this course, spent on shop exotics (resets each course)
  gemsCollected: 0,     // total rubies EARNED this course (never spent down) — gates the exotic row at ≥3
  gemItem: 'missiles',  // which ruby exotic is on the shelf this visit (see shop.js)
  gemPrice: 3,          // this visit's flat exotic price in ◆ (2 or 3, swapped on shop open)
  gemBoughtThisVisit: false, // one exotic purchase allowed per shop visit
  rounds: 0,           // attempts since course start (incremented by resetBall)
  courseHoleCount: 0,  // holes at tee-off (set by pickLevel) — fixes par for scoring
  // Shop prices double with each purchase, independently per item.
  prices: { ...STARTING_PRICES },
  // Test mode — set via the editor's ∞ button. Bypasses every check below.
  infinite: false,
  // Mutator Test Chamber sandbox is active (see balls.js / game-boot.js). Like
  // infinite, but launched from the ball mutator to feel out a custom ball.
  testMode: false,
  // Tracks whether the shop menu is open, so we don't re-trigger out-of-shots detection.
  menuOpen: false,
  // True while a course is loaded purely as the start-menu backdrop (attract mode).
  // Keeps the dismiss keys from dropping the player into a shot-less, un-teed course.
  attractMode: false,
};

// Restore infinite-mode pref so reloads in test don't lose it.
if (Save.get('settings.infinite')) game.infinite = true;

// Format a dollar amount: whole numbers show no cents, fractions show 2dp.
function fmt(n) {
  // fmt runs inside the shop-refresh path, which the game loop drives on every
  // sink/out-of-shots. A non-number here (e.g. a price key that went missing)
  // must degrade gracefully rather than throw and brick the loop.
  if (typeof n !== 'number' || !isFinite(n)) return '$—';
  const s = n.toFixed(2);
  return '$' + (s.endsWith('.00') ? String(Math.round(n)) : s);
}


// Render the top-left HUD. Pips (●●○) read instantly for small counts;
// over 14 we fall back to "current/total" so the row doesn't sprawl.
function renderHUD() {
  const pip = (cur, total) => {
    if (game.infinite) return '<span class="infinite">∞</span>';
    if (total === 0) return '—';
    if (total > 14 || cur > 14) return `${cur} / ${total}`;
    let s = '';
    for (let i = 0; i < total; i++) {
      s += i < cur ? '●' : '<span class="empty">○</span>';
    }
    // Bonus pips beyond the normal cap (e.g. from a BIRDIE strike). Coloured
    // gold so the player can see the extra shot exists rather than rolling off
    // the right edge of the standard pip row.
    for (let i = total; i < cur; i++) {
      s += '<span class="bonus-pip">●</span>';
    }
    return s;
  };
  // Slam row: pips fill right-to-left so the leftmost empties first on use.
  // When the super slam is available, the leftmost FILLED pip is coloured orange —
  // it sits at the leading edge of the filled section and disappears naturally when
  // the super slam fires (game.slams-- makes it empty like any other spent pip).
  const slamPip = (cur, total) => {
    if (game.infinite) return '<span class="infinite">∞</span>';
    if (total === 0) return '—';
    if (total > 14) return `${cur} / ${total}`;
    const superAvail = game.superSlamLevel > 0 && !superSlamFiredThisShot;
    let s = '';
    for (let i = 0; i < total; i++) {
      const filled = i >= total - cur;
      // S pip = leftmost filled pip, only while super slam is still available
      if (filled && superAvail && i === total - cur) {
        s += '<span class="ss-pip">●</span>';
      } else {
        s += filled ? '●' : '<span class="empty">○</span>';
      }
    }
    return s;
  };
  // Flap row: the regular flap pips, plus — once super flap is owned — one extra
  // dedicated "flight ready" pip appended on the right. It glows blue while a flight
  // is banked for this shot and dims to grey once the flight pool is spent. (This
  // replaces the old S-Flap drain bar; the live drain shows as the ring on the ball.)
  const flapPip = (cur, total) => {
    if (game.infinite) return '<span class="infinite">∞</span>';
    const hasSuper = game.superFlapLevel > 0;
    if (total === 0 && !hasSuper) return '—';
    let s = '';
    if (total > 14) {
      s = `${cur} / ${total}`;
    } else {
      for (let i = 0; i < total; i++) {
        const filled = i >= total - cur;
        s += filled ? '●' : '<span class="empty">○</span>';
      }
    }
    if (hasSuper) {
      const avail = superFlapPool > 0;
      s += `<span class="sf-pip${avail ? '' : ' empty'}">●</span>`;
    }
    return s;
  };
  DOM.ghShots.innerHTML = pip(game.shots, game.shotsTotal);
  DOM.ghSlams.innerHTML = slamPip(game.slams, game.slamsTotal);
  DOM.ghFlaps.innerHTML = flapPip(game.flaps, game.flapsTotal);
  DOM.ghRounds.textContent = game.infinite ? '∞' : String(game.rounds);
  DOM.ghMoney.textContent = game.infinite ? '∞' : fmt(game.money);
  if (DOM.ghGems) DOM.ghGems.textContent = game.infinite ? '◆ ∞' : '◆ ' + game.gems;
}

// --- HOLE-IN ANIMATION ---
// When the ball sinks, we play a short "swallowed" animation before
// showing the menu. State machine: null | 'sinking' | 'done'
const holeAnim = {
  state: null,     // null = inactive, 'sinking' = playing, 'done' = menu shown
  timer: 0,        // frames elapsed
  duration: 40,    // total frames
  holeIdx: -1,
  startX: 0,
  startY: 0,
  startR: 6,
  firstSink: false, // this sink flipped the flag red → green (first this course) — earns a ruby
};

// Reset for a new RUN. Restores per-run counters to their totals, but preserves
// money and shop prices — those carry across runs and constitute the meta-progression.
function resetBall() {
  ball.x = teePoint.x;   // the tee — level default, or wherever a Tee Glider last landed
  ball.y = terrainYAt(ball.x) - ball.radius;
  ball.vx = 0;
  ball.vy = 0;
  ball.resting = true;
  ball.angle = 0;
  ball.spin = 0;
  _cubeRestT = 0;
  strokes = 0;
  game.shots = game.shotsTotal;
  game.slams = game.slamsTotal;
  game.flaps = game.flapsTotal;
  // Exotics aren't a restockable per-shot budget — they're fired once, on the
  // forced post-shop tee (game.armedExotic is preserved across this reset so the
  // compulsory launch survives an R / "tee off again").
  if (typeof missile !== 'undefined') missile = null; // cancel any in-flight missile
  if (typeof missileEngineLoop !== 'undefined' && missileEngineLoop) { missileEngineLoop.stop(); missileEngineLoop = null; } // silence the engine loop
  if (typeof missileCamHold !== 'undefined') missileCamHold.timer = 0; // drop any blast-cam hold
  if (typeof plane !== 'undefined') plane = null;                      // cancel any in-flight tee glider
  if (typeof planeCamHold !== 'undefined') planeCamHold.timer = 0;     // drop any tee-planted cam hold
  if (typeof cloudsReset === 'function') cloudsReset();   // reseed cloud field for the new run
  if (typeof portalReset === 'function') portalReset();   // clear warp suppression + flashes
  if (typeof enemiesReset === 'function') enemiesReset();  // re-home enemies + arm catch grace
  if (typeof turretsReset === 'function') turretsReset();  // clear rockets + re-arm turret grace
  if (typeof glassRestorePanes === 'function') glassRestorePanes(); // restore shattered panes for the new round
  for (const h of holes) h.sunk = false; // sunkSession persists across resets
  holeAnim.state = null;
  game.menuOpen = false;
  game.rounds++;
  _shotStartX     = ball.x;
  _shotMaxDist    = 0;
  _shotBumpersHit = null;
  _ballWasResting = true;
  // Water respawn anchor — where a ball that falls in a hazard returns to.
  // Starts at the tee; updated to wherever the ball next comes to rest.
  _lastRestX      = ball.x;
  _lastRestY      = ball.y;
  splashes.length = 0;
  lavaSpits.length = 0;
  for (const o of placedObjects) delete o._dripTimer; // reset stalactite drip cadence
  sandSinkAnim.active = false;
  sandSinkAnim.timer  = 0;
  repulsorHover.inField       = false;
  repulsorHover.timer         = 0;
  repulsorHover.shuttingDown  = false;
  repulsorHover.shutdownTimer = 0;
  repulsorHover.floorY        = Infinity;
  fanHover.timer         = 0;
  fanHover.shuttingDown  = false;
  fanHover.shutdownTimer = 0;
  // If the tee itself sits on/within a fan field, hold the fans off until the
  // first shot — same rule as a mid-course respawn onto a fan.
  fanHover.respawnHold   = (typeof _ballInFanField === 'function') ? _ballInFanField() : false;
  waterRespawn.pending = false;
  superSlamHeld   = false;
  superSlamCharge = 0;
  superSlamSnapped = false;
  preFreezeVx     = 0;
  preFreezeVy     = 0;
  superFlapActive = false;
  superFlapHeld   = false;
  superFlapHoldFrames = 0;
  // Flight pool is full at the tee — one complete flight is available per shot,
  // and refills again on every swing (see the mouseup / gamepad shot handlers).
  superFlapPool   = superFlapMaxFrames();
  // Note: superSlamFiredThisShot is reset ONLY at the start of a new swing
  // (mouseup / gamepad-A), not here — so R or restart-from-shop preserves the
  // "already used" state until you actually take a new shot.
  // Hide the shop menu if open — R during shop should reset *and* close.
  const menu = DOM.holeMenu;
  if (menu) menu.classList.remove('visible');
  // Snap camera to ball — no ease-in on reset
  camera.x = ball.x - W * 0.4;
  camera.y = terrainYAt(ball.x) - H * 0.7;
  renderHUD();
}

// Soft respawn for a lost ball (fell off world). Puts the ball back at the start
// but does NOT refund the shot budget — otherwise the player could intentionally
// drive off-world to get free shots. The run continues; if shots are exhausted,
// the loop's out-of-shots check picks it up next frame.
function respawnLostBall() {
  SFX.play('lost');
  if (typeof Ach !== 'undefined') Ach.fire('offWorld'); // comeback-kid (fell off, then sank it)
  // Keep the same X so the ball falls back roughly where it went missing.
  // Place it well above the terrain at that X and let gravity do the rest.
  const groundY = terrainYAt(ball.x);
  ball.y = groundY - 100;
  ball.vx = 0;
  ball.vy = 0;
  ball.resting = false;
  // Snap camera so the player sees the ball drop in from above the landing zone.
  camera.x = ball.x - W * 0.4;
  camera.y = groundY - H * 0.7;
}

// Note: resetBall() is NOT called at boot — the start menu loads first and
// only invokes it after a level is picked.

// Mouse coords are screen-space; convert to world by adding camera offset.
let aiming = false;
let aimStart = null;        // world coords (the ball position)
let aimCurrent = null;      // world coords (where the mouse is)

function mouseToWorld(e) {
  return [e.clientX + camera.x, e.clientY + camera.y];
}

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  if (!currentLevel) return; // start menu is up — ignore canvas clicks
  if (teState.active) return;
  if (typeof missile !== 'undefined' && missile) return; // piloting a missile — no ball aiming
  if (typeof plane !== 'undefined' && plane) return;     // piloting a tee glider — same deal
  if (game.armedExotic) return; // must fire the bought exotic (press Z) before swinging
  if (!ball.resting) return;
  // No shots, no swing — the shop will appear momentarily anyway. Belt and braces:
  // this prevents an edge-case "click during shop fade-in" from queueing a phantom aim.
  if (game.shots <= 0 && !game.infinite) return;
  if (game.menuOpen) return;
  const [mx, my] = mouseToWorld(e);
  // Click anywhere — aim direction is from click point toward ball,
  // so dragging away from the ball still "loads" the slingshot direction.
  aiming = true;
  aimStart = [ball.x, ball.y];
  aimCurrent = [mx, my];
  SFX.play('aimStart');
});

canvas.addEventListener('mousemove', (e) => {
  if (aiming) aimCurrent = mouseToWorld(e);
});

canvas.addEventListener('mouseup', (e) => {
  // A release while editing must never fire a swing — drop any armed aim
  // (covers entering the editor mid-drag).
  if (teState.active) { aiming = false; return; }
  if (!aiming) return;
  aiming = false;
  const [mx, my] = mouseToWorld(e);
  let dx = aimStart[0] - mx;
  let dy = aimStart[1] - my;
  // driveStr scales how much benefit the ball gets per Drive upgrade level.
  // driveStr=1 (standard) is unchanged; >1 = more payoff per level, <1 = less.
  const driveBoost = 1 + game.driveLevel * 0.20 * ballStat(selectedBall, 'driveStr');
  const extendedMax = params.maxDragDist * driveBoost;
  const dist = Math.min(Math.hypot(dx, dy), extendedMax);
  if (dist < 2) return; // ignore tiny taps
  const baseAngle = Math.atan2(dy, dx);
  const excess = Math.max(0, dist - params.maxDragDist);
  const excessSpan = params.maxDragDist * (driveBoost - 1);
  const excessRatio = excessSpan > 0 ? excess / excessSpan : 0;
  // Per-ball accuracy: <1 widens the existing drive cone AND adds a base wobble
  // that grows with how hard the shot is pulled; >1 tightens the cone. accuracy=1
  // (every catalog ball but the wild ones) reproduces the exact old behaviour.
  const _accuracy = ballStat(selectedBall, 'accuracy');
  const levelCone = (Math.PI / 180) * 3.5 * game.driveLevel * excessRatio / _accuracy;
  const baseCone  = (Math.PI / 180) * 7 * Math.max(0, 1 / _accuracy - 1) * Math.min(1, dist / params.maxDragDist);
  const halfCone  = levelCone + baseCone;
  const angle = baseAngle + (Math.random() - 0.5) * 2 * halfCone;
  // Per-ball power scales the whole launch (stronger / weaker max hit).
  const _power = params.power * ballStat(selectedBall, 'power');
  ball.vx = Math.cos(angle) * dist * _power;
  ball.vy = Math.sin(angle) * dist * _power;
  ball.resting = false;
  // The cube launches with a hefty, slightly random topspin so it tumbles off
  // the tee (sign matches travel so ground friction reinforces the roll).
  if (isCubeBall()) {
    ball.spin = Math.sign(ball.vx || 1) * (0.12 + Math.random() * 0.12);
  }
  // Tee-off thwack — louder and higher-pitched the harder you pull back.
  const _shotPow = extendedMax > 0 ? Math.min(1, dist / extendedMax) : 0.5;
  SFX.play('shot', { gain: 0.45 + 0.55 * _shotPow, rate: 0.85 + 0.45 * _shotPow });
  strokes++;
  _onShotStart();
  if (!game.infinite) {
    game.shots--;
    // Slams and flaps refresh each shot — they're a per-swing budget, not a per-run budget.
    game.slams = game.slamsTotal;
    game.flaps = game.flapsTotal;
  }
  superSlamFiredThisShot = false;
  superFlapActive        = false;
  superFlapHeld          = false;
  superFlapHoldFrames    = 0;
  superFlapPool          = superFlapMaxFrames(); // each shot refills a full flight
  renderHUD();
});

window.addEventListener('keydown', (e) => {
  // Full-screen mutator lab is open: Esc closes it, everything else is swallowed
  // so stray keys never leak to the paused game underneath. Checked before the
  // no-level guard so it works even on first load (before any course is picked).
  if (DOM.mutatorScreen && DOM.mutatorScreen.classList.contains('visible')) {
    if (e.key === 'Escape' && typeof closeMutator === 'function') closeMutator();
    return;
  }
  // Suppress all gameplay keys while the start menu is up.
  if (!currentLevel) return;
  // In the mutator Test Chamber (and not under the mutator overlay), M or Esc
  // returns to the mutator. exitTestChamber lives in game-boot.js.
  if (game.testMode && !game.menuOpen && (e.key === 'm' || e.key === 'M' || e.key === 'Escape')) {
    if (typeof exitTestChamber === 'function') exitTestChamber();
    return;
  }
  if (e.key === 't' || e.key === 'T') { teState.active ? teExit() : teEnter(); return; }
  if (e.key === 'm' || e.key === 'M') {
    if (game.menuOpen && DOM.startMenu.classList.contains('visible') && currentLevel && !game.attractMode) {
      dismissStartMenu();
    } else if (!game.menuOpen) {
      if (teState.active) teExit();
      showStartMenu();
    }
    return;
  }
  if (e.key === 'Escape' && teState.active) {
    if (teState.placingDef) {
      teState.placingDef = null;
      document.querySelectorAll('.te-obj-btn').forEach(b => b.classList.remove('active'));
      teStatus(TE_DEFAULT_STATUS);
    }
    if (teState.placingHole) {
      teState.placingHole = false;
      DOM.teAddHole.classList.remove('active');
      teStatus(TE_DEFAULT_STATUS);
    }
    return;
  }
  if (teState.active && (e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E')) {
    teRotateHoveredObject(e.key.toLowerCase() === 'e' ? 1 : -1, e.repeat);
    e.preventDefault();
    return;
  }
  if (e.key === 'r' || e.key === 'R') { resetBall(); return; }

  // Compulsory exotic: after buying a missile/glider, the next tee makes you fire
  // it before normal play. Z launches it (ball is resting, so this runs before the
  // ball-resting guard below and never collides with the mid-air slam on Z).
  if (game.armedExotic &&
      !(typeof missile !== 'undefined' && missile) &&
      !(typeof plane !== 'undefined' && plane)) {
    if (e.key === 'z' || e.key === 'Z') {
      if (e.repeat) return;
      if (typeof fireArmedExotic === 'function') fireArmedExotic();
      return;
    }
  }

  if (ball.resting) return;

  if (e.key === 'z' || e.key === 'Z') {
    // Ignore browser auto-repeat — otherwise every repeat keydown (every ~30-50 ms while
    // held) resets superSlamCharge to 0, which makes the freeze block stop firing and
    // the ball drop. The keyup listener is the only thing that should end the hold.
    if (e.repeat) return;
    if (game.slams <= 0 && !game.infinite) return;
    if (ball.resting) return;
    // Start hold — fire on keyup (see keyup listener below).
    superSlamHeld  = true;
    superSlamCharge = 0;
    superSlamSnapped = false;
    return;
  }

  if (e.key === 'x' || e.key === 'X') {
    // Ignore auto-repeat: we only act on the genuine first press. beginFlap fires a
    // regular flap and arms the super-flap hold; holding X past the threshold then
    // promotes it into a super flap (handled in step()), and keyup ends it — same
    // tap-vs-hold pattern as Z / super-slam.
    if (e.repeat) return;
    beginFlap();
    return;
  }

});

// Keyup Z/X: Z resolves the super-slam hold; X cancels an active super flap early.
window.addEventListener('keyup', (e) => {
  if (!currentLevel) return;

  if (e.key === 'x' || e.key === 'X') {
    // Releasing X ends an in-progress hold-charge and PAUSES an active super flap —
    // the unspent pool time stays banked for the next hold this shot.
    superFlapHeld = false;
    superFlapHoldFrames = 0;
    superFlapActive = false;
    return;
  }

  if (e.key !== 'z' && e.key !== 'Z') return;
  if (!superSlamHeld) return;
  superSlamHeld = false;
  const charge = superSlamCharge;
  superSlamCharge = 0;
  if (charge >= SUPER_SLAM_HOLD_THRESHOLD && game.superSlamLevel > 0 && !ball.resting && !superSlamFiredThisShot) {
    fireSuprSlam(charge);
  } else {
    requestSlam();
  }
});

let flashType = null;
let slamTimer = 0;
let flapTimer = 0;
let slamBuffered = false;
let flapBuffered = false;

// Slam-cooldown feedback state (see the cooldown ring + pops in game-render.js).
let slamSuper       = false; // was the in-progress cooldown started by a super slam? (ring colour)
let slamReadyFlash  = 0;     // ticks left on the green "ready again" pop when cooldown clears
let slamDeniedFlash = 0;     // ticks left on the red "not yet" blink when a press is rejected

// Super-slam hold state — set by the Z keydown/gamepad handler, consumed on release.
let superSlamHeld          = false;
let superSlamCharge        = 0;
let superSlamSnapped       = false; // true once this hold has crossed the freeze threshold (one-shot snapshot + SFX)
let preFreezeVx            = 0;    // ball.vx snapshot at moment freeze threshold is crossed
let preFreezeVy            = 0;    // ball.vy snapshot — restored alongside vx so all momentum returns
let superSlamFiredThisShot = false; // once-per-shot guard — reset only at the start of a new swing

// --- SHOT-STAT TRACKING (distance drives + bumper achievements) ---
// Reset on every new swing; checked when ball comes to rest (or sinks).
let _shotStartX      = 0;      // ball.x at shot moment
let _shotMaxDist     = 0;      // peak |x - startX| during the swing
let _shotBumpersHit  = null;   // Set of distinct bumper objects struck; null until first shot
let _ballWasResting  = true;   // previous-tick resting state — used to detect landing transitions
// Minimum horizontal speed required to skip — slower than this and the ball sinks/bogs
// normally. The 25–28% speed loss per skip means ~3–6 natural skips on a brisk shot.
const MIN_SKIM_SPEED  = 3.5;
const SKIM_LOSS_WATER = 0.73;   // 27% speed loss per skip on water/lava
const SKIM_LOSS_SAND  = 0.67;   // 33% loss on sand (stickier surface)

// --- WATER HAZARD ----------------------------------------------------------
// A ball that dips below a water surface is teleported back to where it last
// came to rest (the tee on the first shot). The shot is NOT refunded — the
// splash costs you the stroke, exactly like a real water hazard. Only genuine
// dry-land rests are ever recorded here, so the anchor is always safe.
let _lastRestX = 0;
let _lastRestY = 0;

// Short-lived entry splashes, drawn by drawSplashes() and aged in physicsTick().
const splashes = [];
function spawnSplash(x, y) {
  const drops = [];
  for (let i = 0; i < 7; i++) {
    const a  = -Math.PI / 2 + (Math.random() - 0.5) * 1.7;
    const sp = 1.5 + Math.random() * 2.4;
    drops.push({ ox: (Math.random() - 0.5) * 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
  }
  splashes.push({ x, y, t: 0, life: 28, drops });
}

// A liquid body's type, defaulting to 'water' for legacy bodies with no type.
function liquidType(w) { return w.type || 'water'; }

// The liquid body the ball is currently submerged in, or null. "Submerged" =
// the ball's centre has crossed below the surface line within the body's span.
// `types`, if given, restricts the match to those liquid kinds.
function ballInLiquid(types) {
  for (const w of waterBodies) {
    if (types && !types.includes(liquidType(w))) continue;
    if (ball.x >= w.xMin && ball.x <= w.xMax && ball.y > w.y + 1) return w;
  }
  return null;
}

// Respawn-hold state. On a splash the ball doesn't return instantly — it hangs
// frozen underwater (sinking + fading visually) for WATER_RESPAWN_DELAY ticks
// so the splash reads, then drops back at the last dry rest. While `pending`,
// physicsTick() runs nothing but the countdown, so input/hole/out-of-shots
// logic is naturally suspended too.
const WATER_RESPAWN_DELAY    = 75;  // ~1.25 s at 60 Hz
// Repulsor pad field constants.
// Equilibrium hover height ≈ REPULSOR_FIELD_H × (1 − gravity/repulsorLift).
const REPULSOR_FIELD_H       = 200; // px above surface where lift applies
const REPULSOR_ACTIVE_TICKS  = 180; // 3 s before auto-shutoff
const REPULSOR_SHUTOFF_TICKS = 72;  // burst-ring animation length (ticks)

// State for one repulsor interaction at a time.
// inField — ball is currently lifted by a repulsor field
// timer   — continuous ticks in field (resets when ball leaves or switches pad)
// shuttingDown / shutdownTimer — pad powered off, playing shutdown animation
// padXMin/padXMax — world-x range of the current pad (for rendering)
// floorY  — terrain y directly under the ball while in field (for beam root)
const repulsorHover = {
  inField:       false,
  timer:         0,
  shuttingDown:  false,
  shutdownTimer: 0,
  anchorX:       0,
  padXMin:       0,
  padXMax:       0,
  floorY:        Infinity,
};

// Walk terrain left/right from world-x to find the full contiguous run of
// surface-3 segments. Returns { xMin, xMax } of the group, or null if none.
function _repulsorPadRange(px) {
  for (let i = 0; i < terrain.length - 1; i++) {
    const x1 = terrain[i][0], x2 = terrain[i + 1][0];
    if (px >= Math.min(x1, x2) && px <= Math.max(x1, x2) && terrain[i][2] === 3) {
      let lo = i, hi = i;
      while (lo > 0 && terrain[lo - 1][2] === 3) lo--;
      while (hi < terrain.length - 2 && terrain[hi + 1][2] === 3) hi++;
      return { xMin: terrain[lo][0], xMax: terrain[hi + 1][0] };
    }
  }
  return null;
}
// `explode` distinguishes a lava detonation (fireball, no underwater-sink visual)
// from an ordinary water splash; both share the return-to-last-rest countdown.
const waterRespawn  = { pending: false, timer: 0, x: 0, y: 0, surfaceY: 0, explode: false };
// Sand nestle animation — eases the ball visually into the sand after it settles.
// Tweak SAND_SINK_DURATION (ticks at 60 Hz) to taste.
const SAND_SINK_DURATION = 22;  // ~0.37 s
const sandSinkAnim = { active: false, timer: 0 };

// --- SAND (liquid) -------------------------------------------------------
// Sand placed as a liquid floods a basin like water, but instead of being a
// hazard it just bogs the ball down — heavy friction, same as the 'sand' object.
// Applied every tick the ball's centre is below a sand surface.
// Returns the sand body the ball is currently resting/rolling on top of (bottom
// within 6 px of the sand surface and inside its x span), or null.
function ballOnSandSurface() {
  for (const w of waterBodies) {
    if (liquidType(w) !== 'sand') continue;
    if (ball.x < w.xMin || ball.x > w.xMax) continue;
    if (Math.abs((ball.y + ball.radius) - w.y) < 6) return w;
  }
  return null;
}

// True if the ball is horizontally over any sand body — used to suppress the
// drop shadow (which would otherwise be cast onto the sand surface).
function ballOverSand() {
  for (const w of waterBodies) {
    if (liquidType(w) !== 'sand') continue;
    if (ball.x >= w.xMin && ball.x <= w.xMax) return true;
  }
  return false;
}

// Treat the sand body surface as a soft physical landing pad. Called inside each
// physics substep (like collideTerrain). Returns true when a collision was
// resolved so the caller can retry the iteration if needed.
function collideSandSurface() {
  if (ball.resting) return false;
  for (const w of waterBodies) {
    if (liquidType(w) !== 'sand') continue;
    if (ball.x < w.xMin || ball.x > w.xMax) continue;
    const overlap = (ball.y + ball.radius) - w.y;
    if (overlap <= 0) continue;
    // Push ball above the sand surface.
    ball.y -= overlap;
    // Sand skim: same velocity-gated logic as liquid, but sand is stickier so
    // the per-hop speed loss is higher (33%). Fewer natural skips than water.
    if (ballSpecial(selectedBall, 'skim') > 0
        && ball.vy > 0.3
        && Math.abs(ball.vx) >= MIN_SKIM_SPEED
        && Math.abs(ball.vx) >= ball.vy * 0.7) {
      ball.vy  = -Math.abs(ball.vy) * 0.45;
      ball.vx *= SKIM_LOSS_SAND;
      SFX.play('splash', { gain: 0.3, rate: 1.5 });
      return true;
    }
    if (ball.vy > 0) {
      // Sand bounce: softer than normal terrain but not dead — matches the sand
      // object's feel better (object bounce = 0.3; using ~0.55× of params.bounce
      // gets us close). No lateral penalty here — rolling drag handles friction.
      ball.vy = -ball.vy * params.bounce * 0.55;
    }
    if (Math.hypot(ball.vx, ball.vy) < params.stopFloor) {
      ball.vx = 0; ball.vy = 0; ball.resting = true;
    }
    return true;
  }
  return false;
}

// Apply sand drag while the ball is on or rolling across a sand body surface.
// Now detects the ball by proximity to the surface (not by submerged centre).
function applySandDrag() {
  if (teState.active || holeAnim.state || waterRespawn.pending) return;
  if (!ballOnSandSurface()) return;
  // Slightly less friction than the sand object (0.7 per tick) — the object
  // feel is accurate for a placed block but a liquid sand surface should let
  // the ball roll a little further before bogging down. Tweak freely.
  ball.vx *= 0.84;
  ball.vy *= 0.84;
}

// ─── FAN SURFACES (terrain surface type 4) ──────────────────────────
// A fan segment blows the ball PERPENDICULARLY away from itself: straight up
// off a floor, sideways off a wall, diagonally off a slope. Comparable peak
// force to an anti-magnet but with more reach, and a linear falloff — full
// strength at the grille, zero at FAN_RANGE. Painted in the editor like
// grass/ice/repulsor; always on (no charge timer — that's the repulsor's bit).
const RUBBER_BOUNCE = 0.85;   // very high restitution — ball keeps most energy on each bounce
const RUBBER_DRAG   = 0.965;  // slightly grippier than default (0.978) but far from grass (0.88)

const FAN_RANGE         = 280;   // px of reach measured perpendicular from the segment
const FAN_STRENGTH      = 0.65;  // velocity added per tick right at the grille
const FAN_LATERAL_BLEED = 0.05;  // fraction of seg length the field extends past each end (0 = flush with visual)

// Like the repulsor, fans run out of puff: after FAN_ACTIVE_TICKS of continuous
// blowing they shut down until the next swing (_onShotStart re-arms them), so a
// ball can never be parked forever in mid-air or pinned on a hill by a fan.
// One shared state for the whole fan system, mirroring repulsorHover's
// one-interaction-at-a-time model.
const FAN_ACTIVE_TICKS  = 150;  // 2.5 s of lift before the fans tire
const FAN_SHUTOFF_TICKS = 60;   // wind-down animation length (render-side fade)
// respawnHold: set true when the ball respawns onto/within a fan field, so the
// fans stay OFF until the player's next shot (else a respawned ball would be
// blown off its landing spot before it could be aimed). Cleared in _onShotStart.
const fanHover = { timer: 0, shuttingDown: false, shutdownTimer: 0, respawnHold: false };

// Net fan push on the ball at its CURRENT position — pure geometry, no stamina
// budget and no application. Sums every floor / cave-ceiling / island fan segment
// whose field the ball sits inside. Shared by applyFanFields (which then runs the
// stamina budget and applies the result) and _ballInFanField (which only asks
// whether that vector is non-zero). Weight scaling happens at apply time, not here.
function _fanForceAt() {
  let fx = 0, fy = 0;
  const bMin = Math.floor((ball.x - FAN_RANGE) / TERRAIN_BUCKET_W);
  const bMax = Math.floor((ball.x + FAN_RANGE) / TERRAIN_BUCKET_W);
  let seen = null; // lazily created — most ticks touch no fan segments at all
  for (let b = bMin; b <= bMax; b++) {
    const bucket = terrainBuckets.get(b);
    if (!bucket) continue;
    for (const i of bucket) {
      if (terrain[i][2] !== 4) continue;
      if (seen && seen.has(i)) continue;
      (seen = seen || new Set()).add(i);
      const [ax, ay] = terrain[i];
      const [bx, by] = terrain[i + 1];
      const sdx = bx - ax, sdy = by - ay;
      const slen2 = sdx * sdx + sdy * sdy;
      if (slen2 < 1e-6) continue;
      let t = ((ball.x - ax) * sdx + (ball.y - ay) * sdy) / slen2;
      if (t < -FAN_LATERAL_BLEED || t > 1 + FAN_LATERAL_BLEED) continue;
      t = Math.max(0, Math.min(1, t));
      const dx = ball.x - (ax + sdx * t);
      const dy = ball.y - (ay + sdy * t);
      const d = Math.hypot(dx, dy);
      if (d >= FAN_RANGE || d < 1e-4) continue;
      const slen = Math.sqrt(slen2);
      const nx = sdy / slen, ny = -sdx / slen;     // outward normal (up for floors)
      if (dx * nx + dy * ny <= 0) continue;        // behind the grille — no push
      const s = FAN_STRENGTH * (1 - d / FAN_RANGE);
      fx += nx * s;
      fy += ny * s;
    }
  }
  // Fan (4) OR repulsor (3) painted on the cave CEILING or on ISLAND edges blow
  // the ball straight away from that surface (down off a ceiling, outward off an
  // island). Same range/strength as the floor fan; pushes along ball−closestPoint.
  const _segBlow = (ax, ay, bx, by) => {
    const sdx = bx - ax, sdy = by - ay, slen2 = sdx * sdx + sdy * sdy;
    if (slen2 < 1e-6) return;
    let t = ((ball.x - ax) * sdx + (ball.y - ay) * sdy) / slen2;
    if (t < -FAN_LATERAL_BLEED || t > 1 + FAN_LATERAL_BLEED) return;
    t = Math.max(0, Math.min(1, t));
    const dx = ball.x - (ax + sdx * t), dy = ball.y - (ay + sdy * t);
    const d = Math.hypot(dx, dy);
    if (d >= FAN_RANGE || d < 1e-4) return;
    const s = FAN_STRENGTH * (1 - d / FAN_RANGE);
    fx += (dx / d) * s; fy += (dy / d) * s;
  };
  if (typeof ceiling !== 'undefined' && ceiling.length >= 2) {
    for (let i = 0; i < ceiling.length - 1; i++) {
      const sc = ceiling[i][2] || 0;
      if ((sc === 3 || sc === 4) &&
          Math.max(ceiling[i][0], ceiling[i + 1][0]) >= ball.x - FAN_RANGE &&
          Math.min(ceiling[i][0], ceiling[i + 1][0]) <= ball.x + FAN_RANGE) {
        _segBlow(ceiling[i][0], ceiling[i][1], ceiling[i + 1][0], ceiling[i + 1][1]);
      }
    }
  }
  if (typeof islands !== 'undefined') {
    for (const poly of islands) {
      if (poly.length < 2) continue;
      for (let i = 0; i < poly.length; i++) {
        const sc = poly[i][2] || 0;
        if (sc !== 3 && sc !== 4) continue;
        const a = poly[i], b = poly[(i + 1) % poly.length];
        _segBlow(a[0], a[1], b[0], b[1]);
      }
    }
  }
  return { fx, fy };
}

// True when a fan field currently reaches the ball at its present position. Used
// at respawn to decide whether to hold the fans off until the player's next shot.
function _ballInFanField() {
  const { fx, fy } = _fanForceAt();
  return fx !== 0 || fy !== 0;
}

// 0..1 proximity of the ball to the nearest fan surface (type-4 terrain on floor,
// cave ceiling, or islands). 1 = right at the grille, 0 = at or beyond FAN_RANGE.
// Unlike _fanForceAt this does NOT check which side of the fan the ball is on —
// the mechanical hum is audible from both sides.
function _fanProximity() {
  let best = 0;
  const checkSeg = (ax, ay, bx, by) => {
    const sdx = bx - ax, sdy = by - ay;
    const slen2 = sdx * sdx + sdy * sdy;
    if (slen2 < 1e-6) return;
    let t = ((ball.x - ax) * sdx + (ball.y - ay) * sdy) / slen2;
    if (t < -FAN_LATERAL_BLEED || t > 1 + FAN_LATERAL_BLEED) return;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(ball.x - (ax + sdx * t), ball.y - (ay + sdy * t));
    if (d < FAN_RANGE) best = Math.max(best, 1 - d / FAN_RANGE);
  };
  const bMin = Math.floor((ball.x - FAN_RANGE) / TERRAIN_BUCKET_W);
  const bMax = Math.floor((ball.x + FAN_RANGE) / TERRAIN_BUCKET_W);
  let seen = null;
  for (let b = bMin; b <= bMax; b++) {
    const bucket = terrainBuckets.get(b);
    if (!bucket) continue;
    for (const i of bucket) {
      if (terrain[i][2] !== 4) continue;
      if (seen && seen.has(i)) continue;
      (seen = seen || new Set()).add(i);
      checkSeg(terrain[i][0], terrain[i][1], terrain[i + 1][0], terrain[i + 1][1]);
    }
  }
  if (typeof ceiling !== 'undefined' && ceiling.length >= 2) {
    for (let i = 0; i < ceiling.length - 1; i++) {
      if ((ceiling[i][2] || 0) === 4 &&
          Math.max(ceiling[i][0], ceiling[i + 1][0]) >= ball.x - FAN_RANGE &&
          Math.min(ceiling[i][0], ceiling[i + 1][0]) <= ball.x + FAN_RANGE)
        checkSeg(ceiling[i][0], ceiling[i][1], ceiling[i + 1][0], ceiling[i + 1][1]);
    }
  }
  if (typeof islands !== 'undefined') {
    for (const poly of islands) {
      for (let i = 0; i < poly.length; i++) {
        if ((poly[i][2] || 0) === 4)
          checkSeg(poly[i][0], poly[i][1], poly[(i + 1) % poly.length][0], poly[(i + 1) % poly.length][1]);
      }
    }
  }
  return best;
}

// Drive the fan proximity hum in SFX. Scales proximity by the fan's current
// power so the audio follows the visual: full while active, fading during
// shutdown wind-down, silent during the post-respawn hold. Called each tick.
function updateFanHum() {
  if (typeof SFX === 'undefined' || !SFX.setFanHum) return;
  if (typeof game !== 'undefined' && game.menuOpen) { SFX.setFanHum(0); return; }
  if (fanHover.respawnHold) { SFX.setFanHum(0); return; }
  const prox  = _fanProximity();
  const power = fanHover.shuttingDown
    ? (fanHover.shutdownTimer / FAN_SHUTOFF_TICKS)
    : 1;
  SFX.setFanHum(prox * power);
}

// Push the ball with every fan field it currently sits in. Called once per
// physics tick (not per substep) so the strength constants read literally.
// Lighter balls get blown around more — wind cares about weight.
function applyFanFields() {
  if (teState.active || holeAnim.state || waterRespawn.pending) return;
  // Held off after a respawn onto a fan: no force until the player's next shot
  // re-arms the fans (see fanHover.respawnHold + _onShotStart).
  if (fanHover.respawnHold) return;
  // Exhausted: no force until a new shot re-arms. Drain the wind-down timer
  // (render-only — drives the fade), then sit dark.
  if (fanHover.shuttingDown) {
    if (fanHover.shutdownTimer > 0) fanHover.shutdownTimer--;
    return;
  }
  let { fx, fy } = _fanForceAt();
  if (!fx && !fy) {
    // Out of every fan field — the system catches its breath instantly,
    // mirroring how the repulsor timer resets when the ball leaves the pad.
    fanHover.timer = 0;
    return;
  }
  // In a field: run down the stamina budget; exhausted → shutdown until re-armed.
  if (++fanHover.timer >= FAN_ACTIVE_TICKS) {
    fanHover.shuttingDown  = true;
    fanHover.shutdownTimer = FAN_SHUTOFF_TICKS;
    fanHover.timer         = 0;
    SFX.play('repulsorOff');
    return;
  }
  // Cap the combined push so overlapping fans can't catapult the ball, then
  // scale by inverse weight (a beach ball sails, a lead ball barely stirs).
  let mag = Math.hypot(fx, fy);
  const cap = FAN_STRENGTH * 1.25;
  if (mag > cap) { fx *= cap / mag; fy *= cap / mag; mag = cap; }
  const wMul = 1 / ballStat(selectedBall, 'weight');
  ball.vx += fx * wMul;
  ball.vy += fy * wMul;
  // A fan under a resting ball blows it back into play.
  if (ball.resting && mag * wMul > 0.1) ball.resting = false;
}

// Liquid skim: a ball with the `skim` ability skips off a hazard surface while
// it still has enough horizontal speed. There is no fixed skip count — each skip
// bleeds 27% of horizontal speed, so the ball naturally skims 3–6 times on a
// brisk shot and 1–2 times on a slow one, then finally sinks.
function _tryLiquidSkim(w) {
  if (ballSpecial(selectedBall, 'skim') <= 0) return false;
  if (ball.vy <= 0.3)                        return false;  // must be descending
  if (Math.abs(ball.vx) < MIN_SKIM_SPEED)    return false;  // too slow to skip
  if (Math.abs(ball.vx) < ball.vy * 0.7)    return false;  // too steep to skip
  ball.y   = w.y - 2;                                       // kiss the surface
  ball.vy  = -Math.abs(ball.vy) * 0.42;                    // low hop
  ball.vx *= SKIM_LOSS_WATER;                               // shed horizontal speed
  ball.resting = false;
  spawnSplash(ball.x, w.y);
  SFX.play('splash', { gain: 0.4, rate: 1.3 });
  return true;
}

// If the ball is in a hazardous liquid (water or lava), begin the respawn hold
// (splash/blast now, return to last dry rest later). Returns true if a hold was
// started. Skipped while editing, mid-sink, or if a hold is already running.
function checkLiquidHazards() {
  if (teState.active || holeAnim.state || waterRespawn.pending) return false;
  const w = ballInLiquid(['water', 'lava']);
  if (!w) return false;
  if (_tryLiquidSkim(w)) return false;   // skipped off the surface — no hazard this time
  if (liquidType(w) === 'lava') {
    triggerLavaExplosion(ball.x, ball.y);
  } else {
    spawnSplash(ball.x, w.y);
    SFX.play('splash');
    if (typeof Ach !== 'undefined') Ach.fire('water'); // out-of-the-clouds (cloud → straight into water)
    waterRespawn.pending  = true;
    waterRespawn.timer    = WATER_RESPAWN_DELAY;
    waterRespawn.x        = ball.x;
    waterRespawn.y        = ball.y;
    waterRespawn.surfaceY = w.y;
    waterRespawn.explode  = false;
    ball.vx = 0;
    ball.vy = 0;
  }
  return true;
}

// ── VOID liquid ──────────────────────────────────────────────────────────────
// A cavity flooded with "void" becomes a sheer-walled bottomless pit. Below the
// surface the terrain floor is suppressed (see collideTerrain) so the ball falls
// straight through, and the camera follows it down (see updateCamera). The upper
// shaft plays with NORMAL physics — gravity pulls you down but a flap / super-flap
// can still claw you back over the lip. Past VOID_SLOW_DEPTH you wade into the
// thick dark: a depth-ramped DRAG slows everything (descent AND any flap), so the
// deeper you sink the harder it is to get out. At VOID_DEATH_DEPTH the ball is
// swallowed and respawned at the last dry rest — the same hold as a water splash.
const VOID_SLOW_DEPTH  = 130;   // px below the surface where the slow (dark) zone begins — kept
                                // shallow: this should read as a big carved DITCH you drop into
                                // (normal physics, short fall), not a long plunge down a shaft
const VOID_DEATH_DEPTH = 280;   // px below the surface before the ball dies (past the slow onset)
const VOID_SLOW_DRAG   = 0.16;  // max per-tick velocity bleed at the very bottom of the slow zone

// The void body the ball is currently inside (x-span) AND below the surface of,
// or null. Shared by the collision skip, the camera clamp and the hazard check.
function ballInVoidBelowSurface() {
  if (typeof waterBodies === 'undefined') return null;
  for (const w of waterBodies) {
    if (w.type !== 'void') continue;
    if (ball.x >= w.xMin && ball.x <= w.xMax && ball.y > w.y) return w;
  }
  return null;
}

// Slow-zone drag + death for a ball down a void pit. The upper shaft is drag-free
// (normal physics, flap-escapable); below VOID_SLOW_DEPTH a depth-ramped drag bites.
function checkVoidHazard() {
  if (teState.active || holeAnim.state || waterRespawn.pending) return;
  if (ball.resting) return;
  const w = ballInVoidBelowSurface();
  if (!w) return;
  const depth = ball.y - w.y;

  // Slow zone: normal physics until VOID_SLOW_DEPTH, then a drag that ramps up with
  // depth — the deep dark noticeably slows you, so a late flap can't save you.
  if (depth > VOID_SLOW_DEPTH) {
    const t    = Math.min(1, (depth - VOID_SLOW_DEPTH) / (VOID_DEATH_DEPTH - VOID_SLOW_DEPTH));
    const drag = 1 - VOID_SLOW_DRAG * t;
    ball.vx *= drag;
    ball.vy *= drag;
  }

  if (depth < VOID_DEATH_DEPTH) return;
  SFX.play('splash', { gain: 0.5, rate: 0.55 });   // a low swallowed-by-the-dark cue
  waterRespawn.pending  = true;
  waterRespawn.timer    = WATER_RESPAWN_DELAY;
  waterRespawn.x        = ball.x;
  waterRespawn.y        = ball.y;
  waterRespawn.surfaceY = w.y;
  waterRespawn.explode  = false;
  ball.vx = 0;
  ball.vy = 0;
}

// Death surface (terrain surface type 5): a glowing lethal floor. Touching it
// whisks the ball back to the last tee — the same respawn hold as the kill box
// and lava (it reuses killboxRespawn from enemies.js). Triggers on a moving ball
// the instant it's on a death segment, before it can register a rest there.
function checkDeathSurface() {
  if (teState.active || holeAnim.state || waterRespawn.pending) return;
  if (ball.resting) return;
  if (typeof killboxRespawn !== 'function') return;
  const f = terrainFloorInfo(ball.x, ball.y + ball.radius + 4);
  if (f.surface === 5 && f.y <= ball.y + ball.radius + 4) killboxRespawn();
}

// --- LAVA ----------------------------------------------------------------
// Lava looks and waves like water but burns: balls that touch it (or get hit by
// one of its spit-up bubbles) explode, then respawn after LAVA_RESPAWN_DELAY at
// the last dry rest — same location rules as a water splash.
//
// Spits: every LAVA_SPIT_MIN..MAX_INTERVAL ticks each lava body lobs a fiery
// bubble up from a random point on its surface, arcing to a peak somewhere
// between LAVA_SPIT_MIN_HEIGHT and LAVA_SPIT_MAX_HEIGHT, then falling back in.
// (Tweak the height/interval constants freely.)
const LAVA_RESPAWN_DELAY     = 60;   // 1 s at 60 Hz, then respawn
const LAVA_EXPLOSION_R       = 90;   // fireball visual radius
const LAVA_SPIT_MIN_INTERVAL = 60;   // ticks between spits (≈1 s) — min, at the reference width
const LAVA_SPIT_MAX_INTERVAL = 120;  // ticks between spits (≈2 s) — max, at the reference width
const LAVA_SPIT_REF_WIDTH    = 400;  // a field this wide spits at the base interval;
                                     // wider lakes spit proportionally more often
const LAVA_SPIT_MIN_TICKS    = 12;   // floor on the interval so huge lakes don't froth every frame
const LAVA_SPIT_MIN_HEIGHT   = 70;   // px above the surface a spit peaks — min
const LAVA_SPIT_MAX_HEIGHT   = 250;  // px above the surface a spit peaks — max
const LAVA_SPIT_GRAVITY      = 0.3;  // px/tick² the bubble falls back under
const LAVA_SPIT_R            = 7;    // bubble radius (visual + ball collision)

// Active spit bubbles, drawn by drawLavaSpits() and advanced in lavaTick().
const lavaSpits = [];

// Spit cadence scales with the lava field's width: a wide lake bubbles more
// often than a small pool. The base random interval is for LAVA_SPIT_REF_WIDTH;
// it's divided by (width / refWidth), then floored at LAVA_SPIT_MIN_TICKS.
function _lavaSpitInterval(w) {
  const base = LAVA_SPIT_MIN_INTERVAL + Math.random() * (LAVA_SPIT_MAX_INTERVAL - LAVA_SPIT_MIN_INTERVAL);
  const width = Math.max(1, w.xMax - w.xMin);
  return Math.max(LAVA_SPIT_MIN_TICKS, base * (LAVA_SPIT_REF_WIDTH / width));
}

function spawnLavaSpit(w) {
  const x = w.xMin + Math.random() * (w.xMax - w.xMin);
  const height = LAVA_SPIT_MIN_HEIGHT + Math.random() * (LAVA_SPIT_MAX_HEIGHT - LAVA_SPIT_MIN_HEIGHT);
  const vy = -Math.sqrt(2 * LAVA_SPIT_GRAVITY * height);  // launch speed for that peak
  const vx = (Math.random() - 0.5) * 1.8;
  lavaSpits.push({ x, y: w.y, vx, vy, surfaceY: w.y, r: LAVA_SPIT_R, seed: Math.random() * 6.28 });
}

// Begin a lava detonation at (x, y): stage the fireball flash and the 1 s
// return-to-last-rest hold. No-op if a respawn hold is already running.
function triggerLavaExplosion(x, y) {
  if (waterRespawn.pending) return;
  SFX.play('explosion');
  if (typeof Ach !== 'undefined') Ach.fire('lava'); // hot-stuff (ball detonated in lava)
  if (typeof missileFlash !== 'undefined') {
    missileFlash.x = x;
    missileFlash.y = y;
    missileFlash.r = LAVA_EXPLOSION_R;
    missileFlash.timer = (typeof MISSILE_FLASH_TICKS !== 'undefined') ? MISSILE_FLASH_TICKS : 48;
  }
  waterRespawn.pending  = true;
  waterRespawn.timer    = LAVA_RESPAWN_DELAY;
  waterRespawn.x        = x;
  waterRespawn.y        = y;
  waterRespawn.surfaceY = y;
  waterRespawn.explode  = true;
  ball.vx = 0;
  ball.vy = 0;
}

// Advance lava: arc the live spit bubbles, retire spent ones, fire spit-vs-ball
// detonations, and lob new spits from each lava body on its own timer.
function lavaTick() {
  // Advance / collide existing bubbles.
  const canHit = !ball.resting && !waterRespawn.pending && !holeAnim.state &&
                 !teState.active && !game.menuOpen;
  for (let i = lavaSpits.length - 1; i >= 0; i--) {
    const b = lavaSpits[i];
    b.vy += LAVA_SPIT_GRAVITY;
    b.x  += b.vx;
    b.y  += b.vy;
    // Ball collision — touching a flying bubble detonates the ball.
    if (canHit) {
      const dx = ball.x - b.x, dy = ball.y - b.y;
      const rr = b.r + ball.radius;
      if (dx * dx + dy * dy <= rr * rr) {
        triggerLavaExplosion(ball.x, ball.y);
        lavaSpits.splice(i, 1);
        continue;
      }
    }
    // Retire: drips retire on terrain contact; upward spits retire on re-crossing their launch surface.
    if (_lavaDripShouldRetire(b) || (!b.drip && b.vy > 0 && b.y >= b.surfaceY)) lavaSpits.splice(i, 1);
  }
  // Spawn new spits per lava body. _spitTimer lives on the body (transient).
  if (game.menuOpen || teState.active) return; // pause spawning while paused/editing
  for (const w of waterBodies) {
    if (liquidType(w) !== 'lava' || w.xMax - w.xMin < 1) continue;
    if (w._spitTimer === undefined) w._spitTimer = _lavaSpitInterval(w);
    if (--w._spitTimer <= 0) {
      spawnLavaSpit(w);
      w._spitTimer = _lavaSpitInterval(w);
    }
  }

  // Stalactite lava drips — each stalactite object drips a molten bead downward
  // from its tip on its own random timer. The bead reuses lavaSpits (same
  // collision / explosion / render path) but launches with positive vy
  // (falling) and is retired when it reaches the terrain floor.
  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!def || !def.dripsLava) continue;
    if (obj._dripTimer === undefined) obj._dripTimer = _stalDripInterval(def);
    if (--obj._dripTimer <= 0) {
      _spawnStalDrip(obj, def);
      obj._dripTimer = _stalDripInterval(def);
    }
  }
}

function _stalDripInterval(def) {
  const lo = (def.dripMinInterval ?? 45) , hi = (def.dripMaxInterval ?? 120);
  return lo + Math.random() * (hi - lo);
}

function _spawnStalDrip(obj, def) {
  // World-space tip = object origin + rotated tip vertex.
  const angle = obj.angle || 0;
  const scale = obj.scale ?? 1;
  const tipVertLocal = def.verts.reduce((best, v) => v[1] > best[1] ? v : best, def.verts[0]);
  const lx = tipVertLocal[0] * scale, ly = tipVertLocal[1] * scale;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const wx = obj.x + lx * cos - ly * sin;
  const wy = obj.y + lx * sin + ly * cos;
  // Small random wobble so successive drips don't stack exactly.
  const vx = (Math.random() - 0.5) * 0.6;
  const vy = 0.4 + Math.random() * 0.4;   // slow initial fall, gravity does the rest
  lavaSpits.push({ x: wx, y: wy, vx, vy, surfaceY: wy, r: LAVA_SPIT_R,
                   seed: Math.random() * 6.28, drip: true });
}

// Override the retire check for drips (they travel downward, so retire on terrain
// rather than on re-crossing surfaceY). Patched into lavaTick's advance loop.
// Called from the existing loop; a drip that reaches the terrain floor is done.
function _lavaDripShouldRetire(b) {
  if (!b.drip) return false;
  const groundY = terrainYAt(b.x);
  return isFinite(groundY) && b.y >= groundY - b.r;
}

function _onShotStart() {
  _shotStartX     = ball.x;
  _shotMaxDist    = 0;
  _shotBumpersHit = new Set();
  // (skim ability is velocity-gated — no per-shot counter needed)
  if (typeof Ach !== 'undefined') Ach.shotStart();   // reset the achievement shot snapshot
  _cubeRestT = 0;                                     // fresh swing — clear the cube sleep timer
  // Re-arm any repulsor pad that timed out this round.
  repulsorHover.shuttingDown  = false;
  repulsorHover.timer         = 0;
  repulsorHover.shutdownTimer = 0;
  repulsorHover.inField       = false;
  repulsorHover.floorY        = Infinity;
  // Re-arm the fans too — same "fresh swing, fresh wind" rule. Taking the shot
  // also lifts any post-respawn hold (the ball is leaving its landing spot now).
  fanHover.shuttingDown  = false;
  fanHover.timer         = 0;
  fanHover.shutdownTimer = 0;
  fanHover.respawnHold   = false;
  // Re-arm turrets: each gets one rocket-hit per shot, so the new stroke clears
  // any that tagged the ball last time.
  if (typeof turretsOnShot === 'function') turretsOnShot();
}

// Called the tick the ball comes to rest (or sinks). Awards any newly-earned
// distance/bumper achievements and toasts them immediately — no need to wait
// for the next shop open. The achievement thresholds themselves live in the
// data table in achievements.js; here we just report the two measured metrics.
function _checkShotAchievements() {
  if (!currentLevel || currentLevel.custom || game.infinite) return;
  const earned = [];
  earned.push(...checkMetricAchievements('drive', _shotMaxDist));
  if (_shotBumpersHit) earned.push(...checkMetricAchievements('bumpers', _shotBumpersHit.size));
  // Condition achievements that resolve when the shot ends (wall-to-wall, aviator,
  // sky-high, figure-skater, warp-speed). Batched into the same toast as above.
  if (typeof Ach !== 'undefined') earned.push(...Ach.fire('rest', {}, { toast: false }));
  // showAchievementToasts is defined in game-ui.js (loaded after this file).
  if (earned.length) showAchievementToasts(earned);
}

// Super-flap state. Triggered by HOLDING the flap button (X): the initial press
// fires a normal flap, and if it stays held past SUPER_FLAP_HOLD_THRESHOLD frames it
// promotes into a super-flap FLIGHT. While active, each physics tick applies a gentle
// upward nudge + small horizontal boost, draining a PER-SHOT TIME POOL (superFlapPool).
// Releasing the button pauses the drain and BANKS the remainder; holding again resumes
// from whatever is left for the rest of this shot (re-igniting does NOT refill). The
// pool refills to full on every swing (resetBall / shot handlers) — one flight per shot.
let superFlapActive        = false;
let superFlapPool          = 0;       // frames of sustained lift left this shot
let superFlapHeld          = false;   // X currently held, hold-charge in progress
let superFlapHoldFrames    = 0;       // frames X has been held since the press
const SUPER_FLAP_HOLD_THRESHOLD = 22; // ~0.37 s of sustained hold converts flap → super flap
const SUPER_FLAP_LIFT             = 0.45;  // vy subtracted per tick (upward push)
const SUPER_FLAP_MAX_VY           = 5.0;   // cap on upward speed (prevents runaway climb)
const SUPER_FLAP_BOOST            = 0.08;  // horizontal nudge per tick in direction of travel
const SUPER_FLAP_BASE_FRAMES      = 90;    // 1.5 s base duration (granted at Lv 1)
const SUPER_FLAP_FRAMES_PER_LEVEL = 60;    // +1 s per upgrade level beyond Lv 1
// Total active frames at a given super-flap level. Single source of truth so the
// render-side depleting ring uses the same denominator as the physics-side timer.
function superFlapMaxFrames() {
  if (game.superFlapLevel <= 0) return 0;
  const base = SUPER_FLAP_BASE_FRAMES + SUPER_FLAP_FRAMES_PER_LEVEL * game.superFlapLevel;
  // Per-ball super-flap modifier (0.5–1.5). Used by both the physics timer and
  // the render ring, so they stay in lockstep.
  return Math.round(base * ballStat(selectedBall, 'superFlapTime'));
}
const SUPER_SLAM_HOLD_THRESHOLD = 15; // frames (~0.1s) that distinguish tap from hold

// Charge accumulates at a constant 1-per-tick rate; the level only changes the cap.
// Level L can charge up to L * FRAMES_PER_LEVEL frames, so the ring visibly fills
// to L/5 of a full circle (Lv 1 → 20%, Lv 5 → 100%) at the same speed regardless
// of level. SUPER_SLAM_MAX_LEVEL mirrors SUPER_SLAM_MAX in game-ui.js.
const SUPER_SLAM_FRAMES_PER_LEVEL = 15; // ~0.25s at 60Hz to fill one 20% slice
const SUPER_SLAM_MAX_LEVEL        = 5;
function superSlamMaxCharge() { return SUPER_SLAM_FRAMES_PER_LEVEL * game.superSlamLevel; }

// Slam-cooldown feel. Only a press within the final SLAM_BUFFER_WINDOW ticks of the
// cooldown is queued to auto-fire; an earlier press is rejected outright (with the
// slamDenied cue) instead of being banked for up to ~0.9s. This keeps the slam tightly
// coupled to the button — it fires now, fires within ~0.15s, or audibly says "not yet" —
// which is what playtesting flagged as the missing link between press and effect.
const SLAM_BUFFER_WINDOW = 9;   // ~0.15s grace at 60Hz
const SLAM_BURST_FRAMES  = 12;  // length of the outward "it fired" pop
const SLAM_READY_FRAMES  = 14;  // length of the green "ready again" pop
const SLAM_DENIED_FRAMES = 12;  // length of the red "rejected" blink

function flash(type) {
  flashType = type;
  if (type === 'slam' || type === 'superslam') {
    slamTimer = params.slamCooldown;
    slamSuper = (type === 'superslam'); // recorded separately so the recharge ring's
    slamReadyFlash = 0;                  // colour survives a later flap overwriting flashType
  }
  else if (type === 'superflap') flapTimer = 12; // brief burst only — ongoing ring handled by superFlapActive
  else flapTimer = params.flapCooldown;
}

// ─────────────────────────────────────────────────────────────────
//  WAVY SURFACES (codes 6·7·8) — three painted "energy ribbons". A wave flows
//  along the run of connected same-code edges, swelling from nothing at one end
//  and sinking into nothing at the other (sin envelope over the whole run).
//
//  These genuinely DEFORM the surface: densifyWavyRuns() (called from
//  rebuildTerrain) replaces each painted run of the runtime floor/ceiling with a
//  fresh, finely-sampled vertex strip, and animateWavySurfaces() rolls the wave
//  into those vertices' Y every frame. Because it's the real polyline that moves,
//  collision + ground-fill + stroke all follow the ripple automatically — the ball
//  rides the waves. Islands use a separate runtimeIslands copy (rebuilt by
//  rebuildIslands) so the editor works on the undensified original. The three
//  differ in wave SIZE (amp), SPACING
//  (wavelength) and SPEED — tweak the table freely. Bigger amp/speed jostles the
//  ball more (a very tall wave can keep it from ever settling).
const WAVY_SURF = {
  6: { amp: 10,  wavelength: 64,  speed: 110, core: '150,245,255', glow: '40,170,255' }, // flux  — tight & fast (cyan)
  7: { amp: 15, wavelength: 132, speed: 64,  core: '216,166,255', glow: '150,70,255' },  // pulse — medium     (violet)
  8: { amp: 35, wavelength: 250, speed: 33,  core: '140,255,206', glow: '30,210,150' },  // surge — broad & slow(teal)
};
function isWavySurf(s) { return s === 6 || s === 7 || s === 8; }

// Signed wave displacement (px) at arc-length s along a run of length `total`.
// The sin envelope makes it 0 at both extremities. Shared by the surface animator
// and the island overlay so they look identical.
function _wavyDisp(code, s, total, t) {
  const cfg = WAVY_SURF[code];
  if (!cfg || total <= 0) return 0;
  const k = (Math.PI * 2) / cfg.wavelength;
  const omega = (Math.PI * 2) * cfg.speed / cfg.wavelength;
  const env = Math.sin(Math.PI * (s / total));
  const wave = Math.sin(k * s - omega * t)
             + 0.32 * Math.sin(k * 0.5 * s - omega * 0.66 * t + 1.7);
  return cfg.amp * env * wave;
}

// Replace each wavy run in a RUNTIME polyline with fresh, densely-sampled vertices
// carrying animation bookkeeping, so the wave can BECOME the surface. Fresh arrays
// only — the runtime floor shares vertex refs with the editor master, so we must
// never animate one of those in place. Anim vertex layout:
//   [x, y, edgeCode, s, total, baseY, waveCode, ySign]
//   ySign = which way +displacement bulges in Y: -1 floor (up) · +1 ceiling (down).
function densifyWavyRuns(points, ySign) {
  for (let i = 0; i < points.length - 1; ) {
    const code = points[i][2] || 0;
    if (!isWavySurf(code)) { i++; continue; }
    let j = i;
    while (j < points.length - 1 && (points[j][2] || 0) === code) j++;

    const seg = []; let total = 0;
    for (let v = i; v < j; v++) {
      const L = Math.hypot(points[v + 1][0] - points[v][0], points[v + 1][1] - points[v][1]);
      seg.push(L); total += L;
    }
    if (total < 4) { i = j; continue; }

    const cfg = WAVY_SURF[code];
    const stepPx = Math.max(4, Math.min(12, cfg.wavelength / 14));
    const dense = []; let s0 = 0;
    for (let v = i; v < j; v++) {
      const ax = points[v][0], ay = points[v][1];
      const bx = points[v + 1][0], by = points[v + 1][1];
      const L = seg[v - i];
      const segN = Math.max(1, Math.round(L / stepPx));
      for (let kk = 0; kk < segN; kk++) {
        const f = kk / segN;
        const x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
        dense.push([x, y, code, s0 + L * f, total, y, code, ySign]);
      }
      s0 += L;
    }
    // Final run vertex keeps its ORIGINAL next-edge code at [2]; still anim-tagged
    // (env→0 there, so it stays put and the join to the next segment is seamless).
    const last = points[j];
    dense.push([last[0], last[1], last[2] || 0, total, total, last[1], code, ySign]);

    points.splice(i, j - i + 1, ...dense);
    i += dense.length;
  }
}

// Densify wavy runs in a CLOSED island polygon. Uses per-edge outward normals so
// animation displaces perpendicular to the surface rather than purely in Y.
// Dense vertex layout (10 elements):
//   [x, y, edgeCode, s, total, baseX, baseY, nx, ny, waveCode]
function densifyWavyRunsPoly(poly) {
  const origN = poly.length;
  if (origN < 3) return;
  // Centroid computed once from the original polygon (used for outward-normal test).
  let cx = 0, cy = 0;
  for (let k = 0; k < origN; k++) { cx += poly[k][0]; cy += poly[k][1]; }
  cx /= origN; cy /= origN;

  let i = 0;
  while (i < poly.length) {
    const code = poly[i][2] || 0;
    if (!isWavySurf(code)) { i++; continue; }
    let j = i;
    // Use poly.length (not cached origN) so runs after a splice are found correctly.
    while (j < poly.length && (poly[j][2] || 0) === code) j++;
    if (j >= poly.length) { i = poly.length; continue; }  // skip wrap-around runs

    const seg = []; let total = 0;
    for (let v = i; v < j; v++) {
      const L = Math.hypot(poly[v + 1][0] - poly[v][0], poly[v + 1][1] - poly[v][1]);
      seg.push(L); total += L;
    }
    if (total < 4) { i = j; continue; }

    const cfg = WAVY_SURF[code];
    const stepPx = Math.max(4, Math.min(12, cfg.wavelength / 14));
    const dense = []; let s0 = 0;
    for (let e = 0; e < seg.length; e++) {
      const v = i + e, L = seg[e];
      const ax = poly[v][0], ay = poly[v][1];
      const bx = poly[v + 1][0], by = poly[v + 1][1];
      let nx = -(by - ay), ny = bx - ax;
      const nLen = Math.hypot(nx, ny) || 1; nx /= nLen; ny /= nLen;
      if ((((ax + bx) / 2) - cx) * nx + (((ay + by) / 2) - cy) * ny < 0) { nx = -nx; ny = -ny; }
      const segN = Math.max(1, Math.round(L / stepPx));
      for (let kk = 0; kk < segN; kk++) {
        const f = kk / segN;
        const x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
        dense.push([x, y, code, s0 + L * f, total, x, y, nx, ny, code]);
      }
      s0 += L;
    }
    const last = poly[j];
    const [pnx, pny] = dense.length ? [dense[dense.length - 1][7], dense[dense.length - 1][8]] : [0, 0];
    dense.push([last[0], last[1], last[2] || 0, total, total, last[0], last[1], pnx, pny, code]);

    poly.splice(i, j - i + 1, ...dense);
    i += dense.length;
  }
}

// Roll the current wave into every anim vertex's Y. X is untouched, so the terrain
// spatial index (keyed by X) stays valid — no rebuild needed. Called once per frame
// before physics so collision and rendering see the same surface.
function animateWavySurfaces(now) {
  const t = now / 1000;
  _animWavyArray(terrain, t);
  if (typeof ceiling !== 'undefined' && ceiling && ceiling.length) _animWavyArray(ceiling, t);
  if (typeof runtimeIslands !== 'undefined' && runtimeIslands.length) _animWavyIslands(runtimeIslands, t);
}
function _animWavyArray(arr, t) {
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    if (p.length >= 8 && isWavySurf(p[6]))
      p[1] = p[5] + p[7] * _wavyDisp(p[6], p[3], p[4], t);
  }
}
function _animWavyIslands(polys, t) {
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      if (p.length >= 10 && isWavySurf(p[9])) {
        const d = _wavyDisp(p[9], p[3], p[4], t);
        p[0] = p[5] + p[7] * d;
        p[1] = p[6] + p[8] * d;
      }
    }
  }
}

// --- PHYSICS STEP ---
// How far below the ball's base we search for a wavy surface when re-seating a
// resting ball (≈ two max wave amplitudes, so a risen crest or a dropped trough is
// still found). See the sticky-rest block in step().
const WAVY_RESEAT_REACH = 90;

// Charged-edge fling (Spire): shove the ball back toward the interior and DOWN,
// wiping any climb, then pop the edge-zap flash. `inward` is +1 at the left edge,
// -1 at the right. Keeps the walls from being used as a free ride upward.
function _boundaryFling(inward) {
  const px = ball.x, py = ball.y;
  ball.vx = inward * (2.4 + Math.abs(ball.vx) * 0.35);
  ball.vy = Math.abs(ball.vy) * 0.35 + 5.5;   // always downward
  ball.resting = false;
  if (typeof spireEdgeZap === 'function') spireEdgeZap(px, py);
}

function step() {
  // Repulsor surfaces (surface type 3) emit a lift field over REPULSOR_FIELD_H pixels.
  // If the ball is at rest anywhere inside that range (e.g. placed by resetBall),
  // kick it loose before the resting guard returns early and freezes it.
  if (ball.resting) {
    const _rCheck = terrainFloorInfo(ball.x, ball.y + ball.radius + REPULSOR_FIELD_H);
    if (_rCheck.surface === 3 && !repulsorHover.shuttingDown) ball.resting = false;
  }

  // Super-slam hold runs BEFORE the resting guard so it can override ball.resting
  // (e.g. a platform landing on the ball mid-charge shouldn't break the hold).
  // Blocked once superSlamFiredThisShot is set so the ball can't re-freeze after firing.
  if (superSlamHeld && game.superSlamLevel > 0 && !superSlamFiredThisShot) {
    superSlamCharge = Math.min(superSlamCharge + 1, superSlamMaxCharge());
    if (superSlamCharge >= SUPER_SLAM_HOLD_THRESHOLD) {
      // Snapshot full pre-freeze velocity ONCE, at the exact moment the hold engages.
      // Gated on a flag, not `charge === THRESHOLD`: at Lv 1 the charge caps AT the
      // threshold (max = 15 = THRESHOLD), so the old equality re-fired the SFX every
      // frame the ball sat frozen — a buzzing stutter unique to a single upgrade level.
      if (!superSlamSnapped) {
        superSlamSnapped = true;
        preFreezeVx = ball.vx;
        preFreezeVy = ball.vy;
        SFX.play('superSlamCharge');
      }
      // Hard freeze — ball is exempt from physics entirely while charging.
      // No position update, no gravity, no drift — it hangs exactly where it was.
      ball.resting = false;
      ball.vx = 0;
      ball.vy = 0;
      return;
    }
  }

  // Super-flap hold conversion — the X press already fired a normal flap (keydown);
  // if X stays held past the threshold we promote it into a super flap, resuming
  // from whatever pool time is banked. Counts only while airborne, and cancels if
  // the ball comes to rest first (no grounded launches).
  if (superFlapHeld && game.superFlapLevel > 0 && (superFlapPool > 0 || game.infinite)) {
    if (ball.resting) {
      superFlapHeld = false;
      superFlapHoldFrames = 0;
    } else if (++superFlapHoldFrames >= SUPER_FLAP_HOLD_THRESHOLD) {
      if (game.infinite) superFlapPool = superFlapMaxFrames(); // sandbox: bottomless pool
      superFlapActive        = true;
      superFlapHeld          = false;
      renderHUD();
      flash('superflap');
      SFX.play('superFlap');
      if (typeof Ach !== 'undefined') Ach.fire('superFlap');
    }
  }

  // Super-flap sustained lift — runs each tick while active, BEFORE the resting guard
  // so the first tick un-rests the ball immediately (useful if activated from near-ground).
  // Skipped entirely if the super-slam freeze just returned above.
  if (superFlapActive) {
    superFlapPool--;
    // Super-flap lift/thrust share the ball's flap stats with regular flaps.
    ball.vy -= SUPER_FLAP_LIFT * ballStat(selectedBall, 'flapUp');
    if (ball.vy < -SUPER_FLAP_MAX_VY) ball.vy = -SUPER_FLAP_MAX_VY;
    const _flapDir = ball.vx >= 0 ? 1 : -1;
    ball.vx += _flapDir * SUPER_FLAP_BOOST * ballStat(selectedBall, 'flapFwd');
    ball.resting = false;
    if (superFlapPool <= 0) {
      superFlapActive = false;
      superFlapPool = 0;
      renderHUD(); // flight spent — grey out the flap-row flight pip
    }
  }

  // Sticky rest on a wavy (moving) surface. A normal resting ball is frozen by the
  // guard below and would be washed UNDER a rising crest (then rescued clunkily by
  // the lost-ball failsafe). Instead, re-seat a ball resting on a wavy surface onto
  // the live surface every tick so it bobs with the swell — never buried, never
  // hovering. It stays parked horizontally, so you can still aim and putt from it.
  // Reach spans roughly two wave amplitudes so we still find the surface whether the
  // crest rose above the ball or a trough dropped away beneath it.
  if (ball.resting) {
    const wf = terrainFloorInfo(ball.x, ball.y + ball.radius + WAVY_RESEAT_REACH);
    if (wf.y < Infinity && wf.surface >= 6 && wf.surface <= 8) {
      ball.y  = wf.y - ball.radius;
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  if (ball.resting) return;

  // Apply gravity — scaled by the ball's weight (heavy balls fall faster, floaty
  // ones drift). weight=1 (standard) leaves the global gravity untouched.
  ball.vy += params.gravity * ballStat(selectedBall, 'weight');

  // Atmospheric ceiling — extra downward pull above a fixed altitude. Prevents
  // a super-forceful drive from arcing over huge chunks of the course unchecked.
  // Force scales linearly with how far above the threshold the ball is.
  const ceilingExcess = params.ceilingY - ball.y;
  if (ceilingExcess > 0) ball.vy += Math.pow(ceilingExcess, 0.75) * params.ceilingPull;

  // Air drag — applied always. Per-ball `glide` scales how MUCH drag bites:
  // higher glide = less drag = more carry/range; glide=1 leaves it untouched.
  // A fresh Sumi Well stain (Cartographies only) bleeds extra speed on top —
  // see _inkStainDragMul in cartography.js; it's a no-op (returns 1) everywhere
  // else, since the stain timer it reads never leaves zero off that course.
  const _airDrag = (1 - (1 - params.airDrag) / ballStat(selectedBall, 'glide'))
                  * (typeof _inkStainDragMul === 'function' ? _inkStainDragMul() : 1);
  ball.vx *= _airDrag;
  ball.vy *= _airDrag;

  // Ground drag — applied continuously whenever the ball is on or very near
  // the surface. Uses terrainFloorInfo so overhangs above the ball don't count.
  const _preFloor = terrainFloorInfo(ball.x, ball.y + ball.radius + 1);
  const inGroundContact = (ball.y + ball.radius) >= (_preFloor.y - 1);
  if (inGroundContact) {
    const _padActive = _preFloor.surface === 3 && !repulsorHover.shuttingDown;
    const _drag = _preFloor.surface === 1 ? params.grassDrag
                : _preFloor.surface === 2 ? params.iceDrag
                : _preFloor.surface === 9 ? RUBBER_DRAG
                : _padActive               ? params.iceDrag   // active repulsor: frictionless
                : params.groundDrag;                           // shutdown pad: normal drag
    ball.vx *= _drag;
    ball.vy *= _drag;

    // Repulsor pad: prevent settling only while the pad is actively lifting.
    // During shutdown the ball can come to rest and be played from there.
    if (_padActive) ball.resting = false;

    // Hard speed floor: snap to stop when crawling — excluded on active repulsors.
    // A cube that is still visibly rotating must not freeze mid-tumble; let the
    // corner contacts finish toppling it first.
    const _stopSlope = _preFloor.surface === 2 ? 0.087 : _preFloor.surface === 1 ? 1.0 : 0.643;
    if (!_padActive &&
        Math.abs(_preFloor.ty) < _stopSlope &&
        Math.hypot(ball.vx, ball.vy) < params.stopFloor &&
        (!isCubeBall() || Math.abs(ball.spin) < 0.02)) {
      ball.vx = 0;
      ball.vy = 0;
      if (isCubeBall()) ball.spin = 0;
      ball.resting = true;
      return;
    }
  }

  // Repulsor field — IDLE → ACTIVE (lift applied, timer fills over 3 s) →
  // SHUTDOWN (no lift, recharge animation) → IDLE.
  // chargeFrac drives visual intensity; shutdownTimer counts down so rendering
  // knows how far through the recharge the pad is.
  {
    const _rf  = terrainFloorInfo(ball.x, ball.y + ball.radius + REPULSOR_FIELD_H);
    const dist = _rf.y - (ball.y + ball.radius);
    const inField = !repulsorHover.shuttingDown &&
                    _rf.surface === 3 && _rf.y < Infinity && dist >= 0;

    if (repulsorHover.shuttingDown) {
      // Pad stays off until the player takes a new shot (_onShotStart re-arms it).
      // shutdownTimer only drives the burst-ring animation; we just drain it to 0.
      if (repulsorHover.shutdownTimer > 0) repulsorHover.shutdownTimer--;
    } else if (inField) {
      // New field entry or ball crossed to a different pad — reset timer.
      if (!repulsorHover.inField || Math.abs(ball.x - repulsorHover.anchorX) > 180) {
        repulsorHover.timer   = 0;
        repulsorHover.anchorX = ball.x;
        const _range = _repulsorPadRange(ball.x);
        if (_range) { repulsorHover.padXMin = _range.xMin; repulsorHover.padXMax = _range.xMax; }
      }
      if (!repulsorHover.inField) SFX.play('repulsorOn');
      repulsorHover.inField = true;
      repulsorHover.floorY  = _rf.y;
      repulsorHover.timer++;
      if (repulsorHover.timer >= REPULSOR_ACTIVE_TICKS) {
        // Pad exhausted — begin shutdown sequence.
        repulsorHover.shuttingDown  = true;
        repulsorHover.shutdownTimer = REPULSOR_SHUTOFF_TICKS;
        repulsorHover.inField       = false;
        SFX.play('repulsorOff');
      } else {
        // Normal lift: strongest at surface, tapers to zero at field edge.
        const t = 1 - dist / REPULSOR_FIELD_H;
        ball.vy -= params.repulsorLift * t;
        if (ball.vy < -14) ball.vy = -14;
        ball.resting = false;
      }
    } else {
      // Ball has left the field entirely.
      repulsorHover.inField = false;
      repulsorHover.timer   = 0;
      repulsorHover.floorY  = Infinity;
    }
  }

  // Move in sub-steps to prevent tunneling through thin objects/terrain at high speed.
  // Each sub-step is at most 90% of ball.radius, so collisions can't be skipped.
  const _speed = Math.hypot(ball.vx, ball.vy);
  const _substeps = Math.max(1, Math.ceil(_speed / (ball.radius * 0.9)));
  let supportedByObject = false;
  for (let _s = 0; _s < _substeps; _s++) {
    ball.x += ball.vx / _substeps;
    ball.y += ball.vy / _substeps;
    if (stepObjects()) supportedByObject = true;
    if (collideIslands()) supportedByObject = true;   // floating-island terrain
    // Iterative terrain resolve: a single pass can push the ball into an adjacent
    // segment (concave corners, overhangs). Up to 3 passes catches these cascades.
    for (let _r = 0; _r < 3; _r++) { if (!collideTerrain() || ball.resting) break; }
    // Sand body surface: treat as a soft physical landing pad above the terrain.
    for (let _r = 0; _r < 2; _r++) { if (!collideSandSurface() || ball.resting) break; }
    // Underground ceiling resolve — same cascade handling. No-op off cave levels.
    for (let _r = 0; _r < 3; _r++) { if (!collideCeiling()) break; }
    // Solid clouds high in the sky — knock the ball out of the air if it flies up
    // into one. No-op when there are no clouds or the ball isn't near them.
    for (let _r = 0; _r < 2; _r++) { if (!collideClouds()) break; }
    if (ball.resting || supportedByObject) break;
  }

  // Boundary behaviour is per-level. Most courses BOUNCE off the side walls; a
  // level with `boundaryDrop` (the Spire) has CHARGED edges that fling the ball
  // back inward and downward instead, so the walls can't be climbed.
  const _edgeDrop = currentLevel && currentLevel.boundaryDrop;

  // Left wall
  if (ball.x - ball.radius < -200) {
    ball.x = -200 + ball.radius;
    if (_edgeDrop) {
      if (ball.vx < 0 || ball.vy < 0) _boundaryFling(+1);
    } else if (ball.vx < 0) {
      const _s = -ball.vx;
      ball.vx = -ball.vx * params.bounce * ballStat(selectedBall, 'bounce');
      if (_s > 0.6) SFX.play('thunk', { gain: Math.min(1, 0.3 + _s / 12), rate: 1.05 });
      if (typeof Ach !== 'undefined') Ach.fire('wall', { side: 'back' }); // back wall = behind the tee
    }
  }

  // Right wall
  if (ball.x + ball.radius > WORLD_WIDTH) {
    ball.x = WORLD_WIDTH - ball.radius;
    if (_edgeDrop) {
      if (ball.vx > 0 || ball.vy < 0) _boundaryFling(-1);
    } else if (ball.vx > 0) {
      const _s = ball.vx;
      ball.vx = -ball.vx * params.bounce * ballStat(selectedBall, 'bounce');
      if (_s > 0.6) SFX.play('thunk', { gain: Math.min(1, 0.3 + _s / 12), rate: 1.05 });
      if (typeof Ach !== 'undefined') Ach.fire('wall', { side: 'far' });  // far wall = course end
    }
  }

  if (supportedByObject && Math.hypot(ball.vx, ball.vy) < params.stopFloor) {
    ball.vx = 0;
    ball.vy = 0;
    ball.resting = true;
    return;
  }

  // Off the world = lost ball — soft respawn. Keeps shot budget consumed
  // so off-world can't be exploited as a free retry; if no shots remain,
  // the out-of-shots check in loop() will surface the shop next frame.
  if (ball.y > H + 1000) {
    respawnLostBall();
  }

  // --- HOLE DETECTION ---
  // The ditch deformation does the physics work — the ball rolls in and
  // loses speed naturally on the V-slopes. We just check: is the ball
  // near the cup bottom and slow enough that it would not climb back out?
  if (holeAnim.state === null) {
    for (let i = 0; i < holes.length; i++) {
      const h = holes[i];
      if (h.sunk) continue;
      const hdx = Math.abs(ball.x - h.x);
      const speed = Math.hypot(ball.vx, ball.vy);
      const bb = ball.y + ball.radius;   // ball bottom

      // h.y means different things per cup type: a ditch cup stores its carved
      // BOTTOM; a free cup (island top / under-overhang floor) stores its surface
      // LIP, with the carved bottom DITCH_DEPTH below it. Both are real carved
      // geometry now (see carveCup in game-setup.js), so the catch is identical:
      // ball down at the flat bottom, slow, and centred in the mouth.
      const botY = h.free ? h.y + DITCH_DEPTH : h.y;
      const caught = hdx < FLAT_HALF + 4 && speed < 3.5 && bb > botY - 4;

      if (caught) {
        holeAnim.state = 'sinking';
        holeAnim.timer = 0;
        holeAnim.holeIdx = i;
        holeAnim.startX = ball.x;
        holeAnim.startY = ball.y;
        holeAnim.startR = ball.radius;
        holeAnim.firstSink = !h.sunkSession; // captured before the flag flips below
        ball.vx = 0;
        ball.vy = 0;
        ball.resting = true;
        h.sunk = true;
        h.sunkSession = true;
        SFX.play('sink');
        break;
      }
    }
  }
}

function stepRotations() {
  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (def?.rotSpeed) obj.angle = (obj.angle || 0) + def.rotSpeed;
  }
}

// Movement: two modes handled here.
//
// Linear ping-pong (moveSpeed + moveDist): oscillates between the two
// endpoints of a line centred on the placement position.  _homeX/Y is one
// endpoint (offset by half moveDist opposite the angle), _moveOffset runs
// 0 → moveDist and back.  Direction convention: 0° = east (+x), 90° = south
// (+y), 180° = west, 270° = north.
//
// Circle orbit (moveType === 'circle'): object revolves around _homeX/Y
// (the placement centre) at radius circleRadius (per-instance override or
// def default) and angular speed circleSpeed rad/tick.
function stepMovement() {
  for (let i = 0; i < placedObjects.length; i++) {
    // Skip the object currently being dragged in the editor — the drag handler
    // owns its position while the mouse is down.
    if (typeof teState !== 'undefined' && teState.dragObjIdx === i) continue;
    const obj = placedObjects[i];
    const def = objDef(obj);
    if (!def) continue;

    if (def.moveType === 'circle') {
      obj._circleAngle = (obj._circleAngle ?? 0) + (def.circleSpeed ?? 0.02);
      const r = obj.circleRadius ?? def.circleRadius ?? 80;
      obj.x = obj._homeX + Math.cos(obj._circleAngle) * r;
      obj.y = obj._homeY + Math.sin(obj._circleAngle) * r;
      continue;
    }

    // Instance-level overrides take precedence over def-level defaults so
    // per-object movement (e.g. Polarity magnets) can differ from the def.
    const moveSpeed = obj.moveSpeed ?? def.moveSpeed;
    const moveDist  = obj.moveDist  ?? def.moveDist;
    if (!moveSpeed || !moveDist) continue;

    obj._moveOffset = (obj._moveOffset ?? 0) + moveSpeed * (obj._moveDir ?? 1);
    if (obj._moveOffset >= moveDist) {
      obj._moveOffset = moveDist;
      obj._moveDir    = -1;
    } else if (obj._moveOffset <= 0) {
      obj._moveOffset = 0;
      obj._moveDir    = 1;
    }
    const rad = ((obj.moveAngle ?? def.moveAngle ?? 0) * Math.PI) / 180;
    obj.x = obj._homeX + Math.cos(rad) * obj._moveOffset;
    obj.y = obj._homeY + Math.sin(rad) * obj._moveOffset;
  }
}

// --- SINKING ANIMATION STEP ---
function stepHoleAnim() {
  if (holeAnim.state !== 'sinking') return;
  holeAnim.timer++;
  if (holeAnim.timer >= holeAnim.duration) {
    holeAnim.state = 'done';
    showShop('sunk', holeAnim.holeIdx);
  }
}

// --- BIRDIE ---
// A rare bird flies right→left across the sky at ceiling altitude. If the ball
// hits it, the ball's momentum is killed (it drops straight down from there),
// "BIRDIE!" flashes near the ball, and the player is granted +1 shot. The bird
// flies on, unaffected.
//
// Cadence: roughly twice per 5-minute day/night cycle — one in the morning
// window, one in the evening window. When the day/night cycle is off (or the
// level ships its own colours), fall back to a flat ~2.5-minute random interval
// so the average frequency stays the same.
const BIRDIE_SPEED        = 1.1;    // px per physics tick
const BIRDIE_BODY_HALFW   = 14;     // visual half-width of the body silhouette
const BIRDIE_HIT_R        = 18;     // ball-vs-bird collision radius
const BIRDIE_FLASH_TICKS  = 70;     // "BIRDIE!" text lifetime (~1.17 s)
const BIRDIE_OFFSCREEN_PAD = 60;    // px past viewport edges for spawn/despawn
const BIRDIE_FALLBACK_MS  = 150000; // 2.5 min — used when day/night is off
const BIRDIE_FALLBACK_JIT = 45000;  // ±45 s jitter on the fallback
const BIRDIE_EVENING_PHASE_MIN = 0.45;   // dusk window (golden hour → dusk)
const BIRDIE_EVENING_PHASE_MAX = 0.55;
const BIRDIE_MORNING_PHASE_MIN = 0.93;   // dawn window (dawn → morning)
const BIRDIE_MORNING_PHASE_MAX = 0.99;
const BIRDIE_BONUS_SHOTS  = 2;      // shots granted per strike
// After a strike the bird bolts up-and-to-the-left and becomes un-hittable, so
// it can't be farmed by a ball that lingers on it. These velocities are much
// faster than the lazy cruise so it clears the screen in well under a second.
const BIRDIE_ESCAPE_VX    = BIRDIE_SPEED * 4; // leftward dash after being struck
const BIRDIE_ESCAPE_VY    = 7;                // steep upward climb after being struck

// Active bird (null when none in flight). Stored in world coords so it persists
// across camera motion — the bird isn't tied to the ball, it just exists in the
// world for the duration of its crossing.
let birdie = null;

// performance.now()-stamp of the next scheduled spawn. Set by birdieResetSchedule().
let _nextBirdieMs = 0;

// Brief "BIRDIE!" overlay state — drawn in world space near where the ball was struck.
const birdieFlash = { timer: 0, x: 0, y: 0 };

function birdieResetSchedule(now) {
  // Pick the next spawn time. With day/night active, we snap to the next morning
  // or evening window so the bird only flies at thematically-appropriate times.
  // Without it, a simple jittered interval gives the same average cadence.
  birdie = null;
  birdieFlash.timer = 0;

  if (typeof dayNightActive === 'function' && dayNightActive()) {
    const elapsed = (now - _dayNightStart) % DAY_NIGHT_PERIOD_MS;
    const phaseNow = ((elapsed + DAY_NIGHT_PERIOD_MS) % DAY_NIGHT_PERIOD_MS) / DAY_NIGHT_PERIOD_MS;
    const targetE = BIRDIE_EVENING_PHASE_MIN + Math.random() * (BIRDIE_EVENING_PHASE_MAX - BIRDIE_EVENING_PHASE_MIN);
    const targetM = BIRDIE_MORNING_PHASE_MIN + Math.random() * (BIRDIE_MORNING_PHASE_MAX - BIRDIE_MORNING_PHASE_MIN);
    // Forward distance (in phase units) to each target window — whichever comes first wins.
    const dE = ((targetE - phaseNow) + 1) % 1;
    const dM = ((targetM - phaseNow) + 1) % 1;
    const d  = Math.min(dE, dM);
    _nextBirdieMs = now + d * DAY_NIGHT_PERIOD_MS;
  } else {
    _nextBirdieMs = now + BIRDIE_FALLBACK_MS + (Math.random() * 2 - 1) * BIRDIE_FALLBACK_JIT;
  }
}

function birdieSpawn() {
  // No birdies in enclosed cave courses — they live in the open sky, and there's
  // a solid rock ceiling overhead here. `ceiling` is [] on every non-cave level.
  if (ceiling && ceiling.length > 0) return;
  // Spawn just off the right edge of the visible viewport at ceiling altitude,
  // with a small Y jitter so successive birds don't trace the exact same line.
  const yJitter = (Math.random() * 2 - 1) * 18;
  birdie = {
    x: camera.x + W + BIRDIE_OFFSCREEN_PAD,
    y: params.ceilingY + yJitter,
    vx: -BIRDIE_SPEED,
    vy: 0,
    wingPhase: Math.random() * Math.PI * 2,
    hit: false,   // set true on a strike → un-hittable + escape flight
  };
}

function birdieTick(now) {
  // Skipped while no level is loaded, the shop/menu is up, the ball is
  // mid-sink, or we're in the post-splash respawn hold. The editor IS allowed
  // to tick — ambient sky animation reads fine there, and the editor's
  // testing-aid button explicitly wants the bird to fly.
  if (!currentLevel) return;
  if (game.menuOpen) return;
  if (holeAnim.state === 'sinking' || holeAnim.state === 'done') return;
  if (waterRespawn.pending) return;

  // Fade the BIRDIE! text overlay regardless of whether a bird is currently flying.
  if (birdieFlash.timer > 0) birdieFlash.timer--;

  if (!birdie) {
    if (now >= _nextBirdieMs) birdieSpawn();
    return;
  }

  birdie.x += birdie.vx;
  birdie.y += birdie.vy;
  // Flap rate: a panicked flutter once struck, otherwise a gentle cruise.
  birdie.wingPhase += birdie.hit ? 0.34 : 0.13;

  // Collision with the ball — circle test against the bird's body centre.
  // Only when the ball is actually in flight, and only before the bird has been
  // struck (a hit bird is un-hittable until the next spawn, so it can't be farmed
  // by a ball that lingers near it).
  if (!birdie.hit && !ball.resting) {
    const dx = ball.x - birdie.x;
    const dy = ball.y - birdie.y;
    const r  = BIRDIE_HIT_R + ball.radius;
    if (dx * dx + dy * dy <= r * r) {
      // Kill momentum so the ball drops straight from the strike point. Leaving
      // resting=false lets gravity take over naturally on the next tick.
      ball.vx = 0;
      ball.vy = 0;
      ball.resting = false;
      // Grant the bonus shots. Allowed to exceed shotsTotal — the HUD pip code
      // handles cur > total gracefully (extra pips render gold).
      if (!game.infinite) {
        game.shots += BIRDIE_BONUS_SHOTS;
        renderHUD();
      }
      // Stage the overlay near where the strike happened (in world coords).
      birdieFlash.x = ball.x;
      birdieFlash.y = ball.y - 22;
      birdieFlash.timer = BIRDIE_FLASH_TICKS;
      SFX.play('birdie');
      if (typeof Ach !== 'undefined') Ach.fire('birdie'); // birdie-hunter / eagle-eye
      // Bird is unharmed but startled — it bolts up and to the left, much faster
      // than its cruise, and is now un-hittable until it despawns and respawns.
      birdie.hit = true;
      birdie.vx  = -BIRDIE_ESCAPE_VX;
      birdie.vy  = -BIRDIE_ESCAPE_VY;
    }
  }

  // Despawn once off the left edge, then queue the next spawn. A struck bird also
  // despawns once it climbs past the top — it bolts up steeply and would otherwise
  // loiter above the viewport for ages before drifting off-left. The top check is
  // gated on `hit` so a normal cruising bird isn't culled merely for flying above
  // the camera while the ball sits on the ground (its altitude is above the view).
  if (birdie.x < camera.x - BIRDIE_OFFSCREEN_PAD ||
      (birdie.hit && birdie.y < camera.y - BIRDIE_OFFSCREEN_PAD)) {
    birdie = null;
    birdieResetSchedule(now);
  }
}

