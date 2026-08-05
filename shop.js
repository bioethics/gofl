// ── SHOP CONFIG ─────────────────────────────────────────────────────
// One table drives every shop item's economy. Edit a row to retune an item; add
// a row to introduce one (then wire its buy effect in buyItem() and add a matching
// row in index.html + a DOM ref in game-setup.js). Mirrors achievements.js: all the
// knobs live here as plain data so tuning never means touching game logic.
//
//   startPrice — price the first time it's offered each course (cloned into
//                game.prices at boot and on every pickLevel reset).
//   priceMult  — the item's price is multiplied by this after each purchase. Per
//                item, so a cheap consumable can creep up gently (×2) while a big
//                upgrade can spike harder — just change the number.
//   category   — sale grouping. A sale rolled for any item discounts EVERY item
//                that shares its category this visit (e.g. flaps + super-flap, or
//                slams + super-slam, all drop together).
//   frequency  — 0..1 chance the item is even offered on a given shop visit, rolled
//                once when the shop opens. 1.0 = always shown (still subject to its
//                unlock condition). 0.9 = shows ~9 visits in 10.
// Scalar applied to every hole's Fibonacci reward. Change this one number to
// make all holes worth more or less money without touching game logic.
// e.g. 1 → hole 1 = $1, hole 4 = $5 | 2 → hole 1 = $2, hole 4 = $10
const HOLE_INCOME_SCALE = 1;

// Hole reward sequence: 1, 2, 3, 5, 8, 13, ... (Fibonacci, starting at 1, 2)
function holeReward(label) {
  let a = 1, b = 2;
  for (let i = 1; i < label; i++) [a, b] = [b, a + b];
  return a * HOLE_INCOME_SCALE;
}

const SHOP_CONFIG = {
  shots:     { startPrice: 1,  priceMult: 2, category: 'shots',   frequency: 1.0 },
  slams:     { startPrice: 1,  priceMult: 2, category: 'slam',    frequency: 1.0 },
  superSlam: { startPrice: 15, priceMult: 2.5, category: 'slam',    frequency: 1.0 },
  flaps:     { startPrice: 1,  priceMult: 2, category: 'flap',    frequency: 1.0 },
  superFlap: { startPrice: 20, priceMult: 2.5, category: 'flap',    frequency: 1.0 },
  drive:     { startPrice: 10, priceMult: 2, category: 'drive',   frequency: 1.0 },
};

// ── RUBY EXOTICS ─────────────────────────────────────────────────────
// A separate mini-economy from the $ table above: exotic items bought with
// rubies (◆, stored in game.gems — one drops per first-sink, when a hole's
// flag flips red → green; resets each course). Exactly ONE exotic is offered
// per shop visit, picked at random, at a flat price rolled once per visit from
// 2 or 3 ◆, swapping each visit (all exotics share the visit's price). No sales,
// no price doubling, no frequency roll. Exotic row stays hidden until the player
// has EARNED 3 rubies this course (then it shows even once they're spent); one
// purchase only per visit.
// Add an exotic by appending a row here, giving the item a *Total counter +
// restock in resetBall, and handling its grant in buyItem('gem').
const GEM_ITEMS = {
  missiles: { label: 'Missile' }, // pilotable demolition rocket (missile.js)
  planes:   { label: 'Glider' },  // paper plane that replants your tee (plane.js)
};
// Roll which exotic is on the shelf this visit, and the visit's flat ◆ price.
function rollGemShop() {
  const ids = Object.keys(GEM_ITEMS);
  return {
    item:  ids[Math.floor(Math.random() * ids.length)],
    price: Math.random() < 0.5 ? 2 : 3,
  };
}

// Canonical starting prices, derived from the config. Cloned (never shared) into
// game.prices at boot and on every pickLevel() reset — the single source of truth.
const STARTING_PRICES = Object.fromEntries(
  Object.entries(SHOP_CONFIG).map(([id, c]) => [id, c.startPrice])
);

// Multiplier applied to an item's price after a purchase (default ×2).
function shopPriceMult(item) {
  return SHOP_CONFIG[item]?.priceMult ?? 2;
}

// The sale category an item belongs to (falls back to its own id if unconfigured).
function shopItemCategory(item) {
  return SHOP_CONFIG[item]?.category ?? item;
}

// Every configured item id sharing a given sale category.
function shopItemsInCategory(category) {
  return Object.keys(SHOP_CONFIG).filter(id => shopItemCategory(id) === category);
}

// Roll which items are offered this shop visit, honouring each item's frequency.
// Returns a Set of HIDDEN item ids. Items at frequency >= 1 are never hidden.
function rollShopFrequency() {
  const hidden = new Set();
  for (const [id, c] of Object.entries(SHOP_CONFIG)) {
    const f = c.frequency ?? 1;
    if (f < 1 && Math.random() >= f) hidden.add(id);
  }
  return hidden;
}
