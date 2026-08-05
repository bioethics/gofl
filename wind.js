// ── WIND ─────────────────────────────────────────────────────────────
// The Windward course's headline mechanic: a left→right mountain gale whose
// strength WAXES AND WANES over time, shoving every airborne shot off line.
// Reading the gusts — waiting out a lull, or aiming into a swell — is the game.
//
// Only armed on levels that ship `windyMountain: true` (see makeWindwardLevel
// in levels.js); every function below no-ops on any other course, so this file
// is inert until you tee off on Windward.
//
// HOW IT PLAYS — a ball in flight gets a steady horizontal push. The push is:
//   • scaled by the live GUST envelope (a sum of slow/medium/fast sines, so it
//     swells and dies on its own rhythm — big swells you can plan around, with
//     surface flutter on top),
//   • scaled by HEIGHT (a boundary layer: near the ground the wind barely
//     stirs the ball; loft a shot up into the gale and it sails away),
//   • scaled by inverse BALL WEIGHT (a beach ball flies, a lead ball shrugs) —
//     matching how the game's fans already treat weight.
//
// FOUR REDUNDANT TELLS so you always know what the wind is doing: a top-centre
// WINDSOCK (droops in a lull, stands straight out in a gale), a strength BAR,
// blowing STREAKS across the whole scene (denser/faster the harder it blows),
// and a rising/falling HUM (see SFX.setWindHum). Distant parallax peaks set the
// alpine stage behind it all.
//
// ── ALL TUNING LIVES IN THIS ONE BLOCK — nudge freely. ───────────────
const WIND = {
  // ── Strength ─────────────────────────────────────────────────────
  baseAccel:     0.075, // px/tick² horizontal push at FULL gust AND full height
  gustFloor:     0.12,  // push as a fraction of baseAccel at the calmest lull (0..1)
  dir:           1,     // base direction: +1 = left→right, −1 = right→left
  allowReverse:  true,  // let the wind reverse on a slow cycle (see dirPeriod)
  dirPeriod:     90,    // seconds per full reversal cycle — 45 s each way

  // ── Gusting (the wax & wane) — three layered sine waves, periods in seconds ─
  slowPeriod:    22.0,  // the big swells — longer for more gradual ramps (was 13 s)
  medPeriod:     8.5,   // mid surges (was 4.7 s)
  fastPeriod:    3.0,   // surface flutter (was 1.3 s)
  slowW:         0.70,  // envelope weights — should sum to ~1
  medW:          0.24,
  fastW:         0.06,

  // ── How the wind grabs the ball ──────────────────────────────────
  boundaryLayer: 130,   // px above local ground over which the push ramps to full
  groundFactor:  0.18,  // fraction of the push felt right at ground level (0..1)
  weightScaled:  true,  // lighter balls blow around more (matches the fans)

  // ── Audio ────────────────────────────────────────────────────────
  hum:           true,  // continuous wind drone whose volume tracks the gust
  gustWhoosh:    true,  // one-shot whoosh as a strong gust crests
  gustThresh:    0.82,  // envelope must rise past this to trigger a whoosh

  // ── Visuals ──────────────────────────────────────────────────────
  streaks:       true,  // blowing spindrift streaks across the scene
  streakMax:     90,    // streak count at full gale
  streakMin:     14,    // streak count in a dead lull (a few always drift)
  streakSpeed:   12,    // px/frame base scroll speed at full gust
  backdrop:      true,  // parallax mountain silhouettes behind the world
  hud:           true,  // the top-centre windsock + strength gauge
};

// ── Live field state (read by physics, audio, streaks, HUD) ──────────
const windField = { env: 0, strength: WIND.gustFloor, accel: 0, dir: 1 };
let _windT    = 0;     // seconds since this level loaded (drives the gust phase)
let _prevEnv  = 0;     // last tick's envelope (for rising-edge whoosh detection)
const _streaks = [];   // screen-space spindrift: { x, y, len, vel, alpha, w }

function _windActive() {
  return typeof currentLevel !== 'undefined' && currentLevel && currentLevel.windyMountain;
}

// The 0..1 gust envelope: a weighted sum of three out-of-phase sines. Never
// quite reaches 0 or 1 (the layers rarely align), so the wind always feels
// alive — mostly mid-strength, occasionally a real gale, occasionally a calm.
function _gustEnv() {
  const TAU = Math.PI * 2;
  const e1 = 0.5 + 0.5 * Math.sin(_windT * (TAU / WIND.slowPeriod));
  const e2 = 0.5 + 0.5 * Math.sin(_windT * (TAU / WIND.medPeriod) + 1.7);
  const e3 = 0.5 + 0.5 * Math.sin(_windT * (TAU / WIND.fastPeriod) + 4.2);
  return e1 * WIND.slowW + e2 * WIND.medW + e3 * WIND.fastW;
}

// Re-anchor the gust clock + clear streaks. Called from loadLevel so each run of
// the course opens on its own fresh gust rhythm.
function windReset() {
  _windT = 0;
  _prevEnv = 0;
  _streaks.length = 0;
  windField.env = 0;
  windField.strength = WIND.gustFloor;
  windField.accel = 0;
  windField.dir = WIND.dir;
  if (typeof SFX !== 'undefined' && SFX.setWindHum) SFX.setWindHum(0);
}

// ── PHYSICS — advance the gust, push the ball, drive streaks + audio ──
function windTick() {
  if (!_windActive()) { _silenceHum(); return; }
  // Frozen while a menu/shop is up (mirrors the fan hum behaviour).
  if (typeof game !== 'undefined' && game.menuOpen) { _silenceHum(); return; }

  _windT += 1 / 60;                        // physics runs at a fixed 60 Hz
  const env = _gustEnv();                  // 0..1 raw magnitude

  // Direction: a slow sine cycle (dirPeriod) lets the wind reverse naturally.
  // The effective magnitude is scaled by |dirFactor| so strength dips near zero
  // through the reversal — the wind drops before switching, which feels right.
  let liveDir = WIND.dir;
  let effectiveEnv = env;
  if (WIND.allowReverse) {
    const dirFactor = Math.cos(_windT * (Math.PI * 2 / WIND.dirPeriod));
    liveDir = dirFactor >= 0 ? WIND.dir : -WIND.dir;
    effectiveEnv = env * Math.abs(dirFactor);
  }

  const strength = WIND.gustFloor + (1 - WIND.gustFloor) * effectiveEnv;
  const accel    = WIND.baseAccel * strength * liveDir;
  windField.env      = effectiveEnv;
  windField.dir      = liveDir;
  windField.strength = strength;
  windField.accel    = accel;

  // Push a ball that's actually in play — airborne or rolling, not held, aiming,
  // sinking, or mid-respawn. The height factor means a lofted ball catches the
  // full gale while a grounded one barely feels it.
  const inPlay = typeof ball !== 'undefined' && ball && !ball.resting
    && !(typeof aiming !== 'undefined' && aiming)
    && !(typeof holeAnim !== 'undefined' && holeAnim.state)
    && !(typeof teState !== 'undefined' && teState.active)
    && !(typeof waterRespawn !== 'undefined' && waterRespawn.pending);
  if (inPlay) {
    const gy = terrainYAt(ball.x);
    const h  = Math.max(0, gy - ball.y);   // px above the local ground
    const hf = WIND.groundFactor + (1 - WIND.groundFactor) * Math.min(1, h / WIND.boundaryLayer);
    let push = accel * hf;
    if (WIND.weightScaled && typeof ballStat === 'function') {
      push /= ballStat(selectedBall, 'weight');
    }
    ball.vx += push;
  }

  _updateStreaks();

  // Audio: drone tracks strength; a whoosh fires on the rising edge of a crest.
  if (typeof SFX !== 'undefined') {
    if (WIND.hum && SFX.setWindHum) SFX.setWindHum(strength);
    if (WIND.gustWhoosh && SFX.play && env >= WIND.gustThresh && _prevEnv < WIND.gustThresh) {
      SFX.play('windGust', { gain: 0.35 + (env - WIND.gustThresh) * 1.6, rate: 0.9 + Math.random() * 0.2 });
    }
  }
  _prevEnv = env;
}

function _silenceHum() {
  if (typeof SFX !== 'undefined' && SFX.setWindHum) SFX.setWindHum(0);
}

// ── STREAKS — screen-space spindrift, count/speed tied to the gust ───
function _newStreak(spread) {
  const len = 30 + Math.random() * 90;
  return {
    x: spread ? Math.random() * W
              : (windField.dir > 0 ? -len - Math.random() * 60 : W + Math.random() * 60),
    y: Math.random() * H * 0.92,
    len,
    vel: 0.6 + Math.random() * 0.9,        // per-streak speed multiplier
    alpha: 0.05 + Math.random() * 0.11,
    w: 1 + Math.random() * 1.6,
  };
}
function _recycleStreak(s) {
  Object.assign(s, _newStreak(false));
}
function _updateStreaks() {
  if (!WIND.streaks) return;
  const target = Math.round(WIND.streakMin + (WIND.streakMax - WIND.streakMin) * windField.strength);
  while (_streaks.length < target) _streaks.push(_newStreak(true));
  const sp = WIND.streakSpeed * (0.35 + windField.strength) * windField.dir;
  for (let i = _streaks.length - 1; i >= 0; i--) {
    const s = _streaks[i];
    s.x += sp * s.vel;
    const gone = windField.dir > 0 ? (s.x - s.len > W + 40) : (s.x + s.len < -40);
    if (gone) {
      if (_streaks.length > target) { _streaks.splice(i, 1); continue; } // shed extras on exit
      _recycleStreak(s);                                                 // else loop it back round
    }
  }
}

// ── DRAW: parallax mountain backdrop (called inside the world transform,
// before clouds, so peaks sit behind the clouds and the terrain) ────────
function _hash(k, seed) {
  const x = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function _peakLayer(p, peakH, period, rgb, alpha, seed) {
  const daylight = (typeof dayNightDaylight === 'function') ? dayNightDaylight() : 1;
  const dk = 0.4 + 0.6 * daylight;          // darken the range at night
  const col = `rgb(${Math.round(rgb[0]*dk)}, ${Math.round(rgb[1]*dk)}, ${Math.round(rgb[2]*dk)})`;
  const baseScreenY = H * 0.66;             // horizon line (screen fraction)
  const worldBaseY  = camera.y + baseScreenY;
  const scroll = camera.x * p;              // how far this layer has parallaxed
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(camera.x - 60, worldBaseY + 600);
  const startK = Math.floor((scroll - 120) / period);
  const endK   = Math.ceil((scroll + W + 120) / period);
  for (let k = startK; k <= endK; k++) {
    const sx = k * period - scroll;          // screen x of this crest
    const worldX = camera.x + sx;
    const hh = peakH * (0.55 + 0.45 * _hash(k, seed));
    ctx.lineTo(worldX - period * 0.5, worldBaseY);   // valley
    ctx.lineTo(worldX, worldBaseY - hh);             // crest
  }
  ctx.lineTo(camera.x + W + 60, worldBaseY + 600);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
function drawWindBackdrop() {
  if (!_windActive() || !WIND.backdrop) return;
  if (typeof game !== 'undefined' && game.menuOpen) return;
  _peakLayer(0.16, 230, 540, [126, 138, 147], 0.55, 9001); // far, hazy
  _peakLayer(0.30, 168, 430, [ 95, 107, 117], 0.80, 4002); // near, darker
}

// ── DRAW: blowing streaks (screen space, after the world is rendered) ──
function drawWindStreaks() {
  if (!_windActive() || !WIND.streaks) return;
  if (typeof game !== 'undefined' && game.menuOpen) return;
  ctx.save();
  ctx.lineCap = 'round';
  const bright = 0.5 + windField.strength;
  for (const s of _streaks) {
    const a = Math.min(0.4, s.alpha * bright);
    ctx.strokeStyle = `rgba(228, 238, 246, ${a.toFixed(3)})`;
    ctx.lineWidth = s.w;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - windField.dir * s.len, s.y);   // tail trails upwind
    ctx.stroke();
  }
  ctx.restore();
}

// ── DRAW: direction + strength gauge (screen space, top centre) ──────
// Bipolar bar: centre = dead still, fills toward the active wind direction.
// ◀ ·····|·····▶  ← arrows dim/brighten to show which way it's blowing.
function drawWindHud() {
  if (!_windActive() || !WIND.hud) return;
  if (typeof game !== 'undefined' && game.menuOpen) return;
  const strength = windField.strength;
  const norm = Math.max(0, Math.min(1, (strength - WIND.gustFloor) / (1 - WIND.gustFloor)));
  const dir  = windField.dir;   // +1 or −1

  const barW = 160, barH = 6;
  const barX = Math.round(W * 0.5 - barW / 2);
  const barY = 28;
  const midX = barX + barW / 2;

  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Label
  ctx.textAlign = 'center';
  ctx.font = '11px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = 'rgba(232, 240, 246, 0.82)';
  ctx.fillText('WIND', W * 0.5, barY - 5);

  // Track
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(barX, barY, barW, barH);

  // Bipolar fill — from centre outward in the live wind direction
  const fillLen = norm * barW / 2;
  const fillRGB = norm < 0.55 ? '120, 170, 200' : '214, 228, 238';
  ctx.fillStyle = `rgba(${fillRGB}, 0.92)`;
  if (dir > 0) {
    ctx.fillRect(midX, barY, fillLen, barH);
  } else {
    ctx.fillRect(midX - fillLen, barY, fillLen, barH);
  }

  // Quarter ticks on each half
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  for (const qx of [barX + barW * 0.25, barX + barW * 0.75]) {
    const rx = Math.round(qx) + 0.5;
    ctx.beginPath(); ctx.moveTo(rx, barY); ctx.lineTo(rx, barY + barH); ctx.stroke();
  }

  // Centre reference mark — brighter, slightly taller
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.5;
  const cx = Math.round(midX) + 0.5;
  ctx.beginPath(); ctx.moveTo(cx, barY - 1); ctx.lineTo(cx, barY + barH + 1); ctx.stroke();

  // Direction arrows — active side brighter
  ctx.font = '10px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.textBaseline = 'middle';
  const arrowY = barY + barH / 2;
  ctx.textAlign = 'right';
  ctx.fillStyle = `rgba(232, 240, 246, ${dir < 0 ? 0.90 : 0.22})`;
  ctx.fillText('◄', barX - 5, arrowY);
  ctx.textAlign = 'left';
  ctx.fillStyle = `rgba(232, 240, 246, ${dir > 0 ? 0.90 : 0.22})`;
  ctx.fillText('►', barX + barW + 5, arrowY);

  // Strength label below, centred
  const label = norm < 0.25 ? 'CALM' : norm < 0.55 ? 'BREEZE' : norm < 0.82 ? 'STRONG' : 'GALE';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.font = '10px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = 'rgba(232, 240, 246, 0.66)';
  ctx.fillText(label, W * 0.5, barY + 18);

  ctx.restore();
}

// ── DRAW: terrain-placed windsocks (world space, inside camera transform) ──
function drawWindsocksTerrain() {
  if (!_windActive()) return;
  if (typeof game !== 'undefined' && game.menuOpen) return;
  const spots = (typeof currentLevel !== 'undefined') && currentLevel && currentLevel.windsockSpots;
  if (!spots || !spots.length) return;

  const strength = windField.strength;
  const daylight = (typeof dayNightDaylight === 'function') ? dayNightDaylight() : 1;
  const dimA = 0.55 + 0.45 * daylight;

  const droop = (1 - strength) * 1.15;
  const ang   = windField.dir > 0 ? droop : Math.PI - droop;
  const cosA = Math.cos(ang), sinA = Math.sin(ang);
  const nx    = -sinA, ny = cosA;
  const poleH = 80;
  const segs = 4, rootR = 12, tipR = 4;

  ctx.save();
  for (let si = 0; si < spots.length; si++) {
    const spot = spots[si];
    const px = spot.x, py = spot.y;
    const poleTopY = py - poleH;

    // Pole
    ctx.strokeStyle = `rgba(175, 188, 198, ${(0.72 * dimA).toFixed(3)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, poleTopY); ctx.stroke();
    // Tip cap
    ctx.fillStyle = `rgba(210, 222, 230, ${(0.80 * dimA).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(px, poleTopY, 3.5, 0, Math.PI * 2); ctx.fill();

    // Animated cone — phase-staggered so adjacent socks don't flutter in sync
    const phase = si * 0.47;
    const len   = 44 + strength * 30 + Math.sin(_windT * 9 + phase) * 3.0 * strength;
    for (let k = 0; k < segs; k++) {
      const t0 = k / segs, t1 = (k + 1) / segs;
      const x0 = px + cosA * len * t0, y0 = poleTopY + sinA * len * t0;
      const x1 = px + cosA * len * t1, y1 = poleTopY + sinA * len * t1;
      const r0 = rootR + (tipR - rootR) * t0, r1 = rootR + (tipR - rootR) * t1;
      ctx.beginPath();
      ctx.moveTo(x0 + nx * r0, y0 + ny * r0);
      ctx.lineTo(x1 + nx * r1, y1 + ny * r1);
      ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
      ctx.lineTo(x0 - nx * r0, y0 - ny * r0);
      ctx.closePath();
      const a = (k % 2 === 0 ? 0.88 : 0.82) * dimA;
      ctx.fillStyle = k % 2 === 0
        ? `rgba(238, 245, 250, ${a.toFixed(3)})`
        : `rgba(92, 152, 182, ${a.toFixed(3)})`;
      ctx.fill();
    }
  }
  ctx.restore();
}

// Windward's void hazards are now real "void" liquid bodies (placed by
// makeWindwardLevel via applyLakesToLevel), handled by the engine's shared
// void-liquid code in game-physics.js (ballInVoidBelowSurface / checkVoidHazard)
// and drawn by drawVoid() in game-render.js — no bespoke cliff system needed.
