// ── ACHIEVEMENTS ───────────────────────────────────────────────────
// All achievements live in this one table. Everything about an achievement —
// its name, description, medal reward, AND the exact requirement to earn it —
// is data here, so adding or tweaking one never touches game logic.
//
// There are TWO kinds of rows, and you can mix them freely:
//
//  ① SIMPLE THRESHOLD  (metric + amount)
//     The achievement unlocks the moment some measured value is >= amount.
//       metric — WHAT is measured. One of:
//         'sink'        — a hole was sunk           (value = 1)
//         'holeInOne'   — sank a hole in one shot   (value = that hole's number)
//         'courseClear' — finished every hole       (value = 1)
//         'drive'       — peak horizontal distance in a single shot, in units
//         'bumpers'     — distinct bumpers struck in a single shot
//       amount — the threshold. e.g. metric 'drive', amount 50000 = "50,000 units
//                in one shot"; metric 'bumpers', amount 5 = "5 bumpers in one shot".
//
//  ② CONDITION  (on + check)
//     For everything threshold checks can't express — sequences ("cloud THEN
//     water"), restraint ("no slams bought"), combos ("super slam into a bumper").
//       on    — WHICH game moment to test on. One of:
//                 'sink'        — a hole was sunk
//                 'rest'        — the ball came to rest (end of a shot)
//                 'cloud'       — the ball bonked a sky cloud
//                 'water'       — the ball entered water
//                 'bumper'      — the ball struck a bumper
//                 'birdie'      — the ball hit the ambient birdie
//                 'lava'        — the ball detonated in lava
//                 'missile'     — a demolition missile was launched
//                 'courseClear' — every hole on the course is done
//       check — (c) => true/false.  `c` is a snapshot of everything tracked:
//                 c.level  { id, name }                     — the current course
//                 c.hole   { label, strokes }               — the hole just sunk ('sink' only)
//                 c.shot   { ...per-swing counters/flags... } — reset every swing
//                 c.course { purchases, slamsBought, ... }   — reset every course
//               See the Ach engine at the bottom for the full list of c.shot /
//               c.course fields. Tweaking a check or a threshold is all data — no
//               other file needs touching.
//
//   medals — the ★ reward, paid out once, the first time it's earned.
//   name / desc — shown on the Profile screen and in the unlock toast.
const ACHIEVEMENTS = [
  // ── Core progression ──────────────────────────────────────────────
  { id: 'first-sink',         name: 'Hole in Done',       desc: 'Sink your very first hole.',            metric: 'sink',        amount: 1,     medals: 1  },
  { id: 'hole-in-one',        name: 'Hole in One',        desc: 'Sink any hole in a single hit.',        metric: 'holeInOne',   amount: 1,     medals: 3  },
  { id: 'better-hole-in-one', name: 'Better Hole in One', desc: 'Sink hole 5 or later in a single hit.', metric: 'holeInOne',   amount: 5,     medals: 5 },
  { id: 'best-hole-in-one', name: 'Best Hole in One', desc: 'Sink hole 17 in a single hit.', metric: 'holeInOne',   amount: 17,     medals: 10 },
  { id: 'first-course',       name: 'Course Cleared',     desc: 'Complete every hole on a course.',      metric: 'courseClear', amount: 1,     medals: 5  },

  // ── Distance drives — peak horizontal distance from shot start in one swing ──
  { id: 'drive-150',          name: 'Fair Distance',      desc: 'Hit the ball at least 3,000 units in a single shot.',  metric: 'drive', amount: 3000,  medals: 1  },
  { id: 'drive-400',          name: 'Long Drive',         desc: 'Hit the ball at least 6,000 units in a single shot.',  metric: 'drive', amount: 6000,  medals: 2  },
  { id: 'drive-800',          name: 'Mighty Drive',       desc: 'Hit the ball at least 10,000 units in a single shot.',  metric: 'drive', amount: 10000,  medals: 4  },
  { id: 'drive-1500',         name: 'Remarkable Drive',   desc: 'Hit the ball at least 15,000 units in a single shot.', metric: 'drive', amount: 15000, medals: 8  },
  { id: 'drive-2500',         name: 'Legendary Drive',    desc: 'Hit the ball at least 25,000 units in a single shot.', metric: 'drive', amount: 25000, medals: 15 },
  { id: 'drive-40000',        name: 'To the Moon',        desc: 'Hit the ball at least 40,000 units in a single shot.', metric: 'drive', amount: 40000, medals: 25 },

  // ── Bumpers — distinct bumper objects bounced off in a single shot ──
  { id: 'triple-bumper',      name: 'Pin Ball',           desc: 'Bounce off three different bumpers in one shot.',      metric: 'bumpers', amount: 3,   medals: 5  },
  { id: 'pinball-wizard',     name: 'Pinball Wizard',     desc: 'Bounce off five different bumpers in one shot.',       metric: 'bumpers', amount: 5,   medals: 10 },

  // ── Walls (the course is bounded by a "back wall" behind the tee and a far wall) ──
  { id: 'there-and-back',     name: 'Trick Shot', desc: 'Bounce off the back wall, then sink hole 1.',
    on: 'sink',  check: c => c.hole.label === 1 && c.shot.wallBack > 0,                          medals: 8  },
  { id: 'wall-to-wall',       name: 'Wall to Wall',       desc: 'Touch both the back wall and the far wall in a single shot.',
    on: 'rest',  check: c => c.shot.wallBack > 0 && c.shot.wallFar > 0,                          medals: 6  },
  { id: 'long-way-round',     name: 'The Long Way Round', desc: 'Sink a hole on a shot that reached the far wall.',
    on: 'sink',  check: c => c.shot.wallFar > 0,                                                 medals: 5  },

  // ── Clouds ────────────────────────────────────────────────────────
  { id: 'head-in-clouds',     name: 'Head in the Clouds', desc: 'Bonk off a cloud high in the sky.',
    on: 'cloud', check: c => c.shot.clouds >= 1,                                                 medals: 1  },
  { id: 'cloud-surfer',       name: 'Cloud Surfer',       desc: 'Bounce off three clouds in a single shot.',
    on: 'cloud', check: c => c.shot.clouds >= 3,                                                 medals: 6  },
  { id: 'out-of-the-clouds',  name: 'Out of the Clouds',  desc: 'Hit a cloud, then fall straight into water.',
    on: 'water', check: c => c.shot.cloudThenWater,                                              medals: 8  },

  // ── The birdie ────────────────────────────────────────────────────
  { id: 'birdie-hunter',      name: 'Birdie Hunter',      desc: 'Strike the birdie out of the sky.',
    on: 'birdie', check: c => c.shot.birdies >= 1,                                               medals: 5  },
  { id: 'eagle-eye',          name: 'Eagle Eye',          desc: 'Hit the birdie and sink the hole on the same shot.',
    on: 'sink',  check: c => c.shot.birdies > 0,                                                 medals: 10 },

  // ── Abilities & combos ────────────────────────────────────────────
  { id: 'slam-dunk',          name: 'Slam Dunk',          desc: 'Slam the ball down and sink it on the same shot.',
    on: 'sink',  check: c => c.shot.slams > 0 || c.shot.superSlams > 0,                          medals: 4  },
  { id: 'spike-serve',        name: 'Spike Serve',        desc: 'Super slam directly into a bumper.',
    on: 'bumper', check: c => c.shot.superSlamIntoBumper,                                        medals: 8  },
  { id: 'aviator',            name: 'Aviator',            desc: 'Flap three or more times in a single shot.',
    on: 'rest',  check: c => c.shot.flaps >= 3,                                                  medals: 4  },
  { id: 'demolition-man',     name: 'Demolition Man',     desc: 'Launch a demolition missile.',
    on: 'missile', check: c => c.shot.missiles >= 1,                                             medals: 3  },

  // ── Hazards, daredevilry & flair ──────────────────────────────────
  { id: 'hot-stuff',          name: 'Hot Stuff',          desc: 'Plunge the ball into lava. Ouch.',
    on: 'lava',  check: c => true,                                                               medals: 2  },
  { id: 'comeback-kid',       name: 'Comeback Kid',       desc: 'Sink a hole on a shot where the ball fell off the world first.',
    on: 'sink',  check: c => c.shot.offWorld > 0,                                                medals: 8  },
  { id: 'sky-high',           name: 'Sky High',           desc: 'Soar at least 1,500 units above the tee in a single shot.',
    on: 'rest',  check: c => c.shot.peakHeight >= 1500,                                          medals: 5  },
  { id: 'figure-skater',      name: 'Figure Skater',      desc: 'Bounce off ice three times in a single shot.',
    on: 'rest',  check: c => c.shot.iceBounces >= 3,                                             medals: 4  },
  { id: 'warp-speed',         name: 'Warp Speed',         desc: 'Send the ball screaming past 50 units/tick in one shot.',
    on: 'rest',  check: c => c.shot.maxSpeed >= 50,                                              medals: 6  },

  // ── Restraint (purchases accumulate across the whole course attempt) ──
  { id: 'the-purist',         name: 'The Purist',         desc: 'Sink hole 8 on the Classic course without buying a single slam or flap.',
    on: 'sink',  check: c => c.level.id === 'classic' && c.hole.label === 8
                            && c.course.slamsBought === 0 && c.course.flapsBought === 0,         medals: 12 },
  { id: 'featherweight',      name: 'Featherweight',      desc: 'Clear an entire course without buying a single slam or flap.',
    on: 'courseClear', check: c => c.course.slamsBought === 0 && c.course.flapsBought === 0,     medals: 15 },
  { id: 'minimalist',         name: 'Minimalist',         desc: 'Clear an entire course while buying no more than 10 upgrades.',
    on: 'courseClear', check: c => c.course.purchases <= 10,                                     medals: 20 },

  // ── Silly feats ───────────────────────────────────────────────────
  { id: 'thinking-outside-box', name: 'Thinking Outside the Box', desc: 'Clear the Classic course using The Cube.',
    on: 'courseClear', check: c => c.level.id === 'classic'
                            && typeof selectedBall !== 'undefined' && selectedBall.shape === 'cube', medals: 15 },
];

// Medal payout for finishing a course: a fat one-off the first time ever, then
// a trickle for every completion after that. (Separate from achievement medals.)
const MEDAL_COURSE_FIRST  = 5;
const MEDAL_COURSE_REPEAT = 1;

// Earn an achievement once, paying out its medal reward. Returns the achievement
// object when newly earned (handy for on-screen feedback), otherwise null.
function earnAchievement(id) {
  if (Save.get('achievements.' + id)) return null;
  Save.set('achievements.' + id, true);
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (a && a.medals) Save.add('currency', a.medals);
  return a || null;
}

// Award every not-yet-earned SIMPLE (metric/amount) achievement whose threshold
// is met by `value`. Callers just report "this metric hit this value" and the
// table decides what unlocks. Returns the list of newly-earned achievements.
function checkMetricAchievements(metric, value) {
  const earned = [];
  for (const a of ACHIEVEMENTS) {
    if (a.metric !== metric) continue;
    if (value >= a.amount) {
      const got = earnAchievement(a.id);
      if (got) earned.push(got);
    }
  }
  return earned;
}

// ═══════════════════════════════════════════════════════════════════
//  Ach — CONDITION-ACHIEVEMENT ENGINE & EVENT TRACKER
//  ───────────────────────────────────────────────────────────────────
//  The game reports moments to Ach.fire(event, data) (a cloud bonk, a sink, a
//  purchase…). Ach keeps a running snapshot of the current shot and the current
//  course, then — for the matching `on` rows — runs their check() and awards any
//  that pass. Hot collision paths can use the cheaper Ach.contact()/Ach.sampleTick().
//
//  Every method is defensive: it never throws, so a quirk here can't brick the
//  game loop. Achievements are disabled on Custom courses and in infinite/test
//  mode (so hand-tuned layouts and sandboxing can't farm progress), mirroring the
//  meta-progression gate used elsewhere.
// ═══════════════════════════════════════════════════════════════════
const Ach = (() => {
  // Condition rows grouped by their trigger event, so firing an event only walks
  // the handful of rows that care about it.
  const byEvent = {};
  for (const a of ACHIEVEMENTS) {
    if (!a.on || typeof a.check !== 'function') continue;
    (byEvent[a.on] = byEvent[a.on] || []).push(a);
  }

  function freshShot() {
    return {
      startX: 0, startY: 0,
      wallBack: 0, wallFar: 0,     // back wall = behind the tee; far wall = course end
      clouds: 0,                   // distinct cloud encounters this shot
      bumperHits: 0,               // bumper contacts this shot
      birdies: 0,
      slams: 0, superSlams: 0, flaps: 0, superFlaps: 0, missiles: 0,
      offWorld: 0,                 // times the ball fell off the world this shot
      iceBounces: 0,
      peakHeight: 0,               // max units climbed above the tee
      maxSpeed: 0,                 // peak speed (units/tick)
      maxDist: 0,                  // peak |x - startX|
      cloudThenWater: false,       // last solid thing touched before water was a cloud
      superSlamIntoBumper: false,  // a bumper was struck soon after a super slam
      _lastSolid: null,            // tag of the last solid contact ('cloud','terrain',…)
      _ssArm: 0,                   // ticks left in the "just super-slammed" window
    };
  }

  let shot   = freshShot();
  let course = { purchases: 0, slamsBought: 0, flapsBought: 0 };
  let level  = { id: null, name: null };
  let enabled = false;

  // Window (ticks) after a super slam during which hitting a bumper counts as a
  // "super slam INTO a bumper". ~1.5 s at 60 Hz.
  const SUPER_SLAM_BUMPER_WINDOW = 90;

  // Build the read-only snapshot handed to each check().
  function ctx(data) {
    return {
      level,
      hole:   { label: data && data.holeLabel, strokes: data && data.strokes },
      shot,
      course,
    };
  }

  // Run every condition row registered for `event`; award those that pass.
  function evaluate(event, data) {
    const rows = byEvent[event];
    if (!enabled || !rows) return [];
    const c = ctx(data);
    const earned = [];
    for (const a of rows) {
      if (Save.get('achievements.' + a.id)) continue;
      let pass = false;
      try { pass = !!a.check(c); } catch (e) { pass = false; }
      if (pass) {
        const got = earnAchievement(a.id);
        if (got) earned.push(got);
      }
    }
    return earned;
  }

  // Fold an event's side effects into the running shot/course snapshot.
  function track(event, data) {
    switch (event) {
      case 'wall':
        if (data && data.side === 'back') { shot.wallBack++; shot._lastSolid = 'wall'; }
        else                              { shot.wallFar++;  shot._lastSolid = 'wall'; }
        break;
      case 'cloud':   shot.clouds++;   shot._lastSolid = 'cloud';  break;
      case 'bumper':
        shot.bumperHits++;
        shot._lastSolid = 'bumper';
        if (shot._ssArm > 0) shot.superSlamIntoBumper = true;
        break;
      case 'birdie':  shot.birdies++;  break;
      case 'slam':    shot.slams++;    break;
      case 'superSlam':
        shot.superSlams++;
        shot._ssArm = SUPER_SLAM_BUMPER_WINDOW;   // arm the "into a bumper" window
        break;
      case 'flap':      shot.flaps++;      break;
      case 'superFlap': shot.superFlaps++; break;
      case 'missile':   shot.missiles++;   break;
      case 'offWorld':  shot.offWorld++;   break;
      case 'water':
        // "Straight into water" = the previous solid contact was a cloud.
        shot.cloudThenWater = shot._lastSolid === 'cloud';
        break;
      default: break;
    }
  }

  // The universal entry point: track the event, then award any condition rows it
  // satisfies. By default newly-earned achievements are toasted immediately (great
  // for mid-flight unlocks); pass { toast:false } to instead get them returned so
  // the caller can batch them into a single toast (used by the sink/rest paths).
  function fire(event, data, opts) {
    let earned = [];
    try {
      track(event, data);
      earned = evaluate(event, data);
    } catch (e) { /* never let an achievement check break the game */ }
    const toast = !opts || opts.toast !== false;
    if (toast && earned.length && typeof showAchievementToasts === 'function') {
      showAchievementToasts(earned);
    }
    return earned;
  }

  // Cheap tracker for the very hot terrain-collision path: just remembers the last
  // solid surface touched (for the cloud→water check) and tallies ice bounces. No
  // condition rows are evaluated here.
  function contact(tag) {
    if (!shot) return;
    shot._lastSolid = tag;
    if (tag === 'ice') shot.iceBounces++;
  }

  // Per-physics-tick sampler: track peak altitude, speed and distance, and age the
  // super-slam→bumper window. Reads the global ball; a no-op before a shot exists.
  function sampleTick() {
    if (typeof ball === 'undefined' || !shot) return;
    const climb = shot.startY - ball.y;
    if (climb > shot.peakHeight) shot.peakHeight = climb;
    const sp = Math.hypot(ball.vx, ball.vy);
    if (sp > shot.maxSpeed) shot.maxSpeed = sp;
    const d = Math.abs(ball.x - shot.startX);
    if (d > shot.maxDist) shot.maxDist = d;
    if (shot._ssArm > 0) shot._ssArm--;
  }

  // A new swing begins — reset the per-shot snapshot and anchor its start point.
  function shotStart() {
    shot = freshShot();
    if (typeof ball !== 'undefined') { shot.startX = ball.x; shot.startY = ball.y; }
  }

  // A fresh course attempt begins — reset the per-course snapshot and capture the
  // level identity + whether achievements should count on it at all.
  function courseStart(lvl) {
    course = { purchases: 0, slamsBought: 0, flapsBought: 0 };
    shot   = freshShot();
    level  = { id: lvl && lvl.id, name: lvl && lvl.name };
    const inf = (typeof game !== 'undefined' && game.infinite);
    enabled = !inf && !!lvl && !lvl.custom;
  }

  // Record a shop purchase against the current course attempt. Super slam/flap
  // upgrades count as slam/flap purchases for the restraint achievements.
  function purchase(item) {
    course.purchases++;
    if (item === 'slams' || item === 'superSlam') course.slamsBought++;
    if (item === 'flaps' || item === 'superFlap') course.flapsBought++;
  }

  return { fire, contact, sampleTick, shotStart, courseStart, purchase };
})();
