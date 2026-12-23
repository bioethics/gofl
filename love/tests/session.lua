-- A bot plays whole courses, buying as it goes. Prints rounds to finish and minutes of ball time.
package.path = "./?.lua;" .. package.path
love = love or { filesystem = {} }
local U = require("src.util")
local Save = require("src.save"); Save.readonly = true
local Session = require("src.session")
local C = require("src.courses")
local T = require("src.tuning")
local World = require("src.world")
local only, seeds = arg[1], tonumber(arg[2] or 1)
-- CLUMSY=1 swings wider, considers less and mistimes things; the default has read the manual.
local clumsy = os.getenv("CLUMSY")
local ideas, wild, power = clumsy and 9 or 28, clumsy and 4.5 or 1.6, clumsy and 0.07 or 0.02

local function fresh()
  Save.data = { runs = {}, hints = {}, custom = {}, stud = {}, settings = { ball = arg[3] or "classic" }, achievements = {}, balls = { cube = true, lead = true, beach = true }, perks = {}, scores = {}, stars = 0,
    stats = { holesSunk = 0, coursesCompleted = 0, earned = 0, shots = 0, longest = 0, balls = 0 } }
end

-- A decent club golfer: tries a spread of swings in a copy of the world, plays the best one slightly off.
local shadow
-- What the hands do in mid-air: "far" spends flaps to stay up, "pin" slams when the ball is over a cup.
local function hands(w, plan, pin)
  local b = w.ball
  if plan.flap and b.vy > (plan.late or 4) and w.flapT == 0 and not w.flapHeld then
    if w.kit.superFlap > 0 and w.flapPool > 0 then w:flapPress()        -- and keep holding
    elseif w.kit.flapsLeft > 0 then w:flapPress(); w:flapRelease() end
  end
  if plan.slam and w.kit.slamsLeft > 0 and w.slamT == 0 then
    for _, h in ipairs(w.cups) do
      if not h.gone and h.i >= pin and math.abs(b.x + b.vx * (plan.lead or 8) - h.x) < 12 and b.y < h.y - 20 then w:slamPress(); w:slamRelease(); break end
    end
  end
end
local function try(s, plan, pin)
  local w, q = s.world, shadow
  local a, b = q.ball, w.ball
  q.geo, q.cups, q.liquids, q.state, q.captor, q.compassRide, q.rockets, q.grace, q.birdT = w.geo, w.cups, w.liquids, "play", nil, nil, {}, 99, 1e9
  a.x, a.y, a.vx, a.vy, a.resting, a.a = b.x, b.y, 0, 0, true, b.a
  q.restX, q.restY = b.x, b.y
  for k, v in pairs(w.kit) do q.kit[k] = v end
  q.kit.shots, q.kit.drive, q.flapT, q.slamT = 5, w.kit.drive, 0, 0
  q.critters, q.sky = function() end, function() end
  q:shoot(plan.dx, plan.dy)
  for i = 1, 600 do
    if i > 20 then hands(q, plan, pin) end
    q:tick()
    if q.state == "sinking" then return a.x, a.y, "sink", q.sink.cup.i end
    if q.state == "held" then return a.x, a.y, "lost" end
    if a.resting then break end
  end
  return a.x, a.y, "rest"
end
local function choose(s)
  local w = s.world
  local boost = 1 + w.kit.drive * T.driveStep * w:stat("driveStr")
  local up = w.level.vertical
  local best, plan, pin = -1e18, { dx = 150, dy = -150 }, up and 1 or s.pin or 1
  local last = w.kit.shots == 1
  for n = 1, up and ideas * 2 or ideas do
    local a = up and -30 - math.random() * 120 or -12 - math.random() * 66
    if not up and math.random() < 0.08 then a = 180 - a end
    a = math.rad(a)
    local d = T.maxDrag * boost * ((last or n > ideas / 2) and 0.2 + math.random() * 0.8 or 0.75 + math.random() * 0.25)
    local p = { dx = math.cos(a) * d, dy = math.sin(a) * d, flap = w.kit.flaps > 0 and n % 3 > 0, slam = w.kit.slams > 0 and n % 4 < 2 }
    local x, y, how, hole = try(s, p, pin)
    local v = up and -y or x
    -- Sinking ends the round, so a cheap cup early on is a waste of hits. Press on while there are
    -- hits to press on with, then take the best cup in reach.
    if how == "sink" then v = hole == s.holes and 1e6 or (hole >= (s.top or 0) or w.kit.shots <= 3) and v + 1500 + hole * 900 or v - 6000 elseif how == "lost" then v = v - 4000 end
    if v > best then best, plan = v, p end
  end
  local e, k = math.rad((math.random() + math.random() - 1) * wild), 1 + (math.random() + math.random() - 1) * power
  plan.dx, plan.dy = (plan.dx * math.cos(e) - plan.dy * math.sin(e)) * k, (plan.dx * math.sin(e) + plan.dy * math.cos(e)) * k
  plan.pin = pin
  if clumsy then plan.late, plan.lead = 3 + math.random() * 4, 4 + math.random() * 8 end
  return plan
end
local function shop(s)
  for _ = 1, 40 do
    local pick
    for _, i in ipairs(Session.stock) do
      if i.id ~= "superSlam" and s:available(i) and s:cost(i) <= s.money and (not pick or s:cost(i) * (i.id == "drive" and 0.5 or i.id == "superFlap" and 0.7 or 1) < s:cost(pick)) then pick = i end
    end
    if not pick then return end
    s:buy(pick)
  end
end

for _, c in ipairs(C.list) do
  if not only or only == "all" or c.id == only then
    for seed = 1 + (tonumber(os.getenv("SEED") or "") or 0), seeds + (tonumber(os.getenv("SEED") or "") or 0) do
      fresh(); math.randomseed(seed * 77)
      local s = Session.new(c, seed * 1234)
      shadow = World.new(s.level, s.world.ball.def, s:loadout())
      local ticks, t0, ev = 0, os.clock(), {}
      s.world:on(function(e, a) if e == "lost" then e = "lost@" .. U.round(s.world.ball.x) end ev[e] = (ev[e] or 0) + 1 end)
      local done, air, plan = nil, 0, nil
      local sunk, stuck = {}, 0
      while s.round <= 60 and os.clock() - t0 < (tonumber(os.getenv("BUDGET") or "") or 20) do
        local w, b = s.world, s.world.ball
        if s.result then
          if os.getenv("LOG") then
            local l = s.lv
            io.write(("%s r%d hits %d slam %d/%d flap %d/%d drive %d  $%d  round +%d  peak %d (%s) end %d\n"):format(c.id, s.round, l.shots, l.slams, l.superSlam, l.flaps, l.superFlap, l.drive, s.money, s.result.total, s.roundPeak, s.top or 0, s.world.ball.x))
          end
          for i in pairs(s.sunk) do s.top = math.max(s.top or 0, i) end
          sunk[#sunk + 1] = s.result.lines[1] and s.result.lines[1].hole or "-"
          if s.result.finished then done = s.result; break end
          shop(s); s:teeOff()
        elseif w.state == "play" and b.resting then plan = choose(s); w:shoot(plan.dx, plan.dy); air = 0
        else
          air = air + 1
          if air > 60 * 60 then stuck = stuck + 1; print("   STUCK", c.id, U.round(b.x), U.round(b.y), b.vx, b.vy); w:lose("gone", 5); air = 0 end
          if not b.resting and w.state == "play" and air > 20 then hands(w, plan, plan.pin) end
        end
        s:update(); ticks = ticks + 1
      end
      print(("%-12s %d  rounds %2d %s  par %d/%d  %.1f min  shots %d  $%d  best %d/%d  %s"):format(c.id, seed, s.round, done and ("tier " .. done.tier) or "--", c.par, c.super,
        ticks / 3600, Save.data.stats.shots, s.earned, s.top or 0, s.holes, table.concat(sunk, " ")))
      local e = {}
      for k, v in pairs(ev) do if not ("bounce rest shot tee sink sunk slamReady flap slam denied splash"):find(k, 1, true) then e[#e + 1] = k .. "=" .. v end end
      table.sort(e); print("      " .. table.concat(e, " "))
    end
  end
end
