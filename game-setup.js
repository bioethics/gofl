const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

// Cached DOM nodes. Built once at boot so hot paths (HUD updates, shop
// refreshes) don't re-query the document, and so callsites read shorter than
// the full document.getElementById call. Only static-id elements live here —
// dynamic forms (e.g. the procedural-config pc-* sliders that
// showProceduralConfig builds via innerHTML) are still queried on demand.
const DOM = (() => {
  const $ = id => document.getElementById(id);
  return {
    // HUD
    ghShots:           $('gh-shots'),
    ghSlams:           $('gh-slams'),
    ghFlaps:           $('gh-flaps'),
    ghRounds:          $('gh-rounds'),
    ghMoney:           $('gh-money'),
    ghGems:            $('gh-gems'),
    // Tweaks panel
    tweaks:            $('tweaks'),
    resetParams:       $('reset'),
    // Hole menu / shop
    holeMenu:          $('hole-menu'),
    holeMenuCard:      $('hole-menu-card'),
    menuStarRow:       $('menu-star-row'),
    menuHoleLabel:     $('menu-hole-label'),
    menuHoleNum:       $('menu-hole-num'),
    menuStrokeLine:    $('menu-stroke-line'),
    menuEarnings:      $('menu-earnings'),
    menuEarningsValue: $('menu-earnings-value'),
    menuEarningsBonus: $('menu-earnings-bonus'),
    menuGemBadge:      $('menu-gem-badge'),
    menuFunFactText:   $('menu-fun-fact-text'),
    shopInfoBtn:       $('shop-info-btn'),
    metaInfo:          $('meta-info'),
    metaInfoClose:     $('meta-info-close'),
    btnRestart:        $('btn-restart'),
    shopMoney:         $('shop-money'),
    shopMoneyValue:    $('shop-money-value'),
    shopGemsValue:     $('shop-gems-value'),
    shopGemLabel:      $('shop-gem-label'),
    // Shop items keyed by name so refreshShopUI can do DOM.shop[item].buy.
    shop: {
      shots: { buy: $('shop-shots-buy'), current: $('shop-shots-current') },
      slams: { buy: $('shop-slams-buy'), current: $('shop-slams-current') },
      flaps: { buy: $('shop-flaps-buy'), current: $('shop-flaps-current') },
      drive:      { buy: $('shop-drive-buy'),      current: $('shop-drive-current') },
      superSlam:  { buy: $('shop-superslam-buy'), current: $('shop-superslam-current') },
      superFlap:  { buy: $('shop-superflap-buy'), current: $('shop-superflap-current') },
      gem:        { buy: $('shop-gem-buy'),       current: $('shop-gem-current') },
    },
    // Editor toolbar
    terrainEditorBar:  $('terrain-editor-bar'),
    teClose:           $('te-close'),
    teUndo:            $('te-undo'),
    teStatus:          $('te-status'),
    teReset:           $('te-reset'),
    teModeDefault:     $('te-mode-default'),
    teAddVtx:          $('te-add-vtx'),
    teAddIsland:       $('te-add-island'),
    teRecolor:         $('te-recolor'),
    teRecolorColor:    $('te-recolor-color'),
    teAddHole:         $('te-add-hole'),
    tePaintGrass:      $('te-paint-grass'),
    tePaintIce:        $('te-paint-ice'),
    tePaintRepulsor:   $('te-paint-repulsor'),
    tePaintFan:        $('te-paint-fan'),
    tePaintDeath:      $('te-paint-death'),
    tePaintRubber:     $('te-paint-rubber'),
    tePaintFlux:       $('te-paint-flux'),
    tePaintPulse:      $('te-paint-pulse'),
    tePaintSurge:      $('te-paint-surge'),
    teSurfaceToggle:   $('te-surface-toggle'),
    teSurfaceMenu:     $('te-surface-menu'),
    teLiquidToggle:    $('te-liquid-toggle'),
    teLiquidMenu:      $('te-liquid-menu'),
    teObjMenu:         $('te-obj-menu'),
    teObjToggle:       $('te-obj-toggle'),
    teShop:            $('te-shop'),
    teSpawnBird:       $('te-spawn-bird'),   // may be null (button removed)
    teInfinite:        $('te-infinite'),
    tePickLevel:       $('te-pick-level'),   // may be null (button removed)
    teExportParams:    $('te-export-params'),
    teExportLevel:     $('te-export-level'),
    // Start menu
    startMenu:         $('start-menu'),
    startMenuButtons:  $('start-menu-buttons'),
    startFunFactText:  $('start-fun-fact-text'),
    // Mutator test chamber bar
    testChamberBar:    $('test-chamber-bar'),
    tcExit:            $('tc-exit'),
    tcBallName:        $('tc-ball-name'),
    // Full-screen mutator lab
    mutatorScreen:     $('mutator-screen'),
    mutPanel:          $('mut-panel'),
    mutChamber:        $('mut-chamber'),
    mutClose:          $('mut-close'),
    mutFullChamber:    $('mut-full-chamber'),
  };
})();

// W/H are tracked in CSS pixels. The canvas backing store is sized to W×DPR /
// H×DPR so anti-aliased shapes stay crisp on hi-DPI displays and at non-100%
// browser zoom; ctx.setTransform(DPR…) keeps all draw code in CSS pixels.
let W, H;

// Performance mode caps the canvas backing-store resolution. The whole game is
// drawn on one <canvas>, so cost scales with backing pixels (W·H·dpr²). On a
// hi-DPI display (e.g. 4K at 175% → dpr 1.75 → 8.3M px/frame) the most fill-heavy
// course — Underground, which paints opaque rock top *and* bottom — can drop
// frames on slower GPUs. Clamping dpr trades a little crispness for a big fill cut.
//   off   → no cap (native dpr, sharpest)
//   perf  → 1.25 (modest softening, ~half the fill at dpr 1.75)
//   super → 0.90 (renders below CSS res then upscales — most speed, most blur)
let perfMode = Save.get('settings.perfMode') || 'off';
function renderScaleCap() {
  if (perfMode === 'perf')  return 1.25;
  if (perfMode === 'super') return 0.90;
  return Infinity;
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, renderScaleCap());
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width  = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';
  // Setting canvas.width/height resets the context — re-apply the DPR scale.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
window.addEventListener('resize', resize);

// Per-level colour palette. COLORS_DEFAULT mirrors the CSS :root vars so
// Classic/Procedural courses look identical to the CSS-defined defaults.
// applyLevelColors() merges a level's optional `colors` overrides in and
// updates both this object and the CSS sky-gradient vars so the canvas
// background and all drawn terrain elements update together.
const COLORS_DEFAULT = {
  skyTop:     '#b8cdd1',
  skyBot:     '#8aa9ad',
  ground:     '#5a7355',
  groundMid:  '#4a6347',
  groundLine: '#2a3a26',
  grass1:     '#4a8228',
  grass2:     '#3d6e20',
  ball:       '#f7f3e8',
  ballShadow: '#1c2418',
  aim:        '#1c2418',
};
const COLORS = { ...COLORS_DEFAULT };

function applyLevelColors(level) {
  const pal = Object.assign({}, COLORS_DEFAULT, level.colors || {});
  Object.assign(COLORS, pal);
  document.documentElement.style.setProperty('--sky-top', pal.skyTop);
  document.documentElement.style.setProperty('--sky-bot', pal.skyBot);
}

// --- DAY / NIGHT CYCLE -------------------------------------------------------
// Levels that don't ship their own `colors` palette drift through
// midday → dusk → night → dawn on a fixed real-time loop. Themed levels (e.g.
// Polarity) opt out automatically — dayNightTick() bails when level.colors set.
//
// Sky/ground/aim are cheap (re-read from COLORS every frame) so they blend
// continuously. Grass blades are pre-rendered into a chunk cache, so changing
// their colour means rebuilding that cache — too costly to do per frame. Grass
// colour is therefore quantised into DAY_NIGHT_GRASS_STEPS shades and the cache
// is only cleared when the step actually changes.
const DAY_NIGHT_PERIOD_MS   = 300000; // 5 min per full cycle
const DAY_NIGHT_GRASS_STEPS = 48;     // ~1 cache rebuild every 6.25 s

// Keyframes around the cycle. phase 0 == midday; the ring wraps (the last
// keyframe blends back into the first across phase 1 → 0). Day and night each
// get a long "hold" so the bulk of the cycle is bright day or deep night;
// dusk/dawn are deliberately quick transitions between them.
const DAY_NIGHT_KEYFRAMES = [
  { t: 0.00, skyTop:'#b8cdd1', skyBot:'#8aa9ad', ground:'#5a7355', groundMid:'#4a6347', groundLine:'#2a3a26', grass1:'#4a8228', grass2:'#3d6e20', aim:'#1c2418' }, // midday
  { t: 0.40, skyTop:'#b8cdd1', skyBot:'#8aa9ad', ground:'#5a7355', groundMid:'#4a6347', groundLine:'#2a3a26', grass1:'#4a8228', grass2:'#3d6e20', aim:'#1c2418' }, // midday (hold)
  { t: 0.47, skyTop:'#d8c9b0', skyBot:'#caa676', ground:'#5c6e4e', groundMid:'#46543d', groundLine:'#2e3220', grass1:'#5a8430', grass2:'#436a22', aim:'#1c2418' }, // golden hour
  { t: 0.53, skyTop:'#5b4a82', skyBot:'#e08a52', ground:'#4a5247', groundMid:'#363d33', groundLine:'#2a2620', grass1:'#566a30', grass2:'#3a4e22', aim:'#241c18' }, // dusk
  { t: 0.57, skyTop:'#070a1c', skyBot:'#131d36', ground:'#262d30', groundMid:'#181d22', groundLine:'#34506a', grass1:'#2c4034', grass2:'#1f3329', aim:'#cfe0ff' }, // night
  { t: 0.88, skyTop:'#070a1c', skyBot:'#131d36', ground:'#262d30', groundMid:'#181d22', groundLine:'#34506a', grass1:'#2c4034', grass2:'#1f3329', aim:'#cfe0ff' }, // night (hold)
  { t: 0.93, skyTop:'#3a3a6e', skyBot:'#d98a8a', ground:'#414b42', groundMid:'#2c3530', groundLine:'#2a3a44', grass1:'#3a5a32', grass2:'#2c4422', aim:'#241c18' }, // dawn
  { t: 0.97, skyTop:'#a6c0cb', skyBot:'#c6b49a', ground:'#56705a', groundMid:'#465f44', groundLine:'#2a3a26', grass1:'#487e2a', grass2:'#3c6a20', aim:'#1c2418' }, // morning
];

// DESERT day/night ramp — identical SKY values & phase keys to the default ring
// (so the normal sky cycle and dayNightDaylight() windows are preserved) but
// warm sand ground in place of green: orange midday → red dusk → dark umber
// night. A desert level sets level.dayNightStops to this so day/night animates
// its terrain without touching the sky. grass1/2 mirror the ground (deserts have
// no grass, but the keys must exist for the blend).
const DESERT_DAY_NIGHT_KEYFRAMES = [
  { t: 0.00, skyTop:'#b8cdd1', skyBot:'#8aa9ad', ground:'#c47a3e', groundMid:'#97501f', groundLine:'#e6b066', grass1:'#c47a3e', grass2:'#97501f', aim:'#2a1c10' }, // midday
  { t: 0.40, skyTop:'#b8cdd1', skyBot:'#8aa9ad', ground:'#c47a3e', groundMid:'#97501f', groundLine:'#e6b066', grass1:'#c47a3e', grass2:'#97501f', aim:'#2a1c10' }, // midday (hold)
  { t: 0.47, skyTop:'#d8c9b0', skyBot:'#caa676', ground:'#c06e2e', groundMid:'#8c4216', groundLine:'#e2a24e', grass1:'#c06e2e', grass2:'#8c4216', aim:'#2a1c10' }, // golden hour
  { t: 0.53, skyTop:'#5b4a82', skyBot:'#e08a52', ground:'#9a4c28', groundMid:'#6c3016', groundLine:'#c46036', grass1:'#9a4c28', grass2:'#6c3016', aim:'#281610' }, // dusk
  { t: 0.57, skyTop:'#070a1c', skyBot:'#131d36', ground:'#3c2c26', groundMid:'#251914', groundLine:'#6e4c40', grass1:'#3c2c26', grass2:'#251914', aim:'#ffe2c4' }, // night
  { t: 0.88, skyTop:'#070a1c', skyBot:'#131d36', ground:'#3c2c26', groundMid:'#251914', groundLine:'#6e4c40', grass1:'#3c2c26', grass2:'#251914', aim:'#ffe2c4' }, // night (hold)
  { t: 0.93, skyTop:'#3a3a6e', skyBot:'#d98a8a', ground:'#8a5038', groundMid:'#5c3322', groundLine:'#b06a48', grass1:'#8a5038', grass2:'#5c3322', aim:'#281610' }, // dawn
  { t: 0.97, skyTop:'#a6c0cb', skyBot:'#c6b49a', ground:'#ba7240', groundMid:'#8c4820', groundLine:'#dba056', grass1:'#ba7240', grass2:'#8c4820', aim:'#2a1c10' }, // morning
];
// Static desert palette (used when day/night is OFF): normal midday sky over the
// desert midday ground. Matches the ramp's midday stop so load never flashes.
const DESERT_STATIC_COLORS = {
  skyTop:'#b8cdd1', skyBot:'#8aa9ad',
  ground:'#c47a3e', groundMid:'#97501f', groundLine:'#e6b066',
  grass1:'#c47a3e', grass2:'#97501f', aim:'#2a1c10',
};

// The Vault's dark chamber palette — draped onto the authored LEVELS['cube-vault']
// in COURSES (the exported level carries no colours), matching makeCubeGridLevel.
const VAULT_STATIC_COLORS = {
  skyTop:'#14161c', skyBot:'#262b34',
  ground:'#4a4e58', groundMid:'#33363e', groundLine:'#9aa4b8',
  grass1:'#5a7a55', grass2:'#466040', aim:'#e8ecf4',
};

function _hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function _rgbToHex(r, g, b) {
  return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
}
function _lerpHex(a, b, t) {
  const A = _hexToRgb(a), B = _hexToRgb(b);
  return _rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}

const DAY_NIGHT_KEYS = ['skyTop', 'skyBot', 'ground', 'groundMid', 'groundLine', 'grass1', 'grass2', 'aim'];

// ── NIGHT DARKNESS SCALAR ──────────────────────────────────────────
// 0 at midday → 1 through the night hold, ramping through dusk/dawn on the
// same phase breakpoints as the colour keyframes. Drives the subtle darkening
// of placed-object colours (nightShade below) so crates/bumpers sit into the
// night scene instead of glowing at full daytime brightness.
const DAY_NIGHT_DARK_RING = [
  { t: 0.00, v: 0    },
  { t: 0.40, v: 0    },   // midday hold
  { t: 0.47, v: 0.10 },   // golden hour
  { t: 0.53, v: 0.45 },   // dusk
  { t: 0.57, v: 1    },   // night
  { t: 0.88, v: 1    },   // night hold
  { t: 0.93, v: 0.45 },   // dawn
  { t: 0.97, v: 0.05 },   // morning
];
let dayNightDark = 0;     // current darkness, updated each dayNightTick

function dayNightDarkness(phase) {
  const kf = DAY_NIGHT_DARK_RING;
  let i = 0;
  while (i < kf.length - 1 && kf[i + 1].t <= phase) i++;
  const a = kf[i], b = kf[(i + 1) % kf.length];
  const span  = (b.t > a.t ? b.t : b.t + 1) - a.t;
  const local = span > 0 ? (phase - a.t) / span : 0;
  return a.v + (b.v - a.v) * local;
}

// Darken an object colour by up to ~32% at deepest night. Quantised to 5%
// steps and cached, so the per-frame cost is a Map lookup; the transition
// still reads as continuous because dusk/dawn sweep the steps over seconds.
const _nightShadeCache = new Map();
function nightShade(hex) {
  if (dayNightDark <= 0.02 || !hex || hex[0] !== '#') return hex;
  const q = Math.round(dayNightDark * 20);
  const key = hex + q;
  let v = _nightShadeCache.get(key);
  if (!v) {
    const f = 1 - 0.32 * (q / 20);
    const [r, g, b] = _hexToRgb(hex);
    v = _rgbToHex(r * f, g * f, b * f);
    _nightShadeCache.set(key, v);
  }
  return v;
}

// The keyframe ring driving the current level: a level may ship its own ramp
// (level.dayNightStops, e.g. Desert) to recolour terrain while keeping the sky
// cycle; everything else uses the default green ring.
function _activeKeyframes() {
  return (currentLevel && currentLevel.dayNightStops) || DAY_NIGHT_KEYFRAMES;
}

// Blend the two keyframes bracketing phase ∈ [0,1) into a fresh palette.
function dayNightSample(phase, kf = _activeKeyframes()) {
  let i = 0;
  while (i < kf.length - 1 && kf[i + 1].t <= phase) i++;
  const a = kf[i];
  const b = kf[(i + 1) % kf.length];
  const span  = (b.t > a.t ? b.t : b.t + 1) - a.t; // wrap last→first across t=1
  const local = span > 0 ? (phase - a.t) / span : 0;
  const out = {};
  for (const k of DAY_NIGHT_KEYS) out[k] = _lerpHex(a[k], b[k], local);
  return out;
}

let _dayNightStart     = 0;  // performance.now() when the active level loaded
let _dayNightGrassStep = -1; // last grass quantisation step pushed to the cache
let _dayNightSkyTop    = ''; // last sky colours written to the CSS vars — write-on-change
let _dayNightSkyBot    = '';

// 0 at deep night → 1 at full day, with smooth dusk/dawn ramps, matching the
// keyframe windows above. Used to make lava read more vividly in daylight. When
// the cycle is inactive the static palette is the daytime one, so return 1.
function dayNightDaylight() {
  if (!dayNightActive()) return 1;
  const elapsed = (performance.now() - _dayNightStart) % DAY_NIGHT_PERIOD_MS;
  const p = ((elapsed + DAY_NIGHT_PERIOD_MS) % DAY_NIGHT_PERIOD_MS) / DAY_NIGHT_PERIOD_MS;
  if (p <= 0.40 || p >= 0.97) return 1;                  // day hold
  if (p >= 0.57 && p <= 0.88) return 0;                  // night hold
  if (p < 0.57) return (0.57 - p) / (0.57 - 0.40);       // dusk: 1 → 0
  return (p - 0.88) / (0.97 - 0.88);                     // dawn: 0 → 1
}

// Player toggle (start menu), persisted via Save. On by default.
let dayNightEnabled = Save.get('settings.dayNight') !== false;

// True while the loaded level should animate: enabled, loaded, and either a
// palette-less level OR one that ships its own day/night ramp (Desert). Levels
// with a fixed `colors` palette and no ramp (Mars, Underground) stay static.
function dayNightActive() {
  return dayNightEnabled && currentLevel && (!currentLevel.colors || !!currentLevel.dayNightStops);
}

// Flip the cycle on/off and persist it. Turning off snaps an animating level
// back to its static daytime palette; turning on re-anchors at midday.
function setDayNight(on) {
  dayNightEnabled = on;
  Save.set('settings.dayNight', on);
  if (!currentLevel) return;
  if (on) {
    dayNightReset();
  } else {
    // Snap back to the level's static palette. For palette-less levels this is
    // the default; for ramped levels (Desert) it's their static `colors`; for
    // fixed levels it's a harmless re-apply of the same palette.
    applyLevelColors(currentLevel); // restore static sky/ground/grass colours
    grassCacheClear();              // blades were cached in a time-of-day shade
  }
}

// Switch performance mode and persist it. resize() re-reads the cap and
// reallocates the canvas backing store at the new resolution; the grass cache
// is rendered in CSS pixels (dpr-independent) so it needs no rebuild. The RAF
// loop repaints next frame, so no explicit draw() is required here.
function setPerfMode(mode) {
  perfMode = mode;
  Save.set('settings.perfMode', mode);
  resize();
}

// Anchor the cycle so every fresh course opens at midday and eases from there.
function dayNightReset() {
  _dayNightStart     = performance.now();
  _dayNightGrassStep = -1;
  _dayNightSkyTop    = '';   // force a fresh CSS-var write on the next tick
  _dayNightSkyBot    = '';
}

function dayNightTick(now) {
  if (!dayNightActive()) { dayNightDark = 0; return; }
  const elapsed = (now - _dayNightStart) % DAY_NIGHT_PERIOD_MS;
  const phase   = ((elapsed + DAY_NIGHT_PERIOD_MS) % DAY_NIGHT_PERIOD_MS) / DAY_NIGHT_PERIOD_MS;
  const c = dayNightSample(phase);
  dayNightDark = dayNightDarkness(phase);   // object-darkening scalar (nightShade)

  COLORS.ground     = c.ground;
  COLORS.groundMid  = c.groundMid;
  COLORS.groundLine = c.groundLine;
  COLORS.aim        = c.aim;
  // Only touch the CSS vars when the sampled colour actually changes — every
  // setProperty invalidates style and repaints the body's sky gradient, and at
  // 60 fps that was a constant background cost for an imperceptible delta.
  if (c.skyTop !== _dayNightSkyTop) {
    _dayNightSkyTop = c.skyTop;
    document.documentElement.style.setProperty('--sky-top', c.skyTop);
  }
  if (c.skyBot !== _dayNightSkyBot) {
    _dayNightSkyBot = c.skyBot;
    document.documentElement.style.setProperty('--sky-bot', c.skyBot);
  }

  // Grass: only rebuild the blade cache when the quantised step changes.
  const step = Math.floor(phase * DAY_NIGHT_GRASS_STEPS);
  if (step !== _dayNightGrassStep) {
    _dayNightGrassStep = step;
    const snap = dayNightSample(step / DAY_NIGHT_GRASS_STEPS);
    COLORS.grass1 = snap.grass1;
    COLORS.grass2 = snap.grass2;
    grassCacheClear();
  }
}

// --- TWEAKABLE PHYSICS CONSTANTS ---
// Seeded from params.js; localStorage overrides for live session tweaks.
const params = Object.assign({}, PARAM_DEFAULTS);
function bindSlider(id, key) {
  const el = document.getElementById(id);
  const out = document.getElementById(id + 'v');
  // Seed from params.js (overrides HTML value attribute)
  el.value = PARAM_DEFAULTS[key];
  // Override with localStorage if a session tweak exists
  const saved = localStorage.getItem('golf_' + key);
  if (saved !== null) {
    params[key] = parseFloat(saved);
    el.value = saved;
  }
  const precision = Math.max(0, el.step.length - 2);
  out.textContent = parseFloat(el.value).toFixed(precision);
  el.addEventListener('input', () => {
    params[key] = parseFloat(el.value);
    out.textContent = parseFloat(el.value).toFixed(precision);
    localStorage.setItem('golf_' + key, el.value);
  });
}
bindSlider('g', 'gravity');
bindSlider('b', 'bounce');
bindSlider('f', 'airDrag');
bindSlider('gd', 'groundDrag');
bindSlider('rd', 'rollDec');
bindSlider('p', 'power');
bindSlider('fs', 'flapStrength');
bindSlider('fc', 'flapCooldown');
bindSlider('ss', 'slamStrength');
bindSlider('sc', 'slamCooldown');
bindSlider('grsd', 'grassDrag');
bindSlider('grsb', 'grassBounce');
bindSlider('iced', 'iceDrag');
bindSlider('iceb', 'iceBounce');

DOM.resetParams.addEventListener('click', () => {
  ['gravity','bounce','airDrag','groundDrag','rollDec','power',
   'flapStrength','flapCooldown','slamStrength','slamCooldown',
   'grassDrag','grassBounce','iceDrag','iceBounce'].forEach(k => {
    localStorage.removeItem('golf_' + k);
  });
  location.reload();
});

// --- TERRAIN / LEVEL ---
// A "level" bundles a terrain polyline + holes + objects (see levels.js).
// WORLD_WIDTH is per-level (procedural courses are smaller than the
// hand-authored Classic course). We use `let` so loadLevel() can update it.
let WORLD_WIDTH = 100000;

// --- HOLES ---
// Cup positions come from the level. y is derived from terrain at runtime
// (after rebuildTerrain) so cups sit flush on whatever landscape they're on.
let holes = []; // populated by loadLevel()

function syncHoles() {
  for (const h of holes) {
    if (h.free) continue;     // free cups (islands / under-fold floors) keep their authored y
    h.y = terrainYAt(h.x);    // ditch cups re-derive y from the carved terrain each rebuild
  }
}

const TERRAIN_BASE_Y = 600; // fixed so terrain Y is stable across zoom levels

// --- TEE POINT ---
// Where the ball spawns each run. Starts at the level default and can be moved
// by landing a Tee Glider (plane.js). A flat "tee shelf" is carved into the
// terrain underneath it (injectTeeShelf, woven into rebuildTerrain) and a launch
// mat is drawn on top (drawTeePad, game-render.js), so every tee-off spot —
// including the level's first — is dead level.
const TEE_DEFAULT_X  = 80;
const TEE_SHELF_HALF = 44;  // half-width of the flattened shelf
const TEE_SHELF_RAMP = 26;  // blend shoulder each side, back to natural terrain
let teePoint = { x: TEE_DEFAULT_X, y: 0 }; // y derived by rebuildTerrain()

// Splice a flat shelf into the terrain polyline at the tee — same machinery as
// the hole ditches: strip vertices inside the zone, then insert shoulder + flat
// points. The shelf sits at the terrain height of the tee centre, so on a slope
// it cuts into the rise and shims over the fall. Skipped when a cup ditch
// overlaps the zone (the ditch owns its span) or the terrain folds back on
// itself here (overhangs) — rare, and a sloped spawn beats corrupt geometry.
function injectTeeShelf(points, tx) {
  if (points.length < 2) return points;
  const x0 = tx - TEE_SHELF_HALF - TEE_SHELF_RAMP;
  const x1 = tx + TEE_SHELF_HALF + TEE_SHELF_RAMP;
  if (holes.some(h => Math.abs(h.x - tx) < DITCH_HALF + TEE_SHELF_HALF + TEE_SHELF_RAMP + 6)) {
    return points;
  }
  // Bail on overhang folds: more than one surface crossing at the tee x.
  let crossings = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const lo = Math.min(points[i][0], points[i + 1][0]);
    const hi = Math.max(points[i][0], points[i + 1][0]);
    if (tx > lo && tx <= hi) crossings++;
  }
  if (crossings !== 1) return points;

  // Pre-shelf surface height at x, clamped to the polyline's ends.
  const yAt = (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[points.length - 1][0]) return points[points.length - 1][1];
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, ay] = points[i], [bx, by] = points[i + 1];
      if (x > Math.min(ax, bx) && x <= Math.max(ax, bx) && Math.abs(bx - ax) > 1e-9) {
        return ay + (by - ay) * (x - ax) / (bx - ax);
      }
    }
    return points[0][1];
  };

  const padY = yAt(tx);
  const out = [];
  let inserted = false;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (!inserted && p[0] >= x1) {
      out.push([x0, yAt(x0)], [tx - TEE_SHELF_HALF, padY], [tx + TEE_SHELF_HALF, padY], [x1, yAt(x1)]);
      inserted = true;
    }
    // Drop interior vertices — the shelf replaces them (endpoints always kept).
    const inside = p[0] > x0 && p[0] < x1 && i !== 0 && i !== points.length - 1;
    if (!inside) out.push(p);
  }
  return inserted ? out : points;
}

// Relocate the tee (Tee Glider landing). Clamps into the playfield, nudges clear
// of any cup ditch, re-carves the shelf, and returns the x actually used.
function setTeePoint(x) {
  let tx = Math.max(40, Math.min(x, WORLD_WIDTH - 160));
  for (const h of holes) {
    const clear = DITCH_HALF + TEE_SHELF_HALF + TEE_SHELF_RAMP + 12;
    if (Math.abs(tx - h.x) < clear) tx = tx >= h.x ? h.x + clear : h.x - clear;
  }
  teePoint.x = tx;
  rebuildTerrain();
  return tx;
}
// --- DITCH INJECTION ---
// Splices a flat-bottomed rectangular cup into the terrain at each hole x.
// Key insight: both lips and the flat bottom use the SAME reference y (terrain
// y at the cup centre), so the opening is always level regardless of slope.
// Shoulders blend back to the original terrain slope on each side.
const DITCH_HALF  = 32;   // half-width of cup opening (px)
const DITCH_DEPTH = 25;   // depth of cup below the lip level
const FLAT_HALF   = 10;   // half-width of the flat bottom

function injectDitches(points, holeDefs) {
  const ditchXs = holeDefs.map(d => d.worldX);

  // Strip any terrain vertex that lands within the ditch zone of a hole.
  // Such vertices force the injected lip point (hx ± DITCH_HALF) to sit
  // *behind* the vertex in x, making the polyline go backward and producing
  // the visible overhang. The ditch replaces that zone anyway, so removing
  // the vertex has no visible effect outside the cup area.
  const margin = DITCH_HALF + 5;
  const pts = points.filter((pt, i) =>
    i === 0 || i === points.length - 1 ||
    !ditchXs.some(hx => Math.abs(pt[0] - hx) < margin)
  );

  const result = [];
  for (let i = 0; i < pts.length - 1; i++) {
    result.push(pts[i]);
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    for (const hx of ditchXs) {
      if (hx > Math.min(x1, x2) && hx < Math.max(x1, x2)) {
        // lipY is terrain y at cup centre — both lips share this value so the
        // opening is always level regardless of slope.
        const t    = (hx - x1) / (x2 - x1);
        const lipY = y1 + (y2 - y1) * t;
        const botY = lipY + DITCH_DEPTH;

        result.push([hx - DITCH_HALF, lipY]);  // left lip
        result.push([hx - FLAT_HALF,  botY]);  // left bottom corner
        result.push([hx + FLAT_HALF,  botY]);  // right bottom corner
        result.push([hx + DITCH_HALF, lipY]);  // right lip
      }
    }
  }
  result.push(pts[pts.length - 1]);
  return result;
}

// Carve a downward cup — the same lip/flat-bottom profile injectDitches uses — into
// an arbitrary surface at x=hx, on the upward-facing edge whose height at hx is
// nearest `surfaceY`. Unlike injectDitches (which assumes a left→right heightmap and
// carves EVERY segment crossing hx), this targets a single edge, so it works on a
// floor under an overhang (without also denting the ceiling above it) and on a closed
// island polygon (pass closed=true to also consider the wrap edge). Drops only the
// vertices sitting on that same surface inside the cup mouth, then splices the cup in
// along the edge's own winding so the shape stays valid. Returns a NEW array.
function carveCup(pts, hx, surfaceY, closed) {
  const n = pts.length;
  if (n < 2) return pts.slice();
  const segN = closed ? n : n - 1;

  // Target edge: crosses x=hx, interpolated y nearest surfaceY (so an under-fold
  // floor is picked over the ceiling above it, and an island top over its base).
  let seg = -1, segY = surfaceY, bestDy = Infinity;
  for (let i = 0; i < segN; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    if (Math.abs(b[0] - a[0]) < 1e-9) continue;        // vertical edge — no x crossing
    if ((hx - a[0]) * (hx - b[0]) > 0) continue;       // hx outside [a.x, b.x]
    const t = (hx - a[0]) / (b[0] - a[0]);
    const y = a[1] + (b[1] - a[1]) * t;
    const dy = Math.abs(y - surfaceY);
    if (dy < bestDy) { bestDy = dy; seg = i; segY = y; }
  }
  if (seg < 0) return pts.slice();

  const lipY = segY, botY = lipY + DITCH_DEPTH;
  const cupLR = [                                       // cup profile, left→right in x
    [hx - DITCH_HALF, lipY],
    [hx - FLAT_HALF,  botY],
    [hx + FLAT_HALF,  botY],
    [hx + DITCH_HALF, lipY],
  ];
  // A vertex sits "on this surface inside the mouth" if it's within the cup's x-span
  // and close in y to the lip — part of the floor being replaced, not an overhang
  // ceiling overhead or the island's far side.
  const inMouth = p => Math.abs(p[0] - hx) < DITCH_HALF - 1 &&
                       Math.abs(p[1] - surfaceY) < DITCH_DEPTH;

  const out = [];
  for (let i = 0; i < n; i++) {
    const isEnd = !closed && (i === 0 || i === n - 1);  // never drop open-polyline endpoints
    if (isEnd || !inMouth(pts[i])) out.push(pts[i].slice());
    if (i === seg) {
      const fwd  = pts[(seg + 1) % n][0] >= pts[seg][0]; // does the edge run +x?
      const prof = fwd ? cupLR : cupLR.slice().reverse();
      for (const p of prof) out.push([p[0], p[1]]);
    }
  }
  return out;
}

// Which island a free hole sits on (its (x,y) lies on an island edge), or -1 for a
// hole on the main terrain (e.g. a floor under an overhang). Routes the cup carve to
// the right geometry: rebuildTerrain() carves the -1 holes, rebuildIslands() the rest.
function freeHoleIslandIdx(h) {
  if (typeof islands === 'undefined') return -1;
  const TOL = 12;
  for (let p = 0; p < islands.length; p++) {
    const poly = islands[p];
    if (poly.length < 3) continue;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((h.x - a[0]) * dx + (h.y - a[1]) * dy) / len2));
      const cx = a[0] + t * dx, cy = a[1] + t * dy;
      if (Math.hypot(h.x - cx, h.y - cy) < TOL) return p;
    }
  }
  return -1;
}

// Re-derive a free hole's surface y at its own x from the CURRENT source geometry
// (baseTerrain + island polygons) — the upward-facing edge crossing h.x whose height
// is nearest the hole's last y. Lets you reshape the land *under* an existing free
// hole (drag an island vertex, raise an overhang floor) and have its cup follow,
// with no re-drag. Returns the new y, or null if nothing seatable spans h.x.
const _FREE_HOLE_MAX_SLOPE = 1.2;        // |dy/dx| ceiling — matches the editor's placer
function freeHoleSurfaceY(h) {
  let bestY = null, bestDy = Infinity;
  const consider = (ax, ay, bx, by) => {
    if ((h.x - ax) * (h.x - bx) > 0) return;                 // h.x not between the ends
    if (Math.abs(bx - ax) < 1e-6) return;                    // vertical edge
    if (Math.abs(by - ay) > Math.abs(bx - ax) * _FREE_HOLE_MAX_SLOPE) return; // too steep
    const tt = (h.x - ax) / (bx - ax);
    const y = ay + (by - ay) * tt;
    const dy = Math.abs(y - h.y);
    if (dy < bestDy) { bestDy = dy; bestY = y; }
  };
  for (let i = 0; i < baseTerrain.length - 1; i++)
    consider(baseTerrain[i][0], baseTerrain[i][1], baseTerrain[i + 1][0], baseTerrain[i + 1][1]);
  if (typeof islands !== 'undefined') for (const poly of islands) {
    if (poly.length < 3) continue;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      consider(a[0], a[1], b[0], b[1]);
    }
  }
  return bestY;
}

// Snap every free hole back onto the live surface beneath it. Run at the top of a
// rebuild (before the cup is carved) so reshaping the land keeps cups seated.
function resyncFreeHoles() {
  if (typeof holes === 'undefined') return;
  for (const h of holes) {
    if (!h.free) continue;
    const y = freeHoleSurfaceY(h);
    if (y !== null) h.y = y;
  }
}

// ---- Grass blade chunk cache ------------------------------------------------
// Grass blades are expensive (bezier + gradient per blade). Terrain is static
// during play, so we pre-render each GRASS_CHUNK_W-wide strip to an
// OffscreenCanvas and blit it every frame instead of redrawing paths.
const GRASS_CHUNK_W = 1024;
const grassCache = { chunks: new Map(), offsetY: 0, chunkH: 0 };

function grassCacheClear() {
  grassCache.chunks.clear();
  if (!terrain || terrain.length === 0) return;
  let minY = Infinity, maxY = -Infinity;
  for (const p of terrain) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  grassCache.offsetY = minY - 30;   // headroom above tallest terrain for blade tips
  grassCache.chunkH  = Math.ceil(maxY - minY + 60);
}

function grassCacheRenderChunk(ci) {
  const chunkX = ci * GRASS_CHUNK_W;
  const chunkH = grassCache.chunkH;
  if (chunkH <= 0) return null;
  const offscreen = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(GRASS_CHUNK_W, chunkH)
    : Object.assign(document.createElement('canvas'), { width: GRASS_CHUNK_W, height: chunkH });
  const c = offscreen.getContext('2d');
  if (!c) return null;
  c.translate(-chunkX, -grassCache.offsetY);
  const xMin = chunkX, xMax = chunkX + GRASS_CHUNK_W;
  // Void pits: a grass segment on the SUBMERGED basin of a void gets erased by
  // the pit's hole-punch (drawVoid) — but blade TIPS poke above the void line,
  // surviving the punch as disembodied tufts floating over the abyss mouth.
  // Skip any blade rooted below a void's surface line; blades on the dry shore
  // slivers (root above the line) keep growing right up to the carved edge.
  const _voidSpans = (typeof waterBodies !== 'undefined')
    ? waterBodies.filter(v => (v.type || 'water') === 'void') : [];
  const _rootInVoid = (x, y) => {
    for (const v of _voidSpans) {
      if (x >= v.xMin && x <= v.xMax && y > v.y - 3) return true;
    }
    return false;
  };
  for (let i = 0; i < terrain.length - 1; i++) {
    const surf = terrain[i][2] || 0;
    if (!surf) continue;
    const [x1, y1] = terrain[i];
    const [x2, y2] = terrain[i + 1];
    if (Math.max(x1, x2) < xMin || Math.min(x1, x2) > xMax) continue;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;
    const nx = dy / len, ny = -dx / len;
    if (surf === 1) {
      // Grass blades — two staggered layers of curved strokes
      const count = Math.max(1, Math.floor(len / 6));
      for (let layer = 0; layer < 2; layer++) {
        c.lineWidth = layer === 0 ? 1.5 : 1;
        for (let j = 0; j <= count; j++) {
          const t = (j + (layer === 1 ? 0.5 : 0)) / count;
          if (t > 1) continue;
          const bx = x1 + t * dx, by = y1 + t * dy;
          if (_rootInVoid(bx, by)) continue;
          const phase = (bx * 0.41 + by * 0.17) % (Math.PI * 2);
          const h = layer === 0 ? 13 + Math.sin(phase) * 4 : 8 + Math.sin(phase * 1.3 + 1) * 2;
          const tilt = Math.sin(phase * 1.9) * 0.45;
          const tipX = bx + nx * h + tilt * h, tipY = by + ny * h;
          const cpX  = bx + nx * h * 0.55 + tilt * h * 0.3, cpY = by + ny * h * 0.55;
          c.strokeStyle = layer === 0 ? COLORS.grass1 : COLORS.grass2;
          c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(cpX, cpY, tipX, tipY); c.stroke();
        }
      }
    }
  }
  return offscreen;
}

function grassCacheGetChunk(ci) {
  if (!grassCache.chunks.has(ci)) grassCache.chunks.set(ci, grassCacheRenderChunk(ci));
  return grassCache.chunks.get(ci);
}
// -----------------------------------------------------------------------------

// Rebuilds `runtimeIslands` from the editor-facing `islands` array: makes a
// fresh deep copy of each polygon, then densifies any wavy runs so
// animateWavySurfaces() and collideIslands() see the deformed geometry.
function rebuildIslands() {
  resyncFreeHoles();   // re-seat free cups on the live island tops before carving
  runtimeIslands = islands.map(poly => poly.map(p => [...p]));
  if (typeof densifyWavyRunsPoly === 'function') {
    for (const poly of runtimeIslands) densifyWavyRunsPoly(poly);
  }
  // Free holes seated on an island carve a real cup into its top edge, so the ball
  // rolls in and is caught just like a ditch hole on the main terrain.
  if (typeof holes !== 'undefined') {
    for (const h of holes) {
      if (!h.free) continue;
      const idx = freeHoleIslandIdx(h);
      if (idx < 0 || idx >= runtimeIslands.length) continue;
      runtimeIslands[idx] = carveCup(runtimeIslands[idx], h.x, h.y, true);
    }
  }
}

function rebuildTerrain() {
  resyncFreeHoles();   // re-seat free cups on the live land before carving (no re-drag needed)
  terrain = injectDitches(baseTerrain, holes.filter(h => !h.free).map(h => ({ worldX: h.x })));
  terrain = injectTeeShelf(terrain, teePoint.x);
  // Free holes seated on the MAIN terrain (a floor under an overhang/self-fold) carve
  // a real cup so the ball rolls in like any ditch. Island free holes are carved into
  // their polygon in rebuildIslands() instead.
  for (const h of holes) {
    if (!h.free || freeHoleIslandIdx(h) >= 0) continue;
    terrain = carveCup(terrain, h.x, h.y, false);
  }
  // Wavy surfaces (codes 6/7/8): swap each painted run for a fresh dense vertex
  // strip that animateWavySurfaces() deforms each frame, so the ball rides the
  // waves. Fresh copies — must not touch baseTerrain's shared vertex arrays.
  if (typeof densifyWavyRuns === 'function') densifyWavyRuns(terrain, -1);
  buildTerrainIndex();
  // Underground courses carry a rock ceiling polyline. It's rebuilt from the
  // working copy (baseCeiling) exactly like the floor is rebuilt from baseTerrain.
  // Empty for every other level.
  ceiling = baseCeiling.map(p => [...p]);
  if (typeof densifyWavyRuns === 'function') densifyWavyRuns(ceiling, 1);
  buildCeilingIndex();
  syncHoles();
  teePoint.y = terrainYAt(teePoint.x); // shelf top — where the ball spawns
  grassCacheClear();
}

// `currentLevel` is whichever level is currently loaded (Classic, a procedural
// course, etc). Fully populated by loadLevel(); these are placeholders until
// the start menu picks one.
let currentLevel = null;
let baseTerrain  = [];                // working copy of the floor polyline (master = currentLevel.terrain)
let baseCeiling  = [];                // working copy of the cave ceiling    (master = currentLevel.ceiling)
let terrain      = []; // always set via rebuildTerrain()
let ceiling      = []; // rock ceiling for Underground courses; [] otherwise. Set via rebuildTerrain()
let placedObjects = [];
// Water bodies for the loaded level. Each is { y, xMin, xMax }: a level surface
// at world-y `y` spanning [xMin, xMax]. Water occupies the region between that
// surface and the terrain beneath it (terrain is always lower than `y` inside
// the span — that's what makes the span a basin). Populated by loadLevel().
let waterBodies = [];
// Floating-island terrain: an array of standalone closed polygons, each a list
// of [x,y] world points (≥3). Disconnected from the base terrain — collided and
// drawn as their own little landmasses. Editable in the terrain editor. Master
// lives on level.islands; this is the working copy (mutated by the editor).
let islands = [];
// Physics runtime: a densified copy of islands with wavy runs expanded (like
// `terrain` is to `baseTerrain`). Rebuilt by rebuildIslands(). Used by
// collideIslands() and animateWavySurfaces(); never touched by the editor.
let runtimeIslands = [];

// Localstorage key for in-session terrain edit drafts is scoped per level so
// edits on the Classic course don't bleed into a procedural session, and so
// each procedural seed has its own draft. Only used after a level loads.
function levelDraftKey(lvl) { return 'golf_terrain_' + lvl.id; }

function loadLevel(level) {
  currentLevel  = level;
  WORLD_WIDTH   = level.worldWidth || 100000;
  applyLevelColors(level);
  dayNightReset();

  // Per-level gravity. A level may ship a `gravity` for a heavier/lighter feel
  // (e.g. Mars' low-g). Otherwise fall back to the player's tweaked value
  // (localStorage) or the global default, so leaving a themed course restores
  // normal physics. Keep the editor's gravity slider in sync with the result.
  const savedG = localStorage.getItem('golf_gravity');
  const baseG  = savedG !== null ? parseFloat(savedG) : PARAM_DEFAULTS.gravity;
  params.gravity = (typeof level.gravity === 'number') ? level.gravity : baseG;
  const gEl = document.getElementById('g'), gOut = document.getElementById('gv');
  if (gEl)  gEl.value = params.gravity;
  if (gOut) gOut.textContent = params.gravity.toFixed(2);

  // Atmospheric ceiling — the extra downward pull that stops a wild drive from
  // sailing over the whole course. Reset from defaults each load (so it never
  // leaks between levels), but a level may DISABLE it with `noCeiling: true`
  // (the vertical Spire wants no altitude cap at all — you climb as high as you
  // can loft the ball). `ceilingPull`/`ceilingY` can also be overridden outright.
  params.ceilingY   = (typeof level.ceilingY === 'number') ? level.ceilingY : PARAM_DEFAULTS.ceilingY;
  params.ceilingPull = level.noCeiling ? 0
                     : (typeof level.ceilingPull === 'number') ? level.ceilingPull : PARAM_DEFAULTS.ceilingPull;

  // Auto-restore in-session draft if one exists for THIS level.
  let bt = level.terrain.map(p => [...p]);
  try {
    const saved = localStorage.getItem(levelDraftKey(level));
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 1) bt = parsed;
    }
  } catch (e) { /* ignore */ }
  baseTerrain = bt;

  // Photocopy the ceiling master into the working copy, then try to restore an
  // in-session draft (same pattern as baseTerrain above).
  let bc = Array.isArray(level.ceiling) ? level.ceiling.map(p => [...p]) : [];
  try {
    const savedC = localStorage.getItem(levelDraftKey(level) + '_ceiling');
    if (savedC) {
      const parsed = JSON.parse(savedC);
      if (Array.isArray(parsed) && parsed.length > 1) bc = parsed;
    }
  } catch (e) { /* ignore */ }
  baseCeiling = bc;

  // Floating islands — photocopy the master, then restore an in-session draft.
  let isl = Array.isArray(level.islands) ? level.islands.map(poly => poly.map(p => [...p])) : [];
  try {
    const savedI = localStorage.getItem(levelDraftKey(level) + '_islands');
    if (savedI) {
      const parsed = JSON.parse(savedI);
      if (Array.isArray(parsed)) isl = parsed;
    }
  } catch (e) { /* ignore */ }
  islands = isl;

  // Per-island colour overrides from the editor's recolour tool. Stored on the
  // level object (holdColors on the Spire, islandColors elsewhere) and read by the
  // island painters; restore an in-session draft over whatever the level shipped.
  try {
    const savedIC = localStorage.getItem(levelDraftKey(level) + '_islandcolors');
    if (savedIC) {
      const parsed = JSON.parse(savedIC);
      if (Array.isArray(parsed) && parsed.length) {
        if (Array.isArray(level.holdColors)) level.holdColors = parsed;
        else level.islandColors = parsed;
      }
    }
  } catch (e) { /* ignore */ }

  holes = level.holes.map(def => ({
    x: def.worldX,
    y: def.free ? def.worldY : 0,     // free cups carry an explicit surface y
    free: !!def.free,
    label: def.label,
    radius: 10,
    sinkRadius: 14,
    sunk: false,
    sunkSession: false,
  }));
  placedObjects = level.objects.map(o => ({ ...o }));
  waterBodies = (level.water || []).map(w => ({ ...w }));
  if (typeof lavaSpits !== 'undefined') lavaSpits.length = 0; // drop any live spits from the previous level
  teePoint.x = TEE_DEFAULT_X; // a Glider-moved tee never outlives its course
  teePoint.y = 0;
  cacheObjectData();
  rebuildTerrain();
  rebuildIslands();
  // Wake the enemies for this level: re-home each one to its spawn and arm the
  // post-respawn catch grace (terrainYAt is now valid after rebuildTerrain).
  if (typeof enemiesReset === 'function') enemiesReset();
  if (typeof turretsReset === 'function') turretsReset();  // clear rockets + re-init turret state
  if (typeof windReset === 'function') windReset();        // re-anchor the gust clock (Windward)
  if (typeof slowzonesReset === 'function') slowzonesReset(); // clear slow-mo state + pulses
  if (typeof neoConcreteReset === 'function') neoConcreteReset(); // re-home Tropicália critters/capes
  if (typeof cartographyReset === 'function') cartographyReset(); // re-anchor the Meridian + clear the ink trail (Cartographies)
  if (typeof asteroidsReset === 'function') asteroidsReset();   // clear embedded rocks + starfield cache (Asteroid Storm)
  if (typeof spireReset === 'function') spireReset();           // clear the charged-edge zap flash (The Spire)
  if (typeof glassReset === 'function') glassReset();   // drop any flying glass shards
  // Reset the ambient birdie schedule so each level starts with its own
  // morning/evening cadence rather than inheriting the previous level's clock.
  if (typeof birdieResetSchedule === 'function') birdieResetSchedule(performance.now());
  // Reseed the ambient cloud field for this level (lazily, once the camera/canvas
  // are sized — see cloudsTick). Skipped on cave levels.
  if (typeof cloudsReset === 'function') cloudsReset();
}

window.addEventListener('resize', () => {
  // Don't rebuild baseTerrain — terrain Y coords must stay stable across zoom/resize.
  // Just re-sync hole Y values (derived from terrain, not from H).
  if (currentLevel) rebuildTerrain();
});

