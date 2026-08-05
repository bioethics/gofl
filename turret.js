// ── ROCKET TURRET ───────────────────────────────────────────────────
// A placed emplacement that tracks the GOFL ball and lobs gently-homing,
// moderate-speed rockets at it. Like the enemies and kill boxes, it's a brand-new
// object *type* (`type: 'turret'`, defined in objects.js): the prop pipelines
// (stepObjects / drawObjects / collision) only branch on box/circle/poly, so a
// turret-typed def falls straight through every one of them, untouched — riding
// the editor / save / load / undo machinery for free as a placeable object, while
// every scrap of its life happens right here.
//
// HOW IT PLAYS — the barrel swivels to follow the ball. While the ball is in
// flight (and within range) the turret fires on a reload cadence. Each rocket
// eases out of the muzzle, then steers toward the ball with a CAPPED turn rate —
// "gently homing", so a moving ball can outmanoeuvre it but a lazy one gets
// tagged. On impact (the ball, the ground, or when its fuel runs out) it
// detonates in a fireball that SHOVES the ball away from the blast (or, if you
// flip TURRET_HIT_RESPAWN on, whisks it back to the last tee like a kill box).
//
// ── ALL TUNING LIVES IN THESE CONSTANTS — nudge freely. ──────────────
// Firing / targeting
const TURRET_RANGE              = 950;  // px: ball must be this close for the turret to fire
const TURRET_FIRE_WHILE_RESTING = false;// fire at a resting ball too? false = only a ball in motion
const TURRET_RELOAD_TICKS       = 115;  // ticks between shots (~1.9 s at 60 Hz)
const TURRET_BARREL_TURN        = 0.09; // how fast the barrel swivels to track the ball (ease factor)
const TURRET_GRACE              = 75;   // no firing for this long after a respawn / level load

// Rocket flight
const TURRET_ROCKET_SPEED   = 5.2;      // moderate cruise speed (px/tick)
const TURRET_ROCKET_START   = 2.4;      // muzzle-exit speed — it accelerates up to cruise
const TURRET_ROCKET_ACCEL   = 0.16;     // px/tick² ramp from start → cruise speed
const TURRET_ROCKET_TURN    = 0.034;    // MAX radians/tick the rocket can re-aim ("gently" homing)
const TURRET_ROCKET_LIFE    = 60 * 5;   // fuel: auto-detonate after ~5 s aloft
const TURRET_ROCKET_RADIUS  = 6;        // visual + collision radius

// Detonation
const TURRET_BLAST_RADIUS   = 95;       // explosion reach: ball within this gets shoved
const TURRET_BLAST_IMPULSE  = 9.5;      // knockback velocity at the blast centre (falls off to the rim)
const TURRET_HIT_RESPAWN    = false;    // true ⇒ a hit sends the ball back to the last tee instead of shoving it

// Cosmetics
const TURRET_MUZZLE_LEN     = 30;       // barrel length — also the rocket spawn offset from the pivot
const TURRET_RECOIL         = 7;        // px the barrel kicks back on firing
const TURRET_FLASH_TICKS    = 7;        // muzzle-flash lifetime (ticks)
const TURRET_BODY_R         = 24;       // base/housing radius if a def omits bodyR

// Live projectiles + explosions (module state; cleared by turretsReset).
const turretRockets = [];   // each: { x, y, vx, vy, life, arm, trail }
const turretBlasts  = [];   // each: { x, y, t, life, r, sparks }
let _turretGrace = 0;       // counts down; >0 ⇒ turrets hold fire (post-respawn safety)
let _turretEditing = false; // true while the level editor is open (turrets paused)

// ── LIFECYCLE ────────────────────────────────────────────────────────

// Fresh per-instance runtime for a turret. obj.x/obj.y is the authored mount
// point (the pivot the barrel swings around).
function _spawnTurretState(obj) {
  // Start the barrel pointing at the ball if we can, else straight up.
  let aim = -Math.PI / 2;
  if (typeof ball !== 'undefined') {
    const [px, py] = _turretPivot(obj);
    aim = Math.atan2(ball.y - py, ball.x - px);
  }
  return {
    aim,                 // current barrel angle (radians), eased toward the ball
    cooldown: TURRET_RELOAD_TICKS, // ticks until it can fire again
    recoil: 0,           // barrel kickback, decays to 0
    flash: 0,            // muzzle-flash timer
    suppressed: false,   // true after one of THIS turret's rockets tags the ball —
                         // holds fire until the player's next shot (turretsOnShot),
                         // so a stuck ball can't be pinned in a perpetual barrage.
  };
}

// Clear all live rockets/explosions and re-arm the post-respawn grace. Called on
// level load and tee-off (alongside enemiesReset).
function turretsReset() {
  turretRockets.length = 0;
  turretBlasts.length  = 0;
  _turretGrace = TURRET_GRACE;
  if (typeof placedObjects === 'undefined') return;
  for (const obj of placedObjects) {
    if (objDef(obj)?.type === 'turret') obj._t = null;   // force a clean re-init next tick
  }
}

// On a respawn (ball whisked back to the last tee): wipe any in-flight rockets so
// the player doesn't rematerialise into one, re-open the grace window, and let
// every turret fire again (fresh situation).
function turretsOnRespawn() {
  turretRockets.length = 0;
  _turretGrace = TURRET_GRACE;
  _turretsClearSuppression();
}

// Player took a shot — clear the one-hit-per-shot suppression so every turret is
// a live threat again on the new stroke. Called from _onShotStart (game-physics).
function turretsOnShot() {
  _turretsClearSuppression();
}

function _turretsClearSuppression() {
  if (typeof placedObjects === 'undefined') return;
  for (const obj of placedObjects) {
    if (obj._t && _isTurretDef(objDef(obj))) obj._t.suppressed = false;
  }
}

// ── PER-TICK BRAIN ───────────────────────────────────────────────────

const _isTurretDef = def => def && def.type === 'turret';

// The barrel pivot (dome centre) in world space — simply the authored placement
// point. FREE placement: drop a turret anywhere (floor, ceiling, wall, mid-air)
// and rotate it with Q/E in the editor (obj.angle) so its mount faces the surface.
// The barrel + dome are oriented independently (the barrel always tracks the ball).
// Returns [pivotX, pivotY, R]. Shared by the brain (aim/fire) and the renderer.
function _turretPivot(obj) {
  const def = objDef(obj);
  const R = ((def && def.bodyR) || TURRET_BODY_R) * (obj.scale ?? 1);
  return [obj.x, obj.y, R];
}

// Muzzle tip in world space for a turret with barrel angle `aim` (kicked back by recoil).
function _turretMuzzle(obj, st) {
  const [px, py] = _turretPivot(obj);
  const len = TURRET_MUZZLE_LEN - (st.recoil || 0);
  return [px + Math.cos(st.aim) * len, py + Math.sin(st.aim) * len];
}

// Nearest intersection of the directed segment (ax,ay)->(bx,by) with a polyline
// (`poly` + its matching bucket index `buckets`). Returns { x, y, t } at the
// SMALLEST parameter t in (tMin, 1], or null if nothing is crossed. This is a true
// segment-vs-segment test, so it works for ANY surface orientation — floor,
// overhang/ceiling, or vertical wall — unlike a per-x height sample, which can
// only see the floor directly below a point. Both `terrain` and the cave
// `ceiling` are indexed at TERRAIN_BUCKET_W, so this serves both.
function _segHitPoly(ax, ay, bx, by, poly, buckets, tMin) {
  if (!poly || poly.length < 2 || !buckets) return null;
  const b0 = Math.floor(Math.min(ax, bx) / TERRAIN_BUCKET_W);
  const b1 = Math.floor(Math.max(ax, bx) / TERRAIN_BUCKET_W);
  const dax = bx - ax, day = by - ay;
  let bestT = Infinity;
  const seen = new Set();
  for (let b = b0; b <= b1; b++) {
    const bucket = buckets.get(b);
    if (!bucket) continue;
    for (const i of bucket) {
      if (seen.has(i)) continue; seen.add(i);
      const [tx1, ty1] = poly[i];
      const [tx2, ty2] = poly[i + 1];
      const dcx = tx2 - tx1, dcy = ty2 - ty1;
      const denom = dax * dcy - day * dcx;
      if (Math.abs(denom) < 1e-10) continue;              // parallel
      const t = ((tx1 - ax) * dcy - (ty1 - ay) * dcx) / denom;  // along the shot
      const u = ((tx1 - ax) * day - (ty1 - ay) * dax) / denom;  // along the wall
      if (t > tMin && t <= 1 && u >= 0 && u <= 1 && t < bestT) bestT = t;
    }
  }
  if (bestT === Infinity) return null;
  return { x: ax + dax * bestT, y: ay + day * bestT, t: bestT };
}

// Nearest crossing of the directed segment (ax,ay)->(bx,by) with any floating
// island. Islands (game-setup.js `islands`, densified into `runtimeIslands`) are
// CLOSED polygons carrying no spatial buckets — they're small vertex counts — so
// we walk every edge directly, closing the loop with `% n`. Returns { x, y, t } at
// the SMALLEST parameter t in (tMin, 1], or null. Mirrors _segHitPoly's
// segment-segment math so rockets/LOS treat island terrain exactly like the
// ground or cave ceiling.
function _segHitIslands(ax, ay, bx, by, tMin) {
  const isles = (typeof runtimeIslands !== 'undefined' && runtimeIslands.length) ? runtimeIslands
              : (typeof islands !== 'undefined') ? islands : null;
  if (!isles || isles.length === 0) return null;
  const dax = bx - ax, day = by - ay;
  let bestT = Infinity, hx = 0, hy = 0;
  for (const poly of isles) {
    const n = poly.length;
    if (n < 3) continue;
    for (let i = 0; i < n; i++) {
      const [tx1, ty1] = poly[i];
      const [tx2, ty2] = poly[(i + 1) % n];           // closing edge included
      const dcx = tx2 - tx1, dcy = ty2 - ty1;
      const denom = dax * dcy - day * dcx;
      if (Math.abs(denom) < 1e-10) continue;                    // parallel
      const t = ((tx1 - ax) * dcy - (ty1 - ay) * dcx) / denom;  // along the shot
      const u = ((tx1 - ax) * day - (ty1 - ay) * dax) / denom;  // along the edge
      if (t > tMin && t <= 1 && u >= 0 && u <= 1 && t < bestT) {
        bestT = t; hx = ax + dax * t; hy = ay + day * t;
      }
    }
  }
  if (bestT === Infinity) return null;
  return { x: hx, y: hy, t: bestT };
}

// True if the straight line from (ax,ay) to (bx,by) crosses neither the terrain,
// the cave ceiling, nor a floating island — i.e. the turret has a clear shot.
// tMin = 0.02 lets the start point sit flush against a surface (muzzle tip)
// without self-blocking (e.g. a turret mounted on the island it's firing over).
function _turretHasLOS(ax, ay, bx, by) {
  if (_segHitPoly(ax, ay, bx, by, terrain, terrainBuckets, 0.02)) return false;
  if (typeof ceiling !== 'undefined' &&
      _segHitPoly(ax, ay, bx, by, ceiling, ceilingBuckets, 0.02)) return false;
  if (_segHitIslands(ax, ay, bx, by, 0.02)) return false;
  return true;
}

// Spawn a rocket from a turret's muzzle, headed along the barrel.
function _turretFire(obj, st) {
  const [mx, my] = _turretMuzzle(obj, st);
  turretRockets.push({
    x: mx, y: my,
    vx: Math.cos(st.aim) * TURRET_ROCKET_START,
    vy: Math.sin(st.aim) * TURRET_ROCKET_START,
    life: TURRET_ROCKET_LIFE,
    arm: 3,            // ignore ball-collision for the first few ticks (clear the muzzle)
    trail: [],
    src: st,           // the firing turret's runtime — so a ball-hit can silence IT
  });
  st.cooldown = TURRET_RELOAD_TICKS;
  st.recoil   = TURRET_RECOIL;
  st.flash    = TURRET_FLASH_TICKS;
  if (typeof SFX !== 'undefined') SFX.play('turretFire');
}

// Main per-tick entry — called from physicsTick().
function turretsTick() {
  if (typeof currentLevel === 'undefined' || !currentLevel) return;
  if (typeof placedObjects === 'undefined') return;

  // Freeze entirely behind a menu or in the editor (no aiming, no firing, no
  // rocket advance) — matches how the enemies/missile pause. On leaving the
  // editor, re-init so freshly placed/moved turrets start with a clean grace.
  if (typeof teState !== 'undefined' && teState.active) { _turretEditing = true; return; }
  if (_turretEditing) { turretsReset(); _turretEditing = false; }
  if (typeof game !== 'undefined' && game.menuOpen) return;

  // Mid-respawn / mid-sink: hold fire and let nothing move, but keep the grace
  // counter alive so it's still armed when control returns.
  const frozen = (typeof waterRespawn !== 'undefined' && waterRespawn.pending) ||
                 (typeof holeAnim !== 'undefined' && holeAnim.state);

  if (_turretGrace > 0) _turretGrace--;

  // --- Turrets: swivel toward the ball; fire when loaded, in range and allowed.
  if (!frozen) {
    const canTargetBall = !ball.resting || TURRET_FIRE_WHILE_RESTING;
    for (const obj of placedObjects) {
      if (!_isTurretDef(objDef(obj))) continue;
      const st = obj._t || (obj._t = _spawnTurretState(obj));
      const [px, py] = _turretPivot(obj);

      // Ease the barrel toward the ball (shortest angular path).
      const want = Math.atan2(ball.y - py, ball.x - px);
      let da = want - st.aim;
      da = Math.atan2(Math.sin(da), Math.cos(da));   // wrap to [-π, π]
      st.aim += da * TURRET_BARREL_TURN;

      if (st.recoil > 0) st.recoil *= 0.7;            // barrel springs back
      if (st.flash  > 0) st.flash--;
      if (st.cooldown > 0) st.cooldown--;

      // Fire control: loaded, past the grace window, ball in range, a legal
      // target, roughly aimed, and a clear line of sight to the ball.
      // LOS is checked last (most expensive) so cheap guards short-circuit first.
      const dx = ball.x - px, dy = ball.y - py;
      const inRange = (dx * dx + dy * dy) <= TURRET_RANGE * TURRET_RANGE;
      const aimed = Math.abs(Math.atan2(Math.sin(want - st.aim), Math.cos(want - st.aim))) < 0.35;
      if (st.cooldown <= 0 && !st.suppressed && _turretGrace <= 0 && inRange && aimed && canTargetBall) {
        const [mx, my] = _turretMuzzle(obj, st);
        if (_turretHasLOS(mx, my, ball.x, ball.y)) _turretFire(obj, st);
      }
    }
  }

  // --- Rockets: accelerate, steer gently toward the ball, integrate, collide.
  for (let i = turretRockets.length - 1; i >= 0; i--) {
    const r = turretRockets[i];
    if (frozen) break;          // hold position during a respawn/sink hold
    if (r.arm > 0) r.arm--;

    // Gentle homing: steer toward the ball by at most TURRET_ROCKET_TURN per tick.
    // While the ball is at rest homing cuts out — rockets fly straight so the player
    // can watch them coming and react on their next shot.
    const cur = Math.atan2(r.vy, r.vx);
    const sp  = Math.min(TURRET_ROCKET_SPEED, Math.hypot(r.vx, r.vy) + TURRET_ROCKET_ACCEL);
    let ang = cur;
    if (!ball.resting) {
      const want = Math.atan2(ball.y - r.y, ball.x - r.x);
      let da = want - cur;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      ang = cur + Math.max(-TURRET_ROCKET_TURN, Math.min(TURRET_ROCKET_TURN, da));
    } else {
      // Ball at rest: steer gently away so rockets arc clear rather than hovering.
      const away = Math.atan2(r.y - ball.y, r.x - ball.x);
      let da = away - cur;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      ang = cur + Math.max(-TURRET_ROCKET_TURN, Math.min(TURRET_ROCKET_TURN, da));
    }
    r.vx = Math.cos(ang) * sp;
    r.vy = Math.sin(ang) * sp;

    const rPrevX = r.x, rPrevY = r.y;   // start of this tick's swept path
    r.x += r.vx;
    r.y += r.vy;

    // Smoke trail.
    r.trail.push([r.x, r.y]);
    if (r.trail.length > 14) r.trail.shift();

    // Hit the ball (skip during the arming window so a point-blank turret doesn't
    // detonate on its own muzzle).
    if (r.arm <= 0) {
      const bdx = r.x - ball.x, bdy = r.y - ball.y;
      const br = TURRET_ROCKET_RADIUS + ball.radius;
      if (bdx * bdx + bdy * bdy <= br * br) {
        // This turret just tagged the ball — silence it until the next shot so a
        // ball wedged in its blast can't be juggled forever. In-flight rockets
        // (including from this same turret) keep chasing.
        if (r.src) r.src.suppressed = true;
        turretDetonate(r.x, r.y);
        turretRockets.splice(i, 1);
        continue;
      }
    }

    // Hit terrain or cave ceiling — a SWEPT test along the rocket's path this
    // tick (rPrev → r), detonating at the exact crossing point. A point/height
    // sample can't do this: it sees only the floor below a point, so it misses
    // overhangs/ceilings (rocket rising into rock) and near-vertical walls (a
    // sliver of x stepped over in one tick), and detonates at the wrong place.
    // We take whichever of terrain/ceiling is crossed FIRST along the path.
    let hit = _segHitPoly(rPrevX, rPrevY, r.x, r.y, terrain, terrainBuckets, 0);
    if (typeof ceiling !== 'undefined') {
      const ch = _segHitPoly(rPrevX, rPrevY, r.x, r.y, ceiling, ceilingBuckets, 0);
      if (ch && (!hit || ch.t < hit.t)) hit = ch;
    }
    // Floating islands — same swept test, so a rocket striking island terrain
    // detonates on its surface just like it would on the ground or ceiling.
    const ih = _segHitIslands(rPrevX, rPrevY, r.x, r.y, 0);
    if (ih && (!hit || ih.t < hit.t)) hit = ih;
    if (hit) {
      turretDetonate(hit.x, hit.y);
      turretRockets.splice(i, 1);
      continue;
    }

    // Out of bounds / fuel spent → fizzle (a small puff, no ball effect off-screen).
    const leftOOB = -600, rightOOB = (typeof WORLD_WIDTH !== 'undefined' ? WORLD_WIDTH : 100000) + 600;
    if (r.x < leftOOB || r.x > rightOOB || r.y > 200000 || --r.life <= 0) {
      turretDetonate(r.x, r.y);
      turretRockets.splice(i, 1);
      continue;
    }
  }

  // --- Explosions: age out.
  for (let i = turretBlasts.length - 1; i >= 0; i--) {
    if (++turretBlasts[i].t > turretBlasts[i].life) turretBlasts.splice(i, 1);
  }
}

// Blow up at (x, y): stage the explosion visual + sound, then affect the ball if
// it's inside the blast — either a falloff-scaled knockback (default) or a
// respawn (TURRET_HIT_RESPAWN).
function turretDetonate(x, y) {
  // Explosion visual — a fireball core, a shockwave ring, and a spray of sparks.
  const sparks = [];
  const n = 9;
  for (let k = 0; k < n; k++) {
    sparks.push({ a: (k / n) * Math.PI * 2 + Math.random() * 0.5, sp: 0.6 + Math.random() * 0.9 });
  }
  turretBlasts.push({ x, y, t: 0, life: 26, r: TURRET_BLAST_RADIUS, sparks });
  if (typeof SFX !== 'undefined') SFX.play('explosion');

  // Affect the ball if it's within reach.
  const dx = ball.x - x, dy = ball.y - y;
  const d = Math.hypot(dx, dy);
  if (d > TURRET_BLAST_RADIUS) return;

  if (TURRET_HIT_RESPAWN && !ball.resting && typeof killboxRespawn === 'function') {
    killboxRespawn();
    return;
  }
  // Knockback: shove away from the blast, strongest at the centre, fading to the
  // rim. Lighter balls get tossed further (wind/blast cares about weight).
  const f  = 1 - d / TURRET_BLAST_RADIUS;
  const ux = d > 1e-3 ? dx / d : 0;
  const uy = d > 1e-3 ? dy / d : -1;        // dead-centre → straight up
  let wMul = 1;
  if (typeof ballStat === 'function' && typeof selectedBall !== 'undefined') {
    wMul = 1 / Math.max(0.1, ballStat(selectedBall, 'weight'));
  }
  const imp = TURRET_BLAST_IMPULSE * f * wMul;
  ball.vx += ux * imp;
  ball.vy += uy * imp;
  ball.resting = false;
}

// ── DRAW ─────────────────────────────────────────────────────────────

// Turret bodies — drawn on the terrain layer (with the enemies), so they sit on
// the ground and the ball reads on top. The rockets + explosions are a separate
// foreground pass (drawTurretProjectiles).
function drawTurrets() {
  if (typeof currentLevel === 'undefined' || !currentLevel) return;
  if (typeof placedObjects === 'undefined') return;
  const editing = (typeof teState !== 'undefined' && teState.active);
  const camL = camera.x - 120, camR = camera.x + W + 120;

  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!_isTurretDef(def)) continue;
    if (obj.x < camL || obj.x > camR) continue;

    // In the editor (or before the first tick) draw a calm pose aimed up-left.
    const st = (editing || !obj._t)
      ? { aim: -Math.PI / 2.4, recoil: 0, flash: 0, cooldown: TURRET_RELOAD_TICKS }
      : obj._t;
    _drawOneTurret(obj, def, st);
  }
}

function _drawOneTurret(obj, def, st) {
  const R       = (def.bodyR || TURRET_BODY_R) * (obj.scale ?? 1);
  const baseCol = (typeof nightShade === 'function') ? nightShade(def.color  || '#4a5568') : (def.color  || '#4a5568');
  const strkCol = (typeof nightShade === 'function') ? nightShade(def.stroke || '#1c2530') : (def.stroke || '#1c2530');
  const barCol  = (typeof nightShade === 'function') ? nightShade(def.barrel || '#2d3748') : (def.barrel || '#2d3748');

  const [px, py] = _turretPivot(obj);
  const ang = obj.angle || 0;

  ctx.save();
  ctx.translate(px, py);

  // Mount — a trapezoid plinth rooted under the dome and reaching out to the
  // mounting surface. Rotated by obj.angle (Q/E in the editor), so the turret can
  // sit on the floor (0°, default), hang from a ceiling (180°) or cling to a wall
  // (±90°). The barrel + dome below are oriented independently.
  ctx.save();
  ctx.rotate(ang);
  const mountLen = R * 1.15;
  ctx.beginPath();
  ctx.moveTo(-R * 0.92, mountLen);
  ctx.lineTo(R * 0.92, mountLen);
  ctx.lineTo(R * 0.6, R * 0.18);
  ctx.lineTo(-R * 0.6, R * 0.18);
  ctx.closePath();
  ctx.fillStyle = strkCol; ctx.fill();
  // Base plate flush against the surface.
  ctx.fillRect(-R, mountLen - R * 0.14, R * 2, R * 0.14);
  ctx.restore();

  // Barrel — a thick rounded bar rotated to the aim, drawn BEFORE the dome so the
  // dome caps its root. Kicks back on recoil.
  ctx.save();
  ctx.rotate(st.aim);
  const bx = -(st.recoil || 0);
  ctx.fillStyle = barCol;
  ctx.strokeStyle = strkCol; ctx.lineWidth = Math.max(1.5, R * 0.07);
  const bw = TURRET_MUZZLE_LEN, bh = R * 0.42;
  if (ctx.roundRect) {
    ctx.beginPath(); ctx.roundRect(bx, -bh / 2, bw, bh, bh * 0.35); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillRect(bx, -bh / 2, bw, bh); ctx.strokeRect(bx, -bh / 2, bw, bh);
  }
  // Muzzle ring.
  ctx.fillStyle = strkCol;
  ctx.fillRect(bx + bw - bh * 0.35, -bh * 0.62, bh * 0.45, bh * 1.24);
  // Muzzle flash — a brief star at the tip when it fires.
  if (st.flash > 0) {
    const fk = st.flash / TURRET_FLASH_TICKS;
    const fx = bx + bw + 3;
    ctx.fillStyle = `rgba(255,220,140,${fk.toFixed(2)})`;
    ctx.beginPath();
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2;
      const rad = (s % 2 ? 3 : 9 + 4 * fk) ;
      ctx.lineTo(fx + Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Dome housing — a shaded half-sphere over the pivot.
  const grad = ctx.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R);
  grad.addColorStop(0, _turretShade(baseCol, 0.16));
  grad.addColorStop(1, baseCol);
  ctx.beginPath(); ctx.arc(0, 0, R * 0.85, 0, Math.PI * 2);
  ctx.fillStyle = grad; ctx.fill();
  ctx.lineWidth = Math.max(1.5, R * 0.08); ctx.strokeStyle = strkCol; ctx.stroke();

  // Status light — red while reloading, green when loaded & armed. Sits on the
  // dome's outward face (away from the mount) so it stays readable at any angle.
  const ready = (st.cooldown <= 0) && (_turretGrace <= 0) && !st.suppressed;
  const lit = ready ? '#46e07a' : '#e0563a';
  const llx = Math.sin(ang) * R * 0.2, lly = -Math.cos(ang) * R * 0.2;
  ctx.beginPath(); ctx.arc(llx, lly, R * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = lit; ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.beginPath(); ctx.arc(llx, lly, R * 0.16 + 2 + (ready ? Math.sin(performance.now() * 0.01) + 1 : 0), 0, Math.PI * 2);
  ctx.fillStyle = lit; ctx.fill();
  ctx.globalAlpha = 1;

  ctx.restore();
}

// Foreground pass — rockets and their explosions, drawn over the ball/terrain
// (same layer as the demolition-missile flash).
function drawTurretProjectiles() {
  // Rockets first.
  for (const r of turretRockets) {
    // Smoke trail.
    if (r.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < r.trail.length; i++) {
        const a = i / r.trail.length;
        ctx.strokeStyle = `rgba(190,190,200,${(a * 0.4).toFixed(3)})`;
        ctx.lineWidth = a * 4;
        ctx.beginPath();
        ctx.moveTo(r.trail[i - 1][0], r.trail[i - 1][1]);
        ctx.lineTo(r.trail[i][0], r.trail[i][1]);
        ctx.stroke();
      }
      ctx.restore();
    }
    const heading = Math.atan2(r.vy, r.vx);
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(heading);
    // Exhaust flame.
    const flame = 7 + Math.random() * 5;
    ctx.beginPath();
    ctx.moveTo(-TURRET_ROCKET_RADIUS, -2.5);
    ctx.lineTo(-TURRET_ROCKET_RADIUS - flame, 0);
    ctx.lineTo(-TURRET_ROCKET_RADIUS, 2.5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,170,50,0.9)'; ctx.fill();
    // Body — a little dark capsule with a red nose.
    ctx.fillStyle = '#33383f';
    ctx.beginPath();
    ctx.moveTo(TURRET_ROCKET_RADIUS + 3, 0);
    ctx.lineTo(-TURRET_ROCKET_RADIUS, -TURRET_ROCKET_RADIUS * 0.7);
    ctx.lineTo(-TURRET_ROCKET_RADIUS, TURRET_ROCKET_RADIUS * 0.7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d6452f';
    ctx.beginPath(); ctx.arc(TURRET_ROCKET_RADIUS + 1, 0, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Explosions on top.
  for (const b of turretBlasts) {
    const k = b.t / b.life;          // 0 → 1
    const inv = 1 - k;
    ctx.save();
    // Shockwave ring.
    ctx.globalAlpha = inv;
    ctx.strokeStyle = `rgba(255,200,120,${inv.toFixed(3)})`;
    ctx.lineWidth = 5 * inv + 1;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * k, 0, Math.PI * 2); ctx.stroke();
    // Fireball core.
    const core = b.r * 0.5 * Math.min(1, k * 2.4);
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, Math.max(1, core));
    g.addColorStop(0,   `rgba(255,248,220,${inv.toFixed(3)})`);
    g.addColorStop(0.5, `rgba(255,150,60,${(inv * 0.85).toFixed(3)})`);
    g.addColorStop(1,   'rgba(120,40,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(1, core), 0, Math.PI * 2); ctx.fill();
    // Sparks flying out.
    ctx.globalAlpha = inv;
    ctx.fillStyle = '#ffd070';
    for (const s of b.sparks) {
      const rr = k * b.r * 0.75 * s.sp;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(s.a) * rr, b.y + Math.sin(s.a) * rr, inv * 2.5 + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Small local shade helper (keeps turret.js self-contained; mirrors the enemies'
// _shade for hex colours). amt < 0 darkens, > 0 lightens.
function _turretShade(col, amt) {
  let p;
  if (col.startsWith('rgb')) {
    p = col.match(/\d+/g).map(Number);
  } else {
    let h = col.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    p = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const f = amt < 0 ? (1 + amt) : 1;
  const add = amt > 0 ? amt * 255 : 0;
  const c = i => Math.max(0, Math.min(255, Math.round(p[i] * f + add)));
  return `rgb(${c(0)},${c(1)},${c(2)})`;
}
