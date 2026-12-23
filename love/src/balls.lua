-- The ball cabinet: catalogue, stats, and the Stud Book (breeding).
local U = require("src.util")
local Save = require("src.save")
local B = {}

B.stats = {
  { key = "power",     name = "Power",       lo = 0.65, hi = 1.45, pip = 0.13 },
  { key = "driveStr",  name = "Drive",       lo = 0.50, hi = 1.60, pip = 0.18 },
  { key = "accuracy",  name = "Accuracy",    lo = 0.55, hi = 1.45, pip = 0.15 },
  { key = "slam",      name = "Slam",        lo = 0.55, hi = 1.80, pip = 0.18 },
  { key = "superSlam", name = "Super slam",  lo = 0.50, hi = 1.60, pip = 0.18 },
  { key = "flapUp",    name = "Flap lift",   lo = 0.55, hi = 1.55, pip = 0.16 },
  { key = "flapFwd",   name = "Flap thrust", lo = 0.45, hi = 1.65, pip = 0.18 },
  { key = "superFlapTime", name = "Super flap", lo = 0.50, hi = 1.50, pip = 0.16 },
  { key = "bounce",    name = "Bounce",      lo = 0.05, hi = 1.95, pip = 0.28 },
  { key = "glide",     name = "Glide",       lo = 0.50, hi = 1.70, pip = 0.18 },
  { key = "weight",    name = "Weight",      lo = 0.45, hi = 1.95, pip = 0.28 },
  { key = "magnet",    name = "Magnetism",   lo = 0.00, hi = 1.95, pip = 0.32 },
}
B.statBy = {}
for _, s in ipairs(B.stats) do B.statBy[s.key] = s end

B.specials = {
  skim = { name = "Skims", desc = "Skips across water and sand while it has the speed." },
  void = { name = "Hungry", desc = "Pays double, then eats the hole." },
  cube = { name = "Cube", desc = "Tumbles. It is a cube." },
}

-- unlock: nil = yours already · stars = price at the bar · ach = given with an achievement
B.catalogue = {
  { id = "classic", name = "Standard GOFL Ball", desc = "The original. A solid all-rounder.",
    radius = 6, color = "#f7f3e8", stroke = "#1c2418", accent = "#d8d2c0", pattern = "solid", stats = {} },
  { id = "pinkie", name = "Bouncy Ball", desc = "Small, pink, and extremely enthusiastic.",
    radius = 4.5, color = "#ff6fa8", stroke = "#7a2c5a", accent = "#ffd0e4", pattern = "spots", stars = 3,
    stats = { bounce = 1.4, flapUp = 1.15, flapFwd = 1.2, weight = 0.82, slam = 0.85, accuracy = 0.9, superFlapTime = 1.2 } },
  { id = "boulder", name = "The Boulder", desc = "Massive and barely bounces. A menace.",
    radius = 10, color = "#8a7f72", stroke = "#3d3730", accent = "#6b6056", pattern = "grid", stars = 4,
    stats = { bounce = 0.35, weight = 1.55, slam = 1.5, superSlam = 1.4, power = 0.85, flapUp = 0.7, flapFwd = 0.8, magnet = 1.35, accuracy = 1.15, superFlapTime = 0.8, glide = 0.8 } },
  { id = "marble", name = "Glass Marble", desc = "Tiny and nearly frictionless. Good luck.",
    radius = 4, color = "#c8f0ff", stroke = "#5ba8cc", accent = "#ffffff", pattern = "swirl", stars = 6,
    stats = { bounce = 0.85, weight = 0.9, accuracy = 1.35, power = 0.9, slam = 0.9, magnet = 0.55, glide = 1.5 } },
  { id = "superball", name = "Superball", desc = "Full-size, with an absolutely unhinged bounce.",
    radius = 6, color = "#ffe94d", stroke = "#b8860b", accent = "#ff7a3a", pattern = "star", stars = 10,
    stats = { bounce = 1.85, flapUp = 1.2, flapFwd = 1.3, weight = 0.85, accuracy = 0.78, power = 1.05, slam = 1.1, superSlam = 1.2, superFlapTime = 1.3, glide = 1.15 } },
  { id = "lead", name = "Lead Weight", desc = "Barely moves, never bounces, and it eats holes.",
    radius = 6, color = "#505050", stroke = "#1a1a1a", accent = "#707078", pattern = "ring", stars = 12,
    stats = { bounce = 0.05, weight = 1.95, slam = 1.8, superSlam = 1.5, power = 0.72, flapUp = 0.55, flapFwd = 0.6, magnet = 1.6, accuracy = 1.2, superFlapTime = 0.6, glide = 0.65 },
    specials = { void = true } },
  { id = "beach", name = "Beach Ball", desc = "Comically large, floaty, and it skips on water.",
    radius = 14, color = "#ff6633", stroke = "#cc2200", accent = "#ffe14d", pattern = "split", ach = "out-of-the-clouds", stars = 14,
    stats = { bounce = 0.9, weight = 0.5, flapUp = 1.4, flapFwd = 1.3, superFlapTime = 1.5, power = 0.9, slam = 0.7, accuracy = 0.85, magnet = 0.7, glide = 1.45 },
    specials = { skim = true } },
  { id = "cube", name = "The Cube", desc = "A literal cube. Tumbles and ricochets with reckless jank.",
    radius = 12, color = "#f7f3e8", stroke = "#1c2418", accent = "#d8d2c0", pattern = "solid", ach = "first-course", stars = 16,
    stats = { bounce = 0.7, weight = 1.2, accuracy = 0.7, glide = 0.85, slam = 1.2 },
    specials = { cube = true } },
}
B.by = {}
for _, b in ipairs(B.catalogue) do B.by[b.id] = b; b.specials = b.specials or {} end

function B.stat(b, key) return b and b.stats and b.stats[key] or 1 end
function B.special(b, key) return b and b.specials and b.specials[key] and true or false end

function B.get(id)
  if B.by[id] then return B.by[id] end
  for _, b in ipairs(Save.data.stud) do if b.id == id then return b end end
end
function B.owned(b)
  if b.bred then return true end
  if not b.stars then return true end
  if b.ach and Save.data.achievements[b.ach] then return true end
  return Save.data.balls[b.id] and true or false
end
function B.selected()
  local b = B.get(Save.data.settings.ball)
  if b and B.owned(b) then return b end
  return B.by.classic
end
function B.select(b) Save.data.settings.ball = b.id; Save.write() end
function B.buy(b)
  if B.owned(b) or Save.data.stars < b.stars then return false end
  Save.data.stars = Save.data.stars - b.stars
  Save.data.balls[b.id] = true
  Save.write()
  return true
end
function B.all()
  local r = {}
  for _, b in ipairs(B.catalogue) do r[#r + 1] = b end
  for _, b in ipairs(Save.data.stud) do r[#r + 1] = b end
  return r
end

-- ── The Stud Book ───────────────────────────────────────────────────
-- Two balls of your choosing produce a clutch of three. For each stat a youngster takes after
-- one parent or the other, wobbles a little, and now and then throws up something neither had.
-- You keep one; the kennel holds eight.
B.kennelSize = 8
B.breedCost = 2

local WARM = { "#ff6633", "#ffd666", "#ff9944", "#e08030", "#ff4a4a", "#c84830", "#ffe94d", "#ff6fa8" }
local COOL = { "#5fc8f0", "#50dca0", "#7fdc9a", "#c8f0ff", "#c8a0ff", "#aef4e6", "#7fbf9a", "#5ba8cc" }
B.patterns = { "solid", "stripe", "spots", "swirl", "ring", "split", "star", "grid", "speckle" }

-- Kennel names: an adornment, then a splice of the parents' own names.
local TITLES = { "Lady", "Lord", "Colonel", "Dame", "Young", "Old", "Sir", "Little", "The Hon.", "Aunt", "Captain", "Duchess" }
local MUTANTS = { "Quicksilver", "Tungsten", "Zephyr", "Basalt", "Vellum", "Cobalt", "Ferrous", "Halcyon", "Cinder", "Prism",
  "Vortex", "Onyx", "Nimbus", "Aether", "Gypsum", "Verdigris", "Ozone", "Quartz" }
local ROOTS = { classic = { "Stan", "gofl" }, pinkie = { "Bounc", "pink" }, boulder = { "Bould", "stone" }, marble = { "Marb", "glass" },
  superball = { "Super", "ball" }, lead = { "Lead", "plumb" }, beach = { "Beach", "sand" }, cube = { "Cub", "corner" } }
local LINKS = { "", "", "er", "le", "in", "o" }

local function root(b) return b.root or ROOTS[b.id] or { "Stan", "gofl" } end

local function christen(a, b, mutant)
  local ra, rb = root(a), root(b)
  local stem = ra[1] .. U.pick(LINKS) .. rb[2]
  local name = mutant and (U.pick(MUTANTS) .. " " .. stem) or (U.pick(TITLES) .. " " .. stem)
  return name, { math.random() < 0.5 and ra[1] or rb[1], math.random() < 0.5 and rb[2] or ra[2] }
end

function B.litter(a, b)
  local r = {}
  for n = 1, 3 do
    local c = { bred = true, sire = a.name, dam = b.name, gen = math.max(a.gen or 0, b.gen or 0) + 1, stats = {}, specials = {}, notes = {} }
    local mutant
    for _, s in ipairs(B.stats) do
      local va, vb = B.stat(a, s.key), B.stat(b, s.key)
      local v = math.random() < 0.5 and va or vb
      if math.random() < 0.35 then v = (va + vb) / 2 end
      v = v + (math.random() + math.random() - 1) * s.pip * 0.7
      if math.random() < 0.07 then
        v = v + (math.random() < 0.6 and 1 or -1) * s.pip * (1.3 + math.random())
        mutant = true
        c.notes[#c.notes + 1] = s.name
      end
      v = U.clamp(v, s.lo, s.hi)
      if math.abs(v - 1) > 0.02 then c.stats[s.key] = U.round(v * 100) / 100 end
    end
    for k in pairs(B.specials) do
      local pa, pb = B.special(a, k), B.special(b, k)
      local p = pa and pb and 0.95 or (pa or pb) and 0.45 or 0.03
      if math.random() < p then c.specials[k] = true; if not (pa or pb) then mutant = true; c.notes[#c.notes + 1] = B.specials[k].name end end
    end
    c.radius = U.clamp(U.round((U.lerp(a.radius, b.radius, math.random()) + (math.random() - 0.5) * 1.5) * 2) / 2, 3.5, 14)
    if c.specials.cube then c.radius = math.max(c.radius, 7) end
    local coat, trim = a, b
    if math.random() < 0.5 then coat, trim = b, a end
    c.color, c.stroke, c.pattern = coat.color, coat.stroke, trim.pattern
    if c.pattern == "solid" and coat.pattern ~= "solid" then c.pattern = coat.pattern end
    c.accent = trim.color ~= coat.color and trim.color or trim.accent
    if mutant then
      c.accent = U.pick(math.random() < 0.5 and WARM or COOL)
      c.pattern = U.pick(B.patterns)
    end
    c.mutant = mutant
    c.name, c.root = christen(a, b, mutant)
    r[n] = c
  end
  return r
end

function B.keep(c)
  local s = Save.data
  if #s.stud >= B.kennelSize then return false end
  s.stats.balls = s.stats.balls + 1
  c.id = "stud-" .. s.stats.balls
  c.desc = ("By %s, out of %s."):format(c.sire, c.dam)
  c.notes = nil
  s.stud[#s.stud + 1] = c
  Save.write()
  return true
end
function B.release(b)
  for i, c in ipairs(Save.data.stud) do
    if c == b then table.remove(Save.data.stud, i) end
  end
  if Save.data.settings.ball == b.id then Save.data.settings.ball = "classic" end
  Save.write()
end

return B
