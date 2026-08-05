// ─────────────────────────────────────────────────────────────────
//  OBJECTS — collision, rendering, editor helpers
// ─────────────────────────────────────────────────────────────────

// O(1) lookup keyed by defId. Beats Array.find on every collision/draw call,
// which adds up fast when there are many objects on screen. If OBJECT_DEFS is
// ever mutated at runtime, call rebuildObjectDefIndex() afterwards.
let OBJECT_DEF_BY_ID = Object.create(null);
function rebuildObjectDefIndex() {
  OBJECT_DEF_BY_ID = Object.create(null);
  for (const d of OBJECT_DEFS) OBJECT_DEF_BY_ID[d.id] = d;
}
rebuildObjectDefIndex();
const objDef = obj => OBJECT_DEF_BY_ID[obj.defId];

// Per-frame counter used to validate the rotating-object vertex cache.
// Incremented once per game loop tick in loop() (game-render.js).
let _physicsFrameId = 0;

// Approximate collision radius for an object — used by magnetic dead-zone.
function objectPhysicsRadius(obj, def) {
  const s = obj.scale ?? 1;
  if (def.type === 'circle') return def.r * s;
  if (def.type === 'box')    return Math.hypot(def.w / 2, def.h / 2) * s;
  if (def.type === 'poly' && def.verts) {
    let mx = 0;
    for (const [vx, vy] of def.verts) mx = Math.max(mx, Math.hypot(vx, vy));
    return mx * s;
  }
  // Turret: a custom-typed emplacement (drawn/handled in turret.js). Give it a
  // footprint so editor selection + draw culling size correctly; it never enters
  // the box/circle/poly collision branches anyway.
  if (def.type === 'turret') return (def.bodyR || 24) * 1.5 * s;
  // Slow-motion field: a pass-through rectangle (handled in slowzone.js). Size its
  // footprint for editor selection + draw culling; it never collides.
  if (def.type === 'slowzone') return Math.hypot((def.w || 160) / 2, (def.h || 120) / 2) * s;
  return 20;
}

// Pre-compute and cache per-object data that is stable during gameplay.
// Call for a single object after pushing it to placedObjects (editor placement)
// or via cacheObjectData() for the whole array (loadLevel, undo, level reset).
// Without this, dynamic objects start with undefined _homeX/_homeY and the
// first stepMovement() turns their position into NaN, cascading through
// collision detection and breaking everything.
function cacheOneObject(obj) {
  const def = objDef(obj);
  if (!def) return;
  obj._physRadius = objectPhysicsRadius(obj, def);
  if (def.magStrength && def.magRadius) {
    obj._mRadius  = (def.magRadius ?? 120) * (obj.scale ?? 1);
    obj._mRadius2 = obj._mRadius * obj._mRadius;
  }
  // Movement: snapshot the placement position as "home" for ping-pong.
  // stepMovement() oscillates _moveOffset between 0 and moveDist along the
  // configured angle, recomputing obj.x/y each physics tick.
  //
  // For linear ping-pong movers, obj.x/y represents the CENTRE of the path.
  // _homeX/Y is one endpoint, offset by half the distance opposite the angle,
  // so the object passes through the placed position at mid-oscillation.
  //
  // IMPORTANT: only initialise home/offset/dir when they're missing. obj.x/y
  // is mutated every tick by stepMovement, so re-deriving home from it after
  // the bumper has moved would shift the home (and the bumper drifts higher
  // each time the level is re-loaded or undone). Snapshots and exports must
  // preserve _homeX/_homeY; this guard ensures cacheObjectData() called after
  // them doesn't clobber the recovered home with a mid-oscillation position.
  // Instance-level overrides take precedence — allows per-object movement
  // on defs that have no moveSpeed/moveDist (e.g. Polarity magnets).
  const _mSpeed = obj.moveSpeed ?? def.moveSpeed;
  const _mDist  = obj.moveDist  ?? def.moveDist;
  if (_mSpeed && _mDist) {
    if (obj._homeX === undefined) {
      const rad  = ((obj.moveAngle ?? def.moveAngle ?? 0) * Math.PI) / 180;
      const half = _mDist / 2;
      obj._homeX      = obj.x - Math.cos(rad) * half;
      obj._homeY      = obj.y - Math.sin(rad) * half;
      obj._moveOffset = half;  // start at centre of path
      obj._moveDir    = 1;
    }
  }
  // Circle-orbit movers: obj.x/y is the centre of the orbit.
  if (def.moveType === 'circle') {
    if (obj._homeX       === undefined) obj._homeX       = obj.x;
    if (obj._homeY       === undefined) obj._homeY       = obj.y;
    if (obj._circleAngle === undefined) obj._circleAngle = 0;
  }
  // Static (non-rotating, non-moving) objects have fixed world-space vertices
  // — cache once. Dynamic objects fall through to per-frame caching in
  // boxVertices/polyVertices, keyed by _physicsFrameId.
  if (!def.rotSpeed && !def.moveSpeed && !obj.moveSpeed && !def.moveType) {
    if (def.type === 'box') {
      obj._verts = _computeBoxVerts(obj, def);
    } else if (def.type === 'poly' && def.verts?.length >= 3) {
      obj._verts = _computePolyVerts(obj, def);
    }
  } else {
    obj._verts = null; // ensure stale static cache doesn't linger if a def changes type
  }
}

function cacheObjectData() {
  // Drop cached magnet-field canvases keyed by the previous level's object
  // references — otherwise they'd linger in the Map forever across reloads.
  _magnetFieldCache.clear();
  for (const obj of placedObjects) cacheOneObject(obj);
  _portalPairStamp = -1;   // force a re-pair on the next physics tick
}

// ─── PORTALS ─────────────────────────────────────────────────────────
// Portals pair up in placement order: 1st+2nd, 3rd+4th, … Each pair shares a
// two-colour identity from PORTAL_PAIR_COLORS (ring colour + swirl colour), so
// you match ends by the combo — and pairs stay distinct even with several on a
// level. An odd portal out has no mate: it renders dim and does nothing.
//
// ORIENTATION (Portal rules): each portal is an oriented oval — its exit
// direction is local +x, rotated by obj.angle (Q/E in the editor). On a warp
// the ball keeps its SPEED but leaves along the exit portal's facing: speedy
// thing goes in, speedy thing goes out. Portals also pull gently (weak
// magnetism) so near-misses get swallowed.
//
// After a warp, ALL portals stay inert until the ball has fully left the exit
// portal's disc (_portalSuppress), so linked portals can't ping-pong the ball.
const PORTAL_PAIR_COLORS = [
  ['#ff8a00', '#27b6ff'],   // orange / blue — the homage
  ['#ff4ad5', '#27e8a0'],   // magenta / mint
  ['#ffe000', '#8a5cff'],   // gold / violet
  ['#ff4444', '#9ddfff'],   // red / pale ice
  ['#a0ff3a', '#ff7ab8'],   // lime / pink
];

// Weak suction toward any live portal's throat. Peak pull (per tick) at the rim,
// tent-falloff to zero at PORTAL_PULL_RANGE× the portal radius. Roughly a fifth
// of an anti-magnet's shove — enough to bend a close pass into a capture.
const PORTAL_PULL        = 0.2;
const PORTAL_PULL_RANGE  = 1;   // multiples of the portal's scaled radius
const PORTAL_EXIT_MIN    = 3;     // exit-speed floor — a dribbled entry still POPS out
// Short half-axis of the portal oval (along the facing/exit direction) as a
// fraction of the radius `r` (the long, vertical half-axis). Lower = more oblong.
// Used everywhere portal geometry is derived so draw + collision stay in lockstep.
const PORTAL_RX_RATIO    = 0.4;

let _portalPairStamp = -1;   // placedObjects.length at last pairing (-1 = dirty)
let _portalSuppress  = null; // exit portal the ball must leave before re-warping
const portalFlashes  = [];   // {x, y, t, pair} — entry/exit warp rings

// (Re)link portals in placement order. Cheap stamp check makes this safe to
// call every tick; the editor adding/removing any object re-triggers it.
function ensurePortalPairs() {
  if (_portalPairStamp === placedObjects.length) return;
  _portalPairStamp = placedObjects.length;
  const portals = placedObjects.filter(o => objDef(o)?.portal);
  portals.forEach((p, i) => {
    p._portalPairIdx = Math.floor(i / 2);
    p._portalMate    = (i % 2 === 0) ? portals[i + 1] ?? null : portals[i - 1];
  });
  if (_portalSuppress && !placedObjects.includes(_portalSuppress)) _portalSuppress = null;
}

// Lift the post-warp suppression once the ball is clear of the exit disc.
function _portalSuppressTick() {
  if (!_portalSuppress) return;
  const d  = objDef(_portalSuppress);
  const sr = (d ? d.r : 26) * (_portalSuppress.scale ?? 1) + ball.radius + 10;
  const dx = ball.x - _portalSuppress.x, dy = ball.y - _portalSuppress.y;
  if (dx * dx + dy * dy > sr * sr) _portalSuppress = null;
}

// Called on resetBall so a run restart never starts suppressed (or mid-flash).
function portalReset() {
  _portalSuppress = null;
  portalFlashes.length = 0;
}

// Map a velocity through a portal pair — ANGLE-RELATIVE (Portal rules): the
// component driving into the entry's face leaves along the exit's facing, and
// the component running along the entry's plane is preserved in the exit's
// plane. abs() on the normal term guarantees the ball always emerges forward,
// and a small floor on it stops an all-tangent entry hugging the exit face.
function portalMapVelocity(vx, vy, inPortal, outPortal) {
  const a1 = inPortal.angle || 0, a2 = outPortal.angle || 0;
  const f1x = Math.cos(a1), f1y = Math.sin(a1);
  const f2x = Math.cos(a2), f2y = Math.sin(a2);
  const vn = vx * f1x + vy * f1y;          // along the entry facing
  const vt = vx * -f1y + vy * f1x;         // along the entry plane
  const outN = Math.max(Math.abs(vn), 1.2);
  return [outN * f2x + vt * -f2y, outN * f2y + vt * f2x];
}

// Where a warp deposits the ball: nudged out of the exit's throat along its
// facing, so the backing slab behind the oval can never pin a fresh arrival.
function _portalExitPoint(mate, def) {
  const rx = def.r * (mate.scale ?? 1) * PORTAL_RX_RATIO;
  const a = mate.angle || 0;
  return [mate.x + Math.cos(a) * rx * 0.5, mate.y + Math.sin(a) * rx * 0.5];
}

// The solid backing slab mounted behind the oval (local x ≈ −rx−7 … −rx+3,
// spanning the full height). Geometry matches the slab drawn in drawPortal.
// Returns true if a contact was resolved this call.
function _portalBackingCollide(obj, def, lx, ly, ca, sa) {
  const r  = def.r * (obj.scale ?? 1);
  const rx = r * PORTAL_RX_RATIO;
  const hw = 5, cxL = -rx - 2;        // slab half-thickness + centre (local x)
  const hh = r * 1.05;
  const br = ball.radius;
  const pdx = (hw + br) - Math.abs(lx - cxL);
  const pdy = (hh + br) - Math.abs(ly);
  if (pdx <= 0 || pdy <= 0) return false;
  // Push out along the shallower axis (local), rotated back to world.
  let nxL, nyL, pen;
  if (pdx < pdy) { nxL = lx < cxL ? -1 : 1; nyL = 0; pen = pdx; }
  else           { nxL = 0; nyL = ly < 0 ? -1 : 1; pen = pdy; }
  const nx = nxL * ca - nyL * sa;
  const ny = nxL * sa + nyL * ca;
  ball.x += nx * pen;
  ball.y += ny * pen;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    const bounce = params.bounce * ballStat(selectedBall, 'bounce');
    ball.vx -= (1 + bounce) * vn * nx;
    ball.vy -= (1 + bounce) * vn * ny;
    if (-vn > 1) SFX.play('thunk', { gain: Math.min(1, 0.3 - vn / 12), rate: 1.1 });
    if (typeof Ach !== 'undefined') Ach.contact('object');
  }
  // A slow ball sitting on an upward-facing slab may rest there.
  if (ny < -0.5 && Math.hypot(ball.vx, ball.vy) < params.restSpeed) {
    ball.vx = 0; ball.vy = 0; ball.resting = true;
  }
  return true;
}

// Suction + warp + backing for one portal. Suction and entry work only on the
// FRONT side (the oval face); the backing slab behind is plain solid — hit it
// and you just bounce, like throwing a ball at the back of a mirror.
// Returns true when the backing supported/deflected the ball this call.
function portalCheck(obj, def) {
  const scale = obj.scale ?? 1;
  const r  = def.r * scale;
  const dx = ball.x - obj.x, dy = ball.y - obj.y;
  const d2 = dx * dx + dy * dy;
  const pullR = r * PORTAL_PULL_RANGE;
  if (d2 > (pullR + ball.radius) * (pullR + ball.radius)) return false; // broad phase
  const a  = obj.angle || 0;
  const ca = Math.cos(a), sa = Math.sin(a);
  const lx =  dx * ca + dy * sa;       // local: +x = facing/exit side
  const ly = -dx * sa + dy * ca;
  const rx = r * PORTAL_RX_RATIO;
  const frontSide = lx > -rx * 0.2;
  const mate = obj._portalMate;

  if (mate && !_portalSuppress && !ball.resting && frontSide) {
    // Weak magnetism — tent falloff, zero at the rim and at max range, so a
    // passing ball gets a gentle, escapable tug toward the throat.
    if (d2 < pullR * pullR && d2 > 1e-4) {
      const d = Math.sqrt(d2);
      const t = Math.max(0, (d - r * 0.5) / (pullR - r * 0.5));
      const falloff = 4 * t * (1 - t);
      const f = PORTAL_PULL * falloff;
      ball.vx -= (dx / d) * f;
      ball.vy -= (dy / d) * f;
    }
    // Overlapping the oval throat → warp. The throat matches the drawn oval
    // (rx × r) padded by the ball radius, so a ball can't squeeze under/over the
    // tips (e.g. roll along the ground beneath the portal) without going through.
    const exr = rx + ball.radius, eyr = r + ball.radius;
    if ((lx * lx) / (exr * exr) + (ly * ly) / (eyr * eyr) <= 1) {
      const now = performance.now();
      portalFlashes.push({ x: obj.x,  y: obj.y,  t: now, pair: obj._portalPairIdx });
      portalFlashes.push({ x: mate.x, y: mate.y, t: now, pair: obj._portalPairIdx });
      let [ovx, ovy] = portalMapVelocity(ball.vx, ball.vy, obj, mate);
      const sp = Math.hypot(ovx, ovy);
      if (sp < PORTAL_EXIT_MIN && sp > 1e-4) {
        ovx *= PORTAL_EXIT_MIN / sp;
        ovy *= PORTAL_EXIT_MIN / sp;
      }
      ball.vx = ovx;
      ball.vy = ovy;
      [ball.x, ball.y] = _portalExitPoint(mate, objDef(mate) || def);
      _portalSuppress = mate;
      SFX.play('repulsorOn', { gain: 0.5, rate: 1.7 });
      return false;
    }
  }

  // Solid backing — always physical, paired or not, suppressed or not.
  return _portalBackingCollide(obj, def, lx, ly, ca, sa);
}

// Trace the straight aim ray through the first live portal it enters: returns
// where it strikes the throat and where/which-way the remainder continues out
// of the twin (using the same angle-relative mapping as a real warp), or null.
// Used by the aim-line renderer so portal shots are plannable.
function portalAimTrace(px, py, ux, uy, maxLen) {
  ensurePortalPairs();
  let best = null;
  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!def?.portal || !obj._portalMate) continue;
    const r  = def.r * (obj.scale ?? 1);
    const cr = r * 0.82;
    // Ray vs commit circle: |P + t·u − C|² = cr².
    const ox = obj.x - px, oy = obj.y - py;
    const tm = ox * ux + oy * uy;                  // closest-approach parameter
    if (tm < 0 || tm > maxLen + cr) continue;
    const e2 = (ox * ox + oy * oy) - tm * tm;      // closest-approach dist²
    if (e2 >= cr * cr) continue;
    const t0 = tm - Math.sqrt(cr * cr - e2);       // first crossing
    if (t0 < 0 || t0 > maxLen) continue;
    // Front-side gate, matching the live entry rule.
    const hx = px + ux * t0, hy = py + uy * t0;
    const a = obj.angle || 0;
    const lx = (hx - obj.x) * Math.cos(a) + (hy - obj.y) * Math.sin(a);
    if (lx <= -r * PORTAL_RX_RATIO * 0.2) continue;
    if (!best || t0 < best.t) {
      const mate = obj._portalMate;
      const [dx2, dy2] = portalMapVelocity(ux, uy, obj, mate);
      const dm = Math.hypot(dx2, dy2) || 1;
      const [ex, ey] = _portalExitPoint(mate, objDef(mate) || def);
      best = { t: t0, hitX: hx, hitY: hy, exitX: ex, exitY: ey,
               dirX: dx2 / dm, dirY: dy2 / dm, pair: obj._portalPairIdx };
    }
  }
  return best;
}

// Apply magnetic attraction/repulsion to the ball from one object.
// Dead zone = just outside the physical surface, so collision physics
// can bounce the ball away freely without the magnet fighting back.
function applyMagneticForce(obj, def) {
  const strength = def.magStrength ?? 0;
  if (!strength) return;
  const mRadius  = obj._mRadius  ?? (def.magRadius ?? 120) * (obj.scale ?? 1);
  const mRadius2 = obj._mRadius2 ?? mRadius * mRadius;
  if (mRadius <= 0) return;

  const dx = ball.x - obj.x, dy = ball.y - obj.y;
  // Cheap dist² check first — avoids sqrt for the common case where the ball
  // is outside the field entirely. sqrt only paid when it matters.
  const dist2 = dx * dx + dy * dy;
  if (dist2 >= mRadius2) return;

  const dist = Math.sqrt(dist2);
  if (dist < 0.01) return;

  // Don't pull/push while touching the object
  const deadR = (obj._physRadius ?? objectPhysicsRadius(obj, def)) + ball.radius + 2;
  if (dist <= deadR) return;

  // Tent-shaped falloff: zero at both the dead-zone edge AND the outer edge,
  // peaking at the midpoint. The original (1 - t²) curve hit full strength
  // right next to the bumper, which trapped slow balls — they'd bounce off,
  // get pulled straight back at max force, lose energy each bounce, and
  // never escape. With a smooth onset, a freshly-bounced ball gets a few
  // pixels of unimpeded travel before the field ramps up. Same total
  // impulse across the field (both curves integrate to 2/3).
  const t       = (dist - deadR) / (mRadius - deadR);
  const falloff = 4 * t * (1 - t);

  // positive strength = attract (force toward obj = subtract outward vector).
  // Per-ball magnetism scales how strongly fields grab it (0 = immune, >1 = clingy).
  const forceMag = strength * falloff / dist * 40 * ballStat(selectedBall, 'magnet');
  ball.vx -= (dx / dist) * forceMag;
  ball.vy -= (dy / dist) * forceMag;
}

// Fan cube: blow a column of air out of the cube's TOP face (rotated by the
// object's angle, so spinning the cube aims the jet). Same force model as the
// terrain fan surface — a linear-falloff, weight-scaled push, capped near the
// grille — within a band as wide as the cube. Cheap no-op for non-fan objects.
function applyObjectFan(obj, def) {
  if (!def.fan) return;
  if ((typeof teState !== 'undefined' && teState.active) ||
      (typeof holeAnim !== 'undefined' && holeAnim.state) ||
      (typeof waterRespawn !== 'undefined' && waterRespawn.pending)) return;
  const s = obj.scale ?? 1;
  const a = (obj.angle || 0) - Math.PI / 2;            // emit "up" in the cube's local frame
  const dx = Math.cos(a), dy = Math.sin(a);            // airflow direction
  const px = -dy, py = dx;                             // lateral axis
  const relx = ball.x - obj.x, rely = ball.y - obj.y;
  const fwd  = relx * dx + rely * dy;                  // distance out in front of the face
  const reach = (def.fanReach ?? 250) * s;
  if (fwd <= 0 || fwd > reach) return;
  const lat = Math.abs(relx * px + rely * py);
  if (lat > (def.w * s) / 2 + ball.radius) return;     // outside the column
  const strength = (def.fanStrength ?? 0.7) * (1 - fwd / reach);
  const wMul = 1 / ballStat(selectedBall, 'weight');   // light balls sail, heavy ones barely stir
  ball.vx += dx * strength * wMul;
  ball.vy += dy * strength * wMul;
  if (ball.resting && strength * wMul > 0.1) ball.resting = false;  // blow a parked ball loose
}

// Drive the fan-object proximity hum: find the nearest fan-cube and report
// a 0..1 proximity so SFX can swell the motor drone as you approach. Uses a
// simple radial falloff so the hum is audible from all sides of the box, not
// just inside the airflow column. Called once per physics tick from physicsTick().
function updateFanObjectHum() {
  if (typeof SFX === 'undefined' || !SFX.setFanObjectHum) return;
  if (typeof game !== 'undefined' && game.menuOpen) { SFX.setFanObjectHum(0); return; }
  let best = 0;
  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!def || !def.fan) continue;
    const s    = obj.scale ?? 1;
    const a    = (obj.angle || 0) - Math.PI / 2;     // same as applyObjectFan
    const dx   = Math.cos(a), dy = Math.sin(a);       // airflow direction
    const px   = -dy, py = dx;                        // lateral axis
    const relx = ball.x - obj.x, rely = ball.y - obj.y;
    const fwd  = relx * dx + rely * dy;
    const reach = (def.fanReach ?? 250) * s;
    if (fwd <= 0 || fwd > reach) continue;            // not in front / too far
    const lat = Math.abs(relx * px + rely * py);
    if (lat > (def.w * s) / 2 + ball.radius) continue; // outside the column
    best = Math.max(best, 1 - fwd / reach);
  }
  SFX.setFanObjectHum(best);
}

// World-space vertices — internal compute helpers (no caching).
function _computeBoxVerts(obj, def) {
  const s = obj.scale ?? 1;
  const hw = def.w * s / 2, hh = def.h * s / 2;
  const cos = Math.cos(obj.angle || 0), sin = Math.sin(obj.angle || 0);
  return [[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]].map(([lx,ly]) => [
    obj.x + lx*cos - ly*sin,
    obj.y + lx*sin + ly*cos,
  ]);
}
function _computePolyVerts(obj, def) {
  const s = obj.scale ?? 1;
  const cos = Math.cos(obj.angle || 0), sin = Math.sin(obj.angle || 0);
  return (def.verts || []).map(([lx, ly]) => [
    obj.x + (lx*s)*cos - (ly*s)*sin,
    obj.y + (lx*s)*sin + (ly*s)*cos,
  ]);
}

// World-space vertices of a box object (rotated rectangle).
// Static objects: cached permanently on obj._verts by cacheObjectData().
// Dynamic objects (rotating or moving): cached for the current frame via
// _physicsFrameId so multiple substeps within one tick don't recompute sin/cos.
function boxVertices(obj, def) {
  if (def.rotSpeed || def.moveSpeed || obj.moveSpeed) {
    if (obj._verts && obj._vertsFrame === _physicsFrameId) return obj._verts;
    obj._verts = _computeBoxVerts(obj, def);
    obj._vertsFrame = _physicsFrameId;
  } else if (!obj._verts) {
    obj._verts = _computeBoxVerts(obj, def);
  }
  return obj._verts;
}

// World-space vertices of a poly shape (may be concave).
function polyVertices(obj, def) {
  if (def.rotSpeed || def.moveSpeed || obj.moveSpeed) {
    if (obj._verts && obj._vertsFrame === _physicsFrameId) return obj._verts;
    obj._verts = _computePolyVerts(obj, def);
    obj._vertsFrame = _physicsFrameId;
  } else if (!obj._verts) {
    obj._verts = _computePolyVerts(obj, def);
  }
  return obj._verts;
}

function pointInPoly(px, py, verts) {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const [xi, yi] = verts[i], [xj, yj] = verts[j];
    if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi))
      inside = !inside;
  }
  return inside;
}

// SAT circle-vs-convex-polygon. Returns {hit, normal, depth}.
// normal points FROM polygon surface TOWARD ball (push-out direction).
// Used for box objects (always convex rectangles).
function satCirclePoly(cx, cy, r, verts) {
  const n = verts.length;
  let minDepth = Infinity, bestNx = 0, bestNy = 0;
  let pcx = 0, pcy = 0;
  for (const [vx,vy] of verts) { pcx += vx; pcy += vy; }
  pcx /= n; pcy /= n;

  function testAxis(ax, ay) {
    let pMin = Infinity, pMax = -Infinity;
    for (const [vx,vy] of verts) {
      const p = vx*ax + vy*ay;
      if (p < pMin) pMin = p;
      if (p > pMax) pMax = p;
    }
    const cc = cx*ax + cy*ay;
    if (cc + r <= pMin || cc - r >= pMax) return false;
    const depth = Math.min(cc + r - pMin, pMax - (cc - r));
    if (depth < minDepth) {
      minDepth = depth;
      const s = (cx - pcx)*ax + (cy - pcy)*ay >= 0 ? 1 : -1;
      bestNx = ax*s; bestNy = ay*s;
    }
    return true;
  }

  for (let i = 0; i < n; i++) {
    const j = (i+1) % n;
    const ex = verts[j][0]-verts[i][0], ey = verts[j][1]-verts[i][1];
    const len = Math.hypot(ex, ey);
    if (len < 0.001) continue;
    if (!testAxis(-ey/len, ex/len)) return { hit: false };
  }
  let cVert = verts[0], cD = Infinity;
  for (const v of verts) { const d = Math.hypot(cx-v[0],cy-v[1]); if (d<cD){cD=d;cVert=v;} }
  const dvx = cx-cVert[0], dvy = cy-cVert[1], dvLen = Math.hypot(dvx,dvy);
  if (dvLen > 0.001 && !testAxis(dvx/dvLen, dvy/dvLen)) return { hit: false };

  return { hit: true, normal: [bestNx, bestNy], depth: minDepth };
}

// Circle vs. polygon collision that works for concave polygons.
// For each boundary edge, find the closest point on the segment and check
// against the ball radius. Corner cases resolve naturally: when the ball is
// near a vertex, both adjacent edges' closest points converge on that vertex,
// giving the correct diagonal push-out direction.
// Returns {hit, normal, depth}; normal points FROM polygon TOWARD ball.
function circlePolyCollide(cx, cy, r, verts) {
  const n = verts.length;
  const inside = pointInPoly(cx, cy, verts);

  if (!inside) {
    // Ball outside: find the edge with the deepest overlap.
    let bestDepth = 0, bestNx = 0, bestNy = 0, bestEdge = -1;
    for (let i = 0; i < n; i++) {
      const [x1, y1] = verts[i], [x2, y2] = verts[(i + 1) % n];
      const ex = x2 - x1, ey = y2 - y1, elen2 = ex*ex + ey*ey;
      if (elen2 < 1e-6) continue;
      const t  = Math.max(0, Math.min(1, ((cx-x1)*ex + (cy-y1)*ey) / elen2));
      const cpx = x1 + t*ex, cpy = y1 + t*ey;
      const dx = cx - cpx, dy = cy - cpy;
      const dist = Math.hypot(dx, dy);
      const depth = r - dist;
      if (depth > bestDepth) {
        bestDepth = depth;
        bestEdge = i;
        const elen = Math.sqrt(elen2);
        bestNx = dist > 0.001 ? dx/dist : -ey/elen;
        bestNy = dist > 0.001 ? dy/dist :  ex/elen;
      }
    }
    if (bestDepth <= 0) return { hit: false };
    return { hit: true, normal: [bestNx, bestNy], depth: bestDepth, edge: bestEdge };
  } else {
    // Ball inside (deep penetration safety net): escape through nearest edge.
    let bestDist = Infinity, bestNx = 0, bestNy = 0, bestEdge = -1;
    for (let i = 0; i < n; i++) {
      const [x1, y1] = verts[i], [x2, y2] = verts[(i + 1) % n];
      const ex = x2 - x1, ey = y2 - y1, elen2 = ex*ex + ey*ey;
      if (elen2 < 1e-6) continue;
      const t  = Math.max(0, Math.min(1, ((cx-x1)*ex + (cy-y1)*ey) / elen2));
      const cpx = x1 + t*ex, cpy = y1 + t*ey;
      const dx = cx - cpx, dy = cy - cpy;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        bestEdge = i;
        const elen = Math.sqrt(elen2);
        // Normal toward nearest edge (the escape direction for resolveObjectCollision).
        bestNx = dist > 0.001 ? -dx/dist : -ey/elen;
        bestNy = dist > 0.001 ? -dy/dist :  ex/elen;
      }
    }
    if (bestDist === Infinity) return { hit: false };
    return { hit: true, normal: [bestNx, bestNy], depth: bestDist + r, edge: bestEdge };
  }
}

function resolveObjectCollision(def, result) {
  const [nx, ny] = result.normal;
  const isSupport = ny < -0.5;

  ball.x += nx * (result.depth + 0.5);
  ball.y += ny * (result.depth + 0.5);

  const vn = ball.vx * nx + ball.vy * ny;
  if (vn >= 0) return isSupport;
  {
    const _imp = -vn;
    if (_imp > 0.6) SFX.play('thunk', { gain: Math.min(1, 0.3 + _imp / 12), rate: 0.95 + Math.min(1, _imp / 12) * 0.3 });
  }
  if (typeof Ach !== 'undefined') Ach.contact('object');

  const bounce = (def.bounce ?? params.bounce) * ballStat(selectedBall, 'bounce');
  ball.vx -= (1 + bounce) * vn * nx;
  ball.vy -= (1 + bounce) * vn * ny;

  const drag = def.drag ?? params.groundDrag;
  const tx = -ny, ty = nx;
  const vt = ball.vx * tx + ball.vy * ty;
  ball.vx += vt * (drag - 1) * tx;
  ball.vy += vt * (drag - 1) * ty;

  return isSupport;
}

function resolveCircleBumper(obj, def) {
  const dx = ball.x - obj.x, dy = ball.y - obj.y;
  const dist = Math.hypot(dx, dy);
  const minD = ball.radius + def.r * (obj.scale ?? 1);

  if (dist >= minD || dist < 0.001) return false;

  const nx = dx / dist, ny = dy / dist;
  const isSupport = ny < -0.5;

  ball.x = obj.x + nx * minD;
  ball.y = obj.y + ny * minD;

  const vn = ball.vx * nx + ball.vy * ny;
  if (vn >= 0) return isSupport;
  {
    const _imp = -vn;
    if (_imp > 0.6) {
      const _isBumper = def.id === 'bumper' || def.id === 'bumper-move';
      SFX.play(_isBumper ? 'bumper' : 'thunk', { gain: Math.min(1, 0.35 + _imp / 12), rate: 0.95 + Math.min(1, _imp / 12) * 0.35 });
    }
  }

  // Count distinct bumper objects struck this shot (for the Pin Ball achievement).
  // Only fires when vn < 0 (ball actually approaching / bouncing), preventing
  // duplicate counts while the ball lingers near the surface.
  const _isBumperObj = def.id === 'bumper' || def.id === 'bumper-move';
  if (_isBumperObj && _shotBumpersHit) {
    _shotBumpersHit.add(obj);
  }
  // Condition tracking: report a bumper strike (spike-serve) or a plain circle prop.
  if (typeof Ach !== 'undefined') { if (_isBumperObj) Ach.fire('bumper'); else Ach.contact('object'); }

  const bounce = (def.bounce ?? 1.0) * ballStat(selectedBall, 'bounce');
  ball.vx -= (1 + bounce) * vn * nx;
  ball.vy -= (1 + bounce) * vn * ny;

  return isSupport;
}

// Drive the magnet / anti-magnet hum: find the ball's closest field of each
// polarity and report a 0..1 proximity so SFX can swell the in-key drone as you
// near it. Cheap no-op on levels with no magnets (every factor stays 0). Called
// once per physics tick from physicsTick().
function updateMagnetHum() {
  if (typeof SFX === 'undefined' || !SFX.setMagnetHum) return;
  if (typeof game !== 'undefined' && game.menuOpen) { SFX.setMagnetHum(0, 0); return; }
  let attract = 0, repel = 0;
  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!def || !def.magStrength || !def.magRadius) continue;
    const mR = obj._mRadius ?? def.magRadius * (obj.scale ?? 1);
    if (mR <= 0) continue;
    const dx = ball.x - obj.x, dy = ball.y - obj.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= mR) continue;
    const f = 1 - dist / mR;   // 0 at the field edge → 1 at the core (linear)
    if (def.magStrength > 0) { if (f > attract) attract = f; }
    else if (f > repel)      { repel = f; }
  }
  SFX.setMagnetHum(attract, repel);
}

// Flicker on-ness (0 = phased out/intangible → 1 = fully solid) for any object
// carrying a `flicker` field. Delegates to the kill-box flicker clock (enemies.js)
// so a/b phases line up across every flickering object type — a non-lethal grid
// flicker block and a lethal flicker box on the same phase blink in unison.
// Returns 1 for anything without `flicker` (so the gate below is a no-op for
// ordinary boxes), and 1 while the editor is open so placed blocks stay visible.
function flickerOn(def) {
  if (!def || !def.flicker) return 1;
  if (typeof teState !== 'undefined' && teState.active) return 1;
  return (typeof _killboxOn === 'function') ? _killboxOn(def) : 1;
}

function stepObjects() {
  let supported = false;
  const br = ball.radius;

  // Portals: relink if the object set changed, and lift the post-warp
  // suppression once the ball has left the exit disc. Cheap no-ops otherwise.
  ensurePortalPairs();
  _portalSuppressTick();

  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!def) continue;
    // Portals: the oval face warps the ball; the backing slab behind it is
    // solid (counts as support so a ball can rest against it).
    if (def.portal) { if (portalCheck(obj, def)) supported = true; continue; }
    // Moving objects fade out visually while the ball rests — match that
    // behaviour in physics so a dormant bumper can't nudge a stationary ball.
    if (ball.resting && isMovingObject(def, obj)) continue;

    // Broad-phase: the narrow-phase tests below (SAT, per-vertex recompute,
    // concave edge walks) are the expensive part. Skip them entirely unless the
    // ball's bounding circle could actually overlap this object's. _physRadius
    // is a circumradius (an over-estimate for boxes/polys), so this never drops
    // a real collision. Magnetic reach is wider and handled separately below.
    const pr = obj._physRadius ?? objectPhysicsRadius(obj, def);
    const reach = pr + br;
    if (Math.abs(ball.x - obj.x) <= reach && Math.abs(ball.y - obj.y) <= reach) {
      if (def.type === 'box') {
        // Flicker blocks are intangible while phased out (the ball passes clean
        // through); only test collision while solid.
        if (flickerOn(def) >= 0.5) {
          const r = satCirclePoly(ball.x, ball.y, br, boxVertices(obj, def));
          if (r.hit) {
            // Glass: bounce when tapped gently, shatter & pass through when hit hard.
            if (def.glass) { if (glassResolve(obj, def, r)) supported = true; }
            else if (resolveObjectCollision(def, r)) supported = true;
          }
        }
      } else if (def.type === 'circle') {
        if (resolveCircleBumper(obj, def)) supported = true;
      } else if (def.type === 'poly' && def.verts && def.verts.length >= 3) {
        const r = circlePolyCollide(ball.x, ball.y, br, polyVertices(obj, def));
        if (r.hit && resolveObjectCollision(def, r)) supported = true;
      }
    }

    // Magnetic force applied after collision so the dead zone is already
    // guaranteed clear — prevents the magnet fighting its own bounce-out.
    // (Cheap no-op for non-magnets; magnets self-cull on a dist² check.)
    applyMagneticForce(obj, def);
    // Fan cubes blow a column of air (cheap no-op for everything else).
    applyObjectFan(obj, def);
  }

  // Cull any glass panes shattered this tick, then rebuild caches once.
  if (typeof glassNeedsCleanup !== 'undefined' && glassNeedsCleanup) {
    for (let i = placedObjects.length - 1; i >= 0; i--) {
      if (placedObjects[i]._shatter) placedObjects.splice(i, 1);
    }
    cacheObjectData();
    glassNeedsCleanup = false;
  }

  return supported;
}

// Returns true if the ball is currently supported by terrain or an object surface
// within a 2px tolerance. Used to detect mid-air rests caused by moving objects
// that have since shifted away from under the ball.
function isBallSupported() {
  const ballBottom = ball.y + ball.radius;

  // Sand surface holds the ball up above the terrain floor — count it as support
  // so the mid-air rest recovery doesn't keep un-resting (and re-sinking) the ball.
  if (typeof ballOnSandSurface === 'function' && ballOnSandSurface()) return true;

  // Terrain: look for a floor surface within 3px of the ball's bottom.
  const floor = terrainFloorInfo(ball.x, ballBottom + 3);
  if (floor.y < Infinity && floor.y <= ballBottom + 2) return true;

  // Objects: expand the probe radius by 2 so surfaces within 2px count.
  // Moving objects are dormant while the ball rests, so don't count them.
  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!def) continue;
    if (def.portal) continue;              // not solid — can't hold the ball up
    if (isMovingObject(def, obj)) continue;
    const approxR = obj._physRadius ?? objectPhysicsRadius(obj, def);
    if (Math.abs(ball.x - obj.x) > approxR + ball.radius + 3) continue;
    if (def.type === 'circle') {
      const dx = ball.x - obj.x, dy = ball.y - obj.y;
      const minD = ball.radius + def.r * (obj.scale ?? 1);
      if (Math.hypot(dx, dy) < minD + 2) return true;
    } else if (def.type === 'box') {
      if (flickerOn(def) >= 0.5 &&
          satCirclePoly(ball.x, ball.y, ball.radius + 2, boxVertices(obj, def)).hit) return true;
    } else if (def.type === 'poly' && def.verts?.length >= 3) {
      if (circlePolyCollide(ball.x, ball.y, ball.radius + 2, polyVertices(obj, def)).hit) return true;
    }
  }

  // Floating islands hold the ball up too — count an upward-facing contact as support.
  if (typeof islands !== 'undefined') {
    for (const poly of islands) {
      if (poly.length < 3) continue;
      const r = circlePolyCollide(ball.x, ball.y, ball.radius + 2, poly);
      if (r.hit && r.normal && r.normal[1] < -0.5) return true;
    }
  }
  return false;
}

// Returns true if any placed object intersects the vertical line from
// the ball's bottom down to the terrain — i.e. it would block the shadow.
function objectBlocksShadow() {
  const ballBottom = ball.y + ball.radius;
  const gY = terrainYAt(ball.x);
  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!def) continue;
    if (def.portal) continue;   // non-solid — light passes through
    // Quick x-range reject using cached physics radius before any sqrt / vertex work.
    const approxR = obj._physRadius ?? objectPhysicsRadius(obj, def);
    if (Math.abs(ball.x - obj.x) > approxR + ball.radius) continue;
    if (def.type === 'circle') {
      const r = def.r * (obj.scale ?? 1);
      const dx = Math.abs(ball.x - obj.x);
      if (dx < r) {
        const topY = obj.y - Math.sqrt(r * r - dx * dx);
        if (topY > ballBottom && topY < gY) return true;
      }
    } else if (def.type === 'box' || (def.type === 'poly' && def.verts && def.verts.length >= 3)) {
      // A phased-out flicker block casts no shadow — light passes straight through.
      if (def.type === 'box' && flickerOn(def) < 0.5) continue;
      const verts = def.type === 'box' ? boxVertices(obj, def) : polyVertices(obj, def);
      const n = verts.length;
      for (let i = 0; i < n; i++) {
        const [x1, y1] = verts[i];
        const [x2, y2] = verts[(i + 1) % n];
        if ((x1 <= ball.x) !== (x2 <= ball.x)) {
          const crossY = y1 + (ball.x - x1) * (y2 - y1) / (x2 - x1);
          if (crossY > ballBottom && crossY < gY) return true;
        }
      }
    }
  }
  return false;
}

// Offscreen canvas cache for magnetic field rings.
// Rings are re-rendered at ~10 fps (stepKey advances 10x/sec) so each
// frame just blits the cached image rather than issuing multiple arc+stroke calls.
const _magnetFieldCache = new Map(); // obj reference → {stepKey, canvas, ox, oy}

function drawMagneticFields() {
  const t       = performance.now() / 1000;
  const stepKey = Math.floor(t * 10); // advances 10× per second

  // Viewport bounds (world space — we're inside the camera transform). Off-screen
  // fields are skipped entirely: no cache rebuild, no blit. This is the big win
  // on courses with many magnets spread across a wide world.
  const leftEdge = camera.x - 20, rightEdge = camera.x + W + 20;
  const topEdge  = camera.y - 20, botEdge   = camera.y + H + 20;

  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!def || !def.magStrength || !def.magRadius) continue;

    const attract  = def.magStrength > 0;
    const strength = Math.abs(def.magStrength);
    const radius   = obj._mRadius ?? def.magRadius * (obj.scale ?? 1);

    if (obj.x + radius < leftEdge || obj.x - radius > rightEdge ||
        obj.y + radius < topEdge  || obj.y - radius > botEdge) continue;

    let entry = _magnetFieldCache.get(obj);

    if (!entry || entry.stepKey !== stepKey) {
      const speed    = 0.25 + strength * 0.55;
      const numRings = 2; // reduced from 4 for performance
      // Raised alpha floor + ceiling so rings read against dark/night sky as well
      // as warm sunrise/sunset backgrounds where the old orange bled in.
      const maxAlpha = Math.min(0.80, 0.32 + strength * 0.11);
      const lineW    = 0.9 + strength * 0.20;
      const tStep    = stepKey / 10;

      const pad  = Math.ceil(lineW) + 1;
      const diam = Math.ceil(radius * 2) + pad * 2;
      const cx   = diam / 2;

      if (!entry) {
        entry = { stepKey: -1, canvas: document.createElement('canvas') };
        _magnetFieldCache.set(obj, entry);
      }
      entry.stepKey = stepKey;
      const oc    = entry.canvas;
      // Reassigning canvas.width reallocates + clears the backing store, which
      // is costly to do 10×/sec per magnet. The size is constant for a fixed
      // scale, so only resize when it actually changes; otherwise just clear.
      if (oc.width !== diam || oc.height !== diam) { oc.width = diam; oc.height = diam; }
      const octx  = oc.getContext('2d');
      octx.clearRect(0, 0, diam, diam);

      // Field boundary — faint circle (non-dashed to skip setLineDash overhead).
      // Colours chosen for legibility at all times of day: gold reads against
      // both dark-night and orange-sunrise skies; cyan reads against blue-day
      // and warm-dusk backgrounds alike.
      octx.beginPath();
      octx.arc(cx, cx, radius, 0, Math.PI * 2);
      octx.strokeStyle = attract ? 'rgba(255,204,28,0.28)' : 'rgba(0,230,210,0.28)';
      octx.lineWidth = 0.8;
      octx.stroke();

      octx.strokeStyle = attract ? '#ffcc1c' : '#00e4d0';
      octx.lineWidth = lineW;
      for (let i = 0; i < numRings; i++) {
        const phase = (tStep * speed + i / numRings) % 1;
        const r     = attract ? radius * (1 - phase) : radius * phase;
        if (r < 2) continue;
        octx.globalAlpha = attract ? phase * maxAlpha : (1 - phase) * maxAlpha;
        octx.beginPath();
        octx.arc(cx, cx, r, 0, Math.PI * 2);
        octx.stroke();
      }
    }

    const oc = entry.canvas;
    ctx.drawImage(oc, obj.x - oc.width / 2, obj.y - oc.height / 2);
  }
}

// True when a def has any movement property (rotation or translation).
// Used to visually indicate "inactive" state while the ball is at rest.
const isMovingObject = (def, obj) => !!(def.rotSpeed || def.moveSpeed || (obj && obj.moveSpeed));

function drawObjects() {
  // Viewport bounds (world space — inside the camera transform). Skip anything
  // fully off-screen so wide courses only pay for what's actually visible.
  const leftEdge = camera.x - 20, rightEdge = camera.x + W + 20;
  const topEdge  = camera.y - 20, botEdge   = camera.y + H + 20;

  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!def) continue;
    const pr = (obj._physRadius ?? objectPhysicsRadius(obj, def)) + 4;
    if (obj.x + pr < leftEdge || obj.x - pr > rightEdge ||
        obj.y + pr < topEdge  || obj.y - pr > botEdge) continue;
    ctx.save();
    if (ball.resting && isMovingObject(def, obj)) ctx.globalAlpha = 0.35;
    ctx.translate(obj.x, obj.y);
    ctx.rotate(obj.angle || 0);
    ctx.scale(obj.scale ?? 1, obj.scale ?? 1);
    if (def.portal) {
      drawPortal(obj, def);
    } else if (def.type === 'box') {
      const hw = def.w/2, hh = def.h/2;
      if (def.glass) {
        // A translucent pane with vertical sheen streaks and a bright rim.
        ctx.fillStyle = 'rgba(186,230,244,0.26)';
        ctx.fillRect(-hw, -hh, def.w, def.h);
        ctx.fillStyle = 'rgba(255,255,255,0.40)';
        ctx.fillRect(-hw + def.w * 0.20, -hh, Math.max(1.5, def.w * 0.16), def.h);
        ctx.fillStyle = 'rgba(255,255,255,0.20)';
        ctx.fillRect(-hw + def.w * 0.52, -hh, Math.max(1, def.w * 0.10), def.h);
        ctx.strokeStyle = nightShade(def.stroke || '#8fd0e6');
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-hw, -hh, def.w, def.h);
      } else if (def.fan) {
        // Metal cube with a grille on its TOP face and animated air chevrons
        // streaming out of it (the jet aims along the cube's local "up").
        ctx.fillStyle = nightShade(def.color || '#5a6470');
        ctx.fillRect(-hw, -hh, def.w, def.h);
        ctx.strokeStyle = nightShade(def.stroke || '#2b3038');
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-hw, -hh, def.w, def.h);
        // grille slats across the emitting (top) face
        ctx.strokeStyle = 'rgba(20,24,30,0.7)'; ctx.lineWidth = 2;
        for (let gx = -hw + 6; gx <= hw - 6; gx += 7) {
          ctx.beginPath(); ctx.moveTo(gx, -hh + 3); ctx.lineTo(gx, -hh + hh * 0.55); ctx.stroke();
        }
        // air chevrons scrolling up out of the grille
        const _t = performance.now() * 0.004;
        ctx.strokeStyle = 'rgba(180,220,255,0.85)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        for (let k = 0; k < 3; k++) {
          const ph = (_t + k * 0.5) % 1;            // 0 → 1 scroll
          const y = -hh - 6 - ph * 24;
          ctx.globalAlpha = 0.75 * (1 - ph);
          ctx.beginPath(); ctx.moveTo(-9, y + 7); ctx.lineTo(0, y); ctx.lineTo(9, y + 7); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else {
        // `on` is 1 for ordinary boxes (so this block renders exactly as before);
        // for a flicker block it eases 0→1 as the block phases in and out.
        const a0 = ctx.globalAlpha;          // preserve any moving-object dim
        const on = flickerOn(def);
        // Flicker blocks leave a dashed footprint showing where they'll return
        // (fainter while solid), then the body fades in/out with `on`.
        if (def.flicker) {
          ctx.globalAlpha = a0 * (0.5 - 0.28 * on);
          ctx.strokeStyle = nightShade(def.stroke || '#1c1f28');
          ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]);
          ctx.strokeRect(-hw, -hh, def.w, def.h);
          ctx.setLineDash([]);
        }
        if (on > 0.01) {
          ctx.globalAlpha = a0 * on;
          // nightShade dims object colours a touch after dark so they sit into the
          // night palette (terrain darkens hugely; un-shaded objects would glow).
          // obj.colorOverride is the editor recolour-tool's per-instance colour.
          ctx.fillStyle = nightShade(obj.colorOverride || def.color || '#7a5530');
          ctx.fillRect(-hw, -hh, def.w, def.h);
          ctx.fillStyle = 'rgba(255,255,255,0.07)';
          ctx.fillRect(-hw, -hh, def.w, 4);
          ctx.strokeStyle = nightShade(def.stroke || '#3a2210');
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-hw, -hh, def.w, def.h);
        }
        ctx.globalAlpha = a0;
      }
    } else if (def.type === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, def.r, 0, Math.PI*2);
      ctx.fillStyle = nightShade(obj.colorOverride || def.color || '#c84830');
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-def.r*0.28, -def.r*0.28, def.r*0.35, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, def.r, 0, Math.PI*2);
      ctx.strokeStyle = nightShade(def.stroke || '#7a1a10');
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (def.type === 'poly' && def.meteor && typeof drawMeteorObject === 'function') {
      // A cooled meteor boulder — art lives in asteroids.js.
      drawMeteorObject(obj, def);
    } else if (def.type === 'poly' && def.verts && def.verts.length >= 3) {
      ctx.beginPath();
      ctx.moveTo(def.verts[0][0], def.verts[0][1]);
      for (let i = 1; i < def.verts.length; i++) ctx.lineTo(def.verts[i][0], def.verts[i][1]);
      ctx.closePath();
      if (def.dripsLava || def.caveRock) {
        // Use the live cave palette so the stalactite blends with the level's rock.
        ctx.fillStyle = (typeof COLORS !== 'undefined') ? COLORS.ground : def.color;
        ctx.fill();
        // Darker band near the top (attachment face), matching ceiling shading.
        ctx.fillStyle = (typeof COLORS !== 'undefined') ? COLORS.groundMid : 'rgba(0,0,0,0.2)';
        ctx.fill();
        ctx.strokeStyle = (typeof COLORS !== 'undefined') ? COLORS.groundLine : def.stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Glowing lava bead at the tip — dripping variant only. Dims just after a
        // drip fires, builds back up as the next one approaches. readiness 0 =
        // just dripped (dim), 1 = about to drip (bright). Ease-in so the ramp
        // accelerates at the end. Dry stalactites (caveRock, no dripsLava) skip it.
        if (def.dripsLava) {
          const maxTimer = def.dripMaxInterval ?? 120;
          const curTimer = obj._dripTimer ?? maxTimer;
          const readiness = Math.pow(Math.max(0, 1 - curTimer / maxTimer), 1.4);
          const loAlpha = 0.18, hiAlpha = 0.95;
          const a0 = loAlpha + (hiAlpha - loAlpha) * readiness;
          const tipY = Math.max(...def.verts.map(v => v[1]));
          const tipVerts = def.verts.filter(v => v[1] > tipY - 6);
          const tipX = tipVerts.reduce((s, v) => s + v[0], 0) / (tipVerts.length || 1);
          const glow = ctx.createRadialGradient(tipX, tipY + 2, 0, tipX, tipY + 2, 6);
          glow.addColorStop(0,   `rgba(255, 220, 80, ${a0.toFixed(3)})`);
          glow.addColorStop(0.5, `rgba(255, 100, 20, ${(a0 * 0.72).toFixed(3)})`);
          glow.addColorStop(1,   'rgba(180, 30, 0, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(tipX, tipY + 2, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (def.terrainLike) {
        // Floating island — paint it as a chunk of the level's terrain: ground
        // fill, a darker underside, a grassy cap along the top rim, and the
        // ground outline. Uses the live COLORS palette so it matches the theme
        // (sand on Desert, rock underground, green on the meadows, etc.).
        const C = (typeof COLORS !== 'undefined') ? COLORS : null;
        ctx.fillStyle = C ? C.ground : (def.color || '#5a7355');
        ctx.fill();
        // Darker band low down for a bit of depth.
        if (C) {
          ctx.save();
          ctx.clip();
          const lo = Math.max(...def.verts.map(v => v[1]));
          ctx.fillStyle = C.groundMid;
          ctx.fillRect(-9999, lo - Math.abs(lo) * 0.5, 19998, 9999);
          ctx.restore();
        }
        // Grassy top rim: a thin band hanging just under the top edge.
        const te = def.topEdge;
        if (te && te.length === 2) {
          const a = def.verts[te[0]], b = def.verts[te[1]];
          const GD = 9; // grass band depth
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.lineTo(b[0], b[1] + GD);
          ctx.lineTo(a[0], a[1] + GD);
          ctx.closePath();
          ctx.fillStyle = C ? C.grass1 : '#4a8228';
          ctx.fill();
        }
        ctx.strokeStyle = C ? C.groundLine : (def.stroke || '#2a3a26');
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = nightShade(def.color || '#7a5530');
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fill();
        ctx.strokeStyle = nightShade(def.stroke || '#3a2210');
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Warp flashes — a quick expanding double-ring at both ends of a teleport,
  // tinted with the pair's ring colour so the eye is led to the exit.
  const _fNow = performance.now();
  for (let i = portalFlashes.length - 1; i >= 0; i--) {
    const f = portalFlashes[i];
    const age = (_fNow - f.t) / 420;            // 0 → 1 over 420 ms
    if (age >= 1) { portalFlashes.splice(i, 1); continue; }
    const duo = PORTAL_PAIR_COLORS[f.pair % PORTAL_PAIR_COLORS.length];
    ctx.save();
    ctx.globalAlpha = 1 - age;
    ctx.strokeStyle = duo[0];
    ctx.lineWidth = 2.5 * (1 - age) + 0.5;
    ctx.beginPath(); ctx.arc(f.x, f.y, 26 + age * 46, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = (1 - age) * 0.5;
    ctx.strokeStyle = duo[1];
    ctx.beginPath(); ctx.arc(f.x, f.y, 14 + age * 30, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

// One portal, drawn in object-local space (caller has translated/rotated/scaled,
// so local +x IS the exit direction). The body is an upright OVAL — long axis
// perpendicular to the exit — so the orientation reads instantly, reinforced by
// exit chevrons streaming out the +x face. Identity = the pair's colour DUO
// (rim + chevrons in duo[0], swirl + core in duo[1]) plus pairIdx+1 counting
// pips on the back rim. Unpaired portals render grey and inert-looking.
function drawPortal(obj, def) {
  const r    = def.r;                 // long half-axis (local y); oval is r tall
  const rx   = r * PORTAL_RX_RATIO;   // short half-axis along the exit direction
  const time = performance.now() / 1000;
  const duo  = obj._portalMate
    ? PORTAL_PAIR_COLORS[(obj._portalPairIdx ?? 0) % PORTAL_PAIR_COLORS.length]
    : ['#9a9a9a', '#5a5a5a'];
  const live = !!obj._portalMate;
  const wob  = live ? time * 1.4 + (obj.x % 7) : 0;   // per-instance phase

  // Backing slab — the solid mount behind the oval (geometry matches
  // _portalBackingCollide: local x −rx−7 … −rx+3, full height). Hitting this
  // side just bounces; only the oval face accepts the ball.
  {
    const hh = r * 1.05;
    ctx.fillStyle = live ? 'rgba(22, 24, 32, 0.95)' : 'rgba(30, 30, 34, 0.9)';
    ctx.fillRect(-rx - 7, -hh, 10, hh * 2);
    // Duo-tinted spine down the rear edge + simple top/bottom caps.
    ctx.fillStyle = _hexA(duo[0], live ? 0.55 : 0.2);
    ctx.fillRect(-rx - 7, -hh, 2.5, hh * 2);
    ctx.fillStyle = live ? 'rgba(60, 64, 80, 0.95)' : 'rgba(44, 44, 50, 0.9)';
    ctx.fillRect(-rx - 9, -hh - 3, 14, 5);
    ctx.fillRect(-rx - 9,  hh - 2, 14, 5);
  }

  // Soft glow, stretched with the oval.
  const glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.5);
  glow.addColorStop(0, _hexA(duo[0], live ? 0.30 : 0.12));
  glow.addColorStop(1, _hexA(duo[0], 0));
  ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.8, r * 1.45, 0, 0, Math.PI * 2);
  ctx.fillStyle = glow; ctx.fill();

  // Void oval.
  ctx.beginPath(); ctx.ellipse(0, 0, rx, r, 0, 0, Math.PI * 2);
  ctx.fillStyle = live ? 'rgba(8, 4, 18, 0.94)' : 'rgba(20, 20, 24, 0.85)';
  ctx.fill();

  // Swirl arms (duo[1]) — drawn in circle space, squashed into the oval so the
  // vortex visibly "faces" the exit direction.
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.94, r * 0.94, 0, 0, Math.PI * 2); ctx.clip();
  ctx.scale(rx / r, 1);
  ctx.strokeStyle = _hexA(duo[1], live ? 0.85 : 0.3);
  ctx.lineWidth = 2;
  for (let arm = 0; arm < 3; arm++) {
    ctx.beginPath();
    for (let s = 0; s <= 1; s += 0.08) {
      const a  = -wob * 1.6 + arm * (Math.PI * 2 / 3) + s * 2.4;
      const rr = r * (0.15 + s * 0.75);
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      s === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Glinting core.
  const corePulse = live ? 0.55 + 0.35 * Math.sin(time * 5 + obj.x) : 0.15;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = _hexA(duo[1], corePulse);
  ctx.fill();
  ctx.restore();

  // Rim (duo[0]) + flowing inner dashes (lineDashOffset animates the current).
  ctx.beginPath(); ctx.ellipse(0, 0, rx, r, 0, 0, Math.PI * 2);
  ctx.strokeStyle = _hexA(duo[0], live ? 0.95 : 0.4);
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.74, r * 0.78, 0, 0, Math.PI * 2);
  ctx.setLineDash([r * 0.24, r * 0.18]);
  ctx.lineDashOffset = live ? -time * r * 1.2 : 0;
  ctx.strokeStyle = _hexA(duo[0], live ? 0.55 : 0.2);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;

  if (live) {
    // Pair pips — pairIdx+1 counting dots hugging the BACK rim (−x side), so
    // they can't be misread as the exit: pair 1 = ·, pair 2 = ··, etc.
    const n = (obj._portalPairIdx ?? 0) + 1;
    const span = (n - 1) * 0.5;
    for (let i = 0; i < n; i++) {
      const a = Math.PI - span / 2 + i * 0.5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rx * 1.45, Math.sin(a) * r * 1.12, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = _hexA(duo[0], 0.9);
      ctx.fill();
    }
  }
}

// '#rrggbb' + alpha → 'rgba(...)' (tiny helper for the portal palette).
function _hexA(hex, a) {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${a})`;
}

