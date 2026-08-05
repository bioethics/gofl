// --- GOFL FACTS ---
// Silly, dubious "facts" shown on the between-round card. Add as many as you
// like — just drop another string into this array. They're picked at random
// (never the same one twice in a row).
const GOFL_FACTS = [
  'The average gofl ball dreams in exactly three colours.',
  'A flap performed at midnight is worth two flaps.',
  'William the Conqueror attributed his success at the Battle of Hastings to skills in strategic thinking developed by playing gofl as a young man.',
  'The hole is not in the ground. The ground is around the hole.',
  'Slamming the ball voids its warranty.',
  'A gofl course can be as much as three times as large as a golf course, provided you have the willpower to keep it that way.',
  'In the United States, there are still seven privately-owned golf courses that have not yet been turned into Gofl courses.',
  'The ball remembers every obstacle it bounced it off.',
  "In Gofl, the term 'birdie' refers to an actual small-to-smallish bird.",
  'A super-slam generates enough force to mildly startle a nearby pigeon.',
  'Gofl is the only sport for which official competitions are held yearly on every continent, including Antarctica.',
  'Gofl is the only ballsport in which the ball is aware of the player.',
  'The fathers of both Marie Curie and Albert Einstein were professional goflers.',
  'The very best golfers are good, but the very best goflers are wise.',
  'Gofl was a mistake.',
  'Gofl was not a mistake.',
  'The word "gofl" is not derived from any known language.',
  'Performing a super-flap will get you five points, but it will cost you five points immediately afterwards.',
  'Gofl players are not allowed to cry.',
  "Among goflers, putting the ball in your own mouth is considered extremely gauche.",
  "Not all goflers are born, but all goflers must one day die.",
  'The first edition of the International Gofl Federation Gofl Rulebook ran only three pages, and began with the line "The ball will be what it is, and so will the game."',
  "The blueprints for Nodhen's Sand Trap, the most famous sand trap in Gofl history, have never been found.",
  "Nodhen's Sand Trap is the only known gofl course element that cannot be seen in a mirror.",
  'There are more gofl balls in the world than there are people.',
  "The first Gofl video game was coded by Ada Lovelace, over 100 years prior to the invention of a computer powerful enough to run it.",
  "Few philosophers ascribe moral status to gofl balls.",
  "Even today, it's not unheard of for a gofl player to vanish mid-game.",
  'It is possible to play gofl without a ball or club, but the experience is often described as "unfulfilling."',
  'No one has ever witnessed a birdie giving birth to live young.',
  "Official Gofl scorecards are printed with dark green ink. The font is licensed excluisively to the International Gofl Foundation.", 
  "Gofl hats tend to be slightly warm to the touch, even in snowy climates.",
  "By tradition, a Gofl hat can never be purchased for oneself; it can only be gifted to another.",
  'No one knows how the gofl curse is acquired. Most believe it to be a matter of bad luck.',
  'Early British lady-goflers often played in disguise, for fear of being denounced as witches.',
  'The oldest known Gofl club was unearthed in Wiltshire in 1835; carved from the thigh bone of a donkey, its design is nearly identical to the clubs still used today.',
  'During the gofl craze of the 1760s, Edinburgh was briefly home to more than three times as many goflers as there were beds.',
  "Mini-gofl is the lesser-known variant to Maxi-gofl, where the courses are scaled down instead of up.",
  'When duelling was formally prohibited in most jurisdictions in the early twentieth century, the International Gofl Federation submitted a 340-page objection to the League of Nations, on the grounds that duelling is a "natural extension of the gofl scoring dispute resolution process."',
  "Lance Robert's body was buried beneath Nodhen's Sand Trap in 2022, in accordance with his wishes.",
  "At the 1912 Vienna Gofl Invitational, Sigmund Freud finished last. He later wrote extensively about the experience, though as per his will, these writings will remain sealed until 2035.",
  "Until 1996, Gofl was considered to be completely safe.",
  "Ophelia Havencourt is the only player in recorded Gofl history to have won a match that she did not attend.",
  "The International Gofl Federation's charitable arm, the Gofl Foundation, has provided humanitarian assistance to forty-three countries.",
  "If you are reading this, then you are already playing Gofl.",
  'Considered by many purists to be the “most beautiful shot” in Gofl, the super-flap was invented by Lance Robert in 1982.',
  'The only known image of the Gofl champion Ophelia Havencourt is a self-portrait, in which she is painted blinking.',
  'The Birdie is the only known animal that is capable of laying both eggs and gofl balls.',
  'When a gofl ball achieves escape velocity, it never returns. In this, it is no different to any other object.',
  'Goflers cede a small part of their soul every time they lose a match, though this rarely amounts to more than the loss of a few childhood memories.',
  'The longest recorded gofl shot is still in the air. We are monitoring it.',
  "Statistically, Gofl players are twice as likely to be an introvert than members of the general public, and five times more likely to report that their marriage is 'unfulfilling'.",
  'In the United Kingdom, you may apply for a home gofl license if you have both a home and a gofl.',
  "Gofl was first played at the 1994 Norway Olympics, but the International Olympics Committee banned it in 1996 after the murders.",
  "In 1888, the Russian Orthodox Church declared that a gofl ball cannot contain a human soul.",
  "I have seen something else under the sun: The race is not to the swift or the battle to the strong, nor does food come to the wise or wealth to the brilliant or favor to the learned; but time and chance happen to them all. (Ecclesiastes 9:11)",
  "Over the course of gofl's long history, a black gofl ball has thrice been observed peeking out of hole 17. On the day it finally emerges for good, the world will end.",
  'Gofl balls have been found inside the exhumed coffins of more than two dozen major world leaders, including Jimmy Carter and Oliver Cromwell.',
  'It is possible to play Gofl alone, but you will not get to shout "Gofl" quite so much, unless you walk to the edge of the ocean and try it out on the waves themselves. When the waves call back, you will have become a true Gofl Master.',
  'The question "would you like to play a round of golf?!" is the only English Language sentence in which the interrobang is commonly used.',
  "The gofl curse does not hurt.",
  "Despite its popularity, dreams about gofl appear to be rarer than dreams of any other sport.",
  'The International Gofl Federation has issued forty-seven official statements beginning with the words "There is no cause for alarm."',
  'In early Gofl, the holes were filled in after every game. While the International Gofl Federation abandoned this practice in 1962, some Gofl Traditionalists continue the practice.',
  'Fun Fact: Gofl is for everyone — young, old, and Extremely Old!',
  'Fun Fact: Goflers live eight years longer, on average, than non-goflers.',
  'Fun Fact: The gofl ball has no known predators.',
  'Fun Fact: The Gofl Foundation runs programmes in schools across the world to introduce young people to the sport!',
  `Ophelia Havencourt's birth certificate lists her occupation as "Gofler." She was three days old when it was filled out.`,
  "At the height of his fame, Lance Robert received over four thousand fan letters per week.",
  "Gofl is recommended for ages 6 and up, with parental guidance for players younger than 25.",
  "Fun Fact: It is impossible to win a game of gofl without somebody else losing one.",
  'Did you know? The International Gofl Federation was founded in 1431 — making it older than most countries, and several mountain ranges!',
  'Fun Fact: Not all gofl-related incidents are required to be reported.',
  "Did you know? Ophelia Havencourt's childhood home was demolished in 1987. Gofl balls were found in every wall.",
  'Fun Fact: Gofl is a low-impact sport, suitable for all fitness levels! The impact, such as it is, is not physical.',
  'Did you know? The birdie has thirty-seven known calls.',
  'Many hitherto unknown species of fish were first discovered in the lakes on gofl courses. These include the wandering bream, the nodhen dace, and the Havencourt glenny.',
  `You can't spell "AGROFUELS" without "GOFL"!`,
  `You can't spell "DEFLOWERING" without "GOFL"!`,
  `You can't spell "FISHMONGER" without "GOFL"!`,
  `You can't spell "FLUGELHORN" without "GOFL"!`,
  `You can't spell "FOREKNOWLEDGE" without "GOFL"!`,
  `You can't spell "GENUFLECTION" without "GOFL"!`,
  `You can't spell "NIGHTFOWL" without "GOFL"!`,
  `You can't spell "UNFORGIVABLE" without "GOFL"!`,
  `You can't spell "WRONGFUL" without "GOFL"!`,
  "The International Gofl Federation has never been proven to be behind the assassination of prominent political figures. The International Gofl Federation has never been proven to have hired any assassins at all.",
  'The term "grassy knoll" is believed to have entered the English language by way of Gofl.',
  'Fun Fact: the original Gofl Tournament Trophy was destroyed in the autumn of 1922 after seven workers sustained minor injuries while attempting to move it.',
  'The average score in a professional gofl match has not changed in roughly 300 years.',
  'Fun fact: many experienced gofl players are able to identify, on sight, those who have never played gofl.',
  'In one of his few unsealed comments on the subject, Sigmund Freud referred to gofl as a "sadomasochistic game."',
  'Gofl balls are not the only objects you can putt into a gofl hole.',
  'Did you know? No regular gofl player has ever been diagnosed with schizophrenia.',
  'Fun Fact: gofl predates the invention of writing.',
  "Fan Fact: The International Gofl Federation's bylaws are written in Sanskrit. Their violation is punishable.",
  'The only child of gofl superstars Lance Robert and Justine Chang grew up to become a homicide detective.',
  "In The Great Gatsby, the character Jordan Baker was originally depicted as a glamorous gofler. An editor hostile to gofl changed her to a golfer, without F. Scott Fitzgerald's prior knowledge and entirely against his wishes.",
  'Gofl nearly caused the end of the ancient Jivadon Empire when its nobility allowed their land to be consumed by the sport, leading to a devastating collapse of the food supply.',
  'Extremely Old Men, when asked about the origins of gofl, often say that they remember gofl always having existed, and maintain that it is gofl that gave rise to all other things.',
  'The International Gofl Federation recommends that the sport not be played by pregnant women.',
  "Gofl was so ubiquitous in ancient Sumer that the word 'gofl' was used to mean 'activity' or 'to do' in general.",
  'Fun fact: playing gofl is even more enjoyable than reading fun facts about gofl!',
  'On average, the gofl curse reduces life expectancy by as little as 18 months.',
  'Pre-20th Century gofl clubs would often contain a small hollow compartment, traditionally filled with teeth.',
  "During the Gofl Panic of the early 1990s, many wrongly believed that playing gofl could cause one's reflection in the mirror to begin moving independently of you. The newspaper that first published these claims was successfully sued for slander by the International Gofl Federation; the cause, of course, was unrelated.",
  'Pro gofler Lance Robert retired from the sport at age 38, to became the public face of Oclam Razors. "I\'ve had some close shaves in my time," he would intone, looking straight into the camera.',
  'Statistically, gofl is no more dangerous than jobs like commerical fishing, or hobbies like mountaineering.',
  'In 1896, Archbishop Thomas Ady exorcised seventeen gofl balls in Putney, Scotland. He asserted that each soul could be cleansed, "even one that has dwelt in a ball."'
];

let _lastFactIdx = -1;
function randomGoflFact() {
  if (GOFL_FACTS.length === 0) return '';
  let i = Math.floor(Math.random() * GOFL_FACTS.length);
  if (GOFL_FACTS.length > 1 && i === _lastFactIdx) i = (i + 1) % GOFL_FACTS.length;
  _lastFactIdx = i;
  return GOFL_FACTS[i];
}

// Show achievement unlock toasts in the bottom-right corner. Each achievement
// gets its own dismissible card; multiple toasts stack vertically above each other.
function showAchievementToasts(list) {
  if (!list || list.length === 0) return;
  SFX.play('achievement');
  const container = document.getElementById('ach-toast-container');
  if (!container) return;
  list.forEach(a => {
    const toast = document.createElement('div');
    toast.className = 'ach-toast';
    toast.innerHTML =
      `<div class="ach-toast-badge">🏆</div>` +
      `<div class="ach-toast-body">` +
        `<div class="ach-toast-head">Achievement Unlocked</div>` +
        `<div class="ach-toast-name">${a.name}</div>` +
        (a.desc ? `<div class="ach-toast-desc">${a.desc}</div>` : '') +
        (a.medals ? `<div class="ach-toast-medals">+${a.medals} ★</div>` : '') +
      `</div>` +
      `<button class="ach-toast-close" aria-label="Dismiss">×</button>` +
      `<div class="ach-toast-shine"></div>`;
    const TOAST_DURATION_MS = 8000;
    toast.style.setProperty('--toast-dur', TOAST_DURATION_MS + 'ms');
    const dismiss = () => {
      if (toast._dismissed) return;
      toast._dismissed = true;
      clearTimeout(toast._autoTimer);
      toast.classList.add('dismissing');
      toast.addEventListener('animationend', () => toast.remove(), { once: true });
    };
    toast.querySelector('.ach-toast-close').addEventListener('click', dismiss);
    toast._autoTimer = setTimeout(dismiss, TOAST_DURATION_MS);
    container.appendChild(toast);
  });
}

// --- SHOP MENU ---
// One menu, two reasons it can appear:
//   reason='sunk'    — ball went in a hole. Award money, then offer the shop.
//   reason='outshot' — ran out of swings without sinking. No reward, just the shop.
// Either way, the only way out is "restart from hole 1" (the game's core flow).
function showShop(reason, holeIdx) {
  const card = DOM.holeMenuCard;
  const earnings = DOM.menuEarnings;

  // Fresh fact on every card (covers sunk, victory, and out-of-shots).
  DOM.menuFunFactText.textContent = randomGoflFact();

  if (reason === 'sunk') {
    const h = holes[holeIdx];
    // The course is won by reaching the FINAL hole — a gofler needn't sink every
    // cup, just get to the last one. The holes array is ordered tee→pin, so the
    // final hole is the last index. Captured before any void splice below.
    const isFinalHole = holeIdx === holes.length - 1;
    // Void special: double payout and consume (permanently remove) the hole.
    const isVoid = typeof ballSpecial !== 'undefined' && typeof selectedBall !== 'undefined'
                   && ballSpecial(selectedBall, 'void') > 0;
    const voidMult = isVoid ? 2 : 1;
    // Big Earner perk lifts every hole's payout.
    const reward = holeReward(h.label) * perkIncomeMultiplier() * voidMult;
    const unusedShots = game.infinite ? 0 : game.shots;
    const bonus = reward * 0.1 * unusedShots;
    const total = reward + bonus;
    if (!game.infinite) game.money += total;
    // Remove the hole from the course now — the ball ate it. The splice happens
    // after the money lands but before the victory / display logic below so that
    // `holes.every(hh => hh.sunkSession)` sees the updated array.
    if (isVoid && !game.infinite) holes.splice(holeIdx, 1);

    const courseDone = isFinalHole || holes.every(hh => hh.sunkSession);
    let scoreResult = null; // set on a scored course-clear; drives the victory card

    // Meta-progression — lifetime stats, medals & achievements. Skipped in
    // test/infinite mode and on Custom courses (so hand-tuned layouts can't
    // farm progress). earnAchievement returns the achievement when newly
    // earned, which we collect to celebrate on the card.
    const allowMeta = !game.infinite && currentLevel && !currentLevel.custom;
    const earned = [];
    let gemEarned = false;
    if (allowMeta) {
      Save.add('stats.holesSunk', 1);
      Save.add('stats.totalEarned', Math.round(total));
      // First-sink ruby: this sink flipped the hole's flag red → green for the
      // first time this course (captured in step()'s hole detection). Resets
      // each course — spent on the shop's ruby exotic row.
      if (holeAnim.firstSink) {
        game.gems++;
        game.gemsCollected++; // lifetime-this-course tally — gates the exotic row (stays unlocked after spending)
        gemEarned = true;
      }
      // Data-driven achievement checks — the thresholds live in achievements.js.
      // 'sink' fires on any sink; 'holeInOne' uses the hole's label as the measured
      // value so a single check covers both the basic and "hole 5+" alternates.
      earned.push(...checkMetricAchievements('sink', 1));
      if (strokes === 1) { // sank it on the very first swing of the run
        earned.push(...checkMetricAchievements('holeInOne', h.label));
      }
      // Condition achievements that resolve on a sink (there-and-back, eagle-eye,
      // slam-dunk, long-way-round, comeback-kid, the-purist). Batched, not toasted
      // separately, so a single ding covers every unlock from this sink.
      if (typeof Ach !== 'undefined') {
        earned.push(...Ach.fire('sink', { holeLabel: h.label, strokes }, { toast: false }));
      }
      if (courseDone) {
        const firstEver = (Save.get('stats.coursesCompleted') || 0) === 0;
        Save.add('currency', firstEver ? MEDAL_COURSE_FIRST : MEDAL_COURSE_REPEAT);
        Save.add('stats.coursesCompleted', 1);
        earned.push(...checkMetricAchievements('courseClear', 1));
        if (typeof Ach !== 'undefined') earned.push(...Ach.fire('courseClear', {}, { toast: false }));
        // Record fewest-rounds personal best for this course type (par/super-par
        // are per-course constants in the COURSES table).
        if (currentLevel.variant) {
          scoreResult = recordCourseScore(currentLevel.variant, game.rounds);
        }
      }
    }
    showAchievementToasts(earned);

    // Emerald badge — shown on both the regular sink card and the victory card.
    if (DOM.menuGemBadge) DOM.menuGemBadge.style.display = gemEarned ? '' : 'none';

    // Victory screen when every hole on the course has been sunk this session
    if (courseDone) {
      card.classList.remove('shop-only');
      card.classList.add('victory');
      earnings.style.display = 'none';
      DOM.btnRestart.textContent = 'Play again';

      if (scoreResult) {
        // Scored clear: round count, the tier earned this run, par, and the
        // Super Par target (masked until the player has made par on this course).
        const tierName = TIER_STYLE[scoreResult.runTier].name;
        DOM.menuStarRow.textContent = '★ ★ ★';
        DOM.menuStarRow.className = 'star-row tier-' + scoreResult.runTier;
        DOM.menuHoleLabel.textContent = scoreResult.improved ? 'New best!' : tierName;
        const rWord = game.rounds === 1 ? 'round' : 'rounds';
        DOM.menuHoleNum.textContent = `${game.rounds} ${rWord}`;
        const reveal = scoreResult.bestTier === 'trophy' || scoreResult.bestTier === 'cherry';
        const spTxt = reveal ? `super par ${scoreResult.superPar}` : 'super par ??';
        DOM.menuStrokeLine.textContent = `${tierName} · par ${scoreResult.par} · ${spTxt}`;
      } else {
        // Unscored clear (Custom / infinite): keep the generic celebration.
        DOM.menuStarRow.textContent = '★ ★ ★';
        DOM.menuStarRow.className = 'star-row';
        DOM.menuHoleLabel.textContent = 'Course complete';
        DOM.menuHoleNum.textContent = `${holes.length} / ${holes.length}`;
        DOM.menuStrokeLine.textContent = 'You finished the course!';
      }

      game.menuOpen = true;
      renderHUD();
      SFX.play('victory');
      DOM.holeMenu.classList.add('visible');
      return;
    }

    card.classList.remove('victory');
    const strokeWord = strokes === 1 ? 'stroke' : 'strokes';
    DOM.menuStarRow.textContent = isVoid ? '◈ ◈ ◈' : '⛳ ⛳ ⛳';
    DOM.menuStarRow.className = 'star-row';   // clear any leftover victory tier colour
    DOM.menuHoleLabel.textContent = isVoid ? 'Hole consumed' : 'Hole';
    DOM.menuHoleNum.textContent = h.label;
    DOM.menuStrokeLine.textContent = `${strokes} ${strokeWord}`;
    DOM.menuEarningsValue.textContent = fmt(total);
    const bonusEl = DOM.menuEarningsBonus;
    if (isVoid && bonus > 0) {
      const shotWord = unusedShots === 1 ? 'shot' : 'shots';
      bonusEl.textContent = `+${fmt(bonus)} · ${unusedShots} unused ${shotWord} · ◈ 2× void`;
      bonusEl.style.display = '';
    } else if (isVoid) {
      bonusEl.textContent = '◈ hole deleted · 2× payout';
      bonusEl.style.display = '';
    } else if (bonus > 0) {
      const shotWord = unusedShots === 1 ? 'shot' : 'shots';
      bonusEl.textContent = `+${fmt(bonus)} · ${unusedShots} unused ${shotWord}`;
      bonusEl.style.display = '';
    } else {
      bonusEl.style.display = 'none';
    }
    earnings.style.display = '';
    card.classList.remove('shop-only');
    SFX.play('reward');
  } else {
    // Out of shots — frame as failure, no earnings line.
    card.classList.remove('victory');
    if (DOM.menuGemBadge) DOM.menuGemBadge.style.display = 'none';
    DOM.menuStarRow.textContent = '· · ·';
    DOM.menuStarRow.className = 'star-row';
    DOM.menuHoleLabel.textContent = 'Out of shots';
    DOM.menuHoleNum.textContent = '';
    DOM.menuStrokeLine.textContent = 'no hole reached';
    earnings.style.display = 'none';
    card.classList.add('shop-only');
    SFX.play('fail');
    DOM.btnRestart.textContent = 'Tee off again';
  }

  game.menuOpen = true;
  renderHUD();

  // Roll which items are even offered this visit, honouring each item's
  // appearance frequency (see SHOP_CONFIG). Infinite/test mode always shows all.
  game.shopFreqHidden = game.infinite ? new Set() : rollShopFrequency();

  // Roll the ruby exotic shelf: which gem item shows this visit, and the
  // visit's flat ◆ price (2 or 3, swapped each visit — see shop.js).
  const gemRoll = rollGemShop();
  game.gemItem  = gemRoll.item;
  game.gemPrice = gemRoll.price;
  game.gemBoughtThisVisit = false; // reset — one purchase per shop visit

  // 50 % chance of a sale, starting from round 2. The sale targets a CATEGORY:
  // it discounts EVERY item sharing the chosen item's category this visit
  // (e.g. a flap sale also marks down super-flap).
  game.saleCategory = null;
  game.saleDiscount = 0;
  if (!game.infinite && game.rounds >= 2 && Math.random() < 0.5) {
    const SALE_DISCOUNTS = [0.10, 0.25, 0.33, 0.50];
    const candidates = ['shots', 'slams', 'flaps']; // gem exotics never go on sale
    if (game.shotsTotal >= 6 && game.driveLevel < DRIVE_MAX) candidates.push('drive');
    if (game.slamsTotal >= 3 && game.superSlamLevel < SUPER_SLAM_MAX) candidates.push('superSlam');
    if (game.flapsTotal >= 3 && game.superFlapLevel < SUPER_FLAP_MAX) candidates.push('superFlap');
    // Only items actually offered this visit are eligible to anchor the sale
    // (and only items this course's shop even sells — e.g. Desert: Shots/Drive).
    const visible = candidates.filter(id => !game.shopFreqHidden.has(id) && shopItemAllowed(id));
    if (visible.length) {
      const pick = visible[Math.floor(Math.random() * visible.length)];
      game.saleCategory = shopItemCategory(pick);
      game.saleDiscount = SALE_DISCOUNTS[Math.floor(Math.random() * SALE_DISCOUNTS.length)];
    }
  }

  refreshShopUI();
  DOM.holeMenu.classList.add('visible');
}

// Refresh shop button labels, current-counts, money, and disabled state.
// Called both on shop-open and after every purchase.
const DRIVE_MAX      = 7;
const SUPER_SLAM_MAX = 5;
const SUPER_FLAP_MAX = 5;

// All items are available on every course.
function shopItemAllowed(item) { return true; }

// ── PER-COURSE SCORING ──────────────────────────────────────────────
// Score = fewest ROUNDS (tee-off attempts) to reach a course's final hole. Lower
// is better. Saved per course *type* (variant), since each procedural play is a
// fresh seed. Each course carries its own explicit `par` and `superPar` numbers
// in the COURSES table (game-boot.js) — that's the single place to tune them per
// level. "Best" is the player's record; once you beat par the goal becomes the
// (previously hidden) Super Par.
const SCORE_FALLBACK = { par: 24, superPar: 18 }; // used only if a course omits them

// Look up a course's config row (COURSES lives in game-boot.js, populated before
// any of these run at click/shop time).
function courseConfig(variant) {
  return (typeof COURSES !== 'undefined' && COURSES) ? COURSES.find(c => c.variant === variant) : null;
}
function coursePar(variant) {
  const c = courseConfig(variant);
  return (c && Number.isFinite(c.par)) ? c.par : SCORE_FALLBACK.par;
}
function courseSuperPar(variant) {
  const c = courseConfig(variant);
  return (c && Number.isFinite(c.superPar)) ? c.superPar : SCORE_FALLBACK.superPar;
}

// Stored best for a variant: { best } or null if never cleared.
function courseBest(variant) {
  if (!variant) return null;
  const rec = Save.get('scores.' + variant);
  return (rec && typeof rec.best === 'number') ? rec : null;
}

// Tier for a rounds value on a course: 'none'|'ribbon'|'trophy'|'cherry'.
function courseTier(rounds, variant) {
  if (rounds == null) return 'none';
  if (rounds <= courseSuperPar(variant)) return 'cherry';
  if (rounds <= coursePar(variant))      return 'trophy';
  return 'ribbon';
}

// Super Par stays hidden until the player has made par (earned the trophy).
function courseSuperParRevealed(variant) {
  const rec = courseBest(variant);
  return !!rec && rec.best <= coursePar(variant);
}

// Tier colours — green (completed), gold (under par), red (under super par).
// Used to tint the "Best" readout in the picker and the victory card.
const TIER_STYLE = {
  ribbon: { color: '#6f9a55', name: 'Completed' },
  trophy: { color: '#d9a441', name: 'Under par' },
  cherry: { color: '#d0473a', name: 'Super par!' },
};

// Record a finished clear; persists a new personal best only when beaten.
// Returns details for the victory card (this run's tier + the saved best/tiers).
function recordCourseScore(variant, rounds) {
  const prev = courseBest(variant);
  const improved = !prev || rounds < prev.best;
  if (improved) Save.set('scores.' + variant, { best: rounds });
  const best = improved ? rounds : prev.best;
  return {
    improved,
    runRounds: rounds,
    runTier:   courseTier(rounds, variant),
    best,
    par:       coursePar(variant),
    superPar:  courseSuperPar(variant),
    bestTier:  courseTier(best, variant),
  };
}

// The target line shown under a course in the picker: { label, value, better }.
// "Par N" normally; flips to "Super Par M" once the player has made par.
function courseTarget(variant) {
  const rec = courseBest(variant);
  const par = coursePar(variant), sp = courseSuperPar(variant);
  return (rec && rec.best <= par)
    ? { label: 'Super Par', value: sp, better: true }
    : { label: 'Par',       value: par, better: false };
}

// The two-line score panel for a course button: "Best: N" (tinted by tier, only
// once cleared) above "Par: M" / "Super Par: K".
function courseScorePanel(variant) {
  const rec = courseBest(variant);
  const par = coursePar(variant);
  let bestHTML = '';
  if (rec) {
    const col = TIER_STYLE[courseTier(rec.best, variant)].color;
    // Headline the best in golf notation relative to par: E / −3 / +4. The raw
    // stroke total lives in the tooltip for anyone who wants the exact number.
    const rel = rec.best - par;
    const relLabel = rel === 0 ? 'E' : (rel > 0 ? '+' + rel : '−' + Math.abs(rel));
    bestHTML = `<span class="score-best" style="color:${col}" title="Best: ${rec.best} strokes (par ${par})">${relLabel}</span>`;
  }
  const tgt = courseTarget(variant);
  const tgtHTML = `<span class="score-par${tgt.better ? ' better' : ''}">${tgt.label.toUpperCase()} ${tgt.value}</span>`;
  return `<div class="level-score">${bestHTML}${tgtHTML}</div>`;
}

// Returns the effective (post-discount) price for an item this shop visit. A sale
// applies to every item whose category matches the discounted category.
function shopSalePrice(item, price) {
  return (game.saleDiscount > 0 && shopItemCategory(item) === game.saleCategory)
    ? Math.round(price * (1 - game.saleDiscount) * 100) / 100
    : price;
}

// Renders a buy button with sale sticker when applicable. Returns effective price.
function setSaleBtn(btn, item, price) {
  const ep = shopSalePrice(item, price);
  if (ep < price) {
    const pct = Math.round(game.saleDiscount * 100);
    btn.innerHTML =
      `<span class="sale-tag">${pct}% OFF</span>` +
      fmt(ep);
    btn.classList.add('on-sale');
  } else {
    btn.textContent = fmt(price);
    btn.classList.remove('on-sale');
  }
  return ep;
}

function refreshShopUI() {
  const items = ['shots', 'slams', 'flaps'];
  for (const item of items) {
    const total = game[item + 'Total'];
    const price = game.prices[item];
    const btn = DOM.shop[item].buy;
    const row = btn.closest('.shop-row');
    // Restricted shop (Desert): items outside Shots/Drive aren't sold at all.
    if (row && !shopItemAllowed(item)) {
      row.style.display = 'none';
      continue;
    }
    // Appearance frequency: this item simply isn't on offer this visit.
    if (row && game.shopFreqHidden && game.shopFreqHidden.has(item)) {
      row.style.display = 'none';
      continue;
    }
    if (row) row.style.display = '';
    DOM.shop[item].current.textContent = game.infinite ? '∞' : String(total);
    if (game.infinite) {
      btn.textContent = '+1';
      btn.classList.remove('on-sale');
      btn.disabled = false;
    } else {
      const ep = setSaleBtn(btn, item, price);
      btn.disabled = game.money < ep;
    }
  }
  // Drive: unlocks once shotsTotal ≥ 6; permanent level-based upgrade, capped at DRIVE_MAX
  const driveRow = document.getElementById('shop-drive-row');
  if (driveRow) {
    const showDrive = shopItemAllowed('drive') && (game.shotsTotal >= 6 || game.infinite) && !game.shopFreqHidden?.has('drive');
    driveRow.style.display = showDrive ? '' : 'none';
    if (showDrive) {
      const driveAtMax = game.driveLevel >= DRIVE_MAX;
      DOM.shop.drive.current.textContent = game.driveLevel === 0 ? '—' : `Lv ${game.driveLevel}`;
      const driveBtn = DOM.shop.drive.buy;
      if (driveAtMax) {
        driveBtn.textContent = 'MAX';
        driveBtn.classList.remove('on-sale');
        driveBtn.disabled = true;
      } else {
        const ep = setSaleBtn(driveBtn, 'drive', game.prices.drive);
        driveBtn.disabled = !game.infinite && game.money < ep;
      }
    }
  }

  // Super-Slam: unlocks once slamsTotal ≥ 3; upgrades extend charge time & force
  const ssRow = document.getElementById('shop-superslam-row');
  if (ssRow) {
    const show = shopItemAllowed('superSlam') && (game.slamsTotal >= 3 || game.infinite) && !game.shopFreqHidden?.has('superSlam');
    ssRow.style.display = show ? '' : 'none';
    if (show) {
      const ssAtMax = game.superSlamLevel >= SUPER_SLAM_MAX;
      DOM.shop.superSlam.current.textContent = game.superSlamLevel === 0 ? '—' : `Lv ${game.superSlamLevel}`;
      const ssBtn = DOM.shop.superSlam.buy;
      if (ssAtMax) {
        ssBtn.textContent = 'MAX';
        ssBtn.classList.remove('on-sale');
        ssBtn.disabled = true;
      } else {
        const ep = setSaleBtn(ssBtn, 'superSlam', game.prices.superSlam);
        ssBtn.disabled = !game.infinite && game.money < ep;
      }
    }
  }

  // Super-Flap: unlocks once flapsTotal ≥ 3; upgrades extend sustained-lift duration
  const sfRow = document.getElementById('shop-superflap-row');
  if (sfRow) {
    const show = shopItemAllowed('superFlap') && (game.flapsTotal >= 3 || game.infinite) && !game.shopFreqHidden?.has('superFlap');
    sfRow.style.display = show ? '' : 'none';
    // Guard against DOM.shop.superFlap being null (page cached before this row existed)
    if (show && DOM.shop.superFlap?.buy) {
      const sfAtMax = game.superFlapLevel >= SUPER_FLAP_MAX;
      DOM.shop.superFlap.current.textContent = game.superFlapLevel === 0 ? '—' : `Lv ${game.superFlapLevel}`;
      const sfBtn = DOM.shop.superFlap.buy;
      if (sfAtMax) {
        sfBtn.textContent = 'MAX';
        sfBtn.classList.remove('on-sale');
        sfBtn.disabled = true;
      } else {
        const ep = setSaleBtn(sfBtn, 'superFlap', game.prices.superFlap);
        sfBtn.disabled = !game.infinite && game.money < ep;
      }
    }
  }

  // Ruby exotic row — one gem item per visit; the row simply doesn't exist in
  // the shop until you've EARNED 3 rubies this course (no teaser text), and
  // stays visible thereafter even after spending them down.
  const gemRowEl = document.getElementById('shop-gem-row');
  const showGemRow = game.infinite || game.gemsCollected >= 3;
  if (gemRowEl) gemRowEl.style.display = showGemRow ? '' : 'none';
  if (showGemRow && DOM.shop.gem?.buy) {
    const gemId   = game.gemItem || 'missiles';
    const gemInfo = (typeof GEM_ITEMS !== 'undefined' && GEM_ITEMS[gemId]) || { label: gemId };
    if (DOM.shopGemLabel) DOM.shopGemLabel.textContent = gemInfo.label;
    DOM.shop.gem.current.textContent = game.infinite ? '∞' : String(game[gemId + 'Total'] || 0);
    const gemBtn = DOM.shop.gem.buy;
    if (game.gemBoughtThisVisit && !game.infinite) {
      gemBtn.textContent = 'Sold';
      gemBtn.disabled = true;
    } else if (game.infinite) {
      gemBtn.textContent = '+1';
      gemBtn.disabled = false;
    } else {
      gemBtn.textContent = '◆ ' + game.gemPrice;
      gemBtn.disabled = game.gems < game.gemPrice;
    }
  }

  const moneyEl = DOM.shopMoney;
  const moneyValEl = DOM.shopMoneyValue;
  if (game.infinite) {
    moneyEl.classList.add('infinite');
    moneyValEl.textContent = '∞';
  } else {
    moneyEl.classList.remove('infinite');
    moneyValEl.textContent = fmt(game.money);
  }
  if (DOM.shopGemsValue) {
    DOM.shopGemsValue.textContent = game.infinite ? '◆ ∞' : '◆ ' + game.gems;
  }
}

// Buy: deduct money (unless infinite), increment the *Total* counter, double the price.
// We bump the *Total*, not the live counter — the run hasn't restarted yet, and on the
// next resetBall() the live counters will snap to the new totals.
function buyItem(item) {
  // Emerald exotic: grants whichever gem item is on the shelf this visit. Spends
  // the persistent ◆ balance (Save 'gems') — flat price, no doubling, no sales.
  if (item === 'gem') {
    const gemId = game.gemItem || 'missiles';
    if (!game.infinite) {
      if (game.gemBoughtThisVisit) return;
      if (game.gems < game.gemPrice) return;
      game.gems -= game.gemPrice;
    }
    game[gemId + 'Total']++;
    game.gemBoughtThisVisit = true;
    // Arm it: closing the shop drops you at the tee with a compulsory launch
    // (press Z) before normal play resumes. Fired once — not a restockable stock.
    game.armedExotic = (gemId === 'planes') ? 'glider' : 'missile';
    if (typeof Ach !== 'undefined') Ach.purchase(gemId);
    renderHUD(); // HUD ◆ count just changed
    refreshShopUI();
    return;
  }
  if (item === 'drive') {
    if (game.driveLevel >= DRIVE_MAX) return;
    if (!game.infinite) {
      const price = game.prices.drive ?? 8;
      const ep = shopSalePrice('drive', price);
      if (game.money < ep) return;
      game.money -= ep;
      game.prices.drive = price * shopPriceMult('drive');
    }
    game.driveLevel++;
    if (typeof Ach !== 'undefined') Ach.purchase('drive');
    refreshShopUI();
    return;
  }
  if (item === 'superSlam') {
    if (game.superSlamLevel >= SUPER_SLAM_MAX) return;
    if (!game.infinite) {
      const price = game.prices.superSlam;
      const ep = shopSalePrice('superSlam', price);
      if (game.money < ep) return;
      game.money -= ep;
      game.prices.superSlam = price * shopPriceMult('superSlam');
    }
    game.superSlamLevel++;
    if (typeof Ach !== 'undefined') Ach.purchase('superSlam');
    renderHUD(); // re-render slam pips to show/update the super-slam pip
    refreshShopUI();
    return;
  }
  if (item === 'superFlap') {
    if (game.superFlapLevel >= SUPER_FLAP_MAX) return;
    if (!game.infinite) {
      const price = game.prices.superFlap ?? 18; // fallback guards against stale game object
      const ep = shopSalePrice('superFlap', price);
      if (game.money < ep) return;
      game.money -= ep;
      game.prices.superFlap = price * shopPriceMult('superFlap');
    }
    game.superFlapLevel++;
    superFlapPool = superFlapMaxFrames(); // top up now so a flight is usable on the current shot too
    if (typeof Ach !== 'undefined') Ach.purchase('superFlap');
    renderHUD();
    refreshShopUI();
    return;
  }
  if (game.infinite) {
    game[item + 'Total']++;
    refreshShopUI();
    return;
  }
  const price = game.prices[item];
  const ep = shopSalePrice(item, price);
  if (game.money < ep) return;
  game.money -= ep;
  game[item + 'Total']++;
  game.prices[item] = price * shopPriceMult(item);
  if (typeof Ach !== 'undefined') Ach.purchase(item);
  refreshShopUI();
}

document.querySelectorAll('.shop-buy').forEach(btn => {
  // Disabled buttons don't dispatch clicks, so reaching here means the purchase
  // went through (affordable, not maxed) — safe to play the cha-ching here.
  btn.addEventListener('click', () => { buyItem(btn.dataset.item); SFX.play('purchase'); });
});

DOM.btnRestart.addEventListener('click', () => {
  DOM.holeMenu.classList.remove('visible');
  DOM.holeMenuCard.classList.remove('victory');
  DOM.btnRestart.textContent = 'Tee off again';
  resetBall();
});

// Shop "?" → meta-progression explainer popup.
const _closeMetaInfo = () => DOM.metaInfo.classList.remove('visible');
DOM.shopInfoBtn.addEventListener('click', () => DOM.metaInfo.classList.add('visible'));
DOM.metaInfoClose.addEventListener('click', _closeMetaInfo);
document.getElementById('meta-info-backdrop').addEventListener('click', _closeMetaInfo);

