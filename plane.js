// ── TEE GLIDER (paper plane) ─────────────────────────────────────────
// A shop-bought ruby exotic that RELOCATES YOUR TEE. After buying it you're
// dropped at the tee and must launch it (press Z — see fireArmedExotic). Steer
// with the arrow keys: LEFT/RIGHT rotate the nose; HOLD UP for a forward boost.
// There's no engine otherwise — it's a glider. Point the nose down to build
// speed, pull up to spend it on altitude. The boost ramps the dart toward insane
// speeds, but the faster it goes the more it fights you: past its comfortable
// cruise speed it starts choosing its own increasingly wild headings that you
// have to correct for. The paper also softens with time — steering gets mushier
// and the nose wanders — and when the fold finally gives out it flutters down
// dead-stick. Wherever it touches down on dry land becomes the new tee-off spot
// (setTeePoint re-carves the flat shelf + launch mat there). Ditch it in water or
// lava and the plane is lost — the tee stays put.
//
// ── TUNING ───────────────────────────────────────────────────────────
// Every flight-feel number lives in this one PLANE object. Tweak it here, or —
// far easier — open the live tuning panel in-game (press the ` backtick key, or
// the editor bar's "✈ glider" button): drag the sliders while flying, then hit
// "copy settings" to grab a PLANE block you can paste back over this one.
const PLANE = {
  initSpeed:     9.5,             // launch speed
  launchAngle:   -Math.PI / 3.2,  // up-and-forward (screen y is down)
  turn:          0.052,  // rad/tick steering with fresh paper
  turnFloor:     0.35,   // fraction of turn left as stability → 0 (mushy)
  wobble:        0.05,   // max random nose-wander (rad/tick) from paper softening
  gravity:       0.12,   // own gravity per tick — the energy source for every glide
  align:         0.12,   // how hard the dart re-aligns its velocity with the nose per
                         // tick. This is the "lift": it converts gravity-fall into
                         // forward carry, so a trimmed nose gives a long shallow glide.
  drag:          0.998,  // paper, but a well-folded dart
  maxSpeed:      16,     // comfortable cruise cap — overspeed past this breeds instability
  boostAccel:    0.55,   // forward thrust per tick while UP held
  boostMaxSpeed: 42,     // absolute speed ceiling (only reachable on boost / steep dives)
  wanderJerk:    0.012,  // how sharply the overspeed heading jitter varies frame-to-frame
  wanderBias:    0.009,  // net downward nose-pressure per tick at full overspeed (nose-dive tendency)
  wanderDamp:    0.90,   // 0–1: higher = the wander sweeps in longer, smoother veers
  stallSpeed:    3.0,    // below this the nose starts dropping on its own
  noseDrop:      0.05,   // max stall nose-drop rate (rad/tick)
  life:          60 * 8, // ~8 s before the fold gives out entirely
  flutterSink:   1.6,    // dead-stick sink speed
  camHold:       55,     // ~0.9 s linger on the freshly planted tee
};

// Live-tuning panel slider spec: [PLANE key, min, max, step]. Add a row here and
// the slider appears automatically; the copy-settings button always exports the
// full PLANE object regardless.
const PLANE_TUNE = [
  ['initSpeed',     4,     20,    0.5],
  ['turn',          0.01,  0.12,  0.002],
  ['turnFloor',     0,     1,     0.05],
  ['wobble',        0,     0.2,   0.005],
  ['gravity',       0,     0.4,   0.005],
  ['align',         0.02,  0.4,   0.005],
  ['drag',          0.985, 1,     0.001],
  ['maxSpeed',      8,     30,    1],
  ['boostAccel',    0,     2,     0.05],
  ['boostMaxSpeed', 16,    70,    1],
  ['wanderJerk',    0,     0.05,  0.002],
  ['wanderBias',    0,     0.04,  0.001],
  ['wanderDamp',    0.7,   0.99,  0.01],
  ['stallSpeed',    0,     8,     0.25],
  ['noseDrop',      0,     0.2,   0.005],
  ['life',          120,   1200,  30],
  ['flutterSink',   0.5,   4,     0.1],
];

// Active glider (null when none): { x, y, vx, vy, angle, speed, life, dead, ... }.
let plane = null;
// Steering input — set by the key listeners below, read each tick.
const planeKeys = { left: false, right: false, boost: false };
// After landing the camera lingers on the new tee before easing back to the ball.
const planeCamHold = { timer: 0, x: 0, y: 0 };
// "Tee planted" celebration ring + label at the landing spot.
const planeTeeFlash = { timer: 0, x: 0, y: 0 };
const PLANE_TEE_FLASH_TICKS = 48;
// True while the live tuning panel is open — lets you free-launch with P (no
// purchase needed) and makes those flights non-destructive (the tee doesn't move).
let planeTuneOpen = false;

// Fire whatever exotic the shop armed (called by the compulsory-launch Z handler
// in game-physics.js). Missiles and gliders share the one launch key now.
function fireArmedExotic() {
  if (game.armedExotic === 'missile' && typeof missileLaunch === 'function') missileLaunch();
  else if (game.armedExotic === 'glider') planeLaunch();
}

// Launch from the resting ball. In normal play this only fires the exotic you
// bought (game.armedExotic === 'glider'); in infinite mode or with the tuning
// panel open it's a free, repeatable, non-destructive test launch.
function planeLaunch() {
  if (plane) return;
  if (typeof missile !== 'undefined' && missile) return; // one aircraft at a time
  if (!currentLevel || game.menuOpen || (typeof teState !== 'undefined' && teState.active)) return;
  if (!ball.resting) return;
  const freeLaunch = game.infinite || planeTuneOpen;
  if (!freeLaunch && game.armedExotic !== 'glider') return;
  const a = PLANE.launchAngle;
  plane = {
    x: ball.x,
    y: ball.y - ball.radius - 6,
    angle: a,
    speed: PLANE.initSpeed,
    vx: Math.cos(a) * PLANE.initSpeed,
    vy: Math.sin(a) * PLANE.initSpeed,
    life: PLANE.life,
    dead: false,    // fold gave out: no steering, flutters straight down
    flutter: 0,     // dead-stick rocking phase
    wander: 0,      // overspeed heading drift accumulator
    // A tuning-panel test flight doesn't move your tee — fire away freely.
    tuneFlight: !game.armedExotic && freeLaunch,
    trail: [],
  };
  SFX.play('flap', { gain: 0.5, rate: 1.5 });
}

// Shortest-path angular difference a → b, in (-π, π].
function _planeAngDiff(a, b) {
  const d = b - a;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

function planeTick() {
  if (!plane) return;
  // Freeze (don't advance) if the game is paused into a menu or the editor.
  if (game.menuOpen || (typeof teState !== 'undefined' && teState.active)) return;

  if (!plane.dead) {
    const stab = plane.life / PLANE.life; // 1 fresh → 0 worn out
    // Steering bite fades as the paper softens…
    const turn = PLANE.turn * (PLANE.turnFloor + (1 - PLANE.turnFloor) * stab);
    if (planeKeys.left)  plane.angle -= turn;
    if (planeKeys.right) plane.angle += turn;
    // …and the nose wanders more and more on its own as the paper ages.
    plane.angle += (Math.random() - 0.5) * 2 * PLANE.wobble * (1 - stab);

    // Speed instability — past the comfortable cruise speed the dart develops a
    // mind of its own, swinging its nose onto wild headings you have to fight.
    // A damped random-walk (not white noise) so it sweeps rather than jitters,
    // and it scales from 0 at cruise speed to full at the boost ceiling. Uses
    // last tick's cached speed; the one-frame lag is imperceptible.
    const over = Math.max(0, (plane.speed - PLANE.maxSpeed) /
                              Math.max(1, PLANE.boostMaxSpeed - PLANE.maxSpeed));
    if (over > 0) {
      // Bias toward nose-down (positive angle = screen-down) so boosting threatens
      // a dive you must pull out of; random jerk adds unpredictability on top.
      const jerk = PLANE.wanderBias + (Math.random() - 0.5) * PLANE.wanderJerk;
      plane.wander = (plane.wander + jerk) * PLANE.wanderDamp;
      plane.angle += plane.wander * over;
    } else {
      plane.wander *= 0.5; // settle quickly once back under cruise speed
    }

    // Stall: too slow to fly — the nose eases down (shortest way round) until
    // the resulting dive restores speed. Analog, so it's gentle near the edge.
    if (plane.speed < PLANE.stallSpeed) {
      const sev = 1 - plane.speed / PLANE.stallSpeed; // 0 mild → 1 hard stall
      plane.angle += _planeAngDiff(plane.angle, Math.PI / 2) * PLANE.noseDrop * sev;
    }

    // Glide model: gravity feeds energy in, and the dart re-aligns its velocity
    // with the nose each tick (align) — converting fall into forward carry.
    // Holding UP adds raw forward thrust (the boost), pushing speed toward the
    // boost ceiling; everything else (dive accel, zoom-climb) stays emergent.
    plane.vy += PLANE.gravity;
    let velAng = Math.atan2(plane.vy, plane.vx);
    let sp     = Math.hypot(plane.vx, plane.vy) * PLANE.drag;
    if (planeKeys.boost) sp += PLANE.boostAccel;
    sp = Math.min(sp, PLANE.boostMaxSpeed);
    velAng += _planeAngDiff(velAng, plane.angle) * PLANE.align;
    plane.vx = Math.cos(velAng) * sp;
    plane.vy = Math.sin(velAng) * sp;
    plane.speed = sp; // cached for the stall + instability checks and the draw

    if (--plane.life <= 0) {
      plane.dead = true;
      SFX.play('lost', { gain: 0.25, rate: 1.5 });
    }
  } else {
    // Dead stick: rock side to side and sink — it lands wherever this drifts.
    plane.flutter += 0.16;
    plane.vx = Math.sin(plane.flutter) * 1.3;
    plane.vy = PLANE.flutterSink;
    plane.angle = Math.PI / 2 + Math.sin(plane.flutter) * 1.0;
  }

  plane.x += plane.vx;
  plane.y += plane.vy;

  plane.trail.push([plane.x, plane.y]);
  if (plane.trail.length > 20) plane.trail.shift();

  // Course walls: the tee can't leave the playfield, so reflect the heading.
  if (plane.x < -150)              { plane.x = -150;              plane.angle = Math.PI - plane.angle; }
  if (plane.x > WORLD_WIDTH + 150) { plane.x = WORLD_WIDTH + 150; plane.angle = Math.PI - plane.angle; }

  // Splashdown: water/lava surface contact loses the plane — tee stays put.
  for (const w of waterBodies) {
    if (plane.x >= w.xMin && plane.x <= w.xMax && plane.y >= w.y - 2) {
      return planeDitch(w);
    }
  }

  // Touchdown on terrain — wherever it meets the ground IS the landing.
  const groundY = terrainYAt(plane.x);
  if (groundY < Infinity && plane.y + 3 >= groundY) {
    return planeLand(plane.x);
  }

  // Cave ceiling: a paper nose-bonk kills the fold — it flutters down from here.
  const ceilY = (typeof _missileCeilingY === 'function') ? _missileCeilingY(plane.x) : null;
  if (ceilY !== null && plane.y - 3 <= ceilY && !plane.dead) {
    plane.y = ceilY + 4;
    plane.dead = true;
    plane.life = 0;
    SFX.play('thunk', { gain: 0.3, rate: 1.4 });
  }

  // Fell out of the world somehow — just lose it (tee stays put).
  if (plane.y > 200000) { game.armedExotic = null; plane = null; }
}

// Soggy paper: splash, linger briefly, no tee move. The bought exotic is spent.
function planeDitch(w) {
  if (typeof spawnSplash === 'function') spawnSplash(plane.x, w.y);
  SFX.play('splash', { gain: 0.45 });
  planeCamHold.x = plane.x;
  planeCamHold.y = w.y;
  planeCamHold.timer = Math.round(PLANE.camHold * 0.7);
  if (game.armedExotic === 'glider') game.armedExotic = null; // consumed
  plane = null;
}

// Dry-land touchdown: replant the tee here (unless this was a tuning-panel test
// flight, which leaves the tee alone). setTeePoint clamps into the playfield,
// nudges clear of any cup, and re-carves the flat shelf + mat.
function planeLand(lx) {
  if (plane.tuneFlight) {
    // Non-destructive test landing — just flash where it touched down.
    planeTeeFlash.x = lx;
    planeTeeFlash.y = terrainYAt(lx);
    planeTeeFlash.timer = PLANE_TEE_FLASH_TICKS;
    planeCamHold.x = lx;
    planeCamHold.y = planeTeeFlash.y;
    planeCamHold.timer = PLANE.camHold;
    SFX.play('reward', { gain: 0.4 });
    plane = null;
    return;
  }
  const tx = setTeePoint(lx);
  planeTeeFlash.x = tx;
  planeTeeFlash.y = teePoint.y;
  planeTeeFlash.timer = PLANE_TEE_FLASH_TICKS;
  planeCamHold.x = tx;
  planeCamHold.y = teePoint.y;
  planeCamHold.timer = PLANE.camHold;
  // Respawn the player ball on the freshly planted tee straight away, so you carry
  // on from where the glider touched down rather than from the old launch spot. The
  // water-hazard anchor follows too, so a splash on the next shot returns you here.
  ball.x = tx;
  ball.y = terrainYAt(tx) - ball.radius;
  ball.vx = 0; ball.vy = 0;
  ball.spin = 0; ball.angle = 0;
  ball.resting = true;
  if (typeof _lastRestX !== 'undefined') { _lastRestX = ball.x; _lastRestY = ball.y; }
  if (game.armedExotic === 'glider') game.armedExotic = null; // consumed
  SFX.play('reward', { gain: 0.5 });
  plane = null;
}

// --- DRAW ---
function drawPlane() {
  if (!plane) return;
  const over = plane.dead ? 0 : Math.max(0, Math.min(1,
    (plane.speed - PLANE.maxSpeed) / Math.max(1, PLANE.boostMaxSpeed - PLANE.maxSpeed)));

  // Faint paper-trail — brighter/longer while boosting, tinged red at overspeed.
  if (plane.trail.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    const boost = planeKeys.boost && !plane.dead;
    for (let i = 1; i < plane.trail.length; i++) {
      const a = i / plane.trail.length;
      const g = Math.round(240 - over * 150);
      const b = Math.round(226 - over * 170);
      ctx.strokeStyle = `rgba(244, ${g}, ${b}, ${(a * (boost ? 0.55 : 0.35)).toFixed(3)})`;
      ctx.lineWidth = a * (boost ? 4.5 : 3);
      ctx.beginPath();
      ctx.moveTo(plane.trail[i - 1][0], plane.trail[i - 1][1]);
      ctx.lineTo(plane.trail[i][0], plane.trail[i][1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Paper dart, oriented along the nose. Two folded panels + a centre crease;
  // the lower panel is shaded so the fold reads at a glance.
  ctx.save();
  ctx.translate(plane.x, plane.y);
  ctx.rotate(plane.angle);

  // Boost flame licking off the tail while UP is held.
  if (planeKeys.boost && !plane.dead) {
    const fl = 10 + Math.random() * 10 + over * 14;
    ctx.beginPath();
    ctx.moveTo(-6, -3);
    ctx.lineTo(-6 - fl, 0);
    ctx.lineTo(-6, 3);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 150, 60, 0.85)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6, -1.6);
    ctx.lineTo(-6 - fl * 0.6, 0);
    ctx.lineTo(-6, 1.6);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 240, 180, 0.95)';
    ctx.fill();
  }

  ctx.lineWidth = 1;
  ctx.strokeStyle = '#8a8474';
  // Upper wing panel
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-10, -7);
  ctx.lineTo(-6, 0);
  ctx.closePath();
  // Paper whitens to a hot amber as it overspeeds, hinting at the rising danger.
  ctx.fillStyle = over > 0 ? `rgb(246, ${Math.round(242 - over * 90)}, ${Math.round(228 - over * 150)})` : '#f6f2e4';
  ctx.fill();
  ctx.stroke();
  // Lower wing panel — shaded
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-10, 7);
  ctx.lineTo(-6, 0);
  ctx.closePath();
  ctx.fillStyle = over > 0 ? `rgb(225, ${Math.round(214 - over * 80)}, ${Math.round(194 - over * 130)})` : '#ddd6c2';
  ctx.fill();
  ctx.stroke();
  // Centre crease
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-6, 0);
  ctx.strokeStyle = '#b0a890';
  ctx.stroke();
  ctx.restore();

  // --- Paper-condition arc (unrotated, world space) ---
  // Mirrors the missile's fuse hairline: shrinks and shifts white → amber → red
  // as the fold softens; a small red dot once it's dead-stick.
  const frac = plane.dead ? 0 : Math.max(0, plane.life / PLANE.life);
  const arcR = 14;
  ctx.save();
  if (plane.dead) {
    ctx.beginPath();
    ctx.arc(plane.x, plane.y - arcR - 5, 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(230,70,55,0.9)';
    ctx.fill();
  } else {
    const alpha = 0.55 + frac * 0.35;
    const r = frac > 0.5 ? 210 : frac > 0.25 ? 235 : 230;
    const g = frac > 0.5 ? 210 : frac > 0.25 ? 170 :  60;
    const b = frac > 0.5 ? 210 : frac > 0.25 ?  40 :  40;
    ctx.beginPath();
    ctx.arc(plane.x, plane.y, arcR, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.strokeStyle = `rgba(${r},${g},${b},${alpha.toFixed(2)})`;
    ctx.lineWidth   = 1.5;
    ctx.lineCap     = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

// "Tee planted" celebration — an expanding emerald ring + rising label at the
// landing spot. Drawn even after `plane` clears, so it plays out fully.
function drawPlaneEffects() {
  if (planeTeeFlash.timer <= 0) return;
  planeTeeFlash.timer--;
  const t = planeTeeFlash.timer / PLANE_TEE_FLASH_TICKS; // 1 → 0
  const grow = 1 - t;
  ctx.save();
  ctx.beginPath();
  ctx.arc(planeTeeFlash.x, planeTeeFlash.y, 8 + grow * 36, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(31, 138, 93, ${(t * 0.8).toFixed(3)})`;
  ctx.lineWidth = 2 + t * 2;
  ctx.stroke();
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(31, 138, 93, ${t.toFixed(3)})`;
  ctx.fillText('NEW TEE', planeTeeFlash.x, planeTeeFlash.y - 26 - grow * 14);
  ctx.textAlign = 'left';
  ctx.restore();
}

// Compulsory-launch prompt: a pulsing "PRESS Z TO …" banner above the resting
// ball, shown while an exotic is armed and not yet in the air.
function drawArmedExoticPrompt() {
  if (!game.armedExotic) return;
  if ((typeof missile !== 'undefined' && missile) || plane) return;
  if (!ball.resting) return;
  const label = game.armedExotic === 'missile' ? 'PRESS  Z  TO FIRE MISSILE'
                                               : 'PRESS  Z  TO LAUNCH GLIDER';
  // Just say what it does — no need to spell out the steering; you learn that flying.
  const sub   = game.armedExotic === 'missile' ? 'levels the terrain on impact'
                                               : 'flies on to replant your tee';
  const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 260);
  const x = ball.x, y = ball.y - ball.radius - 46 - 3 * Math.sin(performance.now() / 300);
  ctx.save();
  ctx.textAlign = 'center';
  // Backing plate for legibility over busy terrain.
  ctx.font = 'bold 15px ui-monospace, "SF Mono", Menlo, monospace';
  const w = ctx.measureText(label).width + 26;
  ctx.fillStyle = `rgba(28, 36, 24, ${(0.55 * pulse + 0.25).toFixed(2)})`;
  ctx.fillRect(x - w / 2, y - 17, w, 24);
  ctx.fillStyle = `rgba(247, 243, 232, ${(0.7 + 0.3 * pulse).toFixed(2)})`;
  ctx.fillText(label, x, y);
  ctx.font = '10px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = 'rgba(247, 243, 232, 0.6)';
  ctx.fillText(sub, x, y + 16);
  // A little arrow pointing down at the ball.
  ctx.fillStyle = `rgba(247, 243, 232, ${(0.5 + 0.5 * pulse).toFixed(2)})`;
  ctx.beginPath();
  ctx.moveTo(x - 5, y + 22);
  ctx.lineTo(x + 5, y + 22);
  ctx.lineTo(x, y + 29);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.restore();
}

// --- LIVE TUNING PANEL ---
// Built once, on first open. Mutates PLANE directly so changes take effect on the
// very next tick / launch. The copy button exports the whole PLANE object.
let _planeTuneBuilt = false;
function buildPlaneTuneOnce() {
  if (_planeTuneBuilt) return;
  const host = document.getElementById('plane-tweaks');
  if (!host) return;
  _planeTuneBuilt = true;

  let html = '<div class="pt-title">✈ glider tuning</div>';
  html += '<div class="pt-readout" id="pt-readout">speed —</div>';
  for (const [key, min, max, step] of PLANE_TUNE) {
    html += `<label class="pt-row"><span class="pt-name">${key}</span>` +
            `<input type="range" data-key="${key}" min="${min}" max="${max}" step="${step}" value="${PLANE[key]}">` +
            `<span class="pt-val" id="pt-val-${key}">${PLANE[key]}</span></label>`;
  }
  html += '<div class="pt-actions">' +
          '<button id="pt-launch">launch (P)</button>' +
          '<button id="pt-copy">copy settings</button>' +
          '<button id="pt-close">close</button></div>' +
          '<div class="pt-status" id="pt-status">drag a slider, then fly (P)</div>';
  host.innerHTML = html;

  host.querySelectorAll('input[type=range]').forEach(inp => {
    inp.addEventListener('input', () => {
      const k = inp.dataset.key;
      PLANE[k] = parseFloat(inp.value);
      const v = document.getElementById('pt-val-' + k);
      if (v) v.textContent = (Math.round(PLANE[k] * 1000) / 1000);
    });
  });
  document.getElementById('pt-launch').addEventListener('click', () => { planeLaunch(); });
  document.getElementById('pt-copy').addEventListener('click', copyPlaneSettings);
  document.getElementById('pt-close').addEventListener('click', () => togglePlaneTune(false));
}

function copyPlaneSettings() {
  const js = 'const PLANE = ' + JSON.stringify(PLANE, null, 2) + ';';
  const done = () => planeTuneStatus('copied — paste over PLANE in plane.js ✓');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(js).then(done).catch(() => prompt('Copy PLANE settings:', js));
  } else {
    prompt('Copy PLANE settings:', js);
  }
}

function planeTuneStatus(msg) {
  const el = document.getElementById('pt-status');
  if (el) el.textContent = msg;
}

function togglePlaneTune(force) {
  planeTuneOpen = (force === undefined) ? !planeTuneOpen : !!force;
  buildPlaneTuneOnce();
  const host = document.getElementById('plane-tweaks');
  if (host) host.style.display = planeTuneOpen ? 'block' : 'none';
}

// Live speed readout in the panel — refreshed each frame from the loop.
function renderPlaneTuneHUD() {
  if (!planeTuneOpen) return;
  const el = document.getElementById('pt-readout');
  if (!el) return;
  if (plane) {
    const sp = Math.round(plane.speed * 10) / 10;
    const over = plane.speed > PLANE.maxSpeed;
    el.textContent = `speed ${sp}` + (plane.dead ? '  (stalled)' : over ? '  ⚠ overspeed' : '');
    el.classList.toggle('hot', over && !plane.dead);
  } else {
    el.textContent = 'speed —';
    el.classList.remove('hot');
  }
}

// --- CONTROLS ---
// P launches (free while tuning / in infinite mode); LEFT/RIGHT steer the nose;
// HOLD UP boosts. Backtick toggles the tuning panel. preventDefault on the arrows
// (only while a glider is live) so the page doesn't scroll mid-flight.
window.addEventListener('keydown', (e) => {
  if (e.key === '`' || e.key === '~') { togglePlaneTune(); return; }
  if (!currentLevel) return;
  const k = e.key;
  if (k === 'p' || k === 'P') {
    planeLaunch();
    return;
  }
  if (k === 'ArrowUp')    { planeKeys.boost = true; if (plane) e.preventDefault(); }
  if (k === 'ArrowLeft')  { planeKeys.left  = true; if (plane) e.preventDefault(); }
  if (k === 'ArrowRight') { planeKeys.right = true; if (plane) e.preventDefault(); }
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowUp')    planeKeys.boost = false;
  if (e.key === 'ArrowLeft')  planeKeys.left  = false;
  if (e.key === 'ArrowRight') planeKeys.right = false;
});
