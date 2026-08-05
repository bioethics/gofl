// ─────────────────────────────────────────────────────────────────
//  BALLS — catalog, stat system, custom-ball mutator, shared renderer
//
//  This is the ONE place to tweak how every gofl ball looks and feels.
//  It loads right after save.js (so it can persist the custom ball) and
//  before game-physics.js (which reads BALL_TYPES / ballStat / effectiveRadius).
//
//  Three big ideas live here:
//    1. BALL_STATS  — a data table of tunable "feel" knobs. Every stat is a
//                     MULTIPLIER that defaults to 1.0, so a ball that lists no
//                     stats behaves exactly like the physics baseline. The
//                     Standard ball is therefore byte-for-byte the old ball.
//    2. BALL_TYPES  — the catalog. Each ball is plain data: a few stats, a
//                     visual (colour / edge / accent / pattern) and an unlock.
//    3. The custom ball + a mutator engine (mutate / randomise / breed) that
//                     nudges those same stats in (semi-)unpredictable ways.
//
//  Physics reads stats through ballStat(ball, key); rendering goes through
//  drawBallVisual(). Add a stat by appending to BALL_STATS and honouring it at
//  the one physics site noted in its `applied` comment.
// ─────────────────────────────────────────────────────────────────

// ── STAT SCHEMA ────────────────────────────────────────────────────
// Each stat:
//   key        — property name under a ball's `stats:{}`
//   label      — display name
//   default    — baseline value (always 1 for the multipliers → standard ball)
//   min / max  — clamp used by mutate / randomise (and the sensible-range roll)
//   pip        — value-deviation that fills one pip in the readout (cap 3 pips)
//   applied    — where in the code it takes effect (doc only)
const BALL_STATS = [
  { key: 'power',        label: 'Power',        default: 1, min: 0.65, max: 1.45, pip: 0.13, applied: 'base hit force (pre-Drive upgrade) in mouseup' },
  { key: 'driveStr',     label: 'Drive Str',    default: 1, min: 0.50, max: 1.60, pip: 0.18, applied: 'how much each Drive level amplifies range/force' },
  { key: 'accuracy',     label: 'Accuracy',     default: 1, min: 0.55, max: 1.45, pip: 0.15, applied: 'drive aim spread (mouseup)' },
  { key: 'slam',         label: 'Slam',         default: 1, min: 0.55, max: 1.65, pip: 0.18, applied: 'trySlam / fireSuprSlam' },
  { key: 'superSlam',    label: 'Super-Slam',   default: 1, min: 0.50, max: 1.60, pip: 0.18, applied: 'fireSuprSlam (on top of slam)' },
  { key: 'flapUp',       label: 'Flap Lift',    default: 1, min: 0.55, max: 1.55, pip: 0.16, applied: 'tryFlap + super-flap lift' },
  { key: 'flapFwd',      label: 'Flap Thrust',  default: 1, min: 0.45, max: 1.65, pip: 0.18, applied: 'tryFlap + super-flap boost' },
  { key: 'superFlapTime',label: 'Super-Flap',   default: 1, min: 0.50, max: 1.50, pip: 0.16, applied: 'superFlapMaxFrames' },
  { key: 'bounce',       label: 'Bounce',       default: 1, min: 0.05, max: 1.95, pip: 0.28, applied: 'every surface/object/wall bounce' },
  { key: 'glide',        label: 'Glide',        default: 1, min: 0.50, max: 1.70, pip: 0.18, applied: 'air drag (step) — higher = less drag, more range' },
  { key: 'weight',       label: 'Weight',       default: 1, min: 0.45, max: 1.95, pip: 0.28, applied: 'gravity felt per tick (step)' },
  { key: 'magnet',       label: 'Magnetism',    default: 1, min: 0.00, max: 1.95, pip: 0.32, applied: 'applyMagneticForce' },
  { key: 'size',         label: 'Size',         default: 1, min: 0.60, max: 1.70, pip: 0.16, applied: 'effectiveRadius (collision + sprite)' },
];
const BALL_STAT_BY_KEY = Object.fromEntries(BALL_STATS.map(s => [s.key, s]));

// Discrete special abilities — shown as badges, not pips.
//   skim — number of low-bounce skips across a liquid surface (water/lava/sand)
//          before the ball sinks/bogs. Re-armed each shot. See checkLiquidHazards.
const BALL_SPECIALS = [
  { key: 'skim', label: 'Skim',   glyph: '≈', desc: () => 'Skims liquids until speed drops' },
  { key: 'void', label: 'Void',   glyph: '◈', desc: () => '2× payout — then consumes the hole' },
  { key: 'cube', label: 'Cube',   glyph: '■', desc: () => 'Ball becomes a tumbling cube' },
];

// Resolve a stat for any ball object. Missing → baseline. Also reads a legacy
// top-level `bounceMul` so nothing breaks if an old ball still carries one.
function ballStat(b, key) {
  if (!b) return BALL_STAT_BY_KEY[key]?.default ?? 1;
  const v = b.stats?.[key];
  if (typeof v === 'number') return v;
  if (key === 'bounce' && typeof b.bounceMul === 'number') return b.bounceMul;
  return BALL_STAT_BY_KEY[key]?.default ?? 1;
}

// How many of a special a ball has (0 if none).
function ballSpecial(b, key) {
  const v = b?.specials?.[key];
  return typeof v === 'number' ? v : 0;
}

// Physical radius = authored base radius × the size stat. Keeps catalog balls
// (size = 1) at their exact old radius while letting the mutator grow/shrink.
function effectiveRadius(b) {
  const base = b?.radius ?? 6;
  return base * ballStat(b, 'size');
}

// ── CATALOG ────────────────────────────────────────────────────────
// `radius`  — base physical radius (final radius = radius × size stat)
// `color`   — fill · `stroke` — edge · `accent` — pattern/detail colour
// `pattern` — solid | stripe | spots | swirl | ring | split | star | grid
// `stats`   — only the knobs that differ from 1.0 (everything else = baseline)
// `specials`— discrete abilities, e.g. { skim: 1 }
// `unlock`  — 'always' | {type:'achievement',id} | {type:'purchase',cost}
const BALL_TYPES = [
  {
    id: 'classic', name: 'Standard GOFL Ball', desc: 'the original — solid all-rounder',
    radius: 6, color: '#f7f3e8', stroke: '#1c2418', accent: '#d8d2c0', pattern: 'solid',
    stats: {}, unlock: 'always',
  },
  {
    id: 'pinkie', name: 'Bouncy Ball', desc: 'small, pink, and extremely enthusiastic',
    radius: 4.5, color: '#ff6fa8', stroke: '#7a2c5a', accent: '#ffd0e4', pattern: 'spots',
    stats: { bounce: 1.4, flapUp: 1.15, flapFwd: 1.2, weight: 0.82, slam: 0.85, accuracy: 0.9, superFlapTime: 1.2 },
    unlock: 'always',
  },
  {
    id: 'boulder', name: 'The Boulder', desc: 'massive and barely bounces — a menace',
    radius: 10, color: '#8a7f72', stroke: '#3d3730', accent: '#6b6056', pattern: 'grid',
    stats: { bounce: 0.35, weight: 1.55, slam: 1.5, superSlam: 1.4, power: 0.85, flapUp: 0.7, flapFwd: 0.8, magnet: 1.35, accuracy: 1.15, superFlapTime: 0.8, glide: 0.8 },
    unlock: 'always',
  },
  {
    id: 'marble', name: 'Glass Marble', desc: 'tiny and nearly frictionless — good luck',
    radius: 3.5, color: '#c8f0ff', stroke: '#5ba8cc', accent: '#ffffff', pattern: 'swirl',
    stats: { bounce: 0.85, weight: 0.9, accuracy: 1.35, power: 0.9, slam: 0.9, magnet: 0.55, glide: 1.5 },
    unlock: 'always',
  },
  {
    id: 'superball', name: 'Superball', desc: 'full-size but absolutely unhinged bounce',
    radius: 6, color: '#ffe94d', stroke: '#b8860b', accent: '#ff7a3a', pattern: 'star',
    stats: { bounce: 1.85, flapUp: 1.2, flapFwd: 1.3, weight: 0.85, accuracy: 0.78, power: 1.05, slam: 1.1, superSlam: 1.2, superFlapTime: 1.3, glide: 1.15 },
    // Everything ships unlocked for now — re-gate later by restoring e.g.
    // { type: 'achievement', id: 'first-sink' } or { type: 'purchase', cost: 8 }.
    unlock: 'always',
  },
  {
    id: 'lead', name: 'Lead Weight', desc: 'barely moves, never bounces — and it eats holes',
    radius: 6, color: '#505050', stroke: '#1a1a1a', accent: '#707078', pattern: 'ring',
    stats: { bounce: 0.05, weight: 1.95, slam: 1.8, superSlam: 1.5, power: 0.72, flapUp: 0.55, flapFwd: 0.6, magnet: 1.6, accuracy: 1.2, superFlapTime: 0.6, glide: 0.65 },
    specials: { void: 1 },
    unlock: 'always',
  },
  {
    id: 'beach', name: 'Beach Ball', desc: 'comically large, floaty — and it skips on water',
    radius: 14, color: '#ff6633', stroke: '#cc2200', accent: '#ffe14d', pattern: 'split',
    stats: { bounce: 0.9, weight: 0.5, flapUp: 1.4, flapFwd: 1.3, superFlapTime: 1.5, power: 0.9, slam: 0.7, accuracy: 0.85, magnet: 0.7, glide: 1.45 },
    specials: { skim: 1 },
    unlock: 'always',   // was { type: 'purchase', cost: 8 } — re-gate later
  },
  {
    // A genuine physics CUBE: per-corner rigid-body terrain contacts with real
    // torque (collideCubeTerrain in game-physics.js) — it tumbles, catches its
    // corners, and topples downhill. Visually a deadpan twin of the Standard
    // ball: same cream fill, same ink edge… just square.
    id: 'cube', name: 'The Cube', desc: 'a literal cube — tumbles and ricochets with reckless jank',
    radius: 12, color: '#f7f3e8', stroke: '#1c2418', accent: '#d8d2c0', pattern: 'solid', shape: 'cube',
    stats: { bounce: 0.7, weight: 1.2, accuracy: 0.7, glide: 0.85, slam: 1.2 },
    unlock: 'always',
  },
];

// A ball is available if free, its gating achievement is earned, or it's been
// bought with medals (recorded in Save.unlocks.balls). The custom ball is always
// available (appended below with unlock:'always').
function isBallUnlocked(type) {
  const u = type.unlock;
  if (!u || u === 'always') return true;
  if (u.type === 'achievement') return !!Save.get('achievements.' + u.id);
  if (u.type === 'purchase')    return !!Save.get('unlocks.balls.' + type.id);
  return false;
}

// Spend medals to permanently unlock a purchasable ball.
function buyBall(type) {
  if (!type.unlock || type.unlock.type !== 'purchase') return false;
  if (Save.get('unlocks.balls.' + type.id)) return true; // already owned
  const cost = type.unlock.cost;
  if ((Save.get('currency') || 0) < cost) return false;
  Save.add('currency', -cost);
  Save.set('unlocks.balls.' + type.id, true);
  return true;
}

// ── THREE CUSTOM BALLS ─────────────────────────────────────────────
// Three persistent, mutable balls. Each lives in Save.settings.customBalls[0..2]
// and is mirrored into a live BALL_TYPES entry. All are freely available in the
// ball picker and cross-breedable. The mutator operates on whichever one is
// currently "active" (activeCustomIdx, selected via the tab strip).
// "custom" (singular) is kept as a legacy alias for index 0 so old saves migrate.
const CUSTOM_BALL_IDS    = ['custom-1', 'custom-2', 'custom-3'];
const CUSTOM_UNIT_LABELS = ['UNIT-01',  'UNIT-02',  'UNIT-03'];

// True for any of the three custom-ball ids.
function isCustomBallId(id) { return CUSTOM_BALL_IDS.includes(id); }

// Which custom ball is active in the mutator right now.
let activeCustomIdx = 0;
function activeCustomBall() { return customBalls[activeCustomIdx]; }

// Starting visuals for each unit — distinct enough to tell apart at a glance.
const _UNIT_STARTS = [
  { color: '#cfe8d8', stroke: '#2a3a26', accent: '#7fbf9a', pattern: 'ring'   },
  { color: '#e8d0cf', stroke: '#3a2628', accent: '#bf7f82', pattern: 'swirl'  },
  { color: '#d0d4e8', stroke: '#262a3a', accent: '#7f8fbf', pattern: 'speckle'},
];

function _freshCustomBall(idx) {
  return {
    name:       CUSTOM_UNIT_LABELS[idx],
    radius:     6,
    color:      _UNIT_STARTS[idx].color,
    stroke:     _UNIT_STARTS[idx].stroke,
    accent:     _UNIT_STARTS[idx].accent,
    pattern:    _UNIT_STARTS[idx].pattern,
    stats:      {},
    specials:   {},
    generation: 0,
  };
}

function _loadCustomBalls() {
  // New format: settings.customBalls is an array of 3 objects.
  let arr = Save.get('settings.customBalls');
  // Legacy migration: single-ball save (settings.customBall) → index 0.
  const legacy = Save.get('settings.customBall');
  if (!Array.isArray(arr) || arr.length < 3) arr = [legacy, null, null];
  return arr.map((data, idx) => {
    if (!data || typeof data !== 'object') return _freshCustomBall(idx);
    const def = _freshCustomBall(idx);
    for (const k in def) if (data[k] === undefined) data[k] = def[k];
    if (typeof data.stats    !== 'object' || !data.stats)    data.stats    = {};
    if (typeof data.specials !== 'object' || !data.specials) data.specials = {};
    delete data.revealed;  // legacy
    return data;
  });
}

// The three live BALL_TYPES entries.
const customBalls = CUSTOM_BALL_IDS.map((id, idx) =>
  Object.assign({ id, unlock: 'always', isCustom: true, desc: CUSTOM_UNIT_LABELS[idx] },
                _loadCustomBalls()[idx])
);
customBalls.forEach(b => BALL_TYPES.push(b));

// Backwards-compat shim: game-boot.js sometimes still references `customBall` (idx 0).
const customBall = customBalls[0];

function saveCustomBall(idx) {
  const b = customBalls[idx];
  const all = (() => { const v = Save.get('settings.customBalls'); return Array.isArray(v) && v.length >= 3 ? v : [null, null, null]; })();
  all[idx] = { name: b.name, radius: b.radius, color: b.color, stroke: b.stroke,
               accent: b.accent, pattern: b.pattern, stats: b.stats,
               specials: b.specials, generation: b.generation };
  Save.set('settings.customBalls', all);
  b.desc = `gen ${b.generation} · ${_describeCustomShort(b)}`;
  if (typeof selectedBall !== 'undefined' && selectedBall && selectedBall.id === b.id
      && typeof ball !== 'undefined') ball.radius = effectiveRadius(b);
}
function saveAllCustomBalls() { [0,1,2].forEach(saveCustomBall); }

// No hidden-trait system — all stats are always shown.
function isStatRevealed() { return true; }

function _describeCustomShort(b) {
  let best = null, bestDev = 0.08;
  for (const s of BALL_STATS) {
    const dev = ballStat(b, s.key) - s.default;
    if (Math.abs(dev) > Math.abs(bestDev)) { bestDev = dev; best = s; }
  }
  return best ? (bestDev > 0 ? 'high ' : 'low ') + best.label.toLowerCase() : 'balanced';
}
// Legacy shim used by old game-boot code still referencing customBall.
function describeCustomShort() { return _describeCustomShort(customBall); }

// ── MUTATION ENGINE ────────────────────────────────────────────────
const _clampStat = (key, v) => {
  const s = BALL_STAT_BY_KEY[key];
  return Math.max(s.min, Math.min(s.max, v));
};
const _rand   = (a, b) => a + Math.random() * (b - a);
const _pick   = arr => arr[(Math.random() * arr.length) | 0];
const _round2 = v => Math.round(v * 100) / 100;

const MUTATION_CODENAMES = [
  'Quicksilver', 'Tungsten', 'Zephyr', 'Basalt', 'Vellum', 'Cobalt', 'Ferrous', 'Halcyon',
  'Cinder', 'Prism', 'Vortex', 'Onyx', 'Nimbus', 'Aether', 'Gypsum', 'Verdigris', 'Ozone', 'Quartz',
];

function _rollOneMutation(b) {
  const keys = BALL_STATS.map(s => s.key);
  for (let i = keys.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [keys[i], keys[j]] = [keys[j], keys[i]]; }
  const chosen = keys.slice(0, 3);
  const effects = chosen.map((key, i) => {
    const strong = Math.random() < 0.5;
    const mag = strong ? _rand(0.18, 0.34) : _rand(0.06, 0.13);
    let dir = Math.random() < 0.5 ? -1 : 1;
    const cur = ballStat(b, key);
    let to = _clampStat(key, _round2(cur + dir * mag));
    if (to === cur) { dir = -dir; to = _clampStat(key, _round2(cur + dir * mag)); }
    return { key, label: BALL_STAT_BY_KEY[key].label, strong, dir: to >= cur ? 1 : -1, to, known: i < 2 };
  });
  return { codename: _pick(MUTATION_CODENAMES), effects };
}

// Roll two splice choices for the active custom ball.
function rollMutationOptions(n = 2) {
  const b = activeCustomBall();
  const opts = [];
  for (let i = 0; i < n; i++) opts.push(_rollOneMutation(b));
  if (n === 2 && opts[0].codename === opts[1].codename)
    opts[1].codename = _pick(MUTATION_CODENAMES.filter(c => c !== opts[0].codename));
  return opts;
}

// Commit a chosen splice. Also applies a subtle visual nudge based on net direction.
// Small chance the hidden effect is a special-ability change (void on/off).
function applyMutationOption(opt, idx = activeCustomIdx) {
  const b = customBalls[idx];
  for (const e of opt.effects) b.stats[e.key] = e.to;
  b.generation++;
  // ~10% chance the hidden effect toggles the void special.
  if (Math.random() < 0.10) {
    if (b.specials.void) delete b.specials.void;
    else b.specials.void = 1;
  }
  // ~5% chance the hidden effect mutates the ball into (or out of) a cube.
  // Rarer than void — it's a dramatic transformation.
  if (Math.random() < 0.05) {
    if (b.specials.cube) delete b.specials.cube;
    else b.specials.cube = 1;
  }
  // Subtle visual nudge: accent shifts warm (more ups) or cool (more downs).
  const net = opt.effects.reduce((a, e) => a + e.dir, 0);
  if      (net > 0) b.accent = _pick(_WARM_PALETTE);
  else if (net < 0) b.accent = _pick(_COOL_PALETTE);
  saveCustomBall(idx);
}

// Full randomise — also does a stat-informed visual overhaul.
function randomizeCustomBall(idx = activeCustomIdx) {
  const b = customBalls[idx];
  for (const s of BALL_STATS) {
    const t = (Math.random() + Math.random()) / 2;
    b.stats[s.key] = _round2(_clampStat(s.key, s.min + t * (s.max - s.min)));
  }
  b.specials = {};
  if (Math.random() < 0.22) b.specials.skim = 1;
  b.generation++;
  visualMutateCustomBall(idx);   // full visual overhaul, also saves
}

// Breed toward an owned ball (catalog or another custom).
const BREED_PULL = 0.35;
function breedCustomBall(withId, idx = activeCustomIdx) {
  const b = customBalls[idx];
  const other = BALL_TYPES.find(t => t.id === withId);
  if (!other || other.id === b.id) return null;
  for (const s of BALL_STATS) {
    const cur = ballStat(b, s.key);
    const tgt = ballStat(other, s.key);
    b.stats[s.key] = _round2(_clampStat(s.key, cur + (tgt - cur) * BREED_PULL));
  }
  const otherSkim = ballSpecial(other, 'skim');
  if (otherSkim > 0 && Math.random() < BREED_PULL + 0.2)
    b.specials.skim = Math.max(ballSpecial(b, 'skim'), 1);
  b.generation++;
  saveCustomBall(idx);
  return other;
}

// Reset to a clean standard-statted slate with original visuals.
function resetCustomBall(idx = activeCustomIdx) {
  const b = customBalls[idx];
  const fresh = _freshCustomBall(idx);
  b.stats = {}; b.specials = {}; b.generation = 0;
  b.color = fresh.color; b.stroke = fresh.stroke; b.accent = fresh.accent; b.pattern = fresh.pattern;
  saveCustomBall(idx);
}

// ── APPEARANCE ─────────────────────────────────────────────────────
const BALL_PATTERNS = ['solid', 'stripe', 'spots', 'swirl', 'ring', 'split', 'star', 'grid', 'speckle'];

const _BALL_PALETTE = [
  '#f7f3e8', '#ffe94d', '#ff6fa8', '#ff6633', '#7fdc9a', '#5fc8f0', '#c8a0ff',
  '#cfe8d8', '#8a7f72', '#505050', '#c8f0ff', '#e08030', '#50dca0', '#ffd666',
  '#2a3a26', '#7a2c5a', '#1a1a1a', '#0c3878', '#b8860b', '#5ba8cc',
];
// Warm/cool palettes for mutation nudges and visual mutation.
const _WARM_PALETTE = ['#ff6633','#ffd666','#ff9944','#e08030','#ff4a4a','#c84830','#ffe94d','#ff6fa8'];
const _COOL_PALETTE = ['#5fc8f0','#50dca0','#7fdc9a','#c8f0ff','#c8a0ff','#aef4e6','#7fbf9a','#5ba8cc'];

// Visual mutation: let the ball's stats shape its look.
// Called after randomise and on the dedicated "🧬 Mutate Visuals" button.
function visualMutateCustomBall(idx = activeCustomIdx) {
  const b = customBalls[idx];
  // Score the ball's "power" feel vs "precision" feel.
  const powerScore   = (ballStat(b,'weight') + ballStat(b,'slam') + ballStat(b,'power')) / 3;
  const preciseScore = (ballStat(b,'accuracy') + ballStat(b,'glide')) / 2;
  const bouncy = ballStat(b, 'bounce');
  const warm = powerScore > preciseScore;
  b.color  = _pick(warm ? _WARM_PALETTE : _COOL_PALETTE);
  b.accent = _pick(warm ? _WARM_PALETTE : _COOL_PALETTE);
  b.stroke = _pick(['#1a1a1a','#2a3a26','#3a2628','#262a3a','#3a2a1a','#0c1a24']);
  // Pattern influenced by dominant stat.
  const cands = [];
  if (bouncy         > 1.2) cands.push('spots', 'star', 'speckle');
  if (ballStat(b,'weight') > 1.2) cands.push('grid', 'ring', 'speckle');
  if (ballStat(b,'glide')  > 1.1) cands.push('swirl', 'stripe');
  if (ballStat(b,'slam')   > 1.2) cands.push('star', 'split');
  if (bouncy         < 0.6) cands.push('solid', 'ring');
  b.pattern = _pick(cands.length ? cands : BALL_PATTERNS);
  saveCustomBall(idx);
}

// Full random look (ignores stats) — also used by game-boot's "Reroll Look" button.
function rerollCustomLook(idx = activeCustomIdx) {
  const b = customBalls[idx];
  b.color   = _pick(_BALL_PALETTE);
  b.accent  = _pick(_BALL_PALETTE);
  b.stroke  = _pick(['#1a1a1a','#2a3a26','#3a2628','#262a3a','#3a2a1a','#0c1a24']);
  b.pattern = _pick(BALL_PATTERNS);
  saveCustomBall(idx);
}

// ── SHARED RENDERER ────────────────────────────────────────────────
// Draws a ball at (cx,cy) radius r in WHATEVER space the caller is in (world for
// gameplay, canvas-local for previews). `rot` rotates the pattern (gameplay
// passes a roll angle derived from x). Standard 'solid' balls render exactly as
// the old flat fill + stroke, so the base ball is visually unchanged.
function drawBallVisual(ctx, cx, cy, r, b, rot = 0) {
  if (r <= 0.4) return;
  const fill   = b?.color  || '#f7f3e8';
  const edge   = b?.stroke || '#1c2418';
  const accent = b?.accent || edge;
  const pattern = b?.pattern || 'solid';
  const isCube  = b?.shape === 'cube' || ballSpecial(b, 'cube') > 0;
  // The drawn square's half-side. Sized so its footprint roughly matches the
  // circular collision body (corners poke out a touch — reads as a chunky cube).
  const hs = r * 0.86;

  // Trace the body outline (square for a cube, else a circle) into the current path.
  const bodyPath = () => {
    ctx.beginPath();
    if (isCube) {
      const c = Math.cos(rot), s = Math.sin(rot);
      const corners = [[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]];
      corners.forEach(([lx, ly], i) => {
        const x = cx + lx * c - ly * s, y = cy + lx * s + ly * c;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      });
      ctx.closePath();
    } else {
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
    }
  };

  ctx.save();
  // Base fill
  bodyPath();
  ctx.fillStyle = fill;
  ctx.fill();

  if (pattern !== 'solid') {
    // Clip to the body so every pattern stays inside the shape.
    ctx.save();
    bodyPath();
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = accent;
    ctx.strokeStyle = accent;

    if (pattern === 'stripe') {
      ctx.lineWidth = Math.max(1, r * 0.34);
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(-r * 1.4, i * r * 0.7 - r * 0.18);
        ctx.lineTo(r * 1.4, i * r * 0.7 - r * 0.18);
        ctx.stroke();
      }
    } else if (pattern === 'spots') {
      const pts = [[0.0, -0.45], [-0.5, 0.1], [0.45, 0.2], [-0.1, 0.55], [0.55, -0.3]];
      for (const [px, py] of pts) {
        ctx.beginPath();
        ctx.arc(px * r, py * r, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pattern === 'swirl') {
      ctx.lineWidth = Math.max(1, r * 0.22);
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 3.4; a += 0.2) {
        const rr = (a / (Math.PI * 3.4)) * r * 0.95;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else if (pattern === 'ring') {
      ctx.lineWidth = Math.max(1, r * 0.26);
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2); ctx.fill();
    } else if (pattern === 'split') {
      ctx.beginPath();
      ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.lineTo(r, r); ctx.lineTo(-r, r); ctx.closePath();
      ctx.fill();
      // a contrasting wedge for a beach-ball feel
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.arc(0, 0, r, Math.PI * 1.15, Math.PI * 1.5); ctx.closePath();
      ctx.fill();
    } else if (pattern === 'star') {
      const spikes = 5, outer = r * 0.82, inner = r * 0.36;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const rr = i % 2 ? inner : outer;
        const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill();
    } else if (pattern === 'grid') {
      ctx.lineWidth = Math.max(1, r * 0.16);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(i * r * 0.5, -r); ctx.lineTo(i * r * 0.5, r); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r, i * r * 0.5); ctx.lineTo(r, i * r * 0.5); ctx.stroke();
      }
    } else if (pattern === 'speckle') {
      // Deterministic golden-angle speckles — same positions every frame regardless of rot.
      const N = Math.max(6, Math.round(r * 1.2));
      for (let i = 0; i < N; i++) {
        const ga = i * 2.399;
        const sr = r * 0.12 + (i % 5) * r * 0.10;
        const px = Math.cos(ga) * sr, py = Math.sin(ga) * sr;
        const pr = Math.max(1, r * (0.06 + (i % 3) * 0.04));
        ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // Edge — always last so it crisply rims the sprite (matches the old look).
  bodyPath();
  ctx.lineWidth = Math.max(1, r * 0.18);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = edge;
  ctx.stroke();
  ctx.restore();
}

// ── STAT READOUT (pip HTML) ────────────────────────────────────────
// Builds the at-a-glance pip rows for a ball. A centred 3-left / 3-right pip
// strip reads as "lower ◂ standard ▸ higher". Unrevealed stats show "?".
function _statPips(b, s) {
  const revealed = isStatRevealed(b, s.key);
  const v   = ballStat(b, s.key);
  const dev = v - s.default;
  // Any non-zero change fills at least one pip, so a tiny tweak still reads as
  // "different from standard" rather than looking untouched.
  let n = revealed ? Math.min(3, Math.round(Math.abs(dev) / s.pip)) : 0;
  if (revealed && n === 0 && Math.abs(dev) > 1e-6) n = 1;
  const up  = dev > 0;
  let html = '<span class="stat-pips">';
  // left (lower) cells, filled from the centre outward
  for (let i = 3; i >= 1; i--) {
    const on = revealed && !up && n >= i;
    html += `<i class="pip less${on ? ' on' : ''}"></i>`;
  }
  html += '<b class="pip-mid"></b>';
  for (let i = 1; i <= 3; i++) {
    const on = revealed && up && n >= i;
    html += `<i class="pip more${on ? ' on' : ''}"></i>`;
  }
  html += '</span>';
  return html;
}
function _statValLabel(b, s) {
  if (!isStatRevealed(b, s.key)) return '<span class="stat-val unknown">?</span>';
  const dev = Math.round((ballStat(b, s.key) - s.default) * 100);
  if (dev === 0) return '<span class="stat-val std">std</span>';
  return `<span class="stat-val">${dev > 0 ? '+' : ''}${dev}%</span>`;
}
// Stat block for a ball. opts.changedOnly → only show stats that differ from
// standard (or are still hidden), with a "balanced" note when nothing differs —
// ideal for the picker. The mutator passes no opts to show the full readout.
function ballStatRowsHTML(b, opts = {}) {
  let rows = '';
  for (const s of BALL_STATS) {
    if (opts.changedOnly) {
      const differs = Math.abs(ballStat(b, s.key) - s.default) > 1e-6;
      if (!differs && isStatRevealed(b, s.key)) continue;
    }
    rows += `<div class="stat-row"><span class="stat-name">${s.label}</span>${_statPips(b, s)}${_statValLabel(b, s)}</div>`;
  }
  const badges = ballBadgesHTML(b);
  if (opts.changedOnly && !rows && !badges) {
    return `<div class="stat-rows"><div class="stat-row"><span class="stat-name" style="opacity:0.5;width:auto">Balanced — no tweaks</span></div></div>`;
  }
  return `<div class="stat-rows">${rows}</div>${badges}`;
}
// Special-ability badges (e.g. skim). Returns '' when the ball has none.
function ballBadgesHTML(b) {
  let badges = '';
  for (const sp of BALL_SPECIALS) {
    const n = ballSpecial(b, sp.key);
    if (n > 0) badges += `<span class="ball-badge" title="${sp.desc(n)}">${sp.glyph} ${sp.label}${n > 1 ? ' ×' + n : ''}</span>`;
  }
  return badges ? `<div class="ball-badges">${badges}</div>` : '';
}

// ── TEST CHAMBER LEVEL ─────────────────────────────────────────────
// A self-contained sandbox: flat tee, grass + ice strips, water/sand/lava
// basins (to feel out skim & weight), bumpers and a magnet/anti-magnet pair,
// and a launch ramp. No holes (so sinking never pops the shop) and flagged
// custom (no achievements). Launched by enterTestChamber() with infinite
// abilities so every mechanic is available to try.
function makeTestChamberLevel() {
  return {
    id: 'test-chamber',
    name: 'Test Chamber',
    custom: true,
    worldWidth: 6200,
    colors: { skyTop: '#cfd8dc', skyBot: '#aebfc2' },
    terrain: [
      [-300, 560], [-200, 560], [400, 560],
      [560, 520], [760, 560],                 // a little launch bump
      [1000, 560, 1], [1400, 560, 0],         // grass strip
      [1500, 560, 2], [1900, 560, 0],         // ice strip
      [2100, 560], [2150, 740], [2950, 740], [3000, 560],   // water basin
      [3200, 560], [3250, 720], [3550, 720], [3600, 560],   // sand basin
      [3800, 560], [3850, 700], [4050, 700], [4100, 560],   // lava basin
      [4600, 560], [5200, 560],
      [5500, 560], [5800, 430], [6000, 430], [6200, 560],   // launch ramp
    ],
    holes: [],
    water: [
      { y: 560, xMin: 2100, xMax: 3000, type: 'water' },
      { y: 560, xMin: 3200, xMax: 3600, type: 'sand' },
      { y: 560, xMin: 3800, xMax: 4100, type: 'lava' },
    ],
    objects: [
      { defId: 'bumper',      x: 4400, y: 520, angle: 0, scale: 1.6 },
      { defId: 'bumper',      x: 4520, y: 415, angle: 0, scale: 1.4 },
      { defId: 'magnet',      x: 4760, y: 460, angle: 0, scale: 1.5 },
      { defId: 'anti-magnet', x: 5060, y: 460, angle: 0, scale: 1.5 },
      { defId: 'tall-wall',   x: 5340, y: 470, angle: 0, scale: 1.4 },
    ],
  };
}

// ── EMBEDDED CONTAINMENT-CELL CHAMBER ──────────────────────────────
// Self-contained octagonal physics sandbox. Reads the active custom ball's stats
// live. Walls use grass-like bounce so the ball feels characterful, not rubber.
// Z / z = slam (downward impulse, hold to charge super-slam).
// X / x = flap (upward impulse, hold to activate sustained super-flap).
// Drag to fling; double-click to recenter.
const MutatorChamber = (() => {
  let cv = null, ctx = null, raf = 0, running = false;
  let W = 0, H = 0, cx = 0, cy = 0, apothem = 0, dpr = 1;
  const SIDES = 8;
  const GRAV       = 0.16;
  const CELL_DRAG  = 0.993;
  // Grass-like bounce: uses params.grassBounce when available, else the default.
  const grassBounce = () => (typeof params !== 'undefined' ? params.grassBounce : 0.25);
  // Grass drag applied to tangential velocity on each wall hit.
  const grassDrag   = () => (typeof params !== 'undefined' ? params.grassDrag   : 0.88);

  const b = { x: 0, y: 0, vx: 0, vy: 0, spin: 0 };
  let aiming = false, aimX = 0, aimY = 0;

  // Slam / flap state inside the cell.
  const SLAM_STRENGTH = 4.8;     // tuned for cell scale
  const FLAP_STRENGTH = 3.2;
  const SF_LIFT       = 0.22;    // super-flap lift per tick
  const SF_MAX_VY     = 5.0;
  const SF_BOOST      = 0.06;    // forward nudge per tick
  const SLAM_CD       = 28;
  const FLAP_CD       = 20;
  const SS_CHARGE_MAX = 40;      // ticks to full super-slam charge
  const SF_DURATION   = 90;      // ticks of sustained super-flap
  const SF_HOLD_THR   = 18;      // hold frames before super-flap triggers

  let slamCd = 0, flapCd = 0;
  let ssHeld = false, ssCharge = 0;
  let sfHeld = false, sfHoldFrames = 0, sfActive = false, sfTimer = 0;
  let slamFlash = 0, flapFlash = 0;

  const act = () => activeCustomBall();
  const ballR = () => Math.max(6, Math.min(apothem * 0.42, effectiveRadius(act()) * 2.0));

  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W / 2; cy = H / 2;
    apothem = Math.min(W, H) / 2 - 16;
  }

  function recenter() {
    b.x = cx; b.y = cy - apothem * 0.45; b.vx = 2.0; b.vy = 0; b.spin = 0;
    ssHeld = false; ssCharge = 0; sfActive = false; sfTimer = 0; sfHeld = false; sfHoldFrames = 0;
    slamCd = 0; flapCd = 0;
  }

  function evXY(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function onDown(e) { const [x, y] = evXY(e); aiming = true; aimX = x; aimY = y; }
  function onMove(e) { if (!aiming) return; const [x, y] = evXY(e); aimX = x; aimY = y; }
  function onUp(e) {
    if (!aiming) return;
    aiming = false;
    const [x, y] = evXY(e);
    const dx = b.x - x, dy = b.y - y;
    const dist = Math.min(Math.hypot(dx, dy), 160);
    if (dist < 4) return;
    const a = Math.atan2(dy, dx);
    const speed = dist * 0.085 * ballStat(act(), 'power');
    b.vx = Math.cos(a) * speed;
    b.vy = Math.sin(a) * speed;
  }
  function onDbl() { recenter(); }

  function onKeyDown(e) {
    if (!running) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.repeat) { ssHeld = true; ssCharge = 0; }
    if (k === 'x' && !e.repeat) {
      sfHeld = true; sfHoldFrames = 0;
      if (flapCd <= 0) { doFlap(); }
    }
  }
  function onKeyUp(e) {
    if (!running) return;
    const k = e.key.toLowerCase();
    if (k === 'z') {
      ssHeld = false;
      if (ssCharge >= SS_CHARGE_MAX * 0.4) doSuperSlam(); else doSlam();
      ssCharge = 0;
    }
    if (k === 'x') { sfHeld = false; sfHoldFrames = 0; if (sfActive) { sfActive = false; sfTimer = 0; } }
  }

  function doSlam() {
    if (slamCd > 0) return;
    b.vy += SLAM_STRENGTH * ballStat(act(), 'slam');
    b.vx *= 1.1;
    slamCd = SLAM_CD; slamFlash = 12;
  }
  function doSuperSlam() {
    const ratio = ssCharge / SS_CHARGE_MAX;
    const mult = 1 + ratio * ballStat(act(), 'superSlam') * 1.5;
    b.vy += SLAM_STRENGTH * mult * ballStat(act(), 'slam');
    b.vx *= 1.15;
    slamCd = SLAM_CD * 1.5 | 0; slamFlash = 20;
  }
  function doFlap() {
    b.vy -= FLAP_STRENGTH * ballStat(act(), 'flapUp');
    const dir = b.vx >= 0 ? 1 : -1;
    b.vx += dir * FLAP_STRENGTH * 0.15 * ballStat(act(), 'flapFwd');
    flapCd = FLAP_CD; flapFlash = 12;
  }

  function step() {
    const r = ballR();

    // Super-slam hold (freeze ball while charging)
    if (ssHeld) {
      ssCharge = Math.min(ssCharge + 1, SS_CHARGE_MAX);
      if (ssCharge >= SS_CHARGE_MAX * 0.4) { b.vx = 0; b.vy = 0; return; }
    }

    // Super-flap hold detection
    if (sfHeld && !sfActive) {
      if (++sfHoldFrames >= SF_HOLD_THR) { sfActive = true; sfTimer = Math.round(SF_DURATION * ballStat(act(), 'superFlapTime')); sfHeld = false; }
    }

    // Super-flap sustained lift
    if (sfActive) {
      sfTimer--;
      b.vy -= SF_LIFT * ballStat(act(), 'flapUp');
      if (b.vy < -SF_MAX_VY) b.vy = -SF_MAX_VY;
      const dir = b.vx >= 0 ? 1 : -1;
      b.vx += dir * SF_BOOST * ballStat(act(), 'flapFwd');
      if (sfTimer <= 0) { sfActive = false; sfTimer = 0; }
    }

    if (slamCd > 0) slamCd--;
    if (flapCd > 0) flapCd--;
    if (slamFlash > 0) slamFlash--;
    if (flapFlash > 0) flapFlash--;

    // Buffered flap: fire on cooldown clear
    if (flapCd === 0 && sfHeld && !sfActive) doFlap();

    b.vy += GRAV * ballStat(act(), 'weight');
    const drag = 1 - (1 - CELL_DRAG) / ballStat(act(), 'glide');
    b.vx *= drag; b.vy *= drag;
    b.x += b.vx; b.y += b.vy;
    b.spin += b.vx / Math.max(2, r);

    // Grass-like bounce + drag on each wall face.
    const gb = grassBounce(), gd = grassDrag();
    const rest = Math.min(0.9, gb * ballStat(act(), 'bounce'));
    for (let k = 0; k < SIDES; k++) {
      const a = k * (Math.PI * 2 / SIDES);
      const nx = Math.cos(a), ny = Math.sin(a);
      const d = (b.x - cx) * nx + (b.y - cy) * ny;
      const limit = apothem - r;
      if (d > limit) {
        const over = d - limit;
        b.x -= nx * over; b.y -= ny * over;
        const vn = b.vx * nx + b.vy * ny;
        if (vn > 0) {
          b.vx -= (1 + rest) * vn * nx;
          b.vy -= (1 + rest) * vn * ny;
          // Grass drag on tangential component (friction on the wall surface).
          const tx = -ny, ty = nx;
          const vt = b.vx * tx + b.vy * ty;
          b.vx += vt * (gd - 1) * tx;
          b.vy += vt * (gd - 1) * ty;
        }
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const vertR = apothem / Math.cos(Math.PI / SIDES);
    ctx.beginPath();
    for (let k = 0; k < SIDES; k++) {
      const a = Math.PI / SIDES + k * (Math.PI * 2 / SIDES);
      const x = cx + Math.cos(a) * vertR, y = cy + Math.sin(a) * vertR;
      k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(4, 12, 16, 0.92)';
    ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(90, 230, 210, 0.10)'; ctx.lineWidth = 1;
    for (let gx = cx - vertR; gx < cx + vertR; gx += 22) { ctx.beginPath(); ctx.moveTo(gx, cy - vertR); ctx.lineTo(gx, cy + vertR); ctx.stroke(); }
    for (let gy = cy - vertR; gy < cy + vertR; gy += 22) { ctx.beginPath(); ctx.moveTo(cx - vertR, gy); ctx.lineTo(cx + vertR, gy); ctx.stroke(); }
    // Super-slam charge bar (top edge of cell).
    if (ssHeld && ssCharge > 0) {
      const frac = ssCharge / SS_CHARGE_MAX;
      ctx.fillStyle = `rgba(255,160,0,${0.3 + frac * 0.5})`;
      ctx.fillRect(cx - vertR * frac, cy - vertR + 2, vertR * 2 * frac, 4);
    }
    ctx.restore();
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(90, 240, 215, 0.16)'; ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(120, 250, 225, 0.9)'; ctx.stroke();
    // Slam/flap flash rings.
    if (slamFlash > 0) {
      const fr = ballR() + 4 + (SLAM_CD - slamFlash) * 0.8;
      ctx.beginPath(); ctx.arc(b.x, b.y, fr, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(220,100,60,${slamFlash / 20 * 0.8})`;
      ctx.lineWidth = 2; ctx.stroke();
    }
    if (flapFlash > 0) {
      const fr = ballR() + 4 + (FLAP_CD - flapFlash) * 0.8;
      ctx.beginPath(); ctx.arc(b.x, b.y, fr, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(120,200,240,${flapFlash / 12 * 0.8})`;
      ctx.lineWidth = 2; ctx.stroke();
    }
    if (sfActive) {
      ctx.beginPath(); ctx.arc(b.x, b.y, ballR() + 4, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(80,220,160,${0.3 + 0.4 * (sfTimer / SF_DURATION)})`;
      ctx.lineWidth = 2; ctx.stroke();
    }
    if (aiming) {
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(aimX, aimY);
      ctx.strokeStyle = 'rgba(255,230,120,0.7)';
      ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
    }
    drawBallVisual(ctx, b.x, b.y, ballR(), act(), b.spin);
  }

  function frame() { if (!running) return; step(); draw(); raf = requestAnimationFrame(frame); }

  function start(canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    layout(); recenter();
    cv.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    cv.addEventListener('dblclick', onDbl);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', layout);
    running = true; frame();
  }
  function stop() {
    running = false; cancelAnimationFrame(raf);
    if (cv) { cv.removeEventListener('mousedown', onDown); cv.removeEventListener('dblclick', onDbl); }
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('resize', layout);
    cv = ctx = null;
  }

  return { start, stop, recenter };
})();
