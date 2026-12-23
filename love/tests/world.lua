package.path = "./?.lua;" .. package.path
love = love or { filesystem = {} }
local Save = require("src.save"); Save.readonly = true
Save.data = { runs = {}, stud = {}, settings = {}, achievements = {}, balls = {}, stats = {} }
local Gen = require("src.gen")
local World = require("src.world")
local U = require("src.util")
local list = { { "classic", dofile("data/classic.lua") }, { "desert", dofile("data/desert.lua") }, { "vault", dofile("data/vault.lua") } }
for k, f in pairs(Gen.recipes) do if k ~= "custom" then list[#list + 1] = { k, f(4242) } end end
for _, e in ipairs(list) do
  local t0 = os.clock()
  local w = World.new(e[2])
  local t1 = os.clock()
  local n, ev = 0, {}
  w:on(function(name) ev[name] = (ev[name] or 0) + 1 end)
  w.kit = { shots = 1e9, slams = 2, flaps = 2, superSlam = 0, superFlap = 0, drive = 3 }
  w:placeOnTee()
  math.randomseed(7)
  for i = 1, 20000 do
    if w.ball.resting and w.state == "play" then w:shoot(200 * (0.5 + math.random()), -260 * math.random()) ; n = n + 1 end
    if math.random() < 0.004 then w:slamPress(); w:slamRelease() end
    if math.random() < 0.01 then w:flapPress(); w:flapRelease() end
    w:tick()
    assert(w.ball.x == w.ball.x, "nan")
    if w.state == "over" then w.state = "play"; w.sink.cup.gone = true; w.ball.resting = true; w.ball.y = w.sink.cup.y - w.ball.r; w.ball.x = w.sink.cup.x + 60; w.restX, w.restY = w.ball.x, w.ball.y end
  end
  local s = {}
  for k, v in pairs(ev) do s[#s + 1] = k .. "=" .. v end
  table.sort(s)
  print(("%-12s build %4dms  %.1fus/tick  segs %d objs %d liq %d  shots %d  x %d / %d"):format(e[1], (t1 - t0) * 1000, (os.clock() - t1) / 20000 * 1e6, #w.geo.segs, #w.objects, #w.liquids, n, w.peakX, w.width))
  print("   " .. table.concat(s, " "))
end
