-- One visit to a course: rounds, money, the pro shop, and what counts as finished.
local U = require("src.util")
local T = require("src.tuning")
local World = require("src.world")
local B = require("src.balls")
local A = require("src.achievements")
local Save = require("src.save")

local S = {}
S.__index = S

S.perks = {
  { id = "nest-egg", name = "Nest Egg", desc = "Start every course with $5 in your pocket.", stars = 8 },
  { id = "extra-hit", name = "Extra Hit", desc = "Start every course with one more hit.", stars = 12 },
  { id = "big-earner", name = "Big Earner", desc = "Every hole pays a fifth more.", stars = 15 },
}
S.perkBy = {}
for _, p in ipairs(S.perks) do S.perkBy[p.id] = p end
function S.perkOn(id) return Save.data.perks[id] == "on" end

-- needs: another line must reach this level first · max: how far it goes
S.stock = {
  { id = "shots", name = "Extra hit", blurb = "One more swing every round", price = 1, mult = 2, key = "1" },
  { id = "slams", name = "Slam", blurb = "Spike the ball at the ground, mid-air", price = 1, mult = 2, key = "2" },
  { id = "flaps", name = "Flap", blurb = "One wingbeat, mid-air", price = 1, mult = 2, key = "3" },
  { id = "drive", name = "Drive", blurb = "Pull back further, hit harder, wobble a little", price = 10, mult = 2, max = 7, needs = { "shots", 6 }, key = "4" },
  { id = "superSlam", name = "Super slam", blurb = "Hold slam to hang in the air and wind up", price = 15, mult = 2.5, max = 5, needs = { "slams", 3 }, key = "5" },
  { id = "superFlap", name = "Super flap", blurb = "Hold flap to fly", price = 20, mult = 2.5, max = 5, needs = { "flaps", 3 }, key = "6" },
}
S.stockBy = {}
for _, i in ipairs(S.stock) do S.stockBy[i.id] = i end
S.exotics = { missile = { name = "Demolition missile", blurb = "Steer it. Whatever it hits is no longer there" },
  glider = { name = "Paper glider", blurb = "Fly it. Wherever it lands is your new tee" } }

function S.reward(i) local a, b = 1, 2; for _ = 2, i do a, b = b, a + b end return a end
function S:prize(i) return S.reward(i) * (self.course.purse or 1) end

function S.new(course, seed, run)
  local s = setmetatable({}, S)
  s.course, s.seed = course, run and run.seed or seed or math.random(1, 99999)
  s.level = course.make(s.seed)
  s.level.seed = s.level.seed or s.seed
  s.endless, s.unranked = course.endless, course.unranked
  s.holes = #s.level.holes
  s.kit = { shots = 3, slams = 0, flaps = 0, superSlam = 0, superFlap = 0, drive = 0 }
  s.base = (s.level.hits or 3) + (S.perkOn("extra-hit") and 1 or 0)
  s.lv = { shots = s.base, slams = 0, flaps = 0, drive = 0, superSlam = 0, superFlap = 0 }
  s.price = {}
  for _, i in ipairs(S.stock) do s.price[i.id] = i.price end
  s.money, s.rubies, s.rubiesEver = S.perkOn("nest-egg") and 5 or 0, 0, 0
  s.earned = 0
  s.cargo = { missile = 0, glider = 0 }
  s.sunk, s.passed, s.furthest = {}, 0, 0
  s.round, s.strokes = 0, 0
  s.bought = { total = 0, slams = 0, flaps = 0 }
  s.log = {}                                       -- every round's result, for the scorecard
  if s.endless then
    s.lv = { shots = 99, slams = 9, flaps = 9, drive = 4, superSlam = 3, superFlap = 3 }
    s.cargo = { missile = 9, glider = 9 }
  end
  s.world = World.new(s.level, B.selected(), s:loadout())
  s.world.endless = s.endless
  s:findHouse()
  s.turf = U.copy(s.world.geo.raw)
  s.world:on(function(...) s:hear(...) end)
  A.watch(s)
  if run then s:unpack(run) else s:teeOff() end
  return s
end

-- The halfway house: on a long course, sinking any hole at or past the middle moves the next
-- round's start up to it, so a run that has reached the back half isn't spent re-walking the front.
function S:findHouse()
  local w = self.world
  if self.endless or self.course.camps or w.level.vertical or #w.cups < 8 or w.cups[#w.cups].x < 20000 then return end
  local mid, best = (w.geo.teeX + w.cups[#w.cups].x) / 2, nil
  for _, c in ipairs(w.cups) do if not best or math.abs(c.x - mid) < math.abs(best.x - mid) then best = c end end
  self.half, w.house = best.i, best
end

-- ── Leaving and coming back ─────────────────────────────────────────
-- A run is saved every time a round closes, so quitting costs you at most the round in progress.
local kept = { "lv", "price", "money", "rubies", "rubiesEver", "earned", "cargo", "sunk", "passed", "furthest", "round", "bought", "log", "sale", "exotic", "camp" }
function S:pack()
  local w = self.world
  local r = { seed = self.seed, tee = w.geo.teeX, gone = {}, flat = {} }
  for _, k in ipairs(kept) do r[k] = U.copy(self[k]) end
  for i, c in ipairs(w.cups) do if c.gone then r.gone[i] = true end end
  if self.reshaped then r.raw, r.roof = U.copy(self.turf), U.copy(w.geo.ceilingRaw) end
  local alive = {}
  for _, o in ipairs(w.objects) do alive[o.src] = true end
  for _, src in ipairs(self.broken or {}) do alive[src] = true end
  for i, src in ipairs(self.level.objects or {}) do if not alive[src] then r.flat[i] = true end end
  return r
end
function S:unpack(r)
  local w = self.world
  for _, k in ipairs(kept) do self[k] = U.copy(r[k]) end
  if r.raw then
    w.geo.raw, self.turf, self.reshaped = U.copy(r.raw), U.copy(r.raw), true
    if r.roof then w.geo.ceilingRaw = U.copy(r.roof) end
  end
  for i, src in ipairs(self.level.objects or {}) do
    if r.flat[i] then for _, o in ipairs(w.objects) do if o.src == src then w:removeObject(o); break end end end
  end
  w.geo:finish(r.tee)
  for i in pairs(r.gone) do w.cups[i].gone = true end
  self:teeOff()
  self.round = r.round
  self.tally.round = r.round
  self.result = { kind = "back", total = 0, lines = {} }     -- straight to the shop, where you left off
end
function S:keepRun()
  if self.unranked or self.endless then return end
  Save.data.runs[self.course.id] = not (self.result and self.result.finished) and self:pack() or nil
end

function S:loadout()
  local k = U.copy(self.lv)
  k.slamsLeft, k.flapsLeft = k.slams, k.flaps
  return k
end

function S:teeOff()
  local w = self.world
  self.round, self.strokes, self.result = self.round + 1, 0, nil
  self.tally = { kind = "out", total = 0, lines = {}, round = self.round }
  self.outFor = 0
  if self.level.asteroidStorm and self.round > 1 then    -- the greenkeepers work nights
    w.geo.raw = U.copy(self.turf)
    w.geo:finish(w.geo.teeX)
    for i = #w.liquids, 1, -1 do if w.liquids[i].type == "lava" then table.remove(w.liquids, i) end end
    for i = #w.objects, 1, -1 do if w.objects[i].id == "meteor" then table.remove(w.objects, i) end end
    w.rocks = {}
  end
  for _, src in ipairs(self.broken or {}) do w:addObject(src) end
  self.broken = {}
  w.ball.def = B.selected()
  w.kit = self:loadout()
  for i, c in ipairs(w.cups) do c.y = w.geo.cups[i].y; c.lid = c.gone end
  w:placeOnTee()
  local camp = self.camp and w.cups[self.camp]
  if camp and camp.x > w.geo.teeX then w:playOn(camp) end
  self.startX = w.ball.x
  self.roundPeak, self.roundTop = w.ball.x, w.ball.y
  w:emit("tee")
end

function S:hear(e, a, b)
  local w = self.world
  if e == "shot" then
    self.strokes = self.strokes + 1
    Save.data.stats.shots = Save.data.stats.shots + 1
  elseif e == "glass" then self.broken[#self.broken + 1] = a.src
  elseif e == "vehicleDone" then
    if a == "missile" then self.turf, self.reshaped = U.copy(w.geo.raw), true end
    self.startX = w.ball.x
  elseif e == "sunk" then self:pay(a)
  end
end

function S:big() return S.perkOn("big-earner") and not self.unranked and 1.2 or 1 end

-- House rules. "on": a sunk cup pays, hands the hit back, and you carry on from that green until
-- the hits run out. "home": the browser game's rule, where sinking anything ends the round.
function S:playsOn() return Save.data.settings.rules ~= "home" end

-- What sinking cup i would pay right now.
function S:worth(i)
  local v = self:prize(i) * self:big()
  if self.world:special("void") then v = v * 2 end
  if not self:playsOn() then v = v * (1 + 0.1 * self.world.kit.shots) end
  return math.max(1, U.round(v))
end

function S:pay(cup)
  local w = self.world
  local i = cup.i
  local r = self.tally
  local base, total = self:prize(i), self:prize(i)
  local notes = {}
  if self:big() > 1 then total = total * 1.2 end
  if w:special("void") then total = total * 2; notes[1] = "eaten, double pay" end
  if not self:playsOn() and w.kit.shots > 0 then total = total * (1 + 0.1 * w.kit.shots); notes[#notes + 1] = w.kit.shots .. " to spare" end
  total = self.endless and 0 or math.max(1, U.round(total))
  if self.strokes == 1 then notes[#notes + 1] = "in one!" end
  local first = not self.sunk[i]
  self.sunk[i] = true
  if self.course.camps and i > (self.camp or 0) then self.camp = i end     -- in the Vault every cup is one
  if self.half and i >= self.half and not self.camp then self.camp, r.house = self.half, true; w:emit("house", cup) end
  if first and not self.endless then self.rubies = self.rubies + 1; self.rubiesEver = self.rubiesEver + 1; r.rubies = (r.rubies or 0) + 1 end
  r.lines[#r.lines + 1] = { "No. " .. i, total, note = notes[1], hole = i, first = first }
  r.total = r.total + total
  r.sunk = (r.sunk or 0) + 1
  r.kind = "sunk"
  self.money, self.earned = self.money + total, self.earned + total
  local st = Save.data.stats
  st.holesSunk, st.earned = st.holesSunk + 1, st.earned + total
  if w:special("void") and not self.endless then cup.gone = true end
  if not self.endless and (i == self.holes or self:allSunk()) then r.finished = true end
  if r.finished or not self.endless and not self:playsOn() then self:close(); return end
  if not self.endless then w.kit.shots = w.kit.shots + 1 end
  self.strokes = 0
  w:playOn(cup)
  w:emit("paid", cup, total, first)
end
function S:allSunk() for i = 1, self.holes do if not self.sunk[i] then return false end end return true end

-- Getting past a cup for the first time pays half its value, sunk or not; on the Spire, which has
-- only the one cup, it's each new height the ball comes to rest at. Pushing on is never wasted.
S.rung = 200
function S:scout(r)
  if self.endless then return end
  local n, sum = self.passed, 0
  if self.level.vertical then
    local top = math.floor((self.world.geo.teeY - self.roundTop) / S.rung)
    while n < top do n = n + 1; sum = sum + math.floor(self:prize(n) / 2 + 0.5) end
  else
    while n < self.holes and self.roundPeak > self.level.holes[n + 1].x + 60 do
      n = n + 1
      sum = sum + math.floor(self:prize(n) / 2 + 0.5)
    end
  end
  if n > self.passed then
    r.lines[#r.lines + 1] = { self.level.vertical and "New height" or "New ground, to No. " .. n, sum, scout = true }
    self.passed = n
  elseif r.total == 0 then                         -- a bad round still buys something
    sum = math.max(1, math.floor(self:prize(math.max(1, self.passed)) / 6))
    r.lines[#r.lines + 1] = { "A nice walk", sum, scout = true }
  else return end
  r.total = r.total + sum
  self.money, self.earned = self.money + sum, self.earned + sum
end

function S:close()
  local r = self.tally
  if self.result then return end
  self:scout(r)
  r.reach = self.roundPeak - self.startX
  r.record = self.roundPeak > self.furthest + 1 and self.round > 1
  self.furthest = math.max(self.furthest, self.roundPeak)
  if not self.endless and r.reach > Save.data.stats.longest then Save.data.stats.longest = r.reach end
  self.log[#self.log + 1] = r
  self.result = r
  if r.finished then self:finish(r) end
  self:restock()
  self:keepRun()
  if not self.endless then Save.write() end
end

function S:finish(r)
  local tier = self.round <= self.course.super and 3 or self.round <= self.course.par and 2 or 1
  r.tier = tier
  if self.unranked then return end
  local sc = Save.data.scores[self.course.id] or { wins = 0, tier = 0 }
  r.stars = sc.wins == 0 and 5 or 1
  if tier > sc.tier then r.stars = r.stars + 2 * (tier - math.max(1, sc.tier)); r.newTier = true end
  r.best = not sc.best or self.round < sc.best
  sc.wins, sc.tier, sc.best = sc.wins + 1, math.max(sc.tier, tier), math.min(sc.best or 999, self.round)
  Save.data.scores[self.course.id] = sc
  Save.data.stars = Save.data.stars + r.stars
  Save.data.stats.coursesCompleted = Save.data.stats.coursesCompleted + 1
  A.fire("finish", self.record)
end

-- Every tick of play.
function S:update()
  local w = self.world
  w:tick()
  if w.state == "play" then
    self.roundPeak = math.max(self.roundPeak, w.ball.x)
    if w.ball.resting then self.roundTop = math.min(self.roundTop, w.ball.y) end
  end
  A.sample(self)
  if not self.result and not self.endless and w.state == "play" and w.ball.resting and w.kit.shots <= 0 and not w.vehicle then
    self.outFor = self.outFor + 1
    if self.outFor > 45 then self:close() end
  else self.outFor = 0 end
end

function S:giveUp()                                 -- pick the ball up and walk in
  if not self.endless then self:close() end
end

-- ── Pro shop ────────────────────────────────────────────────────────
function S:restock()
  self.sale = nil
  if self.round >= 2 and math.random() < 0.5 then
    local open = {}
    for _, i in ipairs(S.stock) do if self:available(i) then open[#open + 1] = i.id end end
    if #open > 0 then self.sale = { id = U.pick(open), off = U.pick({ 0.1, 0.25, 0.33, 0.5 }) } end
  end
  self.exotic = nil
  if self.rubiesEver >= 3 then self.exotic = { id = math.random() < 0.5 and "missile" or "glider", price = math.random(2, 3) } end
end
function S:available(i)
  if i.max and self.lv[i.id] >= i.max then return false, "Top of the range" end
  if i.needs and self.lv[i.needs[1]] < i.needs[2] then
    return false, ("Needs %d %s"):format(i.needs[2], ({ shots = "hits", slams = "slams", flaps = "flaps" })[i.needs[1]])
  end
  return true
end
function S:cost(i)
  local p = self.price[i.id]
  if self.sale and self.sale.id == i.id then p = math.max(1, math.floor(p * (1 - self.sale.off))) end
  return math.floor(p)
end
function S:buy(i)
  local c = self:cost(i)
  if not self:available(i) or self.money < c then return false end
  self.money = self.money - c
  self.lv[i.id] = self.lv[i.id] + 1
  self.price[i.id] = self.price[i.id] * i.mult
  self.bought.total = self.bought.total + 1
  if i.id == "slams" or i.id == "superSlam" then self.bought.slams = self.bought.slams + 1 end
  if i.id == "flaps" or i.id == "superFlap" then self.bought.flaps = self.bought.flaps + 1 end
  return true
end
function S:buyExotic()
  local e = self.exotic
  if not e or self.rubies < e.price then return false end
  self.rubies = self.rubies - e.price
  self.cargo[e.id] = self.cargo[e.id] + 1
  self.exotic = nil
  return true
end
function S:launch(kind)
  if self.cargo[kind] <= 0 or self.result or (self.strokes > 0 and not self.endless) then return false end
  if self.world:launchVehicle(kind) then
    if not self.endless then self.cargo[kind] = self.cargo[kind] - 1 end
    return true
  end
end

return S
