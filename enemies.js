// ── ENEMIES + KILL BOXES ────────────────────────────────────────────
// Gofl's living hazards. An enemy is any placed object whose def carries
// `type: 'enemy'` (see watcher/lurker/skitter in objects.js); a kill box is one
// with `type: 'killbox'`. The prop pipelines (stepObjects / drawObjects / shadow
// tests) only switch on box/circle/poly, so both types fall straight through them
// untouched — riding the editor / save / load / undo machinery for free as
// placeable objects, while every scrap of their life happens right here.
//
// THE ENEMIES — in calm state they look like little golf balls: white, faintly
// dimpled, with one big eye that idly drifts. Stray a *flying* ball CLOSE to one
// and it rouses (flushes to its alert colour, ears up, eye locked on), then bolts
// in the direction the ball is travelling, trying to be standing where it lands —
// and it'll even hop to swat at a ball passing just overhead. Touch it with a
// moving ball and it doesn't kill you: it SPITS the ball gently down-and-to-the-
// left and lets it come to rest there. It calms quickly once the ball settles.
//
// THE KILL BOX — the lethal hazard the enemies used to be: any contact with a
// moving ball whisks you back to your last tee (it borrows the lava/water
// `waterRespawn` hold). On every such respawn, enemiesOnRespawn() shoves any
// enemy loitering on the landing spot clear and opens a short grace window, so
// you never rematerialise inside a creature.
//
// All tuning lives in the def (per species) plus the constants below.

// Kill-box respawn hold (matches the lava feel — it borrows waterRespawn).
const ENEMY_RESPAWN_DELAY = 48;
// Post-respawn grace: ticks during which NO hazard can fire, so the ball can't
// rematerialise into one. Also armed on level load / tee-off.
const ENEMY_GRACE   = 70;
// On respawn, any enemy within this many px of the landing spot is teleported
// clear of it (and reset to a calm patrol).
const ENEMY_CLEAR_R = 150;

// Spit: how hard the ball is booped out (gentle, so it settles nearby), the
// per-enemy cooldown after a spit, and how fast a chaser gives up once the ball
// comes to rest.
const SPIT_VX = 2.4;     // leftward
const SPIT_VY = 1.1;     // downward
const SPIT_COOLDOWN = 80; // after a spit the enemy is "satisfied" — won't re-chase
                          // or re-spit this long, so the booped ball can settle
const SETTLE_FIXATION = 16;

// Hop to swat at a ball passing just overhead (chase only). jumpV is per-species
// (def.jumpV); the reach is derived from it, so a higher jump can grab higher.
const JUMP_V        = 6.4;   // default launch speed if a def omits jumpV
const JUMP_GRAV     = 0.5;   // px/tick² pulling it back down
const JUMP_COOLDOWN = 40;

// How long an enemy holds the ball in its mouth (hidden) before spitting it.
const HOLD_TICKS = 30;       // ~0.5 s

// A chaser blocked by a wall/steep slope it can't pass for this many ticks gives
// up (instead of jogging in place forever), and won't re-chase for a short while.
const ENEMY_STUCK_LIMIT  = 36;
const ENEMY_STUCK_GIVEUP = 70;

// Flicker kill boxes: 2 s solid, 2 s gone, with a short fade at each edge.
const KB_FLICKER_PERIOD = 2000;  // ms per half-cycle
const KB_FADE = 220;             // ms fade in/out

// Module state ----------------------------------------------------------------
let _enemyGrace   = 0;       // counts down; >0 ⇒ hazards are disabled
let _enemyEditing = false;   // true while the level editor is open (AI paused)
const enemyPoofs  = [];      // transient puffs (spit blep / kill-box snatch)
// When an enemy has the ball in its mouth: { active, e, def, scale, bodyR, timer }.
const enemyHold   = { active: false, e: null, def: null, scale: 1, bodyR: 0, timer: 0 };
// Render hook — true while the ball is hidden inside an enemy.
function enemyHoldingBall() { return enemyHold.active; }

// A single calm pose used to draw an enemy that isn't ticking yet (editor, or
// before its first physics tick after a load).
const _EDITOR_POSE = {
  ex: 0, ey: 0, homeX: 0, dir: 1, state: 'patrol', spd: 0, vx: 0,
  fixation: 0, idleTimer: 0, targetX: 0, alert: 0, stepPhase: 0, lean: 0,
  eyeX: 0, eyeY: 0.12, blinkTimer: 0, gloatTimer: 0, spitCd: 0,
  jump: 0, jumpVy: 0, jumpCd: 0, t: 0,
};

// Fixed dimple layout (unit disk) — drawn scaled & clipped to the body for the
// golf-ball texture. A loose hex grid.
const _GOLF_DIMPLES = (() => {
  const a = [];
  for (let gy = -2; gy <= 2; gy++) {
    for (let gx = -2; gx <= 2; gx++) {
      const ux = gx * 0.34 + (gy % 2 ? 0.17 : 0);
      const uy = gy * 0.34;
      if (ux * ux + uy * uy < 0.62) a.push([ux, uy]);
    }
  }
  return a;
})();

const _isEnemyDef   = def => def && def.type === 'enemy';
const _isKillboxDef = def => def && def.type === 'killbox';

// Fresh per-instance runtime state. obj.x/obj.y stays the authored spawn (foot,
// snapped to terrain); ex/ey is the live, terrain-hugging position.
function _spawnEnemyState(obj) {
  const g = terrainYAt(obj.x);
  return {
    ex: obj.x, ey: isFinite(g) ? g : obj.y,
    homeX: obj.x,
    dir: Math.random() < 0.5 ? -1 : 1,
    state: 'patrol',            // patrol · chase · return · gloat
    spd: 0, vx: 0,
    fixation: 0,
    idleTimer: (Math.random() * 60) | 0,
    targetX: obj.x,
    alert: 0,                   // 0 calm → 1 agitated (eases; drives art)
    stepPhase: Math.random() * 6.28,
    lean: 0,
    eyeX: 0, eyeY: 0,
    blinkTimer: 0,
    gloatTimer: 0,
    spitCd: 0,                  // per-enemy cooldown after a spit
    jump: 0, jumpVy: 0, jumpCd: 0,   // vertical hop state
    patrolMode: 'walk',         // walk · pause (the strolling sub-state)
    patrolTimer: 30 + (Math.random() * 90 | 0),
    stuck: 0,                   // ticks a chaser has been wall-blocked
    chaseCd: 0,                 // after giving up on a wall, don't re-chase for a bit
    t: (Math.random() * 1000) | 0,
  };
}

// Re-home every enemy and arm the grace window. Called on level load and tee-off.
function enemiesReset() {
  _enemyGrace = ENEMY_GRACE;
  enemyPoofs.length = 0;
  enemyHold.active = false; enemyHold.e = null;
  if (typeof placedObjects === 'undefined') return;
  for (const obj of placedObjects) {
    if (!_isEnemyDef(objDef(obj))) continue;
    // Anchor the spawn (and so the editor hit-box / export) to the ground, then
    // force a clean re-home next tick. Lets a level author an enemy with y:0.
    const g = terrainYAt(obj.x);
    if (isFinite(g)) obj.y = g;
    obj._e = null;
  }
}

// Shove any enemy off the just-used respawn point and open the grace window.
// Wired into the respawn-complete path (kill box, water AND lava all land here).
function enemiesOnRespawn(x) {
  _enemyGrace = ENEMY_GRACE;
  if (typeof placedObjects === 'undefined') return;
  for (const obj of placedObjects) {
    if (!_isEnemyDef(objDef(obj))) continue;
    const e = obj._e;
    if (!e) continue;
    if (Math.abs(e.ex - x) < ENEMY_CLEAR_R) {
      const side = (e.homeX >= x) ? 1 : -1;
      e.ex = x + side * (ENEMY_CLEAR_R + 30);
      const g = terrainYAt(e.ex); if (isFinite(g)) e.ey = g;
      e.spd = 0; e.vx = 0; e.fixation = 0; e.idleTimer = 36;
      e.state = 'patrol'; e.dir = side; e.alert = 0; e.jump = 0; e.jumpVy = 0;
    }
  }
}

// Is the surface at world-x submerged in water/lava? Enemies treat liquid as a
// wall — they won't wade in.
function _enemyLiquidAt(x) {
  if (typeof waterBodies === 'undefined' || !waterBodies) return false;
  const g = terrainYAt(x);
  if (!isFinite(g)) return false;
  for (const w of waterBodies) {
    if (x >= w.xMin && x <= w.xMax && g > w.y + 2) return true;
  }
  return false;
}

// Is there a solid prop blocking a step to (probeX, bodyCy)? Keeps enemies from
// wandering in front of (or climbing) placed objects. Approximate (treats props
// as their circumscribed circle), which is plenty for "don't walk into that".
// Is a SOLID prop genuinely in the enemy's path? Tests a point at the enemy's
// MID-BODY height, a step ahead, against each prop's ACTUAL shape — so the
// platform it stands on (top at its feet) and overhead decks don't count, only
// something it would actually walk into. (The old circumradius test wrongly
// blocked enemies on/near big boxes like the Vault's grid-decks & grid-walls.)
function _enemyObjectAhead(probeX, footY, bodyR) {
  if (typeof placedObjects === 'undefined') return false;
  const py = footY - bodyR * 0.5;     // mid-body probe height
  const M  = 4;                        // small stand-off margin
  for (const obj of placedObjects) {
    const d = objDef(obj);
    if (!d || d.portal) continue;
    if (d.type !== 'box' && d.type !== 'circle' && d.type !== 'poly') continue; // solids only
    const s   = obj.scale ?? 1;
    const ddx = probeX - obj.x, ddy = py - obj.y;
    const rr  = (obj._physRadius ?? 24) + M;
    if (ddx * ddx + ddy * ddy > rr * rr) continue;     // broad reject
    if (d.type === 'circle') {
      const rad = d.r * s + M;
      if (ddx * ddx + ddy * ddy <= rad * rad) return true;
    } else if (d.type === 'box') {
      const a = -(obj.angle || 0), cos = Math.cos(a), sin = Math.sin(a);
      const lx = ddx * cos - ddy * sin, ly = ddx * sin + ddy * cos;
      if (Math.abs(lx) <= d.w * s / 2 + M && Math.abs(ly) <= d.h * s / 2 + M) return true;
    } else if (d.verts && typeof pointInPoly === 'function') {
      const a = -(obj.angle || 0), cos = Math.cos(a), sin = Math.sin(a);
      const lx = (ddx * cos - ddy * sin) / s, ly = (ddx * sin + ddy * cos) / s;
      if (pointInPoly(lx, ly, d.verts)) return true;
    }
  }
  return false;
}

// The ball touched an enemy: GULP — it pockets the ball in its mouth (hidden)
// for a short beat. enemiesTick pins the ball there, then enemySpitBall() fires.
function enemyGrabBall(e, def, scale, bodyR) {
  enemyHold.active = true; enemyHold.e = e; enemyHold.def = def;
  enemyHold.scale = scale; enemyHold.bodyR = bodyR;
  enemyHold.timer = def.holdTicks ?? HOLD_TICKS;
  e.state = 'hold'; e.alert = 1; e.spd = 0;
  ball.vx = 0; ball.vy = 0; ball.resting = false;
  if (typeof SFX !== 'undefined') SFX.play('enemyCatch', { rate: 0.9, gain: 0.55 }); // gulp
}

// The holder while the ball's in its mouth: stand, chew, no AI/movement.
function _animateHold(e) {
  e.t++;
  e.alert += (1 - e.alert) * 0.2;
  e.spd  += (0 - e.spd) * 0.4;
  if (e.jump > 0 || e.jumpVy > 0) { e.jump += e.jumpVy; e.jumpVy -= JUMP_GRAV; if (e.jump <= 0) { e.jump = 0; e.jumpVy = 0; } }
  e.eyeX += (0 - e.eyeX) * 0.2; e.eyeY += (0.5 - e.eyeY) * 0.2;   // eye drops to its full mouth
}

// The ball is released: boop it gently down-and-to-the-left and let it settle
// there. No respawn — the enemy simply rejects the shot.
function enemySpitBall(e, def, scale, bodyR) {
  const footY = e.ey - (e.jump || 0);
  const r = def.catchR * scale + ball.radius + 6;
  ball.x = e.ex - r;                 // pop it out to the left of the mouth
  ball.y = footY - bodyR * 0.6;
  // On a slope that rises leftward the spawn x is higher ground — lift the
  // ball above the surface so it doesn't clip underground.
  const _spitSurf = (typeof terrainYAt === 'function') ? terrainYAt(ball.x) : ball.y;
  if (ball.y + ball.radius > _spitSurf) ball.y = _spitSurf - ball.radius - 1;
  ball.vx = -SPIT_VX;
  ball.vy = SPIT_VY;
  ball.resting = false;
  e.state = 'gloat'; e.gloatTimer = 28; e.alert = 1; e.spitCd = SPIT_COOLDOWN;
  spawnEnemyPoof(e.ex - bodyR * 0.4, footY - bodyR, 0.6);   // a little blep
  if (typeof SFX !== 'undefined') SFX.play('enemyCatch', { rate: 1.15, gain: 0.7 });
}

// Smoothly point the pupil at the ball while it's CLOSE; otherwise the eye
// wanders idly. The single biggest "it's alive" tell.
function _trackEye(e, bodyR, aware) {
  let tx, ty;
  if (aware) {
    const a = Math.atan2(ball.y - (e.ey - bodyR), ball.x - e.ex);
    tx = Math.cos(a); ty = Math.sin(a);
  } else {
    tx = Math.cos(e.t * 0.013) * 0.45;
    ty = Math.sin(e.t * 0.017) * 0.28;
  }
  e.eyeX += (tx - e.eyeX) * 0.2;
  e.eyeY += (ty - e.eyeY) * 0.2;
  if (e.blinkTimer > 0) e.blinkTimer--;
  else if (Math.random() < 0.004) e.blinkTimer = 7;
}

// Begin a fresh stroll: a semi-random walk duration in a random direction,
// lightly biased toward the centre of the patrol band (more so the further out).
function _enemyStartStroll(e, def) {
  e.patrolMode  = 'walk';
  e.patrolTimer = 45 + (Math.random() * 130 | 0);
  const range = Math.max(1, def.patrolRange);
  const bias  = Math.min(1, Math.abs(e.ex - e.homeX) / range);   // 0 centre → 1 edge
  const toCentre = Math.sign(e.homeX - e.ex) || (Math.random() < 0.5 ? -1 : 1);
  const pToCentre = 0.55 + 0.3 * bias;                            // light centre pull
  e.dir = (Math.random() < pToCentre) ? toCentre : -toCentre;
}

// One enemy's worth of thinking + walking + hopping + (maybe) grabbing.
function _enemyAI(obj, e, def) {
  e.t++;
  if (e.spitCd > 0) e.spitCd--;
  const scale = obj.scale ?? 1;
  const bodyR = def.bodyR * scale;
  const grounded0 = (e.jump || 0) <= 0.01;

  // --- SENSE THE BALL --- short sight: only notices a flying ball that's close.
  const dx  = ball.x - e.ex;
  const dy  = ball.y - (e.ey - bodyR);    // relative to grounded body centre
  const adx = Math.abs(dx);
  const aware   = adx < def.sightX * 1.1 && Math.abs(dy) < def.sightUp;
  const inSight = !ball.resting && adx < def.sightX && dy < bodyR * 1.5 && dy > -def.sightUp;
  const leashed = Math.abs(e.ex - e.homeX) > def.leash;

  if (e.chaseCd > 0) e.chaseCd--;
  // --- STATE MACHINE --- (a freshly-satisfied enemy, or one that just gave up on
  // an unreachable ball, ignores the ball while its cooldown runs)
  if (inSight && !leashed && e.spitCd <= 0 && e.chaseCd <= 0) {
    if (e.state !== 'chase' && typeof SFX !== 'undefined') {
      SFX.play('enemySpot', { rate: def.bodyR < 18 ? 1.35 : def.bodyR > 28 ? 0.7 : 1 });
    }
    e.state    = 'chase';
    e.fixation = def.fixation;
    e.targetX  = ball.x + ball.vx * def.lead;    // lead the throw, frisbee-dog style
  } else if (e.state === 'chase') {
    // Give up FAST once the ball has come to rest.
    if (ball.resting) e.fixation = Math.min(e.fixation, SETTLE_FIXATION);
    if (--e.fixation <= 0 || leashed) e.state = 'return';
  }

  const wantAlert = (e.state === 'chase' || e.state === 'gloat') ? 1 : (aware ? 0.16 : 0);
  e.alert += (wantAlert - e.alert) * 0.12;

  // --- PICK A MOVE ---
  let targetSpd = 0, wantDir = e.dir;
  if (e.state === 'gloat') {
    if (--e.gloatTimer <= 0) e.state = 'patrol';
  } else if (e.state === 'chase') {
    wantDir   = Math.sign(e.targetX - e.ex) || e.dir;
    targetSpd = (Math.abs(e.targetX - e.ex) > bodyR * 0.6) ? def.chaseSpeed : 0;
  } else if (e.state === 'return') {
    wantDir   = Math.sign(e.homeX - e.ex) || e.dir;
    targetSpd = Math.max(def.patrolSpeed, 0.7) * 1.6;     // sentries still walk home
    if (Math.abs(e.ex - e.homeX) < 8) { e.state = 'patrol'; e.idleTimer = 40 + (Math.random() * 60 | 0); }
  } else { // patrol — stationary species just sit & scan; the rest STROLL:
           // amble a while, pause a while, then set off in a fresh (lightly
           // centre-biased) direction; bouncing inward at the edge of territory.
    if (!def.stationary) {
      if (e.ex >= e.homeX + def.patrolRange) { e.dir = -1; e.patrolMode = 'walk'; e.patrolTimer = Math.max(e.patrolTimer, 45); }
      else if (e.ex <= e.homeX - def.patrolRange) { e.dir = 1; e.patrolMode = 'walk'; e.patrolTimer = Math.max(e.patrolTimer, 45); }

      if (--e.patrolTimer <= 0) {
        if (e.patrolMode === 'walk') { e.patrolMode = 'pause'; e.patrolTimer = 20 + (Math.random() * 55 | 0); }
        else                          { _enemyStartStroll(e, def); }
      }
      targetSpd = (e.patrolMode === 'walk') ? def.patrolSpeed : 0;
      wantDir   = e.dir;
    }
  }
  e.dir = wantDir || 1;
  e.spd += (targetSpd - e.spd) * 0.18;

  // --- TERRAIN- & PROP-AWARE STEP --- arrest at the world edge, liquid, a cliff
  // / steep wall, or a solid object. Patrol/return turns around; a chaser holds
  // at the brink (it can't follow you over a wall or into a prop).
  const prevEx = e.ex;
  let blockedNow = false;
  if (e.spd > 0.02) {
    const probe   = bodyR + 8;
    const aheadX  = e.ex + e.dir * probe;
    const ahead   = terrainYAt(aheadX);
    const rise    = e.ey - ahead;                 // >0 ⇒ uphill
    blockedNow = !isFinite(ahead) ||
                 _enemyLiquidAt(aheadX) ||
                 Math.abs(ahead - e.ey) > def.maxStep * scale ||   // cliff / big drop
                 rise > def.maxStep * scale * 0.6 ||               // too steep to climb
                 _enemyObjectAhead(aheadX, e.ey, bodyR);
    if (blockedNow) {
      // Turn away and keep going — a blocked stroll just reverses and ambles on.
      if (e.state === 'patrol') { e.dir = -e.dir; e.patrolMode = 'walk'; e.patrolTimer = Math.max(e.patrolTimer, 40); }
      else if (e.state === 'return') { e.state = 'patrol'; e.patrolMode = 'pause'; e.patrolTimer = 30; } // can't get home — settle here (no oscillation)
      e.spd = 0;
    } else {
      e.ex += e.dir * e.spd;
    }
  }
  const m = bodyR + 4;
  const right = (typeof WORLD_WIDTH !== 'undefined' ? WORLD_WIDTH : 100000) - m;
  if (e.ex < m)     { e.ex = m;     e.dir =  1; }
  if (e.ex > right) { e.ex = right; e.dir = -1; }

  // Stuck handling: a chaser that WANTS to move but can't make progress against a
  // wall/steep slope for a while gives up — otherwise it jogs in place forever
  // while the ball sits just out of reach (its sight keeps fixation topped up).
  if (e.state === 'chase' && targetSpd > 0.1 && blockedNow) {
    if (++e.stuck > ENEMY_STUCK_LIMIT) { e.state = 'return'; e.fixation = 0; e.chaseCd = ENEMY_STUCK_GIVEUP; e.stuck = 0; }
  } else {
    e.stuck = 0;
  }

  const moved = Math.abs(e.ex - prevEx);
  e.vx = e.dir * (blockedNow ? 0 : e.spd);
  const g = terrainYAt(e.ex);
  if (isFinite(g)) e.ey = g;          // hug the ground

  // --- HOP --- while chasing, leap to swat at a ball passing just overhead. The
  // launch speed is per-species (def.jumpV); the reach scales with it.
  if (e.jumpCd > 0) e.jumpCd--;
  const jv = def.jumpV ?? JUMP_V;
  if (jv > 0 && e.state === 'chase' && grounded0 && e.jumpCd <= 0) {
    const reach = jv * jv / (2 * JUMP_GRAV) + bodyR + ball.radius + 6;
    const above = (e.ey - bodyR) - ball.y;        // >0 ⇒ ball above body centre
    if (Math.abs(dx) < bodyR * 2.2 && above > bodyR * 0.4 && above < reach) {
      e.jumpVy = jv; e.jumpCd = JUMP_COOLDOWN;
    }
  }
  if (e.jump > 0 || e.jumpVy > 0) {
    e.jump += e.jumpVy;
    e.jumpVy -= JUMP_GRAV;
    if (e.jump <= 0) { e.jump = 0; e.jumpVy = 0; }
  }

  // Legs: a gentle idle shuffle so a paused/idle enemy still reads as alive, plus
  // a faster cycle for ground ACTUALLY covered. The idle shuffle is suppressed
  // only when it's straining against a wall (blocked while it wants to charge),
  // so a stuck chaser doesn't appear to sprint in place.
  const churning = blockedNow && targetSpd > 0.1;
  e.stepPhase += (churning ? 0 : 0.05) + moved * 0.16;
  const wantLean = Math.max(-0.4, Math.min(0.4, e.vx * 0.07));
  e.lean += (wantLean - e.lean) * 0.15;

  _trackEye(e, bodyR, aware);

  // --- GRAB --- only a ball in motion, only outside the grace + per-enemy
  // cooldown, never mid-respawn / sink / editing / while another enemy holds it.
  if (!ball.resting && !enemyHold.active && _enemyGrace <= 0 && e.spitCd <= 0 &&
      !(typeof waterRespawn !== 'undefined' && waterRespawn.pending) &&
      !(typeof holeAnim !== 'undefined' && holeAnim.state) &&
      !(typeof teState   !== 'undefined' && teState.active)) {
    const footY = e.ey - (e.jump || 0);
    const cx = e.ex, cy = footY - bodyR;
    const cr = def.catchR * scale + ball.radius;
    if ((ball.x - cx) * (ball.x - cx) + (ball.y - cy) * (ball.y - cy) <= cr * cr) {
      enemyGrabBall(e, def, scale, bodyR);
    }
  }
}

// Keep a frozen enemy (behind a menu / during a respawn hold) gently alive.
function _animateIdle(e, def) {
  e.t++;
  e.alert += (0 - e.alert) * 0.08;
  e.stepPhase += 0.02;
  if (e.jump > 0 || e.jumpVy > 0) { e.jump += e.jumpVy; e.jumpVy -= JUMP_GRAV; if (e.jump <= 0) { e.jump = 0; e.jumpVy = 0; } }
  _trackEye(e, def.bodyR, false);
}

// A moving ball touched a kill box / death surface → it EXPLODES on the spot
// (immediate fireball, reusing the missile/lava flash), then the respawn hold
// returns it to the last tee. The ball is frozen at the blast point through the
// hold, so the camera (which tracks it) lingers on the explosion until respawn.
function killboxRespawn() {
  if (typeof waterRespawn === 'undefined' || waterRespawn.pending) return;
  if (typeof missileFlash !== 'undefined') {
    missileFlash.x = ball.x;
    missileFlash.y = ball.y;
    missileFlash.r = (typeof LAVA_EXPLOSION_R !== 'undefined') ? LAVA_EXPLOSION_R : 90;
    missileFlash.timer = (typeof MISSILE_FLASH_TICKS !== 'undefined') ? MISSILE_FLASH_TICKS : 48;
  }
  if (typeof SFX !== 'undefined') SFX.play('explosion');
  waterRespawn.pending  = true;
  waterRespawn.timer    = ENEMY_RESPAWN_DELAY;
  waterRespawn.x        = ball.x;
  waterRespawn.y        = ball.y;
  waterRespawn.surfaceY = ball.y;
  waterRespawn.explode  = true;
  ball.vx = 0; ball.vy = 0;
}

// Flicker on-ness 0..1 for a kill box (always 1 if it doesn't flicker). 2 s
// solid / 2 s gone with a short fade; phase 'b' is the exact inverse of 'a'.
function _killboxOn(def) {
  if (!def.flicker) return 1;
  const now = performance.now();
  const shift = def.flickerPhase === 'b' ? KB_FLICKER_PERIOD : 0;
  const t = (now + shift) % (KB_FLICKER_PERIOD * 2);
  if (t >= KB_FLICKER_PERIOD) return 0;                                  // gone
  if (t < KB_FADE)             return t / KB_FADE;                        // fading in
  if (t > KB_FLICKER_PERIOD - KB_FADE) return (KB_FLICKER_PERIOD - t) / KB_FADE; // fading out
  return 1;
}

// Test the moving ball against every kill box; fire a respawn on first contact.
function _killboxTick() {
  if (typeof placedObjects === 'undefined') return;
  if (ball.resting || _enemyGrace > 0) return;
  if (typeof waterRespawn !== 'undefined' && waterRespawn.pending) return;
  if (typeof holeAnim !== 'undefined' && holeAnim.state) return;
  for (const obj of placedObjects) {
    if (!_isKillboxDef(objDef(obj))) continue;
    const def = objDef(obj), s = obj.scale ?? 1;
    if (_killboxOn(def) < 0.5) continue;          // flickered out — intangible
    const hw = def.w * s / 2, hh = def.h * s / 2;
    const nx = Math.max(obj.x - hw, Math.min(ball.x, obj.x + hw));   // closest pt on AABB
    const ny = Math.max(obj.y - hh, Math.min(ball.y, obj.y + hh));
    const ddx = ball.x - nx, ddy = ball.y - ny;
    if (ddx * ddx + ddy * ddy <= ball.radius * ball.radius) { killboxRespawn(); return; }
  }
}

// Main per-tick entry — called from physicsTick().
function enemiesTick() {
  if (typeof currentLevel === 'undefined' || !currentLevel) return;
  if (typeof placedObjects === 'undefined') return;

  if (typeof teState !== 'undefined' && teState.active) { _enemyEditing = true; return; }
  if (_enemyEditing) { enemiesReset(); _enemyEditing = false; }

  if (typeof game !== 'undefined' && game.menuOpen) return;

  if (_enemyGrace > 0) _enemyGrace--;

  // HOLD: an enemy has the ball in its mouth — pin it there (hidden), count down,
  // then spit. Everything else stays inert toward the ball while it's held.
  if (enemyHold.active) {
    const he = enemyHold.e;
    if (!he || !placedObjects.some(o => o._e === he)) {
      enemyHold.active = false;                       // holder vanished — drop it
    } else {
      enemyHold.timer--;
      const bR = enemyHold.bodyR;
      ball.x = he.ex + he.dir * bR * 0.2;
      ball.y = (he.ey - (he.jump || 0)) - bR * 0.7;
      ball.vx = 0; ball.vy = 0; ball.resting = false;
      if (enemyHold.timer <= 0) {
        enemyHold.active = false;
        enemySpitBall(he, enemyHold.def, enemyHold.scale, enemyHold.bodyR);
      }
    }
  }

  const frozen = (typeof waterRespawn !== 'undefined' && waterRespawn.pending) ||
                 (typeof holeAnim !== 'undefined' && holeAnim.state);

  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!_isEnemyDef(def)) continue;
    const e = obj._e || (obj._e = _spawnEnemyState(obj));
    e.homeX = obj.x;
    if (frozen) _animateIdle(e, def);
    else if (enemyHold.active && e === enemyHold.e) _animateHold(e);
    else _enemyAI(obj, e, def);
  }

  if (!frozen && !enemyHold.active) _killboxTick();

  for (let i = enemyPoofs.length - 1; i >= 0; i--) {
    if (++enemyPoofs[i].t > enemyPoofs[i].life) enemyPoofs.splice(i, 1);
  }
}

// ── DRAW ─────────────────────────────────────────────────────────────

function spawnEnemyPoof(x, y, scale) {
  const dots = [];
  const n = 8;
  for (let i = 0; i < n; i++) dots.push({ a: Math.random() * 6.28, s: 1.4 + Math.random() * 2.6 });
  enemyPoofs.push({ x, y, t: 0, life: 26, dots, scale: scale || 1 });
}

function drawEnemyPoofs() {
  for (const p of enemyPoofs) {
    const k = p.t / p.life;
    const sc = p.scale || 1;
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.8;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 * (1 - k) + 0.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, (6 + k * 36) * sc, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#e24a6b';
    for (const d of p.dots) {
      const r = k * 30 * sc;
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(d.a) * r * d.s * 0.6, p.y + Math.sin(d.a) * r * d.s * 0.6 - k * 10, (1 - k) * 3 + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Red glowing kill boxes — their own pass so they sit in front of the terrain
// (like the enemies and lava), with a pulsing halo + hazard cross.
function drawKillboxes() {
  if (typeof placedObjects === 'undefined') return;
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.005);
  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!_isKillboxDef(def)) continue;
    const s = obj.scale ?? 1, hw = def.w * s / 2, hh = def.h * s / 2;
    if (obj.x + hw < camera.x - 80 || obj.x - hw > camera.x + W + 80) continue;
    const on = _killboxOn(def);          // 0 (gone) → 1 (solid)

    ctx.save();
    ctx.translate(obj.x, obj.y); ctx.rotate(obj.angle || 0);

    // Flicker boxes always leave a dotted footprint showing where they'll return
    // (fainter while they're solid).
    if (def.flicker) {
      ctx.globalAlpha = 0.5 - 0.28 * on;
      ctx.strokeStyle = def.glow || '#ff5a4a';
      ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }

    if (on > 0.01) {
      ctx.globalAlpha = on;
      // Glow halo.
      const gr = Math.max(hw, hh) * 1.9;
      const grad = ctx.createRadialGradient(0, 0, Math.min(hw, hh) * 0.4, 0, 0, gr);
      grad.addColorStop(0, `rgba(255,70,55,${(0.30 + 0.18 * pulse).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,70,55,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, gr, 0, Math.PI * 2); ctx.fill();
      // Box body + inner bevel.
      ctx.fillStyle = def.color || '#e23b3b';
      ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
      ctx.fillStyle = `rgba(255,${(120 + 80 * pulse) | 0},90,0.5)`;
      ctx.fillRect(-hw * 0.62, -hh * 0.62, hw * 1.24, hh * 1.24);
      ctx.strokeStyle = def.stroke || '#7a1410'; ctx.lineWidth = Math.max(2, hw * 0.08);
      ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
      // Hazard cross.
      ctx.strokeStyle = 'rgba(255,225,205,0.65)'; ctx.lineWidth = Math.max(1.5, hw * 0.06); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-hw * 0.5, -hh * 0.5); ctx.lineTo(hw * 0.5, hh * 0.5);
      ctx.moveTo(hw * 0.5, -hh * 0.5); ctx.lineTo(-hw * 0.5, hh * 0.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}

function drawEnemies() {
  if (typeof currentLevel === 'undefined' || !currentLevel) return;
  if (typeof placedObjects === 'undefined') return;

  drawKillboxes();

  const editing = (typeof teState !== 'undefined' && teState.active);
  const camL = camera.x - 140, camR = camera.x + W + 140;

  for (const obj of placedObjects) {
    const def = objDef(obj);
    if (!_isEnemyDef(def)) continue;

    let fx, fy, e;
    if (editing || !obj._e) {
      const g = terrainYAt(obj.x);
      fx = obj.x; fy = isFinite(g) ? g : obj.y;
      e = _EDITOR_POSE; e.t = (performance.now() / 16) | 0;
    } else {
      e = obj._e; fx = e.ex; fy = e.ey - (e.jump || 0);    // lifted by any hop
    }
    if (fx < camL || fx > camR) continue;
    _drawOneEnemy(obj, def, fx, fy, e);
  }

  drawEnemyPoofs();
}

// The creature. Calm = a dimpled golf ball with one tracking eye; agitated = a
// flushed, toothy, ears-up little beast. Built around its foot point (fx,fy).
function _drawOneEnemy(obj, def, fx, fy, e) {
  const scale = obj.scale ?? 1;
  const R     = def.bodyR * scale;
  const alert = e.alert || 0;
  const jump  = e.jump || 0;

  // Calm golf-ball palette → alert palette.
  const body   = _hexLerp(def.body,   def.alertBody,   alert);
  const accent = _hexLerp(def.accent, def.alertAccent, alert);          // iris
  const dark   = _shade(_hexLerp(def.accent, def.alertBody, alert), -0.25); // legs/ears/line

  // A *smidge* of squash — much rounder than before so it reads as a ball.
  const breathe = Math.sin((e.t || 0) * 0.06) * 0.02;
  const walk    = (e.spd > 0.05) ? Math.sin(e.stepPhase * 2) * 0.04 : 0;
  const tension = alert * 0.06;
  // Swallowed-ball bulge while it's holding one in its gob.
  const bulge   = (e.state === 'hold') ? 0.16 + 0.05 * Math.sin((e.t || 0) * 0.4) : 0;
  const sy = 1 + breathe + walk + tension + bulge;
  const sx = 1 - breathe * 0.5 - walk * 0.5 - tension * 0.4 + bulge;
  const hop = (e.state === 'gloat') ? -Math.abs(Math.sin((e.gloatTimer || 0) * 0.5)) * R * 0.4 : 0;

  const groundY = fy + jump;          // true ground (fy is already lifted by jump)

  ctx.save();

  // Ground shadow — shrinks/fades as it hops.
  const shK = Math.max(0.4, 1 - jump / 170);
  ctx.beginPath();
  ctx.ellipse(fx, groundY - 1, R * 1.05 * sx * shK, R * 0.30 * shK, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(20,16,12,${(0.28 * shK).toFixed(3)})`;
  ctx.fill();

  // Foot-local frame: origin at the (lifted) feet, −y up, tilted by lean.
  ctx.translate(fx, fy);
  ctx.rotate(e.lean || 0);
  ctx.translate(0, hop);

  // Feet — small pads bobbing alternately while walking.
  for (const s of [-1, 1]) {
    const ph = e.stepPhase + (s > 0 ? 0 : Math.PI);
    const up = (e.spd > 0.05) ? Math.max(0, Math.sin(ph)) * R * 0.26 : 0;
    ctx.beginPath();
    ctx.ellipse(s * R * 0.42, -R * 0.05 - up, R * 0.20, R * 0.15, 0, 0, Math.PI * 2);
    ctx.fillStyle = dark; ctx.fill();
  }

  const byc = -R * 1.02;   // body-centre y (local)
  const bw = R * sx, bh = R * sy;

  // Body — a shaded sphere (radial gradient gives the golf-ball roundness).
  const grad = ctx.createRadialGradient(-bw * 0.34, byc - bh * 0.34, bw * 0.1, 0, byc, bw * 1.06);
  grad.addColorStop(0,   _shade(body, 0.14));
  grad.addColorStop(0.6, body);
  grad.addColorStop(1,   _shade(body, -0.18));
  ctx.beginPath(); ctx.ellipse(0, byc, bw, bh, 0, 0, Math.PI * 2);
  ctx.fillStyle = grad; ctx.fill();
  ctx.lineWidth = Math.max(1.2, R * 0.06); ctx.strokeStyle = _shade(body, -0.32); ctx.stroke();

  // Dimples — clipped to the body, subtle.
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, byc, bw, bh, 0, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = _shade(body, -0.10);
  for (const [ux, uy] of _GOLF_DIMPLES) {
    ctx.beginPath(); ctx.arc(ux * bw, byc + uy * bh, R * 0.06, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Glossy highlight.
  ctx.beginPath();
  ctx.ellipse(-bw * 0.34, byc - bh * 0.38, bw * 0.18, bh * 0.12, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();

  // Antennae — drawn IN FRONT of the body so they're always visible. Calm: splayed
  // out to the sides; alert: snap upright + quiver. Rooted at the top of the head.
  const earBaseY = byc - R * 0.74 * sy;
  const quiver   = alert * Math.sin((e.t || 0) * 0.8) * 0.14;
  const earLen   = R * 0.72;
  ctx.strokeStyle = dark; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.4, R * 0.10);
  for (const s of [-1, 1]) {
    const calmAng  = s * 1.45;                 // splayed out (and a touch up)
    const alertAng = s * 0.20 + s * quiver;    // near-vertical, twitching
    const ang  = calmAng + (alertAng - calmAng) * alert;
    const tipx = Math.sin(ang) * earLen, tipy = -Math.cos(ang) * earLen;
    const bx = s * R * 0.26;
    ctx.beginPath();
    ctx.moveTo(bx, earBaseY);
    ctx.quadraticCurveTo(bx + tipx * 0.5, earBaseY + tipy * 0.5, bx + tipx, earBaseY + tipy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx + tipx, earBaseY + tipy, R * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = accent; ctx.fill();
  }

  // Eye.
  const eyeR  = R * 0.47;
  const eyeCx = 0, eyeCy = byc - R * 0.02;
  ctx.beginPath(); ctx.ellipse(eyeCx, eyeCy, eyeR, eyeR * 1.02, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#fbfdfb'; ctx.fill();
  ctx.lineWidth = Math.max(1, R * 0.05); ctx.strokeStyle = _shade(body, -0.3); ctx.stroke();

  const pupR = eyeR * (0.46 + alert * 0.16);
  const px = eyeCx + (e.eyeX || 0) * eyeR * 0.42;
  const py = eyeCy + (e.eyeY || 0) * eyeR * 0.42;
  ctx.beginPath(); ctx.arc(px, py, pupR, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill();
  ctx.beginPath(); ctx.arc(px, py, pupR * 0.55, 0, Math.PI * 2); ctx.fillStyle = '#0a0a0c'; ctx.fill();
  ctx.beginPath(); ctx.arc(px - pupR * 0.3, py - pupR * 0.35, pupR * 0.24, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();

  if (e.blinkTimer > 0) {
    const bl = 1 - Math.abs(e.blinkTimer - 3.5) / 3.5;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(eyeCx, eyeCy, eyeR, eyeR * 1.02, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = body;
    ctx.fillRect(eyeCx - eyeR, eyeCy - eyeR * 1.02, eyeR * 2, eyeR * 2.04 * bl);
    ctx.restore();
  }


  // Mouth — clamped & chewing while holding a ball; a toothy maw while hunting;
  // a tiny line when calm.
  const mY = byc + R * 0.66;
  if (e.state === 'hold') {
    const chew = Math.sin((e.t || 0) * 0.6) * R * 0.05;
    ctx.strokeStyle = _shade(body, -0.4); ctx.lineWidth = Math.max(1.6, R * 0.10); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-R * 0.22, mY + chew);
    ctx.quadraticCurveTo(0, mY + R * 0.10 - chew, R * 0.22, mY + chew);
    ctx.stroke();
  } else if (alert > 0.4 || e.state === 'chase' || e.state === 'gloat') {
    const open = Math.min(1, Math.max(alert, 0.6));
    const mw = R * 0.46, mh = R * 0.32 * open;
    ctx.beginPath(); ctx.ellipse(0, mY, mw, mh, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3a0d18'; ctx.fill();
    ctx.fillStyle = '#ffffff';
    const teeth = 3;
    for (let i = 0; i < teeth; i++) {
      const tx = -mw * 0.66 + (i / (teeth - 1)) * mw * 1.32;
      ctx.beginPath();
      ctx.moveTo(tx - mw * 0.12, mY - mh * 0.92);
      ctx.lineTo(tx + mw * 0.12, mY - mh * 0.92);
      ctx.lineTo(tx,             mY - mh * 0.18);
      ctx.closePath(); ctx.fill();
    }
  } else {
    ctx.strokeStyle = _shade(body, -0.34); ctx.lineWidth = Math.max(1.4, R * 0.07); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, mY - R * 0.12, R * 0.22, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  }

  ctx.restore();
}

// ── colour helpers ──
function _hex(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function _hexLerp(a, b, t) {
  const pa = _hex(a), pb = _hex(b);
  const r = Math.round(pa[0] + (pb[0] - pa[0]) * t);
  const g = Math.round(pa[1] + (pb[1] - pa[1]) * t);
  const bl = Math.round(pa[2] + (pb[2] - pa[2]) * t);
  return `rgb(${r},${g},${bl})`;
}
function _shade(col, amt) {                 // amt < 0 darkens, > 0 lightens
  const p = col.startsWith('rgb') ? col.match(/\d+/g).map(Number) : _hex(col);
  const f = amt < 0 ? (1 + amt) : 1;
  const add = amt > 0 ? amt * 255 : 0;
  const c = i => Math.max(0, Math.min(255, Math.round(p[i] * f + add)));
  return `rgb(${c(0)},${c(1)},${c(2)})`;
}
