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

local function fresh()
  Save.data = { runs = {}, hints = {}, custom = {}, stud = {}, settings = { ball = arg[3] or "classic" }, achievements = {}, balls = { cube = true, lead = true, beach = true }, perks = {}, scores = {}, stars = 0,
    stats = { holesSunk = 0, coursesCompleted = 0, earned = 0, shots = 0, longest = 0, balls = 0 } }
end

-- A decent club golfer: tries a spread of swings in a copy of the world, plays the best one slightly off.
local shadow
local function try(s, dx, dy)
  local w, q = s.world, shadow
  local a, b = q.ball, w.ball
  q.geo, q.cups, q.liquids, q.state, q.captor, q.compassRide, q.rockets, q.grace, q.birdT = w.geo, w.cups, w.liquids, "play", nil, nil, {}, 99, 1e9
  a.x, a.y, a.vx, a.vy, a.resting, a.a = b.x, b.y, 0, 0, true, b.a
  q.restX, q.restY = b.x, b.y
  for k, v in pairs(w.kit) do q.kit[k] = v end
  q.kit.shots, q.kit.drive = 5, w.kit.drive
  q.critters, q.sky = function() end, function() end
  q:shoot(dx, dy)
  for _ = 1, 420 do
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
  local best, bdx, bdy = -1e18, 150, -150
  local last = w.kit.shots == 1
  local target = math.max(1, s.passed - 3)
  for n = 1, 26 do
    local a = up and -30 - math.random() * 120 or -12 - math.random() * 66
    if not up and math.random() < 0.08 then a = 180 - a end
    a = math.rad(a)
    local d = T.maxDrag * boost * ((last or n > 13) and 0.2 + math.random() * 0.8 or 0.75 + math.random() * 0.25)
    local dx, dy = math.cos(a) * d, math.sin(a) * d
    local x, y, how, hole = try(s, dx, dy)
    local v = up and -y or x
    if how == "sink" then v = 1e6 + hole * 1e4
    elseif how == "lost" then v = v - 4000 end
    if v > best then best, bdx, bdy = v, dx, dy end
  end
  local e, k = math.rad((math.random() + math.random() - 1) * 1.6), 1 + (math.random() + math.random() - 1) * 0.02
  return (bdx * math.cos(e) - bdy * math.sin(e)) * k, (bdx * math.sin(e) + bdy * math.cos(e)) * k
end

local function shop(s)
  for _ = 1, 40 do
    local pick
    for _, i in ipairs(Session.stock) do
      if s:available(i) and s:cost(i) <= s.money and (not pick or s:cost(i) * (i.id == "drive" and 0.5 or 1) < s:cost(pick)) then pick = i end
    end
    if not pick then return end
    s:buy(pick)
  end
end

for _, c in ipairs(C.list) do
  if not only or only == "all" or c.id == only then
    for seed = 1, seeds do
      fresh(); math.randomseed(seed * 77)
      local s = Session.new(c, seed * 1234)
      shadow = World.new(s.level, s.world.ball.def, s:loadout())
      local ticks, t0, ev = 0, os.clock(), {}
      s.world:on(function(e, a) if e == "lost" then e = "lost@" .. U.round(s.world.ball.x) end ev[e] = (ev[e] or 0) + 1 end)
      local done, air = nil, 0
      local sunk, stuck = {}, 0
      while s.round <= 60 and os.clock() - t0 < 20 do
        local w, b = s.world, s.world.ball
        if s.result then
          sunk[#sunk + 1] = (s.result.sunk or 0) .. "/" .. s.result.total
          if s.result.finished then done = s.result; break end
          shop(s); s:teeOff()
        elseif w.state == "play" and b.resting then w:shoot(choose(s)); air = 0
        else
          air = air + 1
          if air > 60 * 60 then stuck = stuck + 1; print("   STUCK", c.id, U.round(b.x), U.round(b.y), b.vx, b.vy); w:lose("gone", 5); air = 0 end
          if not b.resting and w.state == "play" and air > 20 then
            -- flap to stay up, slam near a cup
            if b.vy > 5 and w.kit.flapsLeft > 0 and w.flapT == 0 then w:flapPress(); w:flapRelease() end
            for _, h in ipairs(w.cups) do
              if not h.gone and w.kit.slamsLeft > 0 and w.slamT == 0 and (w.kit.shots == 0 or h.i == s.holes) and math.abs(b.x + b.vx * 9 - h.x) < 14 then w:slamPress(); w:slamRelease() end
            end
          end
        end
        s:update(); ticks = ticks + 1
      end
      print(("%-12s %d  rounds %2d %s  par %d/%d  %.1f min  shots %d  $%d  passed %d/%d  %s"):format(c.id, seed, s.round, done and ("tier " .. done.tier) or "--", c.par, c.super,
        ticks / 3600, Save.data.stats.shots, s.earned, s.passed, s.holes, table.concat(sunk, " ")))
      local e = {}
      for k, v in pairs(ev) do if not ("bounce rest shot tee sink sunk slamReady flap slam denied splash"):find(k, 1, true) then e[#e + 1] = k .. "=" .. v end end
      table.sort(e); print("      " .. table.concat(e, " "))
    end
  end
end
