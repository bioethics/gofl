// ── CARTOGRAPHIES ────────────────────────────────────────────────────────────
// A course in the key of Zarina Hashmi (1937–2020): spare black-ink woodblock
// prints on warm handmade paper, rare squares of gold leaf, maps and borders as
// memory. Day plays on cream paper in black ink; night INVERTS the print —
// black paper, gold contour, cream strokes (her "Blinding Light" gold sheets).
//
// The systems that live here:
//
//   1) SURVEYORS — a small flock of pen-nibs drafting cartographic lines in the
//      air. The fresh ink hangs for a few seconds as COLLIDABLE temporary
//      terrain before it fades. Nibs hold an altitude band over the ground,
//      steer wide of each other, and hard-refuse to cross another nib's line —
//      the sky fills with a drifting, non-crossing lattice you can bank off.
//      Ball collision is SWEPT along the ball's motion, so fast shots can't
//      phase through a line.
//
//   2) SUMI WELLS — pools of ink (liquid `type:'ink'`) that LOAD the ball:
//      it flies heavier and stamps a splotch onto the course with every
//      bounce, shedding one charge each time until it runs clean. Splotches
//      bloom, then fade away over a couple of seconds. While submerged the
//      ball renders as just a dotted outline swallowed by the ink.
//
//   3) THE INKED PATH — the ball's flight is recorded and drawn behind it as a
//      fading ink line flecked with gold, flowing seamlessly out of the ball's
//      trailing edge (never at or ahead of it).
//
//   4) COMPASS ROSES — placed objects (`type:'compass'`, defs in objects.js).
//      Strike one and your travel SNAPS to the nearest cardinal direction —
//      and LOCKS there, gravity suspended, riding a ruled gold line until you
//      hit something or the lock expires (~1 s). Travel as drawn on a map.
//
// Only armed on levels shipping `currentLevel.cartography = true` (see
// makeCartographyLevel in levels.js); everything below no-ops elsewhere.
//
// ── ALL TUNING LIVES IN THESE BLOCKS — nudge freely. ─────────────────────────

// Sumi ink (wells, load, shedding)
const INK_LOAD_MAX   = 6;      // bounces' worth of ink the ball soaks up in a well
const INK_DRAG_FULL  = 0.968;  // extra per-tick velocity mult at FULL load (1 = none)
const INK_SHED_DV    = 3.2;    // velocity change (px/tick) that counts as a bounce
const INK_SPLOT_LIFE = 150;    // ticks a stamped splotch lingers before fading out (~2.5 s)
const INK_SPLOT_MAX  = 90;     // live splotches kept (oldest culled)

// The inked flight path — drawn in VERMILLION (distinct from the surveyors'
// black ink + gold), like a route hand-annotated in red over a printed map.
const TRAIL_EVERY      = 2;        // record a point every N ticks while the ball moves
const TRAIL_MAX_POINTS = 2500;     // hard cap on stored points (comfortably above the
                                   // ~2400 points TRAIL_LIFE_TICKS can accumulate at
                                   // this sample rate, so the time-fade is the real limit)
// A genuine teleport (water/void/killbox respawn, a fresh tee) is detected by
// PER-TICK displacement, not by distance between recorded samples — the old
// "> 60px between samples ⇒ must be a teleport" heuristic broke the trail on
// any fast shot, since a quick ball easily covers >60px over a couple of
// ticks through completely normal motion. 140 px in a SINGLE tick is far
// beyond anything a rolling/flying ball does here, but far below any real
// reposition (those jump hundreds+ px), so it can't be confused with speed.
const INK_TRAIL_JUMP_PX = 140;
const TRAIL_LIFE_TICKS = 60 * 80;  // a point fades out over ~80 s — a long, readable trail
const TRAIL_ALPHA      = 0.46;     // ink opacity of the freshest segments
const TRAIL_WIDTH      = 2.0;      // line width — bolder than before, its own presence

// Surveyors (the self-drawing lines)
const SURV = {
  count:      6,      // pen-nibs aloft at once
  speed:      2.2,    // px/tick cruise
  turnMax:    0.05,   // max radians/tick of steering
  wanderAmp:  0.028,  // idle wander strength (radians/tick of slow sine)
  wanderFreq: 0.7,    // wander sine frequency (per second)
  minAlt:     90,     // px above local terrain they refuse to sink below
  maxAlt:     430,    // px above local terrain they refuse to climb above
  avoidR:     130,    // px — soft steer away from other nibs & their lines inside this
  crossR:     13,     // px — HARD no-go: a nib this close to another's line turns away
  spawnClear: 60,     // px — a recycled nib must respawn at least this far from any line
  trailLife:  4.2,    // seconds a drawn line persists before the ink fades
  sampleEvery: 2,     // record a trail point every N ticks
  lineR:      2.6,    // collision half-thickness of the drawn line
  bounce:     0.55,   // restitution when the ball strikes a line
  margin:     300,    // px beyond the viewport where a nib is recycled
  goldEvery:  26,     // every Nth trail point carries a gold fleck
};

// Compass roses (`type:'compass'` objects)
const COMPASS_KEEP       = 0.9;  // fraction of incoming speed kept through the snap
const COMPASS_MIN        = 7.5;  // floor on exit speed (a dribbled touch still launches)
const COMPASS_MAX        = 15;   // cap on exit speed
const COMPASS_LOCK_TICKS = 60;   // ~1 s ruled-line lock: gravity suspended until a
                                 // collision knocks the ball off line or this expires
const COMPASS_LOCK_DEV   = 2.6;  // velocity deviation (px/tick) that reads as a collision
const COMPASS_SFX_CD     = 8;

// ── module state ─────────────────────────────────────────────────────────────
let _cartoTick = 0;                 // frozen while paused, drives all ink aging
let _inkLoad   = 0;                 // charges of ink the ball is carrying
let _inkWasInWell = false;
let _inkPrevVx = 0, _inkPrevVy = 0; // last tick's velocity (bounce detection)
const _inkSplotches = [];           // stamped landings: { x, y, r, t, lobes:[{dx,dy,r}] }
const _inkTrail = [];               // the flight path: { x, y, t, brk }
let _inkTrailTick = 0;
let _inkLastX = null, _inkLastY = null;   // ball position last tick (every tick, not just samples)
let _inkJumped = false;                   // sticky: a teleport happened since the last recorded point
const _survs = [];                  // pen-nibs: { x, y, ang, phase, trail:[{x,y,t}], tick }
let _survBallPrev = null;           // ball pos last tick (swept line collision)
let _survSfxCD = 0;
let _compassLock = null;            // { dirx, diry, speed, ticks } while riding a rose's line
let _compassSfxCD = 0;

const _cartoActive = () => (typeof currentLevel !== 'undefined') && currentLevel && currentLevel.cartography;
function _cartoPaused() {
  if (typeof game !== 'undefined' && game.menuOpen) return true;
  if (typeof teState !== 'undefined' && teState.active) return true;
  if (typeof holeAnim !== 'undefined' && holeAnim.state) return true;
  return false;
}
const _lerp = (a, b, t) => a + (b - a) * t;

// Clear all transient state on level load (called from loadLevel).
function cartographyReset() {
  _cartoTick = 0;
  _inkLoad = 0;
  _inkWasInWell = false;
  _inkPrevVx = _inkPrevVy = 0;
  _inkSplotches.length = 0;
  _inkTrail.length = 0;
  _inkTrailTick = 0;
  _inkLastX = _inkLastY = null;
  _inkJumped = false;
  _survs.length = 0;
  _survBallPrev = null;
  _survSfxCD = 0;
  _compassLock = null;
  _compassSfxCD = 0;
  if (typeof placedObjects !== 'undefined') {
    for (const obj of placedObjects) if (obj._cp) obj._cp = null;
  }
}

// ── MAIN TICK — called once per physicsTick ──────────────────────────────────
function cartographyTick() {
  if (_cartoPaused()) return;
  _cartoTick++;
  // Compass roses are placeable OBJECTS (editor-friendly) and work on ANY level,
  // so they always tick. The ink + surveyor systems are Cartographies-only.
  _compassTick();
  if (!_cartoActive()) return;
  _inkTickInner();
  _surveyorsTick();
}

// ── SUMI INK — load, shed-on-bounce, trail recording ─────────────────────────
function _inkTickInner() {
  if (typeof ball === 'undefined') return;

  // Teleport detector — runs EVERY tick (not just every recorded sample), so it
  // measures true per-tick displacement. A respawn repositions the ball on the
  // one tick physicsTick returns early (see game-render.js), so this function
  // never observes the stale mid-hold position; the very next tick it runs, the
  // jump from wherever the ball was before the hold shows up cleanly here,
  // regardless of how many ticks the hold lasted.
  if (_inkLastX !== null && Math.hypot(ball.x - _inkLastX, ball.y - _inkLastY) > INK_TRAIL_JUMP_PX) {
    _inkJumped = true;
  }
  _inkLastX = ball.x; _inkLastY = ball.y;

  // Well contact: soak the ball full of ink. (checkLiquidHazards ignores 'ink',
  // so there's no splash/respawn — the pool is a stain, not a hazard.)
  const inWell = (typeof ballInLiquid === 'function') && ballInLiquid(['ink']);
  if (inWell && !_inkWasInWell) {
    _inkLoad = INK_LOAD_MAX;
    if (typeof SFX !== 'undefined') SFX.play('splash', { gain: 0.35, rate: 0.55 });
  }
  if (inWell) _inkLoad = INK_LOAD_MAX;   // topped up while submerged
  _inkWasInWell = !!inWell;

  // Bounce-shedding: a sharp velocity change while loaded = an impact → stamp a
  // splotch where the ball struck and shed one charge. Settling to rest sheds
  // whatever's left as one final print.
  if (_inkLoad > 0 && !inWell) {
    const dv = Math.hypot(ball.vx - _inkPrevVx, ball.vy - _inkPrevVy);
    const cameToRest = ball.resting && (Math.abs(_inkPrevVx) > 0.3 || Math.abs(_inkPrevVy) > 0.3);
    if (dv > INK_SHED_DV || cameToRest) {
      _inkShedSplotch();
      _inkLoad--;
    }
  }
  _inkPrevVx = ball.vx; _inkPrevVy = ball.vy;

  // Age out faded splotches.
  while (_inkSplotches.length && _cartoTick - _inkSplotches[0].t > INK_SPLOT_LIFE) _inkSplotches.shift();

  // Record the flight path. Points are timestamped so fading is age-stable.
  // `brk` marks a point that starts a fresh stroke (a teleport happened since
  // the previous recorded point) — draw() skips the connecting segment for
  // exactly those points, instead of guessing from inter-sample distance.
  if (!ball.resting) {
    if (++_inkTrailTick >= TRAIL_EVERY || _inkJumped) {
      _inkTrailTick = 0;
      const last = _inkTrail[_inkTrail.length - 1];
      if (_inkJumped || !last || Math.hypot(ball.x - last.x, ball.y - last.y) > 0.8) {
        _inkTrail.push({ x: ball.x, y: ball.y, t: _cartoTick, brk: _inkJumped });
        _inkJumped = false;
        if (_inkTrail.length > TRAIL_MAX_POINTS) _inkTrail.shift();
      }
    }
  }
  while (_inkTrail.length && _cartoTick - _inkTrail[0].t > TRAIL_LIFE_TICKS) _inkTrail.shift();
}

// Stamp an irregular ink splotch at the ball's contact point — bigger while the
// ball is heavily loaded, petering out to small drips on its last charges.
function _inkShedSplotch() {
  const sizeF = 0.65 + 0.55 * (_inkLoad / INK_LOAD_MAX);
  let sy = ball.y + ball.radius * 0.8;
  const gy = (typeof terrainYAt === 'function') ? terrainYAt(ball.x) : Infinity;
  if (isFinite(gy) && Math.abs(gy - (ball.y + ball.radius)) < 22) sy = gy + 1;
  const r = (5 + Math.random() * 6) * sizeF;
  const lobes = [];
  const n = 2 + (Math.random() * 2 | 0);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    lobes.push({ dx: Math.cos(a) * r * (0.5 + Math.random() * 0.7),
                 dy: Math.sin(a) * r * (0.30 + Math.random() * 0.4),
                 r:  r * (0.35 + Math.random() * 0.4) });
  }
  _inkSplotches.push({ x: ball.x, y: sy, r, t: _cartoTick, lobes });
  if (_inkSplotches.length > INK_SPLOT_MAX) _inkSplotches.shift();
  if (typeof SFX !== 'undefined') SFX.play('thunk', { gain: 0.22, rate: 1.6 });
}

// Extra per-tick air-drag multiplier while carrying ink — read by step() in
// game-physics.js. Scales with the remaining load, so every shed bounce makes
// the ball measurably lighter; returns exactly 1 when clean (all other courses).
function _inkStainDragMul() {
  if (_inkLoad <= 0) return 1;
  return _lerp(1, INK_DRAG_FULL, _inkLoad / INK_LOAD_MAX);
}

// ── SURVEYORS — wandering pen-nibs drawing collidable lines ──────────────────
function _survSpawn(nearCamera) {
  // A few placement attempts so a fresh nib never materialises on top of (or
  // inside the avoidance skirt of) a line someone else is still drawing.
  let x = camera.x, y = 300;
  for (let attempt = 0; attempt < 8; attempt++) {
    const L = camera.x - 60, R = camera.x + W + 60;
    x = nearCamera ? L + Math.random() * (R - L)
                   : (Math.random() < 0.5 ? camera.x - SURV.margin + 40 : camera.x + W + SURV.margin - 40);
    const gy = (typeof terrainYAt === 'function') ? terrainYAt(x) : 500;
    const base = isFinite(gy) ? gy : 500;
    y = base - SURV.minAlt - Math.random() * (SURV.maxAlt - SURV.minAlt) * 0.8;
    if (!_survNearestForeignLine(null, x, y, SURV.spawnClear)) break;
  }
  return {
    x, y,
    ang: Math.random() * Math.PI * 2,
    phase: Math.random() * Math.PI * 2,
    trail: [],
    tick: 0,
  };
}

// Nearest point of any OTHER nib's line (sampled) within `within` px of (x,y).
function _survNearestForeignLine(self, x, y, within) {
  let best = null, bestD = within;
  for (const o of _survs) {
    if (o === self) continue;
    for (let i = 0; i < o.trail.length; i += 2) {
      const q = o.trail[i];
      const d = Math.hypot(x - q.x, y - q.y);
      if (d < bestD) { bestD = d; best = q; }
    }
    const dh = Math.hypot(x - o.x, y - o.y);
    if (dh < bestD) { bestD = dh; best = o; }
  }
  return best ? { q: best, d: bestD } : null;
}

function _surveyorsTick() {
  if (typeof camera === 'undefined' || typeof terrainYAt !== 'function') return;
  if (_survSfxCD > 0) _survSfxCD--;

  while (_survs.length < SURV.count) _survs.push(_survSpawn(_survs.length < 3));
  while (_survs.length > SURV.count) _survs.pop();   // live-tunable downward too

  const t = _cartoTick / 60;
  for (const s of _survs) {
    // Steering: slow idle wander…
    let turn = Math.sin(t * SURV.wanderFreq * Math.PI * 2 + s.phase) * SURV.wanderAmp;

    // …stay inside the altitude band above the local terrain. Urgency scales as
    // the nib strays; a rising slope that outpaces the turn rate gets a hard
    // rescue (snap up + point skyward) so a line can never be drawn underground.
    const gy = terrainYAt(s.x);
    if (isFinite(gy)) {
      const alt = gy - s.y;
      if (alt < 26) {
        s.y = gy - 26;
        s.ang = -Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      } else {
        const want = alt < SURV.minAlt ?  -Math.PI / 2
                   : alt > SURV.maxAlt ?   Math.PI / 2
                   : null;
        if (want !== null) {
          let da = want - s.ang;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          const urgency = (alt < SURV.minAlt * 0.55) ? 0.7 : 0.25;
          turn += Math.max(-SURV.turnMax, Math.min(SURV.turnMax, da * urgency));
        }
      }
    }

    // …soft avoidance of the other nibs and their lines.
    const near = _survNearestForeignLine(s, s.x, s.y, SURV.avoidR);
    if (near && near.d > 0.01) {
      const away = Math.atan2(s.y - near.q.y, s.x - near.q.x);
      let da = away - s.ang;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      turn += Math.max(-SURV.turnMax, Math.min(SURV.turnMax, da * (1 - near.d / SURV.avoidR) * 0.6));
    }

    s.ang += Math.max(-SURV.turnMax, Math.min(SURV.turnMax, turn));

    // HARD no-cross: if the step ahead lands within crossR of another nib's
    // line, don't take it — turn to face directly away and try that instead;
    // if even the retreat is blocked, hold position this tick.
    let nx2 = s.x + Math.cos(s.ang) * SURV.speed;
    let ny2 = s.y + Math.sin(s.ang) * SURV.speed;
    const block = _survNearestForeignLine(s, nx2, ny2, SURV.crossR);
    if (block) {
      s.ang = Math.atan2(s.y - block.q.y, s.x - block.q.x) + (Math.random() - 0.5) * 0.4;
      nx2 = s.x + Math.cos(s.ang) * SURV.speed;
      ny2 = s.y + Math.sin(s.ang) * SURV.speed;
      if (_survNearestForeignLine(s, nx2, ny2, SURV.crossR)) { nx2 = s.x; ny2 = s.y; }
    }
    s.x = nx2; s.y = ny2;

    // Ink the line behind the nib (skip when pinned in place).
    if (++s.tick >= SURV.sampleEvery) {
      s.tick = 0;
      const lastP = s.trail[s.trail.length - 1];
      if (!lastP || Math.hypot(s.x - lastP.x, s.y - lastP.y) > 1) {
        s.trail.push({ x: s.x, y: s.y, t: _cartoTick });
      }
    }
    const lifeTicks = SURV.trailLife * 60;
    while (s.trail.length && _cartoTick - s.trail[0].t > lifeTicks) s.trail.shift();

    // Recycle a nib that has wandered far off-screen (fresh line elsewhere).
    if (s.x < camera.x - SURV.margin || s.x > camera.x + W + SURV.margin) {
      Object.assign(s, _survSpawn(false));
      s.trail = [];
    }
  }

  // ── Ball vs drawn lines — SWEPT along the ball's motion this tick, so a fast
  // shot collides at the first crossing instead of phasing through the ink.
  if (typeof ball === 'undefined') return;
  if (typeof waterRespawn !== 'undefined' && waterRespawn.pending) { _survBallPrev = null; return; }
  const px = _survBallPrev ? _survBallPrev.x : ball.x;
  const py = _survBallPrev ? _survBallPrev.y : ball.y;
  const r  = ball.radius + SURV.lineR;
  const mx = ball.x - px, my = ball.y - py;
  const mlen = Math.hypot(mx, my);
  const steps = Math.max(1, Math.ceil(mlen / 4));   // ≤4 px between samples
  let hit = null;
  outer:
  for (let k = 1; k <= steps; k++) {
    const sx = px + mx * k / steps, sy = py + my * k / steps;
    for (const s of _survs) {
      for (let i = 0; i < s.trail.length; i += 2) {
        const q = s.trail[i];
        const d = Math.hypot(sx - q.x, sy - q.y);
        if (d < r) { hit = { q, sx, sy, d }; break outer; }
      }
    }
  }
  if (hit) {
    const d = hit.d || 0.001;
    const nx = (hit.sx - hit.q.x) / d, ny = (hit.sy - hit.q.y) / d;
    ball.x = hit.q.x + nx * r;
    ball.y = hit.q.y + ny * r;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      const j = -(1 + SURV.bounce * (typeof ballStat === 'function' ? ballStat(selectedBall, 'bounce') : 1)) * vn;
      ball.vx += j * nx;
      ball.vy += j * ny;
      if (_survSfxCD === 0 && typeof SFX !== 'undefined' && -vn > 1.2) {
        SFX.play('thunk', { gain: 0.3, rate: 1.3 });
        _survSfxCD = 6;
      }
    }
    if (ball.resting) ball.resting = false;
  }
  _survBallPrev = { x: ball.x, y: ball.y };
}

// ── COMPASS ROSES — snap travel to the map grid and RIDE the ruled line ──────
const _isCompassDef = def => def && def.type === 'compass';

function _compassTick() {
  if (typeof placedObjects === 'undefined' || typeof ball === 'undefined') return;
  if (_compassSfxCD > 0) _compassSfxCD--;

  // While locked, the ball rides the rose's ruled line: gravity/drag are undone
  // by re-asserting the exit velocity each tick. Anything that genuinely
  // deflects the ball (terrain, a prop, a surveyor line, a flap) shows up as a
  // deviation far bigger than one tick of gravity — that breaks the lock and
  // hands the (bounced) velocity back to normal physics. So: locked until a
  // collision or the timer runs out, exactly.
  if (_compassLock) {
    const L = _compassLock;
    const ex = L.dirx * L.speed, ey = L.diry * L.speed;
    const dev = Math.hypot(ball.vx - ex, ball.vy - ey);
    const brk = --L.ticks <= 0 || dev > COMPASS_LOCK_DEV || ball.resting ||
                (typeof waterRespawn !== 'undefined' && waterRespawn.pending);
    if (brk) {
      _compassLock = null;
    } else {
      ball.vx = ex;
      ball.vy = ey;
    }
  }

  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!_isCompassDef(def)) continue;
    const st = obj._cp || (obj._cp = { cool: 0, pulse: 0, needle: -Math.PI / 2 });
    if (st.pulse > 0.01) st.pulse *= 0.92; else st.pulse = 0;

    const R = (def.r || 26) * (obj.scale ?? 1);
    const dx = ball.x - obj.x, dy = ball.y - obj.y;
    const d = Math.hypot(dx, dy);

    // The needle quivers toward the ball when it's near — the live tell.
    if (d < R * 8) {
      const want = Math.atan2(dy, dx);
      let da = want - st.needle;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      st.needle += da * 0.15 + Math.sin(_cartoTick * 0.31) * 0.012;
    }

    if (st.cool > 0) {                       // wait for the ball to clear the rose
      if (d > R + ball.radius + 14) st.cool = 0;
      continue;
    }
    if (typeof waterRespawn !== 'undefined' && waterRespawn.pending) continue;
    if (d > R + ball.radius || ball.resting) continue;

    // Snap: nearest cardinal to the incoming travel (dominant axis wins).
    const sp = Math.hypot(ball.vx, ball.vy);
    let vx = ball.vx, vy = ball.vy;
    if (sp < 0.6) { vx = dx; vy = dy; }              // dribbled in → exit radially
    const horiz = Math.abs(vx) >= Math.abs(vy);
    const dirx = horiz ? Math.sign(vx) || 1 : 0;
    const diry = horiz ? 0 : Math.sign(vy) || 1;
    const exit = Math.min(COMPASS_MAX, Math.max(COMPASS_MIN, sp * COMPASS_KEEP));

    ball.x = obj.x + dirx * (R + ball.radius + 3);
    ball.y = obj.y + diry * (R + ball.radius + 3);
    ball.vx = dirx * exit;
    ball.vy = diry * exit;
    ball.resting = false;
    _compassLock = { dirx, diry, speed: exit, ticks: COMPASS_LOCK_TICKS };
    st.cool = 1;
    st.pulse = 1;
    st.fireAng = Math.atan2(diry, dirx);
    if (_compassSfxCD === 0 && typeof SFX !== 'undefined') {
      SFX.play('thunk', { gain: 0.5, rate: 1.45 });
      _compassSfxCD = COMPASS_SFX_CD;
    }
  }
}

// ── DRAW — world layer (terrain layer, before the ball) ──────────────────────
function _cartoInk(alpha) {
  const dl = (typeof dayNightDaylight === 'function') ? dayNightDaylight() : 1;
  const r = Math.round(_lerp(216, 28, dl));
  const g = Math.round(_lerp(198, 26, dl));
  const b = Math.round(_lerp(160, 22, dl));
  return `rgba(${r},${g},${b},${alpha})`;
}
const _cartoGold = a => `rgba(201,162,75,${a})`;
// The ball's OWN flight path is drawn in vermillion — a hand-annotated red
// route over the printed black/gold map, so it reads instantly apart from the
// surveyors' survey-ink lines (a nod to the rare red thread/pigment in her work).
const _cartoVermillion = a => `rgba(176,54,40,${a})`;

function drawCartographyWorld() {
  if (typeof game !== 'undefined' && game.menuOpen) return;
  const viewL = camera.x - 80, viewR = camera.x + W + 80;

  // Sections 1–3 (splotches, the inked path, surveyor lines) are Cartographies-
  // only; the compass roses in sections 4–5 are placeable objects that draw on
  // ANY level, so they render regardless of the theme.
  if (_cartoActive()) {

  // 1) Stamped splotches — bloom, linger, then fade away.
  ctx.save();
  for (const sp of _inkSplotches) {
    if (sp.x < viewL || sp.x > viewR) continue;
    const age = (_cartoTick - sp.t) / INK_SPLOT_LIFE;
    const a = 0.78 * Math.max(0, 1 - age * age);      // hold, then fall away
    if (a < 0.02) continue;
    ctx.fillStyle = _cartoInk(a);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, sp.r, sp.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const lb of sp.lobes) {
      ctx.beginPath();
      ctx.ellipse(sp.x + lb.dx, sp.y + lb.dy, lb.r, lb.r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 2) The inked flight path — aged per point, and finished with a connector
  //    that flows straight out of the ball's TRAILING edge, so the line reads
  //    as being drawn by the ball itself (and can never lead it).
  const n = _inkTrail.length - 1;   // hold back only the newest raw point
  if (n >= 2) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 1; i < n; i++) {
      const a = _inkTrail[i - 1], b = _inkTrail[i];
      if (Math.max(a.x, b.x) < viewL || Math.min(a.x, b.x) > viewR) continue;
      if (b.brk) continue;   // a genuine teleport happened right before this point — break the line
      const age = (_cartoTick - b.t) / TRAIL_LIFE_TICKS;
      const alpha = TRAIL_ALPHA * Math.max(0, 1 - age);
      if (alpha < 0.01) continue;
      ctx.strokeStyle = _cartoVermillion(alpha);
      ctx.lineWidth = TRAIL_WIDTH;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // Seamless tail: newest kept point → the ball's trailing edge. A jump always
    // forces an immediate fresh point AT the teleport landing spot (see
    // _inkTickInner), so lastP is never stale here — the distance cap is a pure
    // sanity net, not the break mechanism, and is sized well above anything a
    // fast shot covers between two samples.
    const lastP = _inkTrail[n - 1];
    const spd = Math.hypot(ball.vx, ball.vy);
    if (!ball.resting && spd > 0.4 && Math.hypot(ball.x - lastP.x, ball.y - lastP.y) < 120) {
      const tx = ball.x - (ball.vx / spd) * (ball.radius + 0.5);
      const ty = ball.y - (ball.vy / spd) * (ball.radius + 0.5);
      ctx.strokeStyle = _cartoVermillion(TRAIL_ALPHA);
      ctx.lineWidth = TRAIL_WIDTH;
      ctx.beginPath(); ctx.moveTo(lastP.x, lastP.y); ctx.lineTo(tx, ty); ctx.stroke();
    }
    ctx.restore();
  }

  // 3) Surveyor lines + nibs.
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const lifeTicks = SURV.trailLife * 60;
  for (const s of _survs) {
    const tn = s.trail.length;
    if (tn >= 2) {
      for (let i = 1; i < tn; i++) {
        const a = s.trail[i - 1], b = s.trail[i];
        if (Math.max(a.x, b.x) < viewL || Math.min(a.x, b.x) > viewR) continue;
        if (Math.hypot(b.x - a.x, b.y - a.y) > 40) continue;     // recycle jump — break
        const age = (_cartoTick - b.t) / lifeTicks;
        const alpha = 0.62 * Math.max(0, 1 - age);
        if (alpha < 0.015) continue;
        ctx.strokeStyle = _cartoInk(alpha);
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        if (i % SURV.goldEvery === 0) {
          ctx.fillStyle = _cartoGold(alpha);
          ctx.beginPath(); ctx.arc(b.x, b.y, 1.7, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    // The nib — a little survey mark: ring + cross ticks + gold point.
    if (s.x >= viewL && s.x <= viewR) {
      ctx.strokeStyle = _cartoInk(0.85);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(s.x, s.y, 4.2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      for (const [tx, ty] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(s.x + tx * 5.5, s.y + ty * 5.5);
        ctx.lineTo(s.x + tx * 8.5, s.y + ty * 8.5);
      }
      ctx.stroke();
      ctx.fillStyle = _cartoGold(0.9);
      ctx.beginPath(); ctx.arc(s.x, s.y, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  }  // ── end Cartographies-only ink/surveyor block ──

  // 4) The compass lock's ruled travel line — a dashed gold rule running ahead
  //    of the ball while it rides a rose's cardinal, fading as the lock expires.
  if (_compassLock && typeof ball !== 'undefined') {
    const L = _compassLock;
    const k = L.ticks / COMPASS_LOCK_TICKS;
    ctx.save();
    ctx.strokeStyle = _cartoGold(0.5 * k + 0.15);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(ball.x + L.dirx * (ball.radius + 3), ball.y + L.diry * (ball.radius + 3));
    ctx.lineTo(ball.x + L.dirx * (ball.radius + 3 + 150 * k), ball.y + L.diry * (ball.radius + 3 + 150 * k));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 5) Compass roses.
  if (typeof placedObjects !== 'undefined') {
    for (const obj of placedObjects) {
      const def = objDef(obj);
      if (!_isCompassDef(def)) continue;
      const R = (def.r || 26) * (obj.scale ?? 1);
      if (obj.x + R * 3 < viewL || obj.x - R * 3 > viewR) continue;
      _drawOneCompass(obj, def, R);
    }
  }
}

function _drawOneCompass(obj, def, R) {
  const st = obj._cp || { pulse: 0, needle: -Math.PI / 2 };
  const dl = (typeof dayNightDaylight === 'function') ? dayNightDaylight() : 1;
  ctx.save();
  ctx.translate(obj.x, obj.y);

  // Paper backing disc so the rose reads on any ground.
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = dl > 0.5 ? 'rgba(242,234,217,0.9)' : 'rgba(26,23,19,0.9)';
  ctx.beginPath(); ctx.arc(0, 0, R * 0.94, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;

  // Rings.
  ctx.strokeStyle = _cartoInk(0.9);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, R * 0.62, 0, Math.PI * 2); ctx.stroke();

  // Four-point star — N point gold (the precious accent), E/S/W ink.
  for (let k = 0; k < 4; k++) {
    const a = -Math.PI / 2 + k * Math.PI / 2;
    const tipX = Math.cos(a) * R * 0.88, tipY = Math.sin(a) * R * 0.88;
    const bx = Math.cos(a + Math.PI / 2) * R * 0.14, by = Math.sin(a + Math.PI / 2) * R * 0.14;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(bx, by);
    ctx.lineTo(-bx, -by);
    ctx.closePath();
    ctx.fillStyle = k === 0 ? _cartoGold(0.95) : _cartoInk(0.85);
    ctx.fill();
  }

  // The needle — quivering toward the ball.
  ctx.strokeStyle = _cartoGold(0.9);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(Math.cos(st.needle + Math.PI) * R * 0.2, Math.sin(st.needle + Math.PI) * R * 0.2);
  ctx.lineTo(Math.cos(st.needle) * R * 0.55, Math.sin(st.needle) * R * 0.55);
  ctx.stroke();
  ctx.fillStyle = _cartoInk(1);
  ctx.beginPath(); ctx.arc(0, 0, Math.max(2, R * 0.08), 0, Math.PI * 2); ctx.fill();

  // Firing pulse — an expanding gold ring + a tick along the exit heading.
  if (st.pulse > 0.02) {
    const k = 1 - st.pulse;
    ctx.globalAlpha = st.pulse;
    ctx.strokeStyle = _cartoGold(1);
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, R * (1 + k * 1.2), 0, Math.PI * 2); ctx.stroke();
    if (st.fireAng !== undefined) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(st.fireAng) * R, Math.sin(st.fireAng) * R);
      ctx.lineTo(Math.cos(st.fireAng) * R * (1.5 + k), Math.sin(st.fireAng) * R * (1.5 + k));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ── DRAW — the ball's ink coat (called right after the ball is rendered) ─────
function drawInkBallCoat(bx, by, br) {
  if (!_cartoActive()) return;

  // Submerged in a well: the ink swallows the ball — paint it out with the
  // pool's tone and leave only a dotted outline marking where it sits.
  if (typeof ballInLiquid === 'function' && ballInLiquid(['ink'])) {
    ctx.save();
    ctx.fillStyle = 'rgba(14,12,10,0.92)';
    ctx.beginPath(); ctx.arc(bx, by, br + 1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(226,214,186,0.8)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    return;
  }
  if (_inkLoad <= 0) return;
  const f = _inkLoad / INK_LOAD_MAX;
  ctx.save();
  // The coat — a dark wash over the ball, deepening with the load.
  ctx.globalAlpha = 0.30 + 0.55 * f;
  ctx.fillStyle = '#17140f';
  ctx.beginPath(); ctx.arc(bx, by, br * 0.96, 0, Math.PI * 2); ctx.fill();
  // A hanging drip once it's properly soaked.
  if (f > 0.4) {
    ctx.globalAlpha = 0.5 * f;
    ctx.beginPath();
    ctx.ellipse(bx + br * 0.3, by + br * 0.95, br * 0.16, br * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Load pips — tiny gold ticks over the ball counting the remaining charges.
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = _cartoGold(1);
  for (let i = 0; i < _inkLoad; i++) {
    const a = -Math.PI / 2 + (i - (_inkLoad - 1) / 2) * 0.42;
    ctx.beginPath();
    ctx.arc(bx + Math.cos(a) * (br + 4.5), by + Math.sin(a) * (br + 4.5), 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── BACKDROP — distant contour strata on empty paper ─────────────────────────
// Deliberately close to blank: the sky is the sheet itself, with a few bands of
// faint topographic contour lines drifting on slow parallax — half woodgrain,
// half far-off map elevations. Continuous strata (like the dunes/peaks on other
// courses), never discrete objects. One hairline per band is gold.
const CARTO_BACKDROP = {
  bands: [
    // p = parallax factor · yOff from TERRAIN_BASE_Y · line count · spacing px
    { p: 0.10, yOff: -430, lines: 5, gap: 15, amp: 22, freq: 0.0016, alpha: 0.06 },
    { p: 0.18, yOff: -250, lines: 4, gap: 17, amp: 30, freq: 0.0022, alpha: 0.085 },
  ],
  step: 26,          // px between sampled points along each line
  vpar: 0.08,        // vertical parallax — near screen-locked
  goldAlpha: 0.11,   // the one gold hairline per band
};

let _contourPhases = { seed: null, bands: [] };
function _contourBuild(seed) {
  if (_contourPhases.seed === seed) return _contourPhases;
  let s = Math.floor(Math.abs(seed * 29 + 3)) % 2147483647; if (s <= 0) s = 1;
  const rand = () => { s = (s * 48271) % 2147483647; return (s - 1) / 2147483646; };
  const bands = CARTO_BACKDROP.bands.map(() => ({
    p1: rand() * Math.PI * 2, p2: rand() * Math.PI * 2,
    f2: 2.3 + rand() * 1.4,
    goldIdx: (rand() * 5) | 0,
  }));
  _contourPhases = { seed, bands };
  return _contourPhases;
}

function drawCartographyBackdrop() {
  if (!_cartoActive()) return;
  if (typeof game !== 'undefined' && game.menuOpen) return;
  const base = (typeof TERRAIN_BASE_Y !== 'undefined') ? TERRAIN_BASE_Y : 600;
  const ph = _contourBuild(currentLevel.seed | 0);
  const dl = (typeof dayNightDaylight === 'function') ? dayNightDaylight() : 1;
  const inkR = Math.round(_lerp(190, 34, dl)), inkG = Math.round(_lerp(176, 31, dl)), inkB = Math.round(_lerp(148, 26, dl));

  ctx.save();
  ctx.lineCap = 'round';
  for (let bi = 0; bi < CARTO_BACKDROP.bands.length; bi++) {
    const B = CARTO_BACKDROP.bands[bi];
    const P = ph.bands[bi];
    const scroll = camera.x * B.p;
    const dy = camera.y * (1 - CARTO_BACKDROP.vpar);
    const y0 = base + B.yOff + dy;
    for (let li = 0; li < B.lines; li++) {
      const isGold = li === P.goldIdx % B.lines;
      ctx.strokeStyle = isGold
        ? `rgba(201,162,75,${CARTO_BACKDROP.goldAlpha})`
        : `rgba(${inkR},${inkG},${inkB},${B.alpha})`;
      ctx.lineWidth = isGold ? 1 : 1.2;
      ctx.beginPath();
      let first = true;
      for (let sx = -CARTO_BACKDROP.step; sx <= W + CARTO_BACKDROP.step; sx += CARTO_BACKDROP.step) {
        const wx = scroll + sx;
        const y = y0 + li * B.gap
                + Math.sin(wx * B.freq + P.p1 + li * 0.7) * B.amp
                + Math.sin(wx * B.freq * P.f2 + P.p2 + li * 1.3) * B.amp * 0.35;
        const drawXx = camera.x + sx;
        if (first) { ctx.moveTo(drawXx, y); first = false; }
        else ctx.lineTo(drawXx, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}
