// ─────────────────────────────────────────────────────────────────
//  START MENU — course picker, shown on load + via "↺ menu" in editor.
// ─────────────────────────────────────────────────────────────────

// Fresh non-zero RNG seed for a procedural course.
function randSeed() { return ((Math.random() * 1e9) | 0) || 1; }

// ─────────────────────────────────────────────────────────────────
//  COURSE CATALOGUE — the single place to tune every course's menu entry.
//
//  COURSES      — the hand-authored courses shown on the main menu.
//  PROC_COURSES — procedural courses shown under the "Exploration Mode" button.
//
//  Per row:
//    name / desc — display text shown in the menu button
//    variant     — stable key for per-course high scores (also drives e.g. the
//                  Desert shop restriction). Keep it unique & unchanging.
//    accent      — THEME COLOUR for this course's menu button (left stripe +
//                  swatch). Just edit the hex to retheme a course.
//    par         — round target; beat it for the gold "under par" tier.
//    superPar    — the hidden super-goal; beat it for the red tier. Stays masked
//                  until the player makes par. (par/superPar are the only score
//                  knobs — edit them freely per course.)
//    icon        — OPTIONAL path to a custom image (e.g. 'icons/mars.png'). Drop
//                  a PNG/SVG beside index.html, put its path here, and it shows
//                  instead of the colour swatch. Leave null for just the swatch.
//    make()      — returns the level instance (omitted for the Custom entry).
//
//  To reorder: move rows within COURSES or PROC_COURSES.
//  To rename: edit name / desc.
//  To add a new hand-authored course: append a row to COURSES.
//  To add a new procedural course: append a row to PROC_COURSES.
// ─────────────────────────────────────────────────────────────────

// Hand-authored courses — shown directly on the main menu.
const COURSES = [
  { name: 'Classic',   variant: 'classic',    accent: '#4a8228', par: 22, superPar: 16, icon: null, desc: "Gofl like they played it back in your parents' day", make: () => LEVELS[0] },
  // Authored desert (LEVELS[1], exported from editor). Drape desert palette + day/night ramp here.
  { name: 'Desert',    variant: 'desert',     accent: '#cf9b54', par: 22, superPar: 16, icon: null, desc: "Home of the famous Nodhen's Sandtrap", make: () => Object.assign(LEVELS[1], { colors: DESERT_STATIC_COLORS, dayNightStops: DESERT_DAY_NIGHT_KEYFRAMES }) },
  // Authored Vault (LEVELS[2], exported from editor). Drape dark chamber palette here.
  { name: 'The Vault', variant: 'cube-vault', accent: '#7a86a0', par: 12, superPar: 8,  icon: null, desc: 'A row of chambers — a work in progress', make: () => Object.assign(LEVELS[2], { colors: VAULT_STATIC_COLORS }) },
  // The Spire — a hand-authored VERTICAL tower (bare-bones scaffold; built in code, not LEVELS[]).
  { name: 'The Spire', variant: 'spire',      accent: '#8a7ac0', par: 16, superPar: 10, icon: null, desc: 'Scale a wall of climbing holds — mind the charged edges', make: () => makeSpireLevel() },
];

// Procedural courses — shown under the "Exploration Mode" button.
const PROC_COURSES = [
  { name: 'The Hills',       variant: 'hills',       accent: '#6f9a55', par: 20, superPar: 15, icon: null, desc: '17 holes on a gently randomised landscape',      make: () => makeProceduralLevel(randSeed(), { driftLimit: 320, maxAngle: 36, cliffChance: 0.15, firstHoleSpacing: 1750, sandTraps: true }) },
  { name: 'The Ponds',       variant: 'lakes',       accent: '#3f8fb0', par: 22, superPar: 16, icon: null, desc: 'Who knows what creatures lurk in the shallows?',  make: () => makeLakesLevel(randSeed()) },
  { name: 'Polarity Course', variant: 'polarity',    accent: '#8a4fae', par: 24, superPar: 18, icon: null, desc: 'Magnets and anti-magnets: what could be better?', make: () => makePolarityLevel(randSeed()) },
  { name: 'Mars Course',     variant: 'mars',        accent: '#c2603a', par: 24, superPar: 18, icon: null, desc: 'Low-g gofl on the red planet',                   make: () => makeMarsLevel(randSeed()) },
  { name: 'Underground',     variant: 'underground', accent: '#b98a3c', par: 24, superPar: 18, icon: null, desc: 'Gofl in the deep — mind the ceiling',             make: () => makeUndergroundLevel(randSeed()) },
  { name: 'Asteroid Storm',  variant: 'asteroids',   accent: '#e2542a', par: 24, superPar: 18, icon: null, desc: 'Gentle hills, apocalyptic sky — keep moving',     make: () => makeAsteroidStormLevel(randSeed()) },
  { name: 'Windward',        variant: 'windward',    accent: '#7f9ba8', par: 26, superPar: 20, icon: null, desc: 'Frozen crags and a shifting gale — ride the wind', make: () => makeWindwardLevel(randSeed()) },
  { name: 'Tropicália',      variant: 'neoconcrete', accent: '#e5246e', par: 24, superPar: 18, icon: null, desc: 'Neo-Concrete colour — swinging critters & danced capes', make: () => makeNeoConcreteLevel(randSeed()) },
  { name: 'Cartographies',   variant: 'cartography', accent: '#c9a24b', par: 24, superPar: 18, icon: null, desc: 'Ink & gold leaf — surveyors draft lines you can land on', make: () => makeCartographyLevel(randSeed()) },
  { name: 'Custom',          variant: 'custom',      accent: '#8a8a8a', icon: null,             desc: 'configure &amp; generate a fresh course →',         custom: true },
];

// ── ATTRACT BACKDROP ─────────────────────────────────────────────
// The menu used to float over a dead, dark-blurred void. Now a real course
// runs behind it — day/night drifts, clouds slide — so the menu feels like it
// belongs to a living game. Only kicks in on first load (no level yet); when
// the menu is opened mid-game the current level simply stays frozen behind it.
// The level is loaded but LEFT PAUSED (menuOpen stays true), and flagged so the
// dismiss keys don't drop the player into a shot-less, un-teed course.
// Calm, good-looking courses to roll behind the menu — a mix of the hand-authored
// "tournament" courses (Classic, Desert) and procedural ones. Vertical/dark/violent
// courses (Spire, Vault, Asteroids) are left out: they don't frame well in the
// horizontal attract seat.
const ATTRACT_VARIANTS = ['classic', 'desert', 'hills', 'lakes', 'windward', 'mars', 'cartography'];
function ensureMenuBackdrop() {
  if (currentLevel) return;   // a real (or already-attract) level is on stage
  try {
    const pool = [...COURSES, ...PROC_COURSES].filter(e => ATTRACT_VARIANTS.includes(e.variant) && typeof e.make === 'function');
    const pick = pool[(Math.random() * pool.length) | 0] || PROC_COURSES[0];
    const lvl = pick.make();
    lvl.variant = pick.variant;
    game.attractMode = true;
    loadLevel(lvl);
    // Seat the ball on the tee at rest (NOT resetBall — that would un-pause the
    // menu).
    ball.x = teePoint.x;
    ball.y = terrainYAt(ball.x) - ball.radius;
    ball.vx = ball.vy = ball.spin = ball.angle = 0;
    ball.resting = true;
    // Scroll to a RANDOM section of the course, so hand-authored courses (which
    // always look the same at the tee) show somewhere fresh each load. The camera
    // is held there — updateCamera is suppressed while attractMode is set.
    const vw = (typeof W === 'number' && W > 0) ? W : 1280;
    const vh = (typeof H === 'number' && H > 0) ? H : 800;
    let fx = ball.x;
    if (typeof terrain !== 'undefined' && terrain.length > 1) {
      const lo = terrain[0][0], hi = terrain[terrain.length - 1][0], span = hi - lo;
      if (span > vw * 1.5) fx = lo + vw * 0.7 + Math.random() * (span - vw * 1.4);
    }
    camera.x = fx - vw * 0.5;
    camera.y = terrainYAt(fx) - vh * 0.6;
  } catch (e) {
    // Never let a backdrop hiccup block the menu — fall back to the old void.
    game.attractMode = false;
    currentLevel = null;
  }
}

// ── MENU SOUND ───────────────────────────────────────────────────
// One delegated pair of listeners gives every button in the start-menu overlay
// a soft hover tick and a knock on click — wired once, covers every sub-screen.
function initMenuSfx() {
  if (initMenuSfx._wired) return;
  initMenuSfx._wired = true;
  const root = DOM.startMenu;
  let lastHover = null;
  root.addEventListener('pointerover', e => {
    const b = e.target.closest('button');
    if (b === lastHover) return;
    lastHover = b;
    if (b && !b.disabled && typeof SFX !== 'undefined') SFX.play('uiClick', { gain: 0.5, rate: 1.15 });
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b && !b.disabled && typeof SFX !== 'undefined') SFX.play('thunk', { gain: 0.3, rate: 1.25 });
  });
}

// ── FUN-FACT CYCLER ──────────────────────────────────────────────
// Cross-fade a fresh Gofl Fact every few seconds while the menu is up, so the
// card has a little life even when the player is just reading it.
let _factTimer = null;
function startFactCycler() {
  stopFactCycler();
  const el = DOM.startFunFactText;
  if (!el) return;
  el.style.transition = 'opacity 0.4s ease';
  _factTimer = setInterval(() => {
    if (!DOM.startMenu.classList.contains('visible')) return;
    el.style.opacity = '0';
    setTimeout(() => { el.textContent = randomGoflFact(); el.style.opacity = '1'; }, 400);
  }, 8000);
}
function stopFactCycler() { if (_factTimer) { clearInterval(_factTimer); _factTimer = null; } }

function showStartMenu() {
  // Treat the start menu like the shop: pause physics, hide HUD, suppress input.
  game.menuOpen = true;
  document.body.classList.add('menu-open');
  ensureMenuBackdrop();   // put a living course behind the card on first load
  initMenuSfx();

  const card = DOM.startMenuButtons;
  card.innerHTML = '';

  // Course list — scrollable so it stays bounded as the catalogue grows. Built
  // from the data-driven COURSES + PROC_COURSES tables under ledger-style
  // section rules; each entry is themed by its accent colour and shows a
  // golf-notation score panel. Rows deal in with a staggered entrance.
  const list = document.createElement('div');
  list.id = 'course-list';
  card.appendChild(list);

  let rowN = 0;
  const addSection = label => {
    const h = document.createElement('div');
    h.className = 'list-section';
    h.textContent = label;
    list.appendChild(h);
  };
  const addCourse = entry => {
    if (entry.custom) return;               // Custom is an action, not a course — lives in the tools row now
    const b = makeCourseBtn(entry);
    b.style.animationDelay = (rowN++ * 24) + 'ms';
    list.appendChild(b);
  };

  addSection('Championship Courses');
  for (const entry of COURSES) addCourse(entry);
  addSection('Exploration');
  for (const entry of PROC_COURSES) addCourse(entry);

  // ── Meta tools — non-course actions live in a compact icon row, set apart
  // from the course list. This is also where future profile/save bits go. ──
  const tools = document.createElement('div');
  tools.className = 'menu-tools';

  const addTool = (icon, label, title, onClick) => {
    const t = document.createElement('button');
    t.className = 'menu-tool';
    t.title = title;
    t.innerHTML = `<span class="tool-icon">${icon}</span><span class="tool-label">${label}</span>`;
    t.addEventListener('click', onClick);
    tools.appendChild(t);
    return t;
  };

  // Custom — configure & generate a fresh procedural course. It's an action, so
  // it sits with the tools rather than masquerading as a course row.
  addTool('✎', 'Custom', 'Configure & generate a fresh course', showProceduralConfig);
  addTool('●', 'Balls', 'Choose your gofl ball', showBallMenu);
  addTool('⊕', 'Mutator', 'Mutate, breed & test your custom gofl ball', showMutator);
  addTool('◆', 'Profile', 'Stats, medals & achievements', showProfile);
  addTool('✦', 'Perks', 'Buy & toggle perks with medals', showPerks);
  addTool('⚙', 'Settings', 'Sound, display & performance', showSettings);

  card.appendChild(tools);

  DOM.startFunFactText.textContent = randomGoflFact();
  DOM.startFunFactText.style.opacity = '1';
  DOM.startMenu.classList.add('visible');
  startFactCycler();
}

// A little printed-scorecard glyph — a flag on a rolling green with a ball —
// tinted in the course's accent so every row reads as its own hole. All strokes
// use the accent, so it stays legible on both the cream row and its dark hover.
function coursePictogram(accent) {
  return (
    `<svg class="course-glyph" viewBox="0 0 22 22" width="22" height="22" aria-hidden="true">` +
      `<path d="M2 17 Q8 11 13 15 T20 13.5" fill="none" stroke="${accent}" stroke-width="1.5" stroke-linecap="round" opacity="0.8"/>` +
      `<line x1="15" y1="15" x2="15" y2="4" stroke="${accent}" stroke-width="1.3"/>` +
      `<path d="M15 4 L20.5 6 L15 8 Z" fill="${accent}"/>` +
      `<circle cx="6" cy="15.6" r="1.5" fill="${accent}"/>` +
    `</svg>`
  );
}

// Shared helper — builds a single styled course button from a catalogue entry.
// Used by both showStartMenu (COURSES) and showExplorationMenu (PROC_COURSES).
function makeCourseBtn(entry) {
  const btn = document.createElement('button');
  btn.className = 'level-btn';
  btn.style.borderLeftColor = entry.accent;
  const iconHTML = entry.icon
    ? `<img class="level-icon-img" src="${entry.icon}" alt="">`
    : coursePictogram(entry.accent);
  const scoreHTML = entry.custom ? '' : courseScorePanel(entry.variant);
  btn.innerHTML =
    '<div class="level-row">' +
      `<span class="level-icon">${iconHTML}</span>` +
      '<div class="level-text">' +
        `<div class="level-name">${entry.name}</div>` +
        `<div class="level-desc">${entry.desc}</div>` +
      '</div>' +
      scoreHTML +
    '</div>';
  btn.addEventListener('click', () => {
    if (entry.custom) { showProceduralConfig(); return; }
    const lvl = entry.make();
    lvl.variant = entry.variant;
    pickLevel(lvl);
  });
  return btn;
}

// Exploration Mode sub-screen — shows all PROC_COURSES with a back button.
function showExplorationMenu() {
  const card = DOM.startMenuButtons;
  card.innerHTML = '';

  const title = document.createElement('div');
  title.className = 'proc-title';
  title.textContent = 'Exploration Mode';
  card.appendChild(title);

  const list = document.createElement('div');
  list.id = 'course-list';
  card.appendChild(list);

  for (const entry of PROC_COURSES) {
    list.appendChild(makeCourseBtn(entry));
  }

  const back = document.createElement('button');
  back.className = 'level-btn menu-back';
  back.innerHTML = '↩ back';
  back.addEventListener('click', showStartMenu);
  card.appendChild(back);
}

// Settings sub-screen: day/night cycle and performance mode. Toggles flip in
// place and persist immediately via their setters.
function showSettings() {
  const card = DOM.startMenuButtons;

  // 3-way render-resolution choice. Caps the canvas backing store to improve
  // frame rate on high-resolution displays running on slower systems.
  const PERF_OPTS = [
    { id: 'off',   name: 'Off',     desc: 'Sharpest.' },
    { id: 'perf',  name: 'Faster',  desc: 'Smoother, barely softer.' },
    { id: 'super', name: 'Fastest', desc: 'Fastest, a touch blurry.' },
  ];

  function renderAll() {
    card.innerHTML = '';

    const title = document.createElement('div');
    title.className = 'proc-title';
    title.textContent = 'Settings';
    card.appendChild(title);

    const list = document.createElement('div');
    list.className = 'perk-list';
    card.appendChild(list);

    // Helper to build a perk-row-styled toggle button.
    const makeRow = (name, desc, active, onClick, chipText) => {
      const row = document.createElement('button');
      row.className = 'perk-row owned' + (active ? ' active' : '');
      const info = document.createElement('div');
      info.className = 'perk-info';
      info.innerHTML = `<span class="perk-name">${name}</span><span class="perk-desc">${desc}</span>`;
      const chip = document.createElement('span');
      chip.className = 'perk-chip';
      chip.textContent = chipText !== undefined ? chipText : (active ? 'ON' : 'OFF');
      row.append(info, chip);
      row.addEventListener('click', onClick);
      list.appendChild(row);
      return row;
    };

    // Day / night cycle
    makeRow(
      'Day / night',
      'Animate the sky over time.',
      dayNightEnabled,
      () => { setDayNight(!dayNightEnabled); renderAll(); }
    );

    // Sound effects
    makeRow(
      'Sound',
      'All game audio.',
      SFX.isEnabled(),
      () => { SFX.setEnabled(!SFX.isEnabled()); renderAll(); }
    );

    const perfTitle = document.createElement('div');
    perfTitle.className = 'profile-section-title';
    perfTitle.textContent = 'Render resolution';
    card.appendChild(perfTitle);
    const perfList = document.createElement('div');
    perfList.className = 'perk-list';
    card.appendChild(perfList);

    PERF_OPTS.forEach(o => {
      const active = perfMode === o.id;
      const row = document.createElement('button');
      row.className = 'perk-row owned' + (active ? ' active' : '');
      const info = document.createElement('div');
      info.className = 'perk-info';
      info.innerHTML = `<span class="perk-name">${o.name}</span><span class="perk-desc">${o.desc}</span>`;
      const chip = document.createElement('span');
      chip.className = 'perk-chip';
      chip.textContent = active ? '✓' : '';
      row.append(info, chip);
      row.addEventListener('click', () => { if (perfMode !== o.id) { setPerfMode(o.id); renderAll(); } });
      perfList.appendChild(row);
    });

    const hint = document.createElement('div');
    hint.className = 'perk-hint';
    hint.textContent = 'Lower resolution for a smoother frame rate. Menus & HUD stay sharp.';
    card.appendChild(hint);

    const back = document.createElement('button');
    back.className = 'level-btn menu-back';
    back.id = 'settings-back';
    back.innerHTML = '↩ back';
    back.addEventListener('click', showStartMenu);
    card.appendChild(back);
  }

  renderAll();
}

// Profile sub-screen: medals, lifetime stats, and achievement progress, with a
// guarded two-tap "reset progress" at the bottom.
function showProfile() {
  const card = DOM.startMenuButtons;

  function renderAll(resetArmed) {
    card.innerHTML = '';

    const title = document.createElement('div');
    title.className = 'proc-title';
    title.textContent = 'Profile';
    card.appendChild(title);

    const medals = document.createElement('div');
    medals.className = 'menu-medals';
    medals.innerHTML = `<b>★ ${Save.get('currency') || 0}</b> medals`;
    card.appendChild(medals);

    // Lifetime stats
    const stats = [
      ['Holes sunk',       Save.get('stats.holesSunk')        || 0],
      ['Courses completed', Save.get('stats.coursesCompleted') || 0],
      ['Total earned',     '$' + (Save.get('stats.totalEarned') || 0)],
    ];
    const statBox = document.createElement('div');
    statBox.className = 'profile-stats';
    statBox.innerHTML = stats.map(([k, v]) =>
      `<div class="profile-stat"><span class="profile-stat-label">${k}</span><span class="profile-stat-value">${v}</span></div>`
    ).join('');
    card.appendChild(statBox);

    // Achievements — header shows earned count; list scrolls when it grows.
    const earnedCount = ACHIEVEMENTS.filter(a => Save.get('achievements.' + a.id)).length;
    const achTitle = document.createElement('div');
    achTitle.className = 'profile-section-title';
    achTitle.textContent = `Achievements · ${earnedCount}/${ACHIEVEMENTS.length}`;
    card.appendChild(achTitle);

    const achList = document.createElement('div');
    achList.className = 'profile-ach-list';
    ACHIEVEMENTS.forEach(a => {
      const earned = !!Save.get('achievements.' + a.id);
      const row = document.createElement('div');
      row.className = 'profile-ach' + (earned ? ' earned' : ' locked');
      row.innerHTML = `<span class="profile-ach-mark">${earned ? '✓' : '○'}</span>` +
                      `<span class="profile-ach-text"><b>${a.name}</b>${a.desc}</span>` +
                      `<span class="profile-ach-medals">+${a.medals} ★</span>`;
      achList.appendChild(row);
    });
    card.appendChild(achList);

    // Reset (two-tap confirm so a stray click can't wipe progress)
    const reset = document.createElement('button');
    reset.className = 'level-btn profile-reset' + (resetArmed ? ' armed' : '');
    reset.innerHTML = resetArmed ? 'tap again to confirm reset' : 'reset progress';
    reset.addEventListener('click', () => {
      if (resetArmed) {
        Save.reset();
        dayNightEnabled = Save.get('settings.dayNight') !== false;
        setPerfMode(Save.get('settings.perfMode') || 'off');
        setSelectedBall(Save.get('settings.ball'));
        renderAll(false);
      } else {
        renderAll(true);
      }
    });
    card.appendChild(reset);

    const back = document.createElement('button');
    back.className = 'level-btn menu-back';
    back.id = 'profile-back';
    back.innerHTML = '↩ back';
    back.addEventListener('click', showStartMenu);
    card.appendChild(back);
  }

  renderAll(false);
}

// Perks sub-screen: buy perks with medals, then toggle owned ones on/off.
function showPerks() {
  const card = DOM.startMenuButtons;

  function renderAll() {
    card.innerHTML = '';

    const title = document.createElement('div');
    title.className = 'proc-title';
    title.textContent = 'Perks';
    card.appendChild(title);

    const medals = document.createElement('div');
    medals.className = 'menu-medals';
    medals.innerHTML = `<b>★ ${Save.get('currency') || 0}</b> medals`;
    card.appendChild(medals);

    const list = document.createElement('div');
    list.className = 'perk-list';
    card.appendChild(list);

    PERKS.forEach(p => {
      const owned       = isPerkOwned(p.id);
      const active      = isPerkActive(p.id);
      const affordable  = (Save.get('currency') || 0) >= p.cost;

      const row = document.createElement('button');
      row.className = 'perk-row'
        + (owned ? ' owned' : '')
        + (active ? ' active' : '')
        + (!owned && affordable ? ' affordable' : '');
      // Owned rows are always clickable (toggle); unowned only when affordable.
      row.disabled = !owned && !affordable;

      const info = document.createElement('div');
      info.className = 'perk-info';
      info.innerHTML = `<span class="perk-name">${p.name}</span>` +
                       `<span class="perk-desc">${p.desc}</span>`;

      const chip = document.createElement('span');
      chip.className = 'perk-chip';
      chip.textContent = owned ? (active ? 'ON' : 'OFF') : `${p.cost} ★`;

      row.append(info, chip);

      row.addEventListener('click', () => {
        if (owned) { setPerkActive(p.id, !active); renderAll(); return; }
        if (affordable && buyPerk(p)) renderAll();
      });

      list.appendChild(row);
    });

    const hint = document.createElement('div');
    hint.className = 'perk-hint';
    hint.textContent = 'Earn medals from achievements & completing courses.';
    card.appendChild(hint);

    const back = document.createElement('button');
    back.className = 'level-btn menu-back';
    back.id = 'perks-back';
    back.innerHTML = '↩ back';
    back.addEventListener('click', showStartMenu);
    card.appendChild(back);
  }

  renderAll();
}

// Describe why a ball is locked / how to unlock it, for the picker row.
function ballUnlockText(t) {
  const u = t.unlock;
  if (u?.type === 'achievement') {
    const a = ACHIEVEMENTS.find(a => a.id === u.id);
    return 'locked · ' + (a ? a.name : 'achievement');
  }
  if (u?.type === 'purchase') {
    const owned = Save.get('currency') || 0;
    return owned >= u.cost ? `tap to unlock · ${u.cost} ★` : `${u.cost} ★ to unlock · you have ${owned}`;
  }
  return 'locked';
}

function showBallMenu() {
  const card = DOM.startMenuButtons;

  // Draw one ball sprite centred on a fresh canvas (shared renderer, so
  // patterns / accents / the cube's square body all show correctly).
  function ballCanvas(t, size, scale, maxR) {
    const cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    drawBallVisual(cv.getContext('2d'), size / 2, size / 2,
      Math.min(effectiveRadius(t) * scale, maxR), t, -0.3);
    return cv;
  }

  // Rebuilt wholesale on every change (selection or purchase) — the list is
  // short, so a full re-render is simpler than patching individual cards.
  function renderAll() {
    card.innerHTML = '';

    const title = document.createElement('div');
    title.className = 'proc-title';
    title.textContent = 'Inspect Your Balls';
    card.appendChild(title);

    const medals = document.createElement('div');
    medals.className = 'menu-medals';
    medals.innerHTML = `<b>★ ${Save.get('currency') || 0}</b> medals`;
    card.appendChild(medals);

    // Hero showcase — the currently-selected ball, big, with its flavour text.
    const show = document.createElement('div');
    show.className = 'ball-showcase';
    show.appendChild(ballCanvas(selectedBall, 64, 2.2, 28));
    const info = document.createElement('div');
    info.className = 'ball-showcase-info';
    info.innerHTML = `<span class="ball-showcase-name">${selectedBall.name}</span>` +
                     `<span class="ball-showcase-desc">${selectedBall.desc}</span>`;
    show.appendChild(info);
    card.appendChild(show);

    // Card grid — every ball as a compact square tile. No stats here; the
    // mutator owns the numbers. Locked tiles dim; affordable ones show a price.
    const grid = document.createElement('div');
    grid.className = 'ball-grid';
    card.appendChild(grid);

    BALL_TYPES.forEach(t => {
      const unlocked    = isBallUnlocked(t);
      const purchasable = !unlocked && t.unlock?.type === 'purchase' && (Save.get('currency') || 0) >= t.unlock.cost;

      const tile = document.createElement('button');
      tile.className = 'ball-card'
        + (t.id === selectedBall.id ? ' selected' : '')
        + (unlocked ? '' : ' locked')
        + (purchasable ? ' purchasable' : '');
      tile.disabled = !unlocked && !purchasable;
      tile.title = unlocked ? t.desc : ballUnlockText(t);

      tile.appendChild(ballCanvas(t, 38, 1.5, 16));

      const name = document.createElement('span');
      name.className = 'ball-card-name';
      name.textContent = t.name;
      tile.appendChild(name);

      // Sub-line only when there's something to say: a price, or why it's locked.
      if (!unlocked) {
        const sub = document.createElement('span');
        sub.className = 'ball-card-sub' + (t.unlock?.type === 'purchase' ? ' price' : '');
        sub.textContent = t.unlock?.type === 'purchase' ? `${t.unlock.cost} ★` : '🔒';
        tile.appendChild(sub);
      }

      tile.addEventListener('click', () => {
        if (unlocked) { setSelectedBall(t.id); renderAll(); return; }
        if (purchasable && buyBall(t)) { setSelectedBall(t.id); renderAll(); }
      });

      grid.appendChild(tile);
    });

    const back = document.createElement('button');
    back.className = 'level-btn menu-back';
    back.id = 'ball-menu-back';
    back.innerHTML = '↩ back';
    back.addEventListener('click', showStartMenu);
    card.appendChild(back);
  }

  renderAll();
}

// ─────────────────────────────────────────────────────────────────
//  GOFL BALL MUTATOR — full-screen sci-fi lab with an embedded octagonal
//  containment chamber (MutatorChamber, in balls.js). Open via the "⊕ Mutator"
//  menu tool. Mutation is a CHOICE between two splices, each with known +
//  hidden effects. All ball logic lives in balls.js; this is screen + wiring.
// ─────────────────────────────────────────────────────────────────

// Pending mutation choices (null = none offered). Set when "Mutate" is clicked,
// cleared when one is picked or cancelled.
let _mutChoices = null;

// Open the full-screen lab. The overlay is opaque and sits above everything, so
// it hides the (paused) game beneath it; the embedded chamber sim runs while open.
function showMutator() {
  game.menuOpen = true;
  document.body.classList.add('menu-open');
  DOM.startMenu.classList.remove('visible');   // leaving the parchment menu
  _mutChoices = null;
  DOM.mutatorScreen.classList.add('visible');
  renderMutatorPanel();
  MutatorChamber.start(DOM.mutChamber);
}

function closeMutator() {
  MutatorChamber.stop();
  DOM.mutatorScreen.classList.remove('visible');
  _mutChoices = null;
  showStartMenu();
}

function _mutDivider() { const d = document.createElement('div'); d.className = 'mut-divider'; return d; }
function _mutBtn(label, cls, fn) {
  const b = document.createElement('button');
  b.className = 'mut-btn' + (cls ? ' ' + cls : '');
  b.textContent = label;
  b.addEventListener('click', fn);
  return b;
}

// Build the control panel. Tab strip at top selects which custom ball is active.
// Re-renders on every change so the pip readout and mutation choices stay fresh.
function renderMutatorPanel() {
  const p = DOM.mutPanel;
  p.innerHTML = '';

  // ── Tab strip (UNIT-01 / UNIT-02 / UNIT-03)
  const tabs = document.createElement('div');
  tabs.className = 'mut-tabs';
  CUSTOM_UNIT_LABELS.forEach((lbl, idx) => {
    const t = document.createElement('button');
    t.className = 'mut-tab' + (idx === activeCustomIdx ? ' active' : '');
    t.textContent = lbl;
    t.addEventListener('click', () => {
      activeCustomIdx = idx;
      _mutChoices = null;
      renderMutatorPanel();
      MutatorChamber.recenter();
    });
    tabs.appendChild(t);
  });
  p.appendChild(tabs);

  const b = activeCustomBall();

  // Identity header
  const id = document.createElement('div');
  id.className = 'mut-id';
  id.innerHTML = `<span class="mut-id-name">${b.name}</span>` +
                 `<span class="mut-id-gen">gen ${b.generation}</span>`;
  p.appendChild(id);

  // Changed-only stat readout
  const stats = document.createElement('div');
  stats.innerHTML = ballStatRowsHTML(b, { changedOnly: true });
  p.appendChild(stats);

  p.appendChild(_mutDivider());

  if (_mutChoices) {
    const prompt = document.createElement('div');
    prompt.className = 'mut-prompt';
    prompt.textContent = 'Choose a splice — each carries a hidden effect';
    p.appendChild(prompt);
    const choices = document.createElement('div');
    choices.className = 'mut-choices';
    _mutChoices.forEach(opt => choices.appendChild(_mutChoiceCard(opt)));
    p.appendChild(choices);
    const cancel = document.createElement('button');
    cancel.className = 'mut-cancel';
    cancel.textContent = 'cancel';
    cancel.addEventListener('click', () => { _mutChoices = null; renderMutatorPanel(); });
    p.appendChild(cancel);
  } else {
    p.appendChild(_mutBtn('☢ Mutate', 'primary', () => { _mutChoices = rollMutationOptions(2); renderMutatorPanel(); }));
    const row = document.createElement('div');
    row.className = 'mut-row2';
    row.appendChild(_mutBtn('🎲 Randomise', '', () => { randomizeCustomBall(); renderMutatorPanel(); }));
    row.appendChild(_mutBtn('⚭ Breed', '', _renderBreedPanel));
    p.appendChild(row);
  }

  p.appendChild(_mutDivider());

  // Appearance — visual mutation only, no direct colour pickers.
  const sect = document.createElement('div');
  sect.className = 'mut-sect';
  sect.textContent = 'Appearance';
  p.appendChild(sect);

  // 🧬 Mutate Visuals derives look from stats.
  const appRow = document.createElement('div');
  appRow.className = 'mut-row2';
  appRow.appendChild(_mutBtn('🧬 Mutate Visuals', '', () => { visualMutateCustomBall(); renderMutatorPanel(); }));
  appRow.appendChild(_mutBtn('🎲 Reroll Look', '', () => { rerollCustomLook(); renderMutatorPanel(); }));
  p.appendChild(appRow);

  const reset = _mutBtn('↺ Reset to standard', '', () => { resetCustomBall(); renderMutatorPanel(); });
  reset.style.marginTop = '6px';
  p.appendChild(reset);
}

// One mutation-choice card: codename + known effects + hidden-effect teaser.
function _mutChoiceCard(opt) {
  const card = document.createElement('button');
  card.className = 'mut-choice';
  let html = `<div class="mut-choice-name">${opt.codename}</div>`;
  const known = opt.effects.filter(e => e.known);
  const hidden = opt.effects.length - known.length;
  for (const e of known) {
    const cls = e.dir > 0 ? 'e-up' : 'e-down';
    html += `<div class="mut-choice-eff"><span>${e.label}</span><span class="${cls}">${e.dir > 0 ? '▲' : '▼'} ${e.strong ? 'strong' : 'minor'}</span></div>`;
  }
  html += `<div class="mut-choice-unknown">+ ${hidden} hidden effect${hidden === 1 ? '' : 's'}</div>`;
  card.innerHTML = html;
  card.addEventListener('click', () => { applyMutationOption(opt); _mutChoices = null; renderMutatorPanel(); });
  return card;
}

// Breed panel — lists all breedable balls including the other 2 custom units.
function _renderBreedPanel() {
  const p = DOM.mutPanel;
  p.innerHTML = '';
  const sect = document.createElement('div');
  sect.className = 'mut-sect';
  sect.textContent = `Breed — drift ${Math.round(BREED_PULL * 100)}% toward chosen ball`;
  p.appendChild(sect);

  BALL_TYPES.forEach(t => {
    if (t.id === activeCustomBall().id) return;          // can't breed with yourself
    if (isCustomBallId(t.id) && !isBallUnlocked(t)) return;
    if (!isCustomBallId(t.id) && !isBallUnlocked(t)) return;
    const row = _mutBtn(t.name + (isCustomBallId(t.id) ? ` (gen ${t.generation})` : ''), '', () => {
      breedCustomBall(t.id);
      renderMutatorPanel();
    });
    row.style.textAlign = 'left';
    p.appendChild(row);
  });

  const back = document.createElement('button');
  back.className = 'mut-cancel';
  back.textContent = 'cancel';
  back.addEventListener('click', renderMutatorPanel);
  p.appendChild(back);
}

DOM.mutClose.addEventListener('click', closeMutator);
DOM.mutFullChamber.addEventListener('click', enterTestChamber);

// ── FULL TEST CHAMBER (sandbox level) ──────────────────────────────
let _testReturn = null;

function enterTestChamber() {
  const ab = activeCustomBall();
  _testReturn = { ballId: selectedBall.id, infinite: game.infinite };
  game.testMode = true;
  game.infinite = true;
  setSelectedBall(ab.id);
  MutatorChamber.stop();
  DOM.mutatorScreen.classList.remove('visible');
  document.body.classList.add('testing');
  DOM.tcBallName.textContent = ab.name;
  pickLevel(makeTestChamberLevel());
}

function exitTestChamber() {
  if (!game.testMode) return;
  game.testMode = false;
  document.body.classList.remove('testing');
  // Restore the player's real infinite setting + ability grants.
  if (_testReturn && !_testReturn.infinite) {
    game.infinite       = false;
    game.driveLevel     = 0;
    game.superSlamLevel = 0;
    game.superFlapLevel = 0;
    game.missilesTotal  = 0;
    game.missiles       = 0;
    game.planesTotal    = 0;
    game.planes         = 0;
  }
  if (_testReturn) setSelectedBall(_testReturn.ballId);
  _testReturn = null;
  showMutator();   // back to the full-screen lab
}

DOM.tcExit.addEventListener('click', exitTestChamber);

function showProceduralConfig() {
  const card = DOM.startMenuButtons;
  card.innerHTML = `
    <div class="proc-config">
      <div class="proc-title">Custom Options</div>
      <div class="proc-row">
        <label>Roughness</label>
        <input type="range" id="pc-drift" min="50" max="400" value="220" step="10">
        <span class="pc-val" id="pc-drift-val">220</span>
      </div>
      <div class="proc-row">
        <label>Max slope</label>
        <input type="range" id="pc-angle" min="8" max="50" value="30" step="1">
        <span class="pc-val" id="pc-angle-val">30°</span>
      </div>
      <div class="proc-row">
        <label>Cliff chance</label>
        <input type="range" id="pc-cliff" min="0" max="30" value="7" step="1">
        <span class="pc-val" id="pc-cliff-val">7%</span>
      </div>
      <div class="proc-row">
        <label>Hole spacing (first)</label>
        <input type="range" id="pc-holes" min="400" max="4000" value="1100" step="100">
        <span class="pc-val" id="pc-holes-val">1100</span>
      </div>
      <div class="proc-row">
        <label>Segment length</label>
        <input type="range" id="pc-seglen" min="50" max="400" value="220" step="10">
        <span class="pc-val" id="pc-seglen-val">220</span>
      </div>
      <div class="proc-row">
        <label>Grass chance</label>
        <input type="range" id="pc-grass" min="0" max="100" value="8" step="1">
        <span class="pc-val" id="pc-grass-val">8%</span>
      </div>
      <div class="proc-row">
        <label>Ice chance</label>
        <input type="range" id="pc-ice" min="0" max="100" value="0" step="1">
        <span class="pc-val" id="pc-ice-val">0%</span>
      </div>
      <div class="proc-row">
        <label>Mars mode</label>
        <div class="pc-options"><button type="button" class="pc-opt" id="pc-mars">off</button></div>
      </div>
      <div class="proc-row">
        <label>Lakes</label>
        <div class="pc-options"><button type="button" class="pc-opt" id="pc-lakes">off</button></div>
      </div>
      <div class="proc-row">
        <label>Water level</label>
        <input type="range" id="pc-water" min="3" max="35" value="15" step="1">
        <span class="pc-val" id="pc-water-val">15%</span>
      </div>
      <div class="proc-row">
        <label>Seed</label>
        <input type="text" id="pc-seed" class="pc-seed-input" placeholder="blank = random">
      </div>
      <div class="proc-actions">
        <button class="level-btn" id="pc-back">↩ back</button>
        <button class="level-btn" id="pc-generate">Generate →</button>
      </div>
    </div>`;

  [['pc-drift',  'pc-drift-val',  v => v],
   ['pc-angle',  'pc-angle-val',  v => v + '°'],
   ['pc-cliff',  'pc-cliff-val',  v => v + '%'],
   ['pc-holes',  'pc-holes-val',  v => v],
   ['pc-seglen', 'pc-seglen-val', v => v],
   ['pc-grass',  'pc-grass-val',  v => v + '%'],
   ['pc-ice',    'pc-ice-val',    v => v + '%'],
   ['pc-water',  'pc-water-val',  v => v + '%'],
  ].forEach(([id, valId, fmt]) => {
    document.getElementById(id).addEventListener('input', e => {
      document.getElementById(valId).textContent = fmt(e.target.value);
    });
  });

  // Theme toggles — Mars & Lakes are independent and can both be on at once.
  ['pc-mars', 'pc-lakes'].forEach(id => {
    const b = document.getElementById(id);
    b.addEventListener('click', () => {
      b.classList.toggle('active');
      b.textContent = b.classList.contains('active') ? 'on' : 'off';
    });
  });

  document.getElementById('pc-back').addEventListener('click', showExplorationMenu);

  document.getElementById('pc-generate').addEventListener('click', () => {
    const driftLimit        = parseInt(document.getElementById('pc-drift').value);
    const maxAngle          = parseInt(document.getElementById('pc-angle').value);
    const cliffChance       = parseInt(document.getElementById('pc-cliff').value) / 100;
    const firstHoleSpacing  = parseInt(document.getElementById('pc-holes').value);
    const segLen            = parseInt(document.getElementById('pc-seglen').value);
    const tallGrassChance   = parseInt(document.getElementById('pc-grass').value) / 100;
    const iceChance         = parseInt(document.getElementById('pc-ice').value) / 100;
    const mars  = document.getElementById('pc-mars').classList.contains('active');
    const lakes = document.getElementById('pc-lakes').classList.contains('active');
    const lakeCoverage = parseInt(document.getElementById('pc-water').value) / 100;
    const seedStr = document.getElementById('pc-seed').value.trim();
    const seed = seedStr
      ? (parseInt(seedStr) || seedStr.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 1))
      : ((Math.random() * 1e9) | 0) || 1;
    // makeComposedLevel layers any requested themes onto the base course and
    // flags it custom (no achievements / medals).
    const level = makeComposedLevel(seed, { driftLimit, maxAngle, cliffChance, firstHoleSpacing, segLen, tallGrassChance, iceChance, mars, lakes, lakeCoverage });
    pickLevel(level);
  });
}

function pickLevel(level) {
  // Wipe all in-run progression when starting a fresh course.
  game.shotsTotal      = 3;
  game.slamsTotal      = 0;
  game.flapsTotal      = 0;
  game.missilesTotal   = 0;
  game.planesTotal     = 0;
  game.armedExotic     = null; // no compulsory exotic queued on a fresh course
  game.money           = 0;
  game.gems            = 0;   // rubies (◆) reset each course
  game.gemsCollected   = 0;   // …and so does the lifetime-this-course tally that gates the exotic row
  game.driveLevel      = 0;
  game.superSlamLevel  = 0;
  game.superFlapLevel  = 0;   // was missing — leaked a free super flap into the next course
  game.prices          = { ...STARTING_PRICES };
  game.rounds          = 0;   // resetBall() increments → first round = 1
  game.courseHoleCount = level.holes.length; // hole count at tee-off → fixes par for scoring

  applyPerks(); // active perks tweak the starting purse / shot budget

  // Test/sandbox mode: re-grant the maxed upgrades wiped by the reset above, so
  // starting a fresh course in infinite mode keeps max Drive/Super Slam/Super Flap.
  if (game.infinite) applyInfiniteGrants();

  game.attractMode = false;   // a real course is teeing off — leave the menu backdrop behind
  stopFactCycler();
  loadLevel(level);
  if (typeof Ach !== 'undefined') Ach.courseStart(level);   // reset per-course achievement tracking
  DOM.startMenu.classList.remove('visible');
  document.body.classList.remove('menu-open');
  game.menuOpen = false;
  resetBall();
}

// Fold active perks into the freshly-reset starting state (called by pickLevel
// after the base reset). Owned-but-toggled-off perks do nothing.
function applyPerks() {
  if (isPerkActive('extra-hit')) game.shotsTotal += 1;
  if (isPerkActive('nest-egg'))  game.money      += 5;
  // 'big-earner' is applied at payout time (perkIncomeMultiplier), not here.
}

function dismissStartMenu() {
  DOM.startMenu.classList.remove('visible');
  document.body.classList.remove('menu-open');
  game.menuOpen = false;
  stopFactCycler();
}

// "↺ menu" button on the editor bar (removed from UI; guard in case old HTML is cached).
if (DOM.tePickLevel) DOM.tePickLevel.addEventListener('click', () => {
  if (teState.active) teExit();
  showStartMenu();
});

renderHUD();
buildObjMenu();
showStartMenu();
loop();

// Boot's done and the menu is up — dismiss the loading splash. (A window-load
// listener in index.html is the fallback if anything above throws.)
document.getElementById('boot-loader')?.classList.add('hidden');
