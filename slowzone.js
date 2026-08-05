// ── SLOW-MOTION FIELD ───────────────────────────────────────────────
// A placed rectangle the ball passes straight through (no collision) — while the
// ball is inside, the WHOLE simulation runs in slow motion. Like the enemies,
// kill boxes and turret, it's a brand-new object *type* (`type: 'slowzone'`,
// defined in objects.js): the prop pipelines (stepObjects / drawObjects /
// collision) only branch on box/circle/poly, so a slowzone-typed def falls
// straight through every one of them — riding the editor / save / load / undo
// machinery for free as a placeable object — while every scrap of its life
// happens right here.
//
// HOW THE SLOW-MO WORKS — physics runs on a fixed-timestep accumulator in the
// main loop() (game-render.js): each real frame banks `elapsed` ms and drains it
// in 16.67 ms ticks. We simply multiply that banked time by a < 1 factor while
// the ball is in a field, so FEWER physics ticks run per real second. Every tick
// is byte-for-byte identical — the trajectory is unchanged, it just plays back
// slower. "Same physics, just slower", exactly. loop() reads slowzonesUpdate()
// once per frame to get the current (eased) time scale.
//
// The field is drawn as a translucent time-bubble with a drift of glittering
// motes; entering it deepens the tint and sends a pulse ring through it.
//
// ── ALL TUNING LIVES IN THESE CONSTANTS — nudge freely. ──────────────
const SLOW_FACTOR        = 0.35;  // time scale while inside (0.35 = 35% speed)
const SLOW_EASE_IN       = 0.14;  // approach rate entering (per 16.7 ms; higher = snappier)
const SLOW_EASE_OUT      = 0.07;  // approach rate leaving (gentler ramp back to full speed)

// Cosmetics
const SLOW_TINT          = '96, 205, 255';  // field colour, rgb
const SLOW_FILL_ALPHA    = 0.10;  // base field fill opacity (ball outside)
const SLOW_FILL_ACTIVE   = 0.20;  // field fill opacity (ball inside)
const SLOW_EDGE_ALPHA    = 0.55;  // border opacity
const SLOW_MOTES_PER_10K = 6;     // glitter count per 10 000 px² of field area
const SLOW_MOTE_R        = 2.3;   // base mote radius (px)
const SLOW_MOTE_RISE     = 0.16;  // px/frame upward drift in the field's local frame
const SLOW_MOTE_WANDER   = 0.10;  // px/frame horizontal sine wander
const SLOW_DEF_W         = 160;   // default field size if a def omits w/h
const SLOW_DEF_H         = 120;

// Module state.
let _slowScale  = 1;   // current eased time scale (1 = full speed). Read by loop().
let _slowActive = false; // is the ball inside any field right now?
const slowPulses = [];   // expanding rings spawned on entry: { x, y, t, life, r }
let _slowWasInside = false;

const _isSlowDef = def => def && def.type === 'slowzone';

// Field half-extents (scaled) for a slowzone object.
function _slowHalf(obj, def) {
  const s = obj.scale ?? 1;
  return [((def.w || SLOW_DEF_W) * s) / 2, ((def.h || SLOW_DEF_H) * s) / 2];
}

// Is a world point inside this (possibly rotated) field?
function _slowContains(obj, def, px, py) {
  const [hw, hh] = _slowHalf(obj, def);
  const a = -(obj.angle || 0);
  const dx = px - obj.x, dy = py - obj.y;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= hw && Math.abs(ly) <= hh;
}

// Lazily build the drifting motes for a field (stored on the object so they
// persist with it; rebuilt if the field is rescaled). Local coords in [-hw,hw]×[-hh,hh].
function _slowMotes(obj, def) {
  const [hw, hh] = _slowHalf(obj, def);
  const want = Math.max(6, Math.round((hw * 2 * hh * 2) / 10000 * SLOW_MOTES_PER_10K));
  if (obj._sz && obj._sz.n === want && obj._sz.hw === hw && obj._sz.hh === hh) return obj._sz.motes;
  const motes = [];
  for (let i = 0; i < want; i++) {
    motes.push({
      x: (Math.random() * 2 - 1) * hw,
      y: (Math.random() * 2 - 1) * hh,
      ph: Math.random() * Math.PI * 2,       // twinkle / wander phase
      sp: 0.6 + Math.random() * 0.8,         // per-mote speed scale
      r:  SLOW_MOTE_R * (0.6 + Math.random() * 0.9),
    });
  }
  obj._sz = { motes, n: want, hw, hh };
  return motes;
}

// Clear transient slow-mo state (called on level load).
function slowzonesReset() {
  _slowScale = 1;
  _slowActive = false;
  _slowWasInside = false;
  slowPulses.length = 0;
}

// ── PER-FRAME UPDATE — called once from loop() with the real frame delta (ms).
// Returns the current eased time scale for the accumulator. Also advances motes
// and pulses (in REAL time, so the field keeps shimmering even while the sim it
// contains is crawling — that contrast sells the bubble).
function slowzonesUpdate(frameMs) {
  const dtN = Math.max(0.001, Math.min(4, (frameMs || 16.67) / 16.67)); // frames elapsed

  // Decide the target scale: slow only during live play (not menus/editor) when
  // the ball is inside a field.
  let target = 1;
  let inside = false;
  const paused = (typeof game !== 'undefined' && game.menuOpen) ||
                 (typeof teState !== 'undefined' && teState.active);
  if (!paused && typeof currentLevel !== 'undefined' && currentLevel &&
      typeof placedObjects !== 'undefined' && typeof ball !== 'undefined') {
    for (const obj of placedObjects) {
      const def = objDef(obj);
      if (!_isSlowDef(def)) continue;
      _slowMotes(obj, def);                   // keep motes alive/sized
      if (_slowContains(obj, def, ball.x, ball.y)) { inside = true; break; }
    }
    if (inside) target = SLOW_FACTOR;
  }
  _slowActive = inside;

  // Entry pulse: a ring through every field the moment the ball crosses in.
  if (inside && !_slowWasInside && !paused) {
    for (const obj of placedObjects) {
      const def = objDef(obj);
      if (_isSlowDef(def) && _slowContains(obj, def, ball.x, ball.y)) {
        const [hw, hh] = _slowHalf(obj, def);
        slowPulses.push({ x: obj.x, y: obj.y, t: 0, life: 32, r: Math.hypot(hw, hh) });
      }
    }
  }
  _slowWasInside = inside;

  // Ease the scale toward the target (frame-rate independent).
  const rate = (target < _slowScale ? SLOW_EASE_IN : SLOW_EASE_OUT);
  _slowScale += (target - _slowScale) * Math.min(1, rate * dtN);
  if (Math.abs(_slowScale - target) < 0.002) _slowScale = target;

  // Advance motes in real time so the field always glitters.
  if (typeof placedObjects !== 'undefined') {
    for (const obj of placedObjects) {
      const def = objDef(obj);
      if (!_isSlowDef(def) || !obj._sz) continue;
      const [hw, hh] = _slowHalf(obj, def);
      for (const m of obj._sz.motes) {
        m.ph += 0.05 * m.sp * dtN;
        m.y  -= SLOW_MOTE_RISE * m.sp * dtN;
        m.x  += Math.sin(m.ph) * SLOW_MOTE_WANDER * dtN;
        if (m.y < -hh) { m.y = hh; m.x = (Math.random() * 2 - 1) * hw; }  // wrap to the bottom
        if (m.x < -hw) m.x = hw; else if (m.x > hw) m.x = -hw;
      }
    }
  }

  // Age the entry pulses.
  for (let i = slowPulses.length - 1; i >= 0; i--) {
    if ((slowPulses[i].t += dtN) > slowPulses[i].life) slowPulses.splice(i, 1);
  }

  return _slowScale;
}

// ── DRAW — terrain layer (after turrets, before the ball), so the ball reads as
// travelling through the bubble. No-op when none are placed.
function drawSlowZones() {
  if (typeof currentLevel === 'undefined' || !currentLevel) return;
  if (typeof placedObjects === 'undefined') return;
  const editing = (typeof teState !== 'undefined' && teState.active);
  const camL = camera.x - 200, camR = camera.x + W + 200;

  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!_isSlowDef(def)) continue;
    if (obj.x < camL || obj.x > camR) continue;
    _drawOneSlowZone(obj, def, editing);
  }

  // Entry pulses, in world space (independent of any single field's transform).
  for (const p of slowPulses) {
    const k = p.t / p.life;            // 0 → 1
    const inv = 1 - k;
    ctx.save();
    ctx.globalAlpha = inv * 0.6;
    ctx.strokeStyle = `rgba(${SLOW_TINT}, 1)`;
    ctx.lineWidth = 3 * inv + 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * k, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function _drawOneSlowZone(obj, def, editing) {
  const [hw, hh] = _slowHalf(obj, def);
  const tint = SLOW_TINT;
  // While the ball is inside, deepen the tint and breathe a gentle pulse.
  const active = _slowActive && _slowContains(obj, def, ball.x, ball.y);
  const pulse  = active ? 0.5 + 0.5 * Math.sin(performance.now() * 0.006) : 0;
  const fillA  = (active ? SLOW_FILL_ACTIVE : SLOW_FILL_ALPHA) + pulse * 0.05;

  ctx.save();
  ctx.translate(obj.x, obj.y);
  ctx.rotate(obj.angle || 0);

  // Soft radial fill — brighter in the middle, fading to the rim.
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.hypot(hw, hh));
  g.addColorStop(0, `rgba(${tint}, ${(fillA * 1.4).toFixed(3)})`);
  g.addColorStop(1, `rgba(${tint}, ${(fillA * 0.4).toFixed(3)})`);
  ctx.fillStyle = g;
  if (ctx.roundRect) {
    ctx.beginPath(); ctx.roundRect(-hw, -hh, hw * 2, hh * 2, Math.min(18, hw * 0.4)); ctx.fill();
  } else {
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
  }

  // Border — dashed, slowly marching (an "active field" tell).
  ctx.strokeStyle = `rgba(${tint}, ${(SLOW_EDGE_ALPHA * (active ? 1 : 0.7)).toFixed(3)})`;
  ctx.lineWidth = active ? 2.5 : 1.8;
  ctx.setLineDash([7, 6]);
  ctx.lineDashOffset = -(performance.now() * 0.02);
  if (ctx.roundRect) {
    ctx.beginPath(); ctx.roundRect(-hw, -hh, hw * 2, hh * 2, Math.min(18, hw * 0.4)); ctx.stroke();
  } else {
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
  }
  ctx.setLineDash([]);

  // Glittering motes.
  const motes = _slowMotes(obj, def);
  for (const m of motes) {
    const tw = 0.5 + 0.5 * Math.sin(m.ph * 2);          // twinkle 0..1
    const a  = (active ? 0.9 : 0.6) * tw;
    const rr = m.r * (0.7 + 0.5 * tw) * (active ? 1.25 : 1);
    // glow
    ctx.beginPath();
    ctx.fillStyle = `rgba(${tint}, ${(a * 0.4).toFixed(3)})`;
    ctx.arc(m.x, m.y, rr * 2.4, 0, Math.PI * 2);
    ctx.fill();
    // core
    ctx.beginPath();
    ctx.fillStyle = `rgba(220, 245, 255, ${a.toFixed(3)})`;
    ctx.arc(m.x, m.y, rr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
