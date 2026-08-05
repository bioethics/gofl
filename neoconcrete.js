// ── NEO-CONCRETE: "TROPICÁLIA" ──────────────────────────────────────────────
// A course in the key of Hélio Oiticica and the Brazilian Neo-Concrete movement
// (Rio, late 1950s–60s — Oiticica, Lygia Clark, Lygia Pape, Ferreira Gullar).
// Their gospel: pure saturated COLOUR as a living thing, geometry that breathes
// and articulates, and art you don't just look at but PARTICIPATE in. This level
// turns three of their signature inventions into play:
//
//   1) BICHOS  — Lygia Clark's hinged metal "critters": flat geometric plates
//      joined at a pivot that fold and pivot. Here they're suspended over the
//      gaps and slowly SWING. They're live bumpers — strike one and it bounces
//      you AND hands you its swing, so a well-timed pass slings you toward the
//      pin while a mistimed one swats you off line. (bichosTick / drawBichos)
//
//   2) PARANGOLÉS — Oiticica's wearable colour-capes, made to be danced in:
//      colour set in motion by the body. Here they're flowing diagonal ribbons
//      of pure colour; fly into one and it CARRIES you along its flow, easing
//      you up to a glide speed — colour-in-motion as a free boost if you read
//      the line. (capesTick / drawCapes)
//
//   3) METAESQUEMAS — Oiticica's early gouaches: loose grids of slightly-skewed
//      colour blocks that seem to vibrate. They're the parallaxing backdrop, a
//      different generative gouache every seed. (drawNeoBackdrop)
//
// Like wind.js / slowzone.js this is one self-contained file. The level data is
// minted in makeNeoConcreteLevel (levels.js) and hung on the live level object:
//   currentLevel.bichos = [{ px,py, theta,phase, omega, hub, maxReach,ht,
//                            plates:[{off,r0,len,ht,col}], col }]
//   currentLevel.capes  = [{ ax,ay,bx,by, fx,fy, hw, col, lit, streamers }]
//   currentLevel.neoConcrete = true        ← arms this whole system
//
// ── ALL TUNING LIVES IN THIS BLOCK — nudge freely. ──────────────────────────
// Bichos (the swinging critters)
const BICHO_BOUNCE     = 0.62;  // restitution off a plate (0 = dead, 1 = perfect)
const BICHO_SPIN_GAIN  = 1.00;  // how much of the plate's swing transfers to the ball
const BICHO_WAKE_SPEED = 0.40;  // a resting ball this-much-nudged wakes back up
const BICHO_SFX_CD     = 7;     // min ticks between clack sounds (anti-spam)

// Parangolés (the colour-capes) — a cape now CATCHES the ball: it steers your
// velocity onto its flow line and then flings you along it, so you can't just
// clip a corner and sail through unaffected.
const PARANGOLE_FLOW   = 12.5;  // glide speed (px/tick) a cape flings you up to
const PARANGOLE_ACCEL  = 0.95;  // px/tick² push toward the flow speed
const PARANGOLE_STEER  = 0.19;  // 0..1 per-tick turn of your velocity onto the flow
const PARANGOLE_SFX_CD = 12;    // min ticks between whoosh sounds

// Ttéia thread-nets (Lygia Pape's taut gold-thread planes, made elastic à la
// Lygia Clark's "Obra mole"). A near-horizontal net of fine threads: a falling
// ball sinks into it, stretches it like a bowstring, and is slung back skyward —
// an energy-storing CATAPULT, the opposite of the instant-bounce panels.
const TTEIA_K          = 0.022; // spring accel per px of stretch, per tick
const TTEIA_MAX        = 145;   // max useful stretch depth (px) before threads "bottom out"
const TTEIA_DAMP       = 0.05;  // light damping on the INBOUND stroke only (keeps launches juicy)
const TTEIA_SPEED_CAP  = 34;    // clamp post-launch speed so nothing explodes
const TTEIA_SFX_CD     = 9;     // min ticks between twangs

// Metaesquema backdrop
const META_BAND_TOP    = -420;  // top of the colour-block band, px above terrain base
const META_BAND_BOT    =  220;  // bottom of the band, px below terrain base
const META_VIBRATE     = 0.05;  // radians of gentle breathing wobble per block
const META_VPAR        = 0.10;  // VERTICAL parallax — kept small so the field barely
                                // bobs as the ball changes elevation (near screen-locked)

// Bold Oiticica palette — pure, saturated, tropical. Shared by bichos, capes,
// and the backdrop so the whole stage reads as one gouache.
const NEO_PALETTE = ['#ffc400', '#ff7a00', '#e8442b', '#e5246e',
                     '#7b3ff2', '#1e6fe8', '#13b18a', '#3fa34d'];

// ── module state ────────────────────────────────────────────────────────────
let _bichoSfxCD = 0;
let _capeSfxCD  = 0;
let _tteiaSfxCD = 0;

const _neoActive = () => (typeof currentLevel !== 'undefined') && currentLevel && currentLevel.neoConcrete;
function _neoPaused() {
  if (typeof game !== 'undefined' && game.menuOpen) return true;
  if (typeof teState !== 'undefined' && teState.active) return true;
  if (typeof holeAnim !== 'undefined' && holeAnim.state) return true;
  return false;
}

// Clear transient state on level load (the per-level geometry lives on the level
// object and is rebuilt by the builder; here we just re-home the live bits).
function neoConcreteReset() {
  _bichoSfxCD = 0;
  _capeSfxCD  = 0;
  _tteiaSfxCD = 0;
  if (!_neoActive()) return;
  if (Array.isArray(currentLevel.bichos)) {
    for (const b of currentLevel.bichos) b.theta = b.phase;  // restart each swing
  }
  if (Array.isArray(currentLevel.capes)) {
    for (const c of currentLevel.capes) c.lit = 0;
  }
  // Ttéia nets are placed objects; their runtime state (obj._tt) is rebuilt lazily
  // on fresh placedObjects each load, so there's nothing stale to clear here.
}

// Closest point on segment AB to point P (clamped). Returns [x, y].
function _closestOnSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / L2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return [ax + dx * t, ay + dy * t];
}

// ── BICHOS — per-tick swing + moving-segment collision ───────────────────────
// Called from physicsTick (after the ball has integrated this tick). The plates
// keep swinging even while the ball rests, so the critters always feel alive.
function bichosTick() {
  if (!_neoActive()) return;
  const bichos = currentLevel.bichos;
  if (!Array.isArray(bichos) || bichos.length === 0) return;
  if (_bichoSfxCD > 0) _bichoSfxCD--;

  // Advance every critter's swing regardless of pause/ball state — they're décor
  // as much as obstacle, and a frozen pinwheel looks broken.
  for (const b of bichos) b.theta += b.omega;

  if (_neoPaused()) return;
  if (typeof ball === 'undefined') return;
  if (typeof waterRespawn !== 'undefined' && waterRespawn.pending) return;

  const r = ball.radius;
  for (const b of bichos) {
    // Broad-phase: skip critters the ball can't possibly be touching this tick.
    const reach = b.maxReach + r + 6;
    if (Math.abs(ball.x - b.px) > reach || Math.abs(ball.y - b.py) > reach) continue;

    for (const pl of b.plates) {
      const a  = b.theta + pl.off;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ax = b.px + ca * pl.r0,            ay = b.py + sa * pl.r0;
      const bx = b.px + ca * (pl.r0 + pl.len), by = b.py + sa * (pl.r0 + pl.len);

      const q = _closestOnSeg(ball.x, ball.y, ax, ay, bx, by);
      let nx = ball.x - q[0], ny = ball.y - q[1];
      let d  = Math.hypot(nx, ny);
      const pen = r + pl.ht - d;
      if (pen <= 0) continue;

      if (d < 1e-4) { nx = -sa; ny = ca; d = 1; }   // dead-centre: shove off the plate face
      nx /= d; ny /= d;

      // Positional correction — lift the ball clear of the plate.
      ball.x += nx * pen;
      ball.y += ny * pen;

      // Surface velocity at the contact point (rotation about the pivot), in the
      // sim's px/tick units. v = ω × r, with ω the per-tick angular speed.
      const rqx = q[0] - b.px, rqy = q[1] - b.py;
      const svx = -b.omega * rqy, svy = b.omega * rqx;

      // Reflect the ball's velocity RELATIVE to the moving surface, then add the
      // surface velocity back — that's what hands the swing to the ball.
      const ux = ball.vx - svx, uy = ball.vy - svy;
      const un = ux * nx + uy * ny;
      if (un < 0) {                                   // approaching → bounce
        const j = -(1 + BICHO_BOUNCE) * un;
        ball.vx = ux + j * nx + svx * BICHO_SPIN_GAIN;
        ball.vy = uy + j * ny + svy * BICHO_SPIN_GAIN;
        if (_bichoSfxCD === 0 && typeof SFX !== 'undefined') {
          const spd = Math.min(1, -un / 8);
          SFX.play('thunk', { gain: 0.35 + spd * 0.4, rate: 0.85 + spd * 0.5 });
          _bichoSfxCD = BICHO_SFX_CD;
        }
      } else {                                        // resting against it → get scooped
        ball.vx += svx * BICHO_SPIN_GAIN * 0.5;
        ball.vy += svy * BICHO_SPIN_GAIN * 0.5;
      }
      if (ball.resting &&
          (Math.hypot(svx, svy) > BICHO_WAKE_SPEED || Math.hypot(ball.vx, ball.vy) > BICHO_WAKE_SPEED)) {
        ball.resting = false;
      }
    }
  }
}

// ── PARANGOLÉS — per-tick "carry" along the cape's flow ──────────────────────
function capesTick() {
  if (!_neoActive()) return;
  const capes = currentLevel.capes;
  if (!Array.isArray(capes) || capes.length === 0) return;
  if (_capeSfxCD > 0) _capeSfxCD--;
  for (const c of capes) if (c.lit > 0) c.lit *= 0.85;   // fade the glow

  if (_neoPaused()) return;
  if (typeof ball === 'undefined') return;
  if (typeof waterRespawn !== 'undefined' && waterRespawn.pending) return;

  const r = ball.radius;
  for (const c of capes) {
    const q = _closestOnSeg(ball.x, ball.y, c.ax, c.ay, c.bx, c.by);
    const d = Math.hypot(ball.x - q[0], ball.y - q[1]);
    if (d > c.hw + r) continue;

    // Inside the cape: first STEER the ball's velocity onto the flow line (the
    // cape catches you and turns you), then accelerate along it up to the glide
    // speed. The steer is what makes a glancing pass actually redirect.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0.001) {
      ball.vx += (c.fx * speed - ball.vx) * PARANGOLE_STEER;
      ball.vy += (c.fy * speed - ball.vy) * PARANGOLE_STEER;
    }
    const proj = ball.vx * c.fx + ball.vy * c.fy;
    if (proj < PARANGOLE_FLOW) {
      ball.vx += c.fx * PARANGOLE_ACCEL;
      ball.vy += c.fy * PARANGOLE_ACCEL;
    }
    if (ball.resting) ball.resting = false;
    c.lit = 1;
    if (_capeSfxCD === 0 && typeof SFX !== 'undefined') {
      SFX.play('flap', { gain: 0.22, rate: 1.25 });
      _capeSfxCD = PARANGOLE_SFX_CD;
    }
  }
}

// ── TTÉIA THREAD-NETS — elastic catapult planes ──────────────────────────────
// Each net is a placed OBJECT (type 'tteia', so it rides the editor/save/load
// machinery like a slowzone). Geometry: a rest segment A→B with a "front" normal
// N; the ball can engage from EITHER side. When it pushes past the rest line it
// gets a spring shove back toward the side it came FROM (its home side), stored
// and released like a drawn bow — so it always bounces back the way it entered,
// never sails through. Per-net runtime state lives on obj._tt.
function _clamp01(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }

const _isTteiaDef = def => def && def.type === 'tteia';

// World geometry for a tteia object: endpoints, front normal, weave params.
function _tteiaGeom(obj, def) {
  const s   = obj.scale ?? 1;
  const span = (def.w || 220) * s;
  const ang = obj.angle || 0;
  const dxu = Math.cos(ang), dyu = Math.sin(ang);    // along the net
  const hx = dxu * span / 2, hy = dyu * span / 2;
  return {
    ax: obj.x - hx, ay: obj.y - hy,
    bx: obj.x + hx, by: obj.y + hy,
    nx: Math.sin(ang), ny: -Math.cos(ang),           // front normal (points "up" at angle 0)
    col:     obj.col   || def.color || '#ffd23f',
    glow:    obj.glow  || def.glow  || '255,210,90',
    threads: obj.threads || def.threads || 7,
    thick:  (obj.thick || def.thick || 24) * s,
  };
}

function tteiaTick() {
  if (typeof placedObjects === 'undefined' || typeof ball === 'undefined') return;
  if (_tteiaSfxCD > 0) _tteiaSfxCD--;
  const paused = _neoPaused();
  const frozen = paused || (typeof waterRespawn !== 'undefined' && waterRespawn.pending);

  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!_isTteiaDef(def)) continue;
    const st = obj._tt || (obj._tt = { side: 0, deflect: 0, cpx: obj.x, cpy: obj.y, lit: 0 });
    if (st.lit > 0) st.lit *= 0.86;
    if (frozen) { st.deflect *= 0.8; continue; }

    const g = _tteiaGeom(obj, def);
    const dx = g.bx - g.ax, dy = g.by - g.ay, L2 = dx * dx + dy * dy || 1;
    const t = ((ball.x - g.ax) * dx + (ball.y - g.ay) * dy) / L2;
    if (t < -0.05 || t > 1.05) { st.side = 0; st.deflect *= 0.8; continue; }   // off the ends
    const tc = _clamp01(t);
    const qx = g.ax + dx * tc, qy = g.ay + dy * tc;
    const s  = (ball.x - qx) * g.nx + (ball.y - qy) * g.ny;       // signed distance along N
    if (Math.abs(s) > TTEIA_MAX) { st.side = 0; st.deflect *= 0.8; continue; } // cleared the weave → forget home

    const vAlong = ball.vx * g.nx + ball.vy * g.ny;
    // Lock in the home side the first tick we're in the weave: the side we came
    // FROM (opposite the way we're moving). Held until we clear the weave, so a
    // trampoline rebound can't be mistaken for an approach from the far side.
    if (st.side === 0) st.side = Math.abs(vAlong) > 0.05 ? (vAlong < 0 ? 1 : -1) : (s >= 0 ? 1 : -1);

    const pen = -st.side * s;                                     // how far past the line, on the far side
    if (pen <= 0) { st.deflect *= 0.8; continue; }                // still on the home side → no force yet

    const eff = Math.min(pen, TTEIA_MAX);
    ball.vx += st.side * g.nx * TTEIA_K * eff;                    // spring back toward home
    ball.vy += st.side * g.ny * TTEIA_K * eff;
    if (st.side * vAlong < 0) {                                   // inbound (sinking deeper) → damp
      ball.vx -= g.nx * vAlong * TTEIA_DAMP;
      ball.vy -= g.ny * vAlong * TTEIA_DAMP;
    }
    const sp = Math.hypot(ball.vx, ball.vy);
    if (sp > TTEIA_SPEED_CAP) { const f = TTEIA_SPEED_CAP / sp; ball.vx *= f; ball.vy *= f; }
    if (ball.resting) ball.resting = false;

    const firstBite = st.deflect < 1;
    st.deflect = eff; st.cpx = ball.x; st.cpy = ball.y; st.lit = 1;
    if (firstBite && _tteiaSfxCD === 0 && typeof SFX !== 'undefined') {
      SFX.play('bounce', { gain: 0.4, rate: 1.5 });              // a taut twang
      _tteiaSfxCD = TTEIA_SFX_CD;
    }
  }
}

// ── small colour helper ──────────────────────────────────────────────────────
function _neoShade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
  else        { r *= (1 + f);       g *= (1 + f);       b *= (1 + f); }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// ── METAESQUEMA BACKDROP — generative grid of skewed colour blocks ───────────
// Overflow-safe MINSTD (Park–Miller). Sanitising the seed to a positive 31-bit
// value matters: the backdrop is seeded with level.seed*7+101, which for big
// random seeds blows past 2^31 — a naive `seed|0` would wrap NEGATIVE, the LCG
// state would stay negative, rand() would go negative, and palette lookups would
// fall off the front of the array (undefined → black fills). 48271*s stays under
// 2^53 so the modulo is exact.
function _neoRng(seed) {
  let s = Math.floor(Math.abs(seed)) % 2147483647;
  if (s <= 0) s = 1;
  return () => { s = (s * 48271) % 2147483647; return (s - 1) / 2147483646; };
}

// Lazily build (and cache on the level) the backdrop for this seed: a few big
// flat colour PLANES way at the back, then a vibrating grid of small BLOCKS.
function _neoBuildBackdrop(level) {
  if (level._metaCache && level._metaCache.seed === level.seed) return level._metaCache;
  const rand = _neoRng((level.seed | 0) * 7 + 101);
  const worldW = level.worldWidth || 60000;
  const base   = (typeof TERRAIN_BASE_Y !== 'undefined') ? TERRAIN_BASE_Y : 600;
  const top    = base + META_BAND_TOP;
  const bot    = base + META_BAND_BOT;
  const pick   = () => NEO_PALETTE[Math.min(NEO_PALETTE.length - 1,
                          Math.max(0, (rand() * NEO_PALETTE.length) | 0))];

  // Big slow planes — the Penetrável colour fields behind everything. They start
  // a little past spawn (x ≈ 350) so the GOFL title sits clear on the open sky.
  const planes = [];
  let px = 350;
  while (px < worldW + 800) {
    const w = 480 + rand() * 620;
    planes.push({ x: px, w, top: top - 120 - rand() * 160, bot: bot + 80 + rand() * 160, col: pick() });
    px += w * (0.80 + rand() * 0.45);   // overlap a touch so the wall of colour never gaps
  }

  // The vibrating grid of small skewed blocks (two parallax layers).
  function grid(p, cell, wRange, hRange, alpha) {
    const out = [];
    for (let gx = 300; gx < worldW + 600; gx += cell) {
      for (let gy = top; gy < bot; gy += cell * 0.62) {
        if (rand() < 0.18) continue;                       // breathing space
        const jx = (rand() - 0.5) * cell * 0.5;
        const jy = (rand() - 0.5) * cell * 0.4;
        out.push({
          x: gx + jx, y: gy + jy,
          w: wRange[0] + rand() * (wRange[1] - wRange[0]),
          h: hRange[0] + rand() * (hRange[1] - hRange[0]),
          ang: (rand() - 0.5) * 0.5,                       // the Metaesquema skew
          col: pick(),
          ph: rand() * Math.PI * 2,                        // vibrate phase
          sp: 0.6 + rand() * 0.9,                          // vibrate speed
          p, alpha,
        });
      }
    }
    return out;
  }
  const blocks = grid(0.22, 300, [42, 96], [42, 110], 0.92)
          .concat(grid(0.40, 240, [30, 70], [30, 80], 1.0));

  level._metaCache = { seed: level.seed, planes, blocks };
  return level._metaCache;
}

// Drawn furthest back (the drawWindBackdrop slot in draw()). World-space — ctx is
// already translated by -camera, so parallax is folded back in via camera*(1-p).
function drawNeoBackdrop() {
  if (!_neoActive()) return;
  if (typeof game !== 'undefined' && game.menuOpen) return;
  const bd = _neoBuildBackdrop(currentLevel);
  const t  = performance.now() / 1000;
  const L  = camera.x - 80, R = camera.x + W + 80;

  // Big planes — very slow horizontal parallax (p ≈ 0.10) and only a whisper of
  // vertical parallax (META_VPAR), so the colour fields stay put as the ball
  // climbs and dives. Opaque, they soften the CSS sky into overlapping fields.
  ctx.save();
  for (const pl of bd.planes) {
    const dx = pl.x + camera.x * 0.90;            // horizontal drift ≈ 0.10
    const dy = camera.y * (1 - META_VPAR);        // vertical drift ≈ META_VPAR
    if (dx + pl.w < L || dx > R) continue;
    ctx.fillStyle = pl.col;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(dx, pl.top + dy, pl.w, pl.bot - pl.top);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // The vibrating blocks — horizontal parallax per layer, vertical kept gentle.
  ctx.save();
  for (const bk of bd.blocks) {
    const dx = bk.x + camera.x * (1 - bk.p);
    const dy = bk.y + camera.y * (1 - META_VPAR);
    if (dx + 120 < L || dx - 120 > R) continue;
    const wob = Math.sin(t * bk.sp + bk.ph);
    ctx.save();
    ctx.translate(dx + wob * 1.6, dy + Math.cos(t * bk.sp + bk.ph) * 1.4);
    ctx.rotate(bk.ang + wob * META_VIBRATE);
    ctx.globalAlpha = bk.alpha;
    ctx.fillStyle = bk.col;
    ctx.fillRect(-bk.w / 2, -bk.h / 2, bk.w, bk.h);
    // a thin lighter inner keyline gives each block that printed-gouache edge
    ctx.globalAlpha = bk.alpha * 0.5;
    ctx.strokeStyle = _neoShade(bk.col, 0.35);
    ctx.lineWidth = 2;
    ctx.strokeRect(-bk.w / 2 + 3, -bk.h / 2 + 3, bk.w - 6, bk.h - 6);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ── DRAW PARANGOLÉS — flowing colour ribbons (terrain layer, before the ball) ─
function drawCapes() {
  if (!_neoActive()) return;
  const capes = currentLevel.capes;
  if (!Array.isArray(capes) || capes.length === 0) return;
  const t = performance.now() / 1000;
  const L = camera.x - 120, R = camera.x + W + 120;

  for (const c of capes) {
    const minx = Math.min(c.ax, c.bx) - c.hw, maxx = Math.max(c.ax, c.bx) + c.hw;
    if (maxx < L || minx > R) continue;

    const dx = c.bx - c.ax, dy = c.by - c.ay;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;            // along the cape
    const nx = -uy, ny = ux;                       // across the cape
    const lit = c.lit || 0;

    ctx.save();
    // Each streamer is a wavy band offset across the cape, rippling along its run
    // — colour set dancing, as a Parangolé should be.
    for (let si = 0; si < c.streamers.length; si++) {
      const st = c.streamers[si];
      const off = st.off * c.hw;                   // base offset across the cape
      const amp = c.hw * 0.34;
      ctx.beginPath();
      const STEPS = 14;
      for (let k = 0; k <= STEPS; k++) {
        const f = k / STEPS;
        const along = (f - 0.06) * len;            // overshoot the ends a hair
        const sway = Math.sin(f * 6.0 - t * st.speed + st.phase) * amp * (0.4 + f * 0.8);
        const cxp = c.ax + ux * along + nx * (off + sway);
        const cyp = c.ay + uy * along + ny * (off + sway);
        if (k === 0) ctx.moveTo(cxp, cyp); else ctx.lineTo(cxp, cyp);
      }
      ctx.globalAlpha = (0.5 + lit * 0.4) * st.alpha;
      ctx.strokeStyle = st.col;
      ctx.lineWidth = st.width;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    // A small bright flow-arrow tuft at the leading end when freshly used.
    if (lit > 0.15) {
      ctx.globalAlpha = lit * 0.9;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(c.bx, c.by, 3 + lit * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ── DRAW TTÉIA — luminous gold thread-nets that sag into a bowstring ─────────
function drawTteia() {
  if (typeof placedObjects === 'undefined') return;
  if (typeof game !== 'undefined' && game.menuOpen) return;
  const L = camera.x - 160, R = camera.x + W + 160;

  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!_isTteiaDef(def)) continue;
    const g  = _tteiaGeom(obj, def);
    const st = obj._tt || { deflect: 0, lit: 0, cpx: obj.x, cpy: obj.y };

    const minx = Math.min(g.ax, g.bx) - 30, maxx = Math.max(g.ax, g.bx) + 30;
    if (maxx < L || minx > R) continue;

    const dx = g.bx - g.ax, dy = g.by - g.ay;
    const len = Math.hypot(dx, dy) || 1;
    const deflect = st.deflect || 0;
    const lit = st.lit || 0;
    // Where along the span the ball is biting (for the sag apex), and the contact
    // point it sags toward (works on either side — the threads bulge toward it).
    let tc = 0.5, cx = obj.x, cy = obj.y;
    if (deflect > 1) {
      tc = _clamp01(((st.cpx - g.ax) * dx + (st.cpy - g.ay) * dy) / (len * len));
      cx = st.cpx; cy = st.cpy;
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';     // threads catch the light (Pape's Ttéia)
    ctx.lineCap = 'round';
    const THREADS = g.threads;
    for (let i = 0; i < THREADS; i++) {
      const o = (i / (THREADS - 1) - 0.5) * g.thick;   // offset across the rest line
      const ax = g.ax + g.nx * o, ay = g.ay + g.ny * o;
      const bx = g.bx + g.nx * o, by = g.by + g.ny * o;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      if (deflect > 1) {
        // Sag toward the bite point; centre threads pull deepest, edges least.
        const w = 0.55 + 0.45 * (1 - Math.abs(i / (THREADS - 1) - 0.5) * 2);
        const restx = g.ax + (dx) * tc, resty = g.ay + (dy) * tc;
        const px = restx + (cx - restx) * w + g.nx * o;
        const py = resty + (cy - resty) * w + g.ny * o;
        ctx.quadraticCurveTo(px, py, bx, by);
      } else {
        ctx.lineTo(bx, by);                        // taut at rest
      }
      ctx.strokeStyle = `rgba(${g.glow}, ${(0.18 + lit * 0.5).toFixed(3)})`;
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = g.col;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();

    // Anchor posts — bold discs the threads tie off to.
    ctx.fillStyle = _neoShade(g.col, -0.3);
    for (const [hx, hy] of [[g.ax, g.ay], [g.bx, g.by]]) {
      ctx.beginPath(); ctx.arc(hx, hy, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = g.col;
    for (const [hx, hy] of [[g.ax, g.ay], [g.bx, g.by]]) {
      ctx.beginPath(); ctx.arc(hx, hy, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// ── DRAW BICHOS — hinged plates swinging on a pivot (terrain layer) ──────────
function drawBichos() {
  if (!_neoActive()) return;
  const bichos = currentLevel.bichos;
  if (!Array.isArray(bichos) || bichos.length === 0) return;
  const L = camera.x - 120, R = camera.x + W + 120;

  for (const b of bichos) {
    if (b.px + b.maxReach < L || b.px - b.maxReach > R) continue;

    // Plates first (so the hub sits on top of where they meet).
    for (const pl of b.plates) {
      const a  = b.theta + pl.off;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ax = b.px + ca * pl.r0,            ay = b.py + sa * pl.r0;
      const bx = b.px + ca * (pl.r0 + pl.len), by = b.py + sa * (pl.r0 + pl.len);

      // Flat bold bar with a darker keyline — Clark's painted sheet metal.
      ctx.lineCap = 'round';
      ctx.strokeStyle = _neoShade(pl.col, -0.32);
      ctx.lineWidth = pl.ht * 2 + 3;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = pl.col;
      ctx.lineWidth = pl.ht * 2 - 2;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      // a bright sheen line down the upper side
      ctx.strokeStyle = _neoShade(pl.col, 0.4);
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(ax - sa * (pl.ht * 0.4), ay + ca * (pl.ht * 0.4));
      ctx.lineTo(bx - sa * (pl.ht * 0.4), by + ca * (pl.ht * 0.4));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineCap = 'butt';

    // Pivot hub — a bold disc with a pin dot, the joint the critter folds around.
    ctx.beginPath();
    ctx.fillStyle = _neoShade(b.col, -0.25);
    ctx.arc(b.px, b.py, b.hub + 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = b.col;
    ctx.arc(b.px, b.py, b.hub, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = '#161210';
    ctx.arc(b.px, b.py, Math.max(2, b.hub * 0.32), 0, Math.PI * 2); ctx.fill();
  }
}

// ── NÚCLEO / BÓLIDE PANELS — bold colour slabs you bounce off and ride ───────
// These are real floating ISLANDS (collision via the engine's island system, so
// the ball bounces off their sides and rolls along their tops). We only override
// the RENDER here: a flat bold colour echoing the backdrop blocks, with a matte
// keyline, and — for the springy "pigment" ones (rubber surface) — a glossy
// sheen. Per-panel colour/flags live on currentLevel.islandColors (aligned to the
// islands array by index, set by makeNeoConcreteLevel). Returns true if it drew,
// so drawIslands can fall back to its terrain look for non-neo islands.
function neoIslandStyle(idx) {
  if (!_neoActive()) return null;
  const cols = currentLevel.islandColors;
  return (Array.isArray(cols) && cols[idx]) ? cols[idx] : null;
}

function drawNeoIslandBody(poly, idx) {
  const st = neoIslandStyle(idx);
  if (!st) return false;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, cx = 0, cy = 0;
  for (const p of poly) {
    if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    cx += p[0]; cy += p[1];
  }
  cx /= poly.length; cy /= poly.length;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.closePath();
  };

  // Suspended Núcleos hang from a thin thread up to the off-screen ceiling.
  if (st.hang) {
    ctx.strokeStyle = 'rgba(22,18,16,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, minY); ctx.lineTo(cx, camera.y - 20); ctx.stroke();
  }

  // Body — flat bold fill, darker lower half for a touch of weight.
  trace(); ctx.fillStyle = st.col; ctx.fill();
  ctx.save(); trace(); ctx.clip();
  ctx.fillStyle = _neoShade(st.col, -0.22);
  ctx.fillRect(minX - 2, cy, (maxX - minX) + 4, (maxY - cy) + 4);
  ctx.restore();

  // Matte keyline.
  trace(); ctx.strokeStyle = _neoShade(st.col, -0.42); ctx.lineWidth = 3; ctx.stroke();

  // Springy "pigment" slab — bright inner keyline + a glossy corner sheen.
  if (st.bouncy) {
    trace(); ctx.strokeStyle = _neoShade(st.col, 0.55); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save(); trace(); ctx.clip();
    const gx = minX + (maxX - minX) * 0.34, gy = minY + (maxY - minY) * 0.28;
    const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, (maxX - minX) * 0.55 + 8);
    g.addColorStop(0, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
    ctx.restore();
  }
  return true;
}
