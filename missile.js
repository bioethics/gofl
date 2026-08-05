// ── DEMOLITION MISSILE ──────────────────────────────────────────────
// A shop-bought, player-piloted missile. After buying one you're dropped at the
// tee and must launch it (press Z — the compulsory post-shop launch; G still works
// as a free test-launch in infinite mode). Then
// steer it through the air with the arrow keys: UP thrusts along its current
// heading, LEFT/RIGHT rotate that heading. It's affected by gravity and has a
// generous speed cap, so the controls are deliberately a bit shonky — but steer it
// well and you can rocket it across the whole course. On impact it craters the
// terrain (all vertices in range sink), tears away any overhang above, and
// destroys every object in the inner half of the blast.
//
// All tuning lives in these constants — nudge freely.
const MISSILE_INIT_SPEED   = 5;      // launch speed
const MISSILE_LAUNCH_ANGLE = -Math.PI * 5 / 12; // up-and-forward (−75°, screen y is down)
const MISSILE_BASE_THRUST  = 0.3;    // always-on thrust along heading — keeps it
                                     // rocketing & steerable even with no key held
const MISSILE_THRUST       = 0.6;    // EXTRA accel per tick while UP held (boost)
const MISSILE_TURN         = 0.05;   // radians/tick steering (sluggish = shonky)
const MISSILE_GRAVITY      = 0.14;   // own gravity per tick
const MISSILE_DRAG         = 0.996;  // mild air drag
const MISSILE_MAX_SPEED    = 24;     // velocity cap — "a fair bit of speed"
const MISSILE_LIFE         = 60 * 6;// auto-detonate after ~6 s aloft
const MISSILE_RADIUS       = 7;      // visual + collision radius
const MISSILE_BLAST_R      = 350;    // blast radius (horizontal reach of the crater)
const MISSILE_SINK         = 80;     // how far floor vertices drop at the blast centre
const MISSILE_CEIL_LIFT    = 150;    // how far ceiling rock is torn upward at centre
const MISSILE_FLASH_TICKS  = 48;     // explosion flash lifetime

// Particle debris spawned per-object when the missile blast destroys them.
// Each particle: { x, y, vx, vy, rot, spin, life, maxLife, color, size, type }
// type: 'chunk' (tumbling square), 'ember' (bright spark), 'ring' (expanding
// circle), 'core' (hot radial gradient that fades fast).
const _missileDebris = [];

function _spawnObjectDebris(ox, oy, color, physR) {
  const col  = color || '#a0a8b8';
  const base = physR  || 20;

  // Expanding ring flash
  _missileDebris.push({
    x: ox, y: oy, vx: 0, vy: 0, rot: 0, spin: 0,
    life: 12, maxLife: 12,
    color: col, size: base * 1.3 + 12, type: 'ring',
  });

  // Hot-core radial burst
  _missileDebris.push({
    x: ox, y: oy, vx: 0, vy: 0, rot: 0, spin: 0,
    life: 7, maxLife: 7,
    color: col, size: base * 0.55 + 8, type: 'core',
  });

  // Material chunks
  const chunks = 4 + Math.floor(Math.random() * 5);
  for (let i = 0; i < chunks; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 2 + Math.random() * 9;
    const life = 40 + Math.floor(Math.random() * 30);
    _missileDebris.push({
      x: ox + (Math.random() - 0.5) * base,
      y: oy + (Math.random() - 0.5) * base,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 2.5,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.28,
      life, maxLife: life,
      color: col, size: 3 + Math.random() * 5.5, type: 'chunk',
    });
  }

  // Bright ember sparks
  const embers = 8 + Math.floor(Math.random() * 6);
  for (let i = 0; i < embers; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 5 + Math.random() * 14;
    const life = 12 + Math.floor(Math.random() * 20);
    _missileDebris.push({
      x: ox, y: oy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 4,
      rot: 0, spin: 0,
      life, maxLife: life,
      color: 'ember', size: 2 + Math.random() * 3, type: 'ember',
    });
  }
}

function drawMissileDebris() {
  if (_missileDebris.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = _missileDebris.length - 1; i >= 0; i--) {
    const p = _missileDebris[i];
    if (p.type === 'chunk' || p.type === 'ember') {
      p.x += p.vx; p.y += p.vy;
      p.vy += 0.22; p.vx *= 0.96; p.vy *= 0.96;
      p.rot += p.spin;
    }
    if (--p.life <= 0) { _missileDebris.splice(i, 1); continue; }
    const t = p.life / p.maxLife; // 1 → 0

    if (p.type === 'ring') {
      const expand = 1 - t;
      ctx.globalAlpha = t * 0.9;
      ctx.strokeStyle = 'rgba(255, 200, 70, 1)';
      ctx.lineWidth = 3 * t + 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * expand + 3, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.type === 'core') {
      ctx.globalAlpha = t * t * 0.85;
      const cg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(1, p.size));
      cg.addColorStop(0,   'rgba(255, 250, 200, 1)');
      cg.addColorStop(0.45,'rgba(255, 170, 55, 0.85)');
      cg.addColorStop(1,   'rgba(180, 50, 10, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, p.size), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === 'ember') {
      const spd = Math.hypot(p.vx, p.vy);
      const ang = Math.atan2(p.vy, p.vx);
      ctx.globalAlpha = t * 0.9;
      ctx.strokeStyle = t > 0.5 ? 'rgba(255, 228, 70, 1)' : 'rgba(255, 120, 35, 1)';
      ctx.lineWidth = p.size * t;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - Math.cos(ang) * Math.min(spd * 0.6, 10),
                 p.y - Math.sin(ang) * Math.min(spd * 0.6, 10));
      ctx.stroke();
    } else { // chunk
      ctx.globalAlpha = Math.min(t * 1.5, 1) * 0.9;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.78);
      ctx.strokeStyle = 'rgba(255, 240, 180, 0.3)';
      ctx.lineWidth = 0.7;
      ctx.strokeRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.78);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
  ctx.restore();
}

// Active missile (null when none in flight): { x, y, vx, vy, angle, life, trail }.
let missile = null;
// Handle for the looping rocket-engine rumble while a missile is aloft (null when none).
let missileEngineLoop = null;
// Steering input — set by the key listeners below, read each tick.
const missileKeys = { thrust: false, left: false, right: false };
// Brief explosion flash, drawn in world space at the impact point.
const missileFlash = { timer: 0, x: 0, y: 0, r: 0 };
// After a detonation the camera lingers on the blast for this many ticks before
// easing back to the ball (read by updateCamera).
const MISSILE_CAM_HOLD = 60; // ~1 s at 60 Hz
const missileCamHold = { timer: 0, x: 0, y: 0 };

// Launch from the resting ball. Costs one missile (free in infinite mode). No-op
// if one is already flying, the ball isn't at rest, or stock is empty.
function missileLaunch() {
  if (missile) return;
  if (typeof plane !== 'undefined' && plane) return; // one aircraft at a time
  if (!currentLevel || game.menuOpen || (typeof teState !== 'undefined' && teState.active)) return;
  if (!ball.resting) return;
  // Fired once, via the compulsory post-shop launch (game.armedExotic === 'missile').
  // Infinite mode keeps the free G-key launch for testing.
  if (!game.infinite && game.armedExotic !== 'missile') return;
  const a = MISSILE_LAUNCH_ANGLE;
  missile = {
    x: ball.x,
    y: ball.y - ball.radius - 8,
    vx: Math.cos(a) * MISSILE_INIT_SPEED,
    vy: Math.sin(a) * MISSILE_INIT_SPEED,
    angle: a,
    life: MISSILE_LIFE,
    dead: false,   // true once fuel runs out: no thrust/steering, just falls
    trail: [],
  };
  SFX.play('missileLaunch');
  if (typeof Ach !== 'undefined') Ach.fire('missile'); // demolition-man
  if (missileEngineLoop) missileEngineLoop.stop();
  missileEngineLoop = SFX.loop('missileEngine');
}

// Lowest (largest-y) hanging point of the cave ceiling at x, or null off-ceiling.
function _missileCeilingY(x) {
  if (typeof ceiling === 'undefined' || !ceiling || ceiling.length < 2) return null;
  let best = null;
  for (let i = 0; i < ceiling.length - 1; i++) {
    const x1 = ceiling[i][0], x2 = ceiling[i + 1][0];
    const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
    if (x >= lo && x <= hi && Math.abs(x2 - x1) > 1e-10) {
      const t = (x - x1) / (x2 - x1);
      const y = ceiling[i][1] + (ceiling[i + 1][1] - ceiling[i][1]) * t;
      if (best === null || y > best) best = y;
    }
  }
  return best;
}

// Returns true when the missile m should detonate on obj. Uses the object's real
// shape rather than its circumscribed radius (which is too large for boxes and
// causes detonation when the missile is only vaguely "near" a corner). Pass-through
// objects (slow zones, portals) are always excluded.
function _missileHitsObject(m, obj) {
  const def = (typeof objDef === 'function') ? objDef(obj) : null;
  if (!def) return false;
  if (def.type === 'slowzone' || def.portal) return false;
  const s   = obj.scale ?? 1;
  const MR  = MISSILE_RADIUS;
  const dx  = m.x - obj.x, dy = m.y - obj.y;
  if (def.type === 'circle') {
    const r = def.r * s + MR;
    return dx * dx + dy * dy <= r * r;
  }
  if (def.type === 'box') {
    // Rotate missile position into object-local space → axis-aligned box test.
    const ang = obj.angle || 0;
    const cos = Math.cos(-ang), sin = Math.sin(-ang);
    const lx  = Math.abs(dx * cos - dy * sin);
    const ly  = Math.abs(dx * sin + dy * cos);
    return lx <= def.w * s / 2 + MR && ly <= def.h * s / 2 + MR;
  }
  // poly, turret, and everything else: circumscribed sphere, but use the object's
  // actual physRadius rather than a hard-coded fallback.
  const r = (obj._physRadius ?? 20) + MR;
  return dx * dx + dy * dy <= r * r;
}

// Carve a smooth crater bowl into the floor across [cx-R, cx+R], INSERTING fresh
// vertices so the dish is rounded rather than a coarse V stretched between the
// sparse original terrain points. The bowl is added on top of the existing surface
// contour (a relative sink), so a crater on a slope still follows the slope. The
// interior is rebuilt as a clean left→right profile, so any floor overhang inside
// the span is destroyed as a side effect.
function _missileCraterFloor(cx, R) {
  if (typeof baseTerrain === 'undefined' || !baseTerrain || baseTerrain.length < 2) return;
  const pts = baseTerrain;
  const x0 = cx - R, x1 = cx + R;

  // Pre-crater surface height at x (baseTerrain is ascending in x).
  const yAt = (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][0] <= x) lo = m; else hi = m; }
    const t = (x - pts[lo][0]) / ((pts[hi][0] - pts[lo][0]) || 1);
    return pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t;
  };

  // Sample the bowl BEFORE mutating the array. Smoothstep depth: 0 at the rim,
  // MISSILE_SINK at the centre.
  const STEP = Math.max(8, (2 * R) / 48); // ~48 segments across the crater
  const bowl = [];
  for (let x = x0; x < x1; x += STEP) {
    const f = 1 - Math.abs(x - cx) / R;          // 0 at rim → 1 at centre
    bowl.push([x, yAt(x) + MISSILE_SINK * f * f * (3 - 2 * f)]);
  }
  bowl.push([x1, yAt(x1)]);                       // exact right rim, no sink

  // Replace the existing interior vertices with the bowl.
  let start = pts.findIndex(p => p[0] >= x0);
  if (start < 0) start = pts.length;
  let end = start;
  while (end < pts.length && pts[end][0] <= x1) end++;
  pts.splice(start, end - start, ...bowl);
}

// Walk from `fromX` in direction `dir` (±1) while the terrain stays below the water
// surface, stopping at the shoreline (terrain rising to/above surfaceY) or after
// maxDist. Returns the new rim x — used to flood a lake outward into a fresh crater.
function _missileFloodEdge(fromX, surfaceY, dir, maxDist) {
  const STEP = 6;
  const limit = fromX + dir * maxDist;
  let x = fromX;
  for (let guard = 0; guard < 6000; guard++) {
    const nx = x + dir * STEP;
    if (dir > 0 ? nx > limit : nx < limit) break;
    const ty = terrainYAt(nx);
    if (!isFinite(ty) || ty <= surfaceY) break; // reached shore
    x = nx;
  }
  return x;
}

function missileTick() {
  if (!missile) return;
  // Freeze (don't advance) if the game is paused into a menu or the editor.
  if (game.menuOpen || (typeof teState !== 'undefined' && teState.active)) return;

  // Steering + thrust — only while there's fuel. Rotation is always live and the
  // engine always fires a baseline thrust along the heading, so the missile keeps
  // flying (and stays steerable) even with no key held; UP adds an extra boost.
  // Once out of fuel (`dead`) the engine cuts and steering is dead — it just falls.
  if (!missile.dead) {
    if (missileKeys.left)  missile.angle -= MISSILE_TURN;
    if (missileKeys.right) missile.angle += MISSILE_TURN;
    const thrust = MISSILE_BASE_THRUST + (missileKeys.thrust ? MISSILE_THRUST : 0);
    missile.vx += Math.cos(missile.angle) * thrust;
    missile.vy += Math.sin(missile.angle) * thrust;
  }

  // Gravity, drag, speed cap.
  missile.vy += MISSILE_GRAVITY;
  missile.vx *= MISSILE_DRAG;
  missile.vy *= MISSILE_DRAG;
  const sp = Math.hypot(missile.vx, missile.vy);
  if (sp > MISSILE_MAX_SPEED) {
    const k = MISSILE_MAX_SPEED / sp;
    missile.vx *= k; missile.vy *= k;
  }

  // Integrate.
  missile.x += missile.vx;
  missile.y += missile.vy;

  // Smoke trail.
  missile.trail.push([missile.x, missile.y]);
  if (missile.trail.length > 16) missile.trail.shift();

  // --- Detonation tests ---
  // Floor: terrainYAt returns the topmost floor surface (ceiling is a separate
  // array), so a descending missile detonates the instant it reaches the ground.
  const groundY = terrainYAt(missile.x);
  if (groundY < Infinity && missile.y + MISSILE_RADIUS >= groundY) {
    return missileDetonate(missile.x, groundY);
  }
  // Cave ceiling overhead.
  const ceilY = _missileCeilingY(missile.x);
  if (ceilY !== null && missile.y - MISSILE_RADIUS <= ceilY) {
    return missileDetonate(missile.x, ceilY);
  }
  // Objects (bumpers, walls, etc.) — detonate on contact.
  for (const obj of placedObjects) {
    if (_missileHitsObject(missile, obj)) {
      return missileDetonate(missile.x, missile.y);
    }
  }
  // World edges / fell into the void.
  const leftOOB = -400, rightOOB = (typeof WORLD_WIDTH !== 'undefined' ? WORLD_WIDTH : 100000) + 400;
  if (missile.x < leftOOB || missile.x > rightOOB || missile.y > 200000) {
    return missileDetonate(missile.x, missile.y);
  }
  // Fuel-out: don't explode on the timer. Cut the engine — you lose all control
  // and the missile tumbles under gravity until it collides with something (the
  // tests above detonate it on the impact tick).
  if (!missile.dead && --missile.life <= 0) {
    missile.dead = true;
    missile.life = 0;
    if (missileEngineLoop) { missileEngineLoop.stop(); missileEngineLoop = null; } // engine cut — kill the rumble
  }
}

// Crater the world at (cx, cy): carve a bowl into the floor, tear away overhang
// above, destroy objects in the inner half (and ALL sand across the full radius),
// then flood affected water. Finally clear the missile and stage the flash.
function missileDetonate(cx, cy) {
  const R = MISSILE_BLAST_R;

  // 1. Carve the crater bowl into the floor (inserts fresh vertices for a rounded
  //    dish, and flattens any floor overhang inside the span).
  _missileCraterFloor(cx, R);

  // 2. Tear away any cave-ceiling overhang in range — lift the rock far upward so
  //    the roof retreats out of play (a hole blown in the ceiling). Mutate the
  //    working copy (baseCeiling) so rebuildTerrain() picks up the change, and
  //    currentLevel.ceiling (the master) is never touched.
  if (typeof baseCeiling !== 'undefined' && baseCeiling.length > 0) {
    for (const p of baseCeiling) {
      const d = Math.abs(p[0] - cx);
      if (d <= R) {
        const f = 1 - d / R;
        p[1] -= MISSILE_CEIL_LIFT * f * f * (3 - 2 * f); // move up (smaller y)
      }
    }
  }

  // 3. Destroy objects: anything in the inner 40% of the blast, PLUS all sand
  //    across the FULL radius (the blast scours loose sand far wider than it wrecks
  //    solid props). A wide sand bunker counts if any part of it is within reach.
  const innerR = R * 0.4;
  let removed = 0;
  for (let i = placedObjects.length - 1; i >= 0; i--) {
    const o = placedObjects[i];
    const d = Math.abs(o.x - cx);
    let destroy = d <= innerR;
    if (!destroy && o.defId === 'sand') {
      const def = (typeof objDef === 'function') ? objDef(o) : null;
      const halfW = (def && def.w ? def.w / 2 : 0) * (o.scale ?? 1);
      destroy = d <= R + halfW;
    }
    if (destroy) {
      const def = (typeof objDef === 'function') ? objDef(o) : null;
      _spawnObjectDebris(o.x, o.y, def ? def.color : null, o._physRadius);
      placedObjects.splice(i, 1);
      removed++;
    }
  }
  if (removed > 0) cacheObjectData();

  // Rebuild terrain/ceiling indices and hole anchors against the new shape.
  rebuildTerrain();

  // 4. Flood any water body the blast touched. The crater deepened/widened its
  //    basin, so grow the body's span outward to the new shoreline (where the
  //    terrain rises back to the water surface). drawWater already traces the
  //    current terrain for the basin floor, so the lake fills the bigger dent.
  //    Volume isn't conserved — it simply expands; bounded to the blast so it
  //    can't run away. (Volume-preserving drain/refill is a future refinement.)
  if (typeof waterBodies !== 'undefined' && waterBodies) {
    for (const w of waterBodies) {
      if (w.xMax < cx - R || w.xMin > cx + R) continue; // blast doesn't reach this lake
      w.xMin = _missileFloodEdge(w.xMin, w.y, -1, R);
      w.xMax = _missileFloodEdge(w.xMax, w.y, +1, R);
    }
  }

  // Flash + retire the missile. Control returns to the (unmoved) ball, but the
  // camera lingers on the blast for ~1 s (see updateCamera) before easing back.
  missileFlash.x = cx;
  missileFlash.y = cy;
  missileFlash.r = R;
  missileFlash.timer = MISSILE_FLASH_TICKS;
  missileCamHold.x = cx;
  missileCamHold.y = cy;
  missileCamHold.timer = MISSILE_CAM_HOLD;
  if (missileEngineLoop) { missileEngineLoop.stop(); missileEngineLoop = null; }
  if (game.armedExotic === 'missile') game.armedExotic = null; // compulsory launch satisfied
  SFX.play('explosionBig');
  missile = null;
}

// --- DRAW ---
function drawMissile() {
  if (!missile) return;
  // Smoke trail.
  if (missile.trail.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < missile.trail.length; i++) {
      const a = i / missile.trail.length;
      ctx.strokeStyle = `rgba(180, 180, 190, ${(a * 0.4).toFixed(3)})`;
      ctx.lineWidth = a * 5;
      ctx.beginPath();
      ctx.moveTo(missile.trail[i - 1][0], missile.trail[i - 1][1]);
      ctx.lineTo(missile.trail[i][0], missile.trail[i][1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Body oriented along its actual travel direction.
  const heading = Math.atan2(missile.vy, missile.vx);
  ctx.save();
  ctx.translate(missile.x, missile.y);
  ctx.rotate(heading);

  // Exhaust flame — lit while there's fuel (longer when boosting); off once dead.
  if (!missile.dead) {
    const base = missileKeys.thrust ? 16 : 7;
    const flame = base + Math.random() * (missileKeys.thrust ? 10 : 4);
    ctx.beginPath();
    ctx.moveTo(-8, -3);
    ctx.lineTo(-8 - flame, 0);
    ctx.lineTo(-8, 3);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 168, 48, 0.9)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-8, -1.6);
    ctx.lineTo(-8 - flame * 0.6, 0);
    ctx.lineTo(-8, 1.6);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 240, 180, 0.95)';
    ctx.fill();
  }

  // Fuselage: dark capsule with a bright nose and a couple of fins.
  ctx.fillStyle = '#3a3f47';
  ctx.strokeStyle = '#11141a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(12, 0);            // nose tip
  ctx.lineTo(2, -5);
  ctx.lineTo(-9, -5);
  ctx.lineTo(-9, 5);
  ctx.lineTo(2, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Nose cone.
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(4, -5);
  ctx.lineTo(4, 5);
  ctx.closePath();
  ctx.fillStyle = '#d6452f';
  ctx.fill();
  // Tail fin.
  ctx.beginPath();
  ctx.moveTo(-9, -5);
  ctx.lineTo(-13, -9);
  ctx.lineTo(-7, -5);
  ctx.closePath();
  ctx.moveTo(-9, 5);
  ctx.lineTo(-13, 9);
  ctx.lineTo(-7, 5);
  ctx.closePath();
  ctx.fillStyle = '#5a6070';
  ctx.fill();
  ctx.restore();

  // --- Fuse indicator (unrotated, world space) ---
  // A thin depleting arc sits quietly above the missile. No track, no label —
  // just a hairline that shrinks from white through amber to red as fuel burns.
  // When dead, a small red dot replaces it so the state is still readable.
  const frac = missile.dead ? 0 : Math.max(0, missile.life / MISSILE_LIFE);
  const arcR  = 14;
  ctx.save();
  if (missile.dead) {
    // Tiny red dot — engine cut, waiting to hit something.
    ctx.beginPath();
    ctx.arc(missile.x, missile.y - arcR - 5, 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(230,70,55,0.9)';
    ctx.fill();
  } else {
    const alpha = 0.55 + frac * 0.35;              // more transparent while plenty of fuel
    const r = frac > 0.5 ? 210 : frac > 0.25 ? 235 : 230;
    const g = frac > 0.5 ? 210 : frac > 0.25 ? 170 :  60;
    const b = frac > 0.5 ? 210 : frac > 0.25 ?  40 :  40;
    ctx.beginPath();
    ctx.arc(missile.x, missile.y, arcR, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.strokeStyle = `rgba(${r},${g},${b},${alpha.toFixed(2)})`;
    ctx.lineWidth   = 1.5;
    ctx.lineCap     = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function drawMissileFlash() {
  if (missileFlash.timer <= 0) return;
  missileFlash.timer--;
  const t = missileFlash.timer / MISSILE_FLASH_TICKS;  // 1 → 0
  const grow = 1 - t;                                  // 0 → 1
  const x = missileFlash.x, y = missileFlash.y;
  const R = missileFlash.r;
  ctx.save();
  // Expanding shockwave ring across the blast radius.
  ctx.globalAlpha = t;
  ctx.strokeStyle = 'rgba(255, 196, 120, ' + t.toFixed(3) + ')';
  ctx.lineWidth = 6 * t + 1;
  ctx.beginPath();
  ctx.arc(x, y, R * grow, 0, Math.PI * 2);
  ctx.stroke();
  // Bright fireball core, fading fast.
  const core = R * 0.45 * Math.min(1, grow * 2.2);
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, core));
  g.addColorStop(0,   'rgba(255, 248, 220, ' + (t).toFixed(3) + ')');
  g.addColorStop(0.5, 'rgba(255, 150, 60, '  + (t * 0.8).toFixed(3) + ')');
  g.addColorStop(1,   'rgba(120, 40, 10, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(1, core), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// --- CONTROLS ---
// G launches; the arrow keys steer. preventDefault on the arrows (only while a
// missile is live) so the page doesn't scroll mid-flight.
window.addEventListener('keydown', (e) => {
  if (!currentLevel) return;
  const k = e.key;
  if (k === 'g' || k === 'G') {
    missileLaunch();
    return;
  }
  if (k === 'ArrowUp')    { missileKeys.thrust = true; if (missile) e.preventDefault(); }
  if (k === 'ArrowLeft')  { missileKeys.left   = true; if (missile) e.preventDefault(); }
  if (k === 'ArrowRight') { missileKeys.right  = true; if (missile) e.preventDefault(); }
});
window.addEventListener('keyup', (e) => {
  const k = e.key;
  if (k === 'ArrowUp')    missileKeys.thrust = false;
  if (k === 'ArrowLeft')  missileKeys.left   = false;
  if (k === 'ArrowRight') missileKeys.right  = false;
});
