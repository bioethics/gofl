// ── GLASS PANES ─────────────────────────────────────────────────────
// A glass pane is just a `type:'box'` object flagged `glass:true` (see objects.js),
// so it rides the normal box collision broad-phase, the editor, and save/load for
// free. stepObjects() hands its box hits to glassResolve() here instead of the
// usual bounce:
//   • a slow approach (normal speed < shatterSpeed) → an ordinary wall bounce.
//   • a fast approach (≥ shatterSpeed) → it SHATTERS: a burst of tumbling shards,
//     the pane is removed, and the ball punches straight through keeping `passKeep`
//     of its velocity (only a slight loss).
//
// Defaults if a def omits the fields:
const GLASS_SHATTER_SPEED = 10;     // normal-approach speed (px/tick) to break it
const GLASS_PASS_KEEP     = 0.82;  // velocity retained punching through

// Tumbling shards, drawn in world space; ticked each physics frame.
const glassShards = [];
// Set when a pane has been flagged _shatter so stepObjects knows to cull it.
let glassNeedsCleanup = false;
// Snapshots of panes shattered during the current run, so they can be restored
// when a new round starts on the same course (resetBall → glassRestorePanes).
const _shatteredPanes = [];

// Decide a glass box hit: bounce (low speed) or shatter (high speed). Returns
// whether the contact counts as support (only a low-speed bounce ever can).
// `r` is the SAT result from satCirclePoly: normal points FROM pane TOWARD ball.
function glassResolve(obj, def, r) {
  const nx = r.normal[0], ny = r.normal[1];
  const approach = -(ball.vx * nx + ball.vy * ny);   // speed INTO the pane (>0 = closing)
  const shatterSpeed = def.shatterSpeed ?? GLASS_SHATTER_SPEED;

  if (approach < shatterSpeed) {
    return resolveObjectCollision(def, r);           // gentle tap → bounce back
  }

  // Hard enough — smash through.
  glassShatter(obj, def, ball.vx, ball.vy);
  const keep = def.passKeep ?? GLASS_PASS_KEEP;
  ball.vx *= keep;
  ball.vy *= keep;
  obj._shatter = true;        // stepObjects culls it after the collision loop
  glassNeedsCleanup = true;
  return false;               // a pane you've shattered never "supports" the ball
}

// Burst a pane into shards flying along the ball's travel direction.
function glassShatter(obj, def, ballVx, ballVy) {
  // Remember this pane so a new round on the same course can rebuild it.
  _shatteredPanes.push({ defId: obj.defId, x: obj.x, y: obj.y, angle: obj.angle || 0, scale: obj.scale ?? 1 });
  const s   = obj.scale ?? 1;
  const hw  = (def.w * s) / 2, hh = (def.h * s) / 2;
  const ang = obj.angle || 0, cos = Math.cos(ang), sin = Math.sin(ang);
  const dir = Math.sign(ballVx) || 1;
  const base = Math.min(9, Math.hypot(ballVx, ballVy) * 0.45);
  const color = def.color || '#bfe9f5';
  const n = Math.max(16, Math.min(40, Math.round(hh * 0.45)));

  for (let i = 0; i < n; i++) {
    // A random point on the pane (local → world).
    const lx = (Math.random() * 2 - 1) * hw;
    const ly = (Math.random() * 2 - 1) * hh;
    const wx = obj.x + lx * cos - ly * sin;
    const wy = obj.y + lx * sin + ly * cos;
    const spd = base * (0.4 + Math.random() * 0.9);
    glassShards.push({
      x: wx, y: wy,
      vx: dir * spd * (0.6 + Math.random() * 0.7) + (Math.random() * 2 - 1) * 1.6,
      vy: -Math.random() * 2.4 - 0.4,                 // pop up, then gravity takes them
      rot: Math.random() * 6.28, vrot: (Math.random() * 2 - 1) * 0.45,
      size: 3 + Math.random() * 6,
      life: 0, maxLife: 34 + (Math.random() * 32 | 0),
      color,
    });
  }
  if (typeof SFX !== 'undefined') SFX.play('glassShatter');
}

function glassShardsTick() {
  for (let i = glassShards.length - 1; i >= 0; i--) {
    const sh = glassShards[i];
    sh.vy += 0.32;                   // gravity
    sh.vx *= 0.99; sh.vy *= 0.99;
    sh.x += sh.vx; sh.y += sh.vy;
    sh.rot += sh.vrot;
    if (++sh.life >= sh.maxLife) glassShards.splice(i, 1);
  }
}

function drawGlassShards() {
  if (typeof ctx === 'undefined' || glassShards.length === 0) return;
  for (const sh of glassShards) {
    const k = 1 - sh.life / sh.maxLife;            // 1 → 0
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, k * 1.15);
    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.rot);
    // A little angular shard.
    ctx.beginPath();
    ctx.moveTo(0, -sh.size);
    ctx.lineTo(sh.size * 0.7, sh.size * 0.65);
    ctx.lineTo(-sh.size * 0.55, sh.size * 0.5);
    ctx.closePath();
    ctx.fillStyle = sh.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
}

// Drop live shards + forget shattered panes. Called on level load (where
// placedObjects is rebuilt fresh from level.objects, so panes are already back).
function glassReset() { glassShards.length = 0; _shatteredPanes.length = 0; }

// Rebuild every pane shattered this run, then clear. Called by resetBall so each
// new round on the SAME course starts with its glass intact (placedObjects isn't
// rebuilt on a tee-off, so we re-add the removed panes ourselves).
function glassRestorePanes() {
  glassShards.length = 0;
  if (typeof placedObjects === 'undefined' || !_shatteredPanes.length) { _shatteredPanes.length = 0; return; }
  for (const p of _shatteredPanes) {
    const o = { defId: p.defId, x: p.x, y: p.y, angle: p.angle, scale: p.scale };
    placedObjects.push(o);
    if (typeof cacheOneObject === 'function') cacheOneObject(o);
  }
  _shatteredPanes.length = 0;
}
