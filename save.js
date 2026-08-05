// ─────────────────────────────────────────────────────────────────
//  SAVE / META-PROGRESSION
//  One versioned object in localStorage is the single source of truth
//  for everything that should outlive a run: settings, lifetime stats,
//  the meta-currency ("medals" ★), earned achievements, and purchased
//  unlocks.
//
//  Everything funnels through Save.get / Save.set so persistence — and
//  any future schema migration — lives in exactly one place. Older,
//  scattered keys (golf_ball / golf_dayNight / golf_infinite) are folded
//  in once on first load, then removed.
// ─────────────────────────────────────────────────────────────────
const SAVE_KEY     = 'golf_save';
const SAVE_VERSION = 2;

function defaultSave() {
  return {
    v: SAVE_VERSION,
    settings:     { ball: 'classic', dayNight: true, sfx: true, infinite: false, perksActive: {}, perfMode: 'off' },
    currency:     0,                 // "medals" (★) — persistent meta-currency
    stats:        { holesSunk: 0, coursesCompleted: 0, totalEarned: 0 },
    achievements: {},                // id -> true once earned
    unlocks:      { balls: {}, perks: {} }, // id -> true once unlocked/bought
    scores:       {},                // variant -> { best, holes }: fewest rounds to clear that course type
  };
}

// Fill any keys missing from a loaded save with their defaults, so saves
// written by an older build gain new fields without losing existing data.
function _fillDefaults(obj, defs) {
  if (typeof defs !== 'object' || defs === null || Array.isArray(defs)) {
    return obj === undefined ? defs : obj;
  }
  const out = (typeof obj === 'object' && obj !== null && !Array.isArray(obj)) ? obj : {};
  for (const k in defs) out[k] = _fillDefaults(out[k], defs[k]);
  return out;
}

const Save = (() => {
  let data = defaultSave();

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* private mode / full */ }
  }

  // One-time fold of pre-Save standalone keys into the structured object.
  function migrateLegacy() {
    let touched = false;
    try {
      const ball = localStorage.getItem('golf_ball');
      if (ball) { data.settings.ball = ball; touched = true; }
      const dn = localStorage.getItem('golf_dayNight');
      if (dn !== null) { data.settings.dayNight = dn !== 'off'; touched = true; }
      const inf = localStorage.getItem('golf_infinite');
      if (inf === '1') { data.settings.infinite = true; touched = true; }
      if (touched) {
        ['golf_ball', 'golf_dayNight', 'golf_infinite'].forEach(k => localStorage.removeItem(k));
      }
    } catch (e) { /* ignore */ }
    if (touched) persist();
  }

  function load() {
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { /* ignore */ }
    if (raw) {
      try { data = _fillDefaults(JSON.parse(raw), defaultSave()); }
      catch (e) { data = defaultSave(); }
    } else {
      data = defaultSave();
      migrateLegacy(); // first run on this build — pull old keys forward
    }
    return data;
  }

  // Dotted-path accessors: Save.get('settings.ball'), Save.set('currency', 5)
  function get(path) {
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), data);
  }
  function set(path, val) {
    const keys = path.split('.');
    let o = data;
    for (let i = 0; i < keys.length - 1; i++) {
      if (o[keys[i]] == null || typeof o[keys[i]] !== 'object') o[keys[i]] = {};
      o = o[keys[i]];
    }
    o[keys[keys.length - 1]] = val;
    persist();
  }
  function add(path, delta) { set(path, (get(path) || 0) + delta); return get(path); }

  function reset() { data = defaultSave(); persist(); }

  return { load, get, set, add, reset };
})();

Save.load();

// Achievements (the ACHIEVEMENTS table, earnAchievement, medal constants) live
// in achievements.js, loaded right after this file so they can use Save.

// ── PERKS ──────────────────────────────────────────────────────────
// Bought once with medals, then toggled on/off freely from the Perks menu.
// Their effects are read at course start (applyPerks, in game-boot.js) or when
// hole income is awarded (perkIncomeMultiplier). Add one by appending here and
// honouring it in those two spots.
const PERKS = [
  { id: 'nest-egg',   name: 'Nest Egg',   desc: 'Start each course with $5 in the bank.', cost: 8  },
  { id: 'extra-hit',  name: 'Extra Hit',  desc: 'Start each course with +1 shot.',        cost: 12 },
  { id: 'big-earner', name: 'Big Earner', desc: '+20% income from every hole.',           cost: 15 },
];

function isPerkOwned(id)  { return !!Save.get('unlocks.perks.' + id); }
function isPerkActive(id) { return isPerkOwned(id) && !!Save.get('settings.perksActive.' + id); }
function setPerkActive(id, on) { Save.set('settings.perksActive.' + id, !!on); }

// Spend medals to own a perk (switched on by default the moment it's bought).
// Returns true on success or if already owned; false if it can't be afforded.
function buyPerk(perk) {
  if (isPerkOwned(perk.id)) return true;
  if ((Save.get('currency') || 0) < perk.cost) return false;
  Save.add('currency', -perk.cost);
  Save.set('unlocks.perks.' + perk.id, true);
  setPerkActive(perk.id, true);
  return true;
}

// Income multiplier contributed by active perks (applied to each hole payout).
function perkIncomeMultiplier() { return isPerkActive('big-earner') ? 1.2 : 1; }
