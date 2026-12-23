-- The course editor. Seven tools, one grid. Ground and islands snap to 20 px, things to 10,
-- and nothing can be turned to an angle a set square doesn't have.
local G = require("src.gfx")
local U = require("src.util")
local T = require("src.tuning")
local UI = require("src.ui")
local C = require("src.courses")
local D = require("src.defs")
local L = require("src.library")
local Save = require("src.save")
local Sfx = require("src.sfx")
local World = require("src.world")
local Scene = require("src.render.scene")
local Props = require("src.render.props")
local Paper = require("src.paper")
local lg = love.graphics
local floor, max, min, abs = math.floor, math.max, math.min, math.abs
local S = { vignette = 0.05 }

local GRID, FINE = 20, 10
local ANGLES = { 0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330 }
local tools = {
  { id = "shape", name = "Shape", key = "1", tip = "drag a corner to move it · drag an edge to bend it · drag inside an island to move it · right-click takes a corner out" },
  { id = "rake", name = "Rake", key = "2", tip = "drag along to lay new ground wherever the mouse goes" },
  { id = "paint", name = "Surface", key = "3", tip = "drag along the ground, a roof or an island to change what it's made of" },
  { id = "liquid", name = "Fill", key = "4", tip = "click inside a hollow to fill it to that level · drag a pool to raise or lower it · right-click drains it" },
  { id = "hole", name = "Holes", key = "5", tip = "click the ground to cut a hole · drag to move one · right-click fills it in" },
  { id = "thing", name = "Things", key = "6", tip = "pick from the drawer, click to place · drag to move · R turns it, D copies it, Delete removes it" },
  { id = "island", name = "Island", key = "7", tip = "drag out a box for a floating island, then shape it with the first tool" },
}
local surfaces = { { 0, "Turf" }, { 1, "Rough" }, { 2, "Ice" }, { 9, "Rubber" }, { 6, "Flux" }, { 7, "Pulse" }, { 8, "Surge" }, { 3, "Repulsor" }, { 4, "Fan" }, { 5, "Death" } }
local surfInk = { [0] = "#5ba351", [1] = "#2f7040", [2] = "#a9dcea", [9] = "#c8485a", [6] = "#2a9aa6", [7] = "#8a50a0", [8] = "#c86a48", [3] = "#4fb8c8", [4] = "#6a7478", [5] = "#d02a30" }
local liquids = { { "water", "Water", "#4f9fae" }, { "sand", "Sand", "#e3cb90" }, { "lava", "Lava", "#ff7a3a" }, { "void", "Void", "#6a3fb0" }, { "ink", "Ink", "#26221e" } }
local scenes = { "links", "hills", "ponds", "desert", "mars", "polarity", "underground", "storm", "windward", "tropicalia", "cartography", "vault" }
local sceneNames = { links = "Seaside links", hills = "Rolling hills", ponds = "Willow ponds", desert = "Desert", mars = "Mars", polarity = "Aurora", underground = "Cavern", storm = "End of days", windward = "Alpine", tropicalia = "Tropicália", cartography = "Old map", vault = "Research institute" }

local lvl, file, world, scene, tool, cam, hot, drag, sel, surf, fluid, thing, group, undo, redo, dirty, fresh, builtAt, cost, saved, said, course, leaving, rects
local t = 0

local function go(...) return require("src.app").go(...) end
local function say(s) said = { s = s, t = 3.5 } end
local function snap(v, g) return U.snap(v, g or GRID) end

-- ── Document ────────────────────────────────────────────────────────
local function build()
  local t0 = love.timer.getTime()
  world = World.new(lvl)
  scene = Scene.new(world, lvl.palette)
  scene.frozenCam = true
  scene.day = 0.12
  scene.over = S.overlay
  dirty, fresh, builtAt = false, true, love.timer.getTime()
  cost = builtAt - t0
end
local function mark()                                      -- call before changing anything
  undo[#undo + 1] = { lvl = U.copy(lvl), saved = saved, redo = redo }
  if #undo > 80 then table.remove(undo, 1) end
  redo, saved = {}, false
end
local function unmark()                                    -- …and this once it's clear nothing did change
  local e = undo[#undo]
  if e and U.serialize(e.lvl) == U.serialize(lvl) then undo[#undo], redo, saved = nil, e.redo, e.saved end
end
local function step(from, to)
  if #from == 0 then return end
  to[#to + 1] = { lvl = lvl, saved = saved, redo = {} }
  local e = table.remove(from)
  lvl, saved = e.lvl, e.saved
  sel, drag, hot, dirty = nil, nil, nil, true
  Sfx.play("page", 0.6)
end

function S.enter(a)
  if a.resume then
    sel, drag, leaving = nil, nil, nil
    build()
    return
  end
  lvl, file = L.check(a.level), a.file
  tool, surf, fluid, thing, group = "shape", 1, "water", nil, "Course"
  undo, redo, sel, drag, course, leaving, saved = {}, {}, nil, nil, false, nil, a.file ~= nil
  said = nil
  cam = { x = 700, y = 420, z = 0.9 }
  build()
end
function S.leave() scene, world = nil, nil end
function S.tick() if world then world.ticks = world.ticks + 1; world:moveObjects() end end

local function save()
  local f, err = L.save(lvl, file)
  if f then
    file, saved = f, true; say("Saved")
    for _, l in ipairs({ undo, redo }) do for _, e in ipairs(l) do e.saved = false end end
   ;  Sfx.play("purchase")
  else say("Couldn't save: " .. tostring(err)) end
end
local function play()
  local c = C.fromFile(file or "draft", lvl, true)
  local level = U.copy(lvl)
  level.teeX = U.clamp(snap(cam.x - 200), 60, lvl.worldWidth - 300)
  for _ = 1, 60 do                                         -- not in the drink
    local wet
    for _, l in ipairs(lvl.liquids) do if level.teeX > l.x1 - 60 and level.teeX < l.x2 + 60 then wet = l.x2 + 80 end end
    for _, h in ipairs(lvl.holes) do if abs(h.x - level.teeX) < 180 then wet = h.x + 200 end end
    if wet and wet < lvl.worldWidth - 200 then level.teeX = snap(wet) else break end
  end
  if abs(level.teeX - T.teeX) < 400 then level.teeX = nil end
  c.make = function() return U.copy(level) end
  go("play", { course = c, back = "editor", backArgs = { resume = true } })
end

-- ── Geometry helpers ────────────────────────────────────────────────
local function lines()                                     -- every editable outline
  local r = { { pts = lvl.terrain, kind = "ground" } }
  if lvl.ceiling then r[2] = { pts = lvl.ceiling, kind = "roof" } end
  for i, p in ipairs(lvl.islands) do r[#r + 1] = { pts = p, kind = "island", i = i, closed = true } end
  return r
end
local function mouse() return (UI.mx - G.w / 2) / cam.z + cam.x, (UI.my - G.h / 2) / cam.z + cam.y end
local function nearVertex(x, y, r)
  local best, bd = nil, r * r
  for _, l in ipairs(lines()) do
    for i, p in ipairs(l.pts) do
      local d = (p[1] - x) ^ 2 + (p[2] - y) ^ 2
      if d < bd then best, bd = { line = l, i = i }, d end
    end
  end
  return best
end
local function nearEdge(x, y, r)
  local best, bd = nil, r
  for _, l in ipairs(lines()) do
    local n = #l.pts
    for i = 1, l.closed and n or n - 1 do
      local a, b = l.pts[i], l.pts[i % n + 1]
      if max(a[1], b[1]) > x - r and min(a[1], b[1]) < x + r then
        local px, py, u = U.closest(x, y, a[1], a[2], b[1], b[2])
        local d = U.len(px - x, py - y)
        if d < bd then best, bd = { line = l, i = i, x = px, y = py, u = u }, d end
      end
    end
  end
  return best
end
local function islandAt(x, y)
  for i = #lvl.islands, 1, -1 do
    local flat = {}
    for k, p in ipairs(lvl.islands[i]) do flat[k * 2 - 1], flat[k * 2] = p[1], p[2] end
    if U.pointInPoly(x, y, flat) then return i end
  end
end
local function liquidAt(x, y) for i = #lvl.liquids, 1, -1 do local l = lvl.liquids[i]; if x >= l.x1 and x <= l.x2 and y >= l.y - 8 and y < max(l.y + 24, (world.geo:groundY(x))) then return i end end end
local function holeAt(x, y)
  for i, c in ipairs(world.cups) do if abs(c.x - x) < 26 and y > c.y - 110 and y < c.y + 44 then return i end end
end
local function thingAt(x, y)
  for i = #world.objects, 1, -1 do
    local o = world.objects[i]
    local ox, oy = o.hx, o.hy
    if o.def.critter then oy = oy - o.r end
    if o.w then
      local ca, sa = math.cos(-o.a), math.sin(-o.a)
      local dx, dy = x - o.x, y - o.y
      local lx, ly = dx * ca - dy * sa, dx * sa + dy * ca
      if abs(lx) <= o.w / 2 + 5 and abs(ly) <= o.h / 2 + 5 then return o.src end
    elseif U.len(x - ox, y - oy) <= max(o.R, 14) then return o.src end
  end
end

local function tidy(pts, closed)                           -- drop corners that no longer turn anything
  local i = 2
  while i < #pts do
    local a, b, c = pts[i - 1], pts[i], pts[i + 1]
    local s1, s2 = a[3] or 0, b[3] or 0
    if s1 == s2 then
      local cx, cy = c[1] - a[1], c[2] - a[2]
      local l = max(1, U.len(cx, cy))
      local d = abs((b[1] - a[1]) * cy - (b[2] - a[2]) * cx) / l
      if d < 1.2 and (b[1] - a[1]) * cx + (b[2] - a[2]) * cy >= 0 then table.remove(pts, i) else i = i + 1 end
    else i = i + 1 end
  end
end

-- A pool runs outwards from a point until the ground comes up to meet it.
local function flood(cx, y)
  local g = world.geo
  if g:groundY(cx) <= y then return nil end
  local x1, x2 = cx, cx
  while g:groundY(x1) > y do x1 = x1 - 5; if x1 < -300 then return nil end end
  while g:groundY(x2) > y do x2 = x2 + 5; if x2 > lvl.worldWidth + 200 then return nil end end
  return snap(x1, 5), snap(x2, 5)
end
local function reflood()
  for _, l in ipairs(lvl.liquids) do
    local a, b = flood((l.x1 + l.x2) / 2, l.y)
    if a and b - a < (l.x2 - l.x1) * 3 + 400 then l.x1, l.x2 = a, b end
  end
end

local function rakeTo(x1, y1, x2, y2)
  if x1 > x2 then x1, y1, x2, y2 = x2, y2, x1, y1 end
  local a, b = snap(x1, 40), snap(x2, 40)
  local pts = lvl.terrain
  a, b = max(a, pts[1][1] + 40), min(b, pts[#pts][1] - 40)
  if a > b then return end
  local i, j
  for k = 2, #pts - 1 do if pts[k][1] >= a then i = k; break end end
  i = i or #pts
  for k = #pts - 1, 2, -1 do if pts[k][1] <= b then j = k; break end end
  j = j or 1
  local s = (pts[max(1, i - 1)][3]) or 0
  for k = j, i, -1 do table.remove(pts, k) end
  local n = 0
  for x = a, b, 40 do
    local u = b > a and (x - a) / (b - a) or 0
    if x2 - x1 > 1 then u = U.clamp((x - x1) / (x2 - x1), 0, 1) end
    table.insert(pts, i + n, { x, snap(U.lerp(y1, y2, u)), s })
    n = n + 1
  end
end

local function paintAt(x, y)
  local e = nearEdge(x, y, 46 / cam.z)
  if not e then return end
  local pts, i, closed = e.line.pts, e.i, e.line.closed
  local a, b = pts[i], pts[i % #pts + 1]
  if (a[3] or 0) == surf then return end
  local dx = b[1] - a[1]
  local c1 = floor(e.x / 40) * 40
  local lo, hi = c1, c1 + 40
  local was = a[3] or 0
  if abs(dx) < 50 then a[3] = surf; return true end          -- short or steep: the whole edge
  local function at(px) return { px, U.round(a[2] + (b[2] - a[2]) * (px - a[1]) / dx) } end
  local first, last = lo, hi
  if dx < 0 then first, last = hi, lo end
  local sgn = dx > 0 and 1 or -1
  local ins = {}
  if (first - a[1]) * sgn > 4 then local p = at(first); p[3] = surf; ins[1] = p else a[3] = surf end
  if (b[1] - last) * sgn > 4 then local p = at(last); p[3] = was; ins[#ins + 1] = p end
  for k, p in ipairs(ins) do table.insert(pts, i + k, p) end
  return true
end

local function placeable(id, x, y)
  local def = D.by[id]
  local o = { id = id, x = snap(x, FINE), y = snap(y, FINE) }
  if thing and S.last and S.last.id == id then for _, k in ipairs({ "w", "h", "r", "scale", "angle", "flicker" }) do o[k] = S.last[k] end o.move = U.copy(S.last.move) end
  return o
end
-- Things that stand on the ground find it when they're let go near it.
local function settle(o)
  local def = D.by[o.id]
  local half = def.critter and 0 or def.turret and (o.r or def.r) * 0.85 or (def.shape == "box" and ((o.angle or 0) % 180 == 0 and (o.h or def.h) or (o.angle or 0) % 90 == 0 and (o.w or def.w)) or 0) / 2
  if half == 0 and not def.critter then return end
  local y = world.geo:floorBelow(o.x, o.y - 60)
  if def.critter then if y < math.huge then o.y = U.round(y) end
  elseif abs(y - (o.y + half)) < 26 then o.y = U.round(y - half) end
end
local function removeThing(src) for i, o in ipairs(lvl.objects) do if o == src then table.remove(lvl.objects, i); return true end end end

-- ── Hands ───────────────────────────────────────────────────────────
local function overUI() for _, r in ipairs(rects or {}) do if UI.mx >= r[1] and UI.mx < r[1] + r[3] and UI.my >= r[2] and UI.my < r[2] + r[4] then return true end end end
local function panel(x, y, w, h) rects[#rects + 1] = { x, y, w, h } end

function S.mousepressed(mx, my, b)
  UI.mx, UI.my = mx, my
  if leaving or overUI() then return false end
  UI.typing = nil
  if course then course = false; return true end
  local x, y = mouse()
  if b == 2 or b == 3 or love.keyboard.isDown("space") then drag = { pan = true, b = b, moved = 0, x = x, y = y }; return true end
  if b ~= 1 then return true end
  local r = 13 / cam.z
  if tool == "shape" then
    local v = nearVertex(x, y, r)
    if v then mark(); drag = { v = v, x = x, y = y }; return true end
    local e = nearEdge(x, y, r)
    if e then
      mark()
      local a = e.line.pts[e.i]
      table.insert(e.line.pts, e.i + 1, { snap(e.x), snap(e.y), a[3] or 0 })
      drag = { v = { line = e.line, i = e.i + 1 }, x = x, y = y }; dirty = true
      return true
    end
    local i = islandAt(x, y)
    if i then mark(); drag = { island = i, x = x, y = y, from = U.copy(lvl.islands[i]) } end
  elseif tool == "rake" then mark(); drag = { rake = true, x = x, y = snap(y) }; rakeTo(x, drag.y, x, drag.y); dirty = true
  elseif tool == "paint" then mark(); drag = { paint = true, x = x, y = y }; if paintAt(x, y) then dirty = true end
  elseif tool == "liquid" then
    local i = liquidAt(x, y)
    if i then
      mark()
      if lvl.liquids[i].type ~= fluid then lvl.liquids[i].type = fluid; dirty = true end
      drag = { liquid = i, x = x, y = y, from = lvl.liquids[i].y }
    else
      local yy = snap(y, FINE)
      local a, z = flood(x, yy)
      if a then mark(); lvl.liquids[#lvl.liquids + 1] = { type = fluid, y = yy, x1 = a, x2 = z }; dirty = true; Sfx.play("splash", 0.4); drag = { liquid = #lvl.liquids, x = x, y = y, from = yy }
      elseif world.geo:groundY(x) <= yy then say("That's underground. Click in the hollow, above the soil") else say("It would run off the edge of the course") end
    end
  elseif tool == "hole" then
    local i = holeAt(x, y)
    if i then mark(); drag = { hole = lvl.holes[i], x = x, y = y }
    else
      local fy, e = world.geo:floorBelow(x, y - 20)
      if fy == math.huge then say("Nothing there to cut a hole in"); return true end
      for _, h in ipairs(lvl.holes) do if abs(h.x - x) < 200 and abs((h.y or fy) - fy) < 200 then say("Too close to the next green"); return true end end
      if x < T.teeX + 180 or x > lvl.worldWidth - 60 then say("Not there: too near the tee or the fence"); return true end
      mark()
      local h = { x = snap(x) }
      if e.kind == "island" or fy > world.geo:groundY(x) + 2 then h.y = snap(fy) end
      lvl.holes[#lvl.holes + 1] = h
      table.sort(lvl.holes, function(p, q) return p.x < q.x end)
      dirty = true; Sfx.play("sink", 0.5)
      drag = { hole = h, x = x, y = y }
    end
  elseif tool == "thing" then
    local o = thingAt(x, y)
    if o and not thing then sel = o; mark(); drag = { thing = o, dx = o.x - x, dy = o.y - y, x = x, y = y }
    elseif o and love.keyboard.isDown("lalt") then sel = o
    elseif thing then
      mark()
      local n = placeable(thing, x, y); settle(n)
      lvl.objects[#lvl.objects + 1] = n; sel = n; S.last = n; dirty = true; Sfx.play("thunk", 0.5)
      drag = { thing = n, dx = 0, dy = 0, x = x, y = y, fresh = true }
      if not love.keyboard.isDown("lshift", "rshift") then thing = nil end
    else sel = nil end
  elseif tool == "island" then drag = { box = true, x = snap(x), y = snap(y) } end
  return true
end

function S.mousemoved(mx, my, dx, dy)
  if not drag then return end
  UI.mx, UI.my = mx, my
  local x, y = mouse()
  if drag.pan then
    drag.moved = drag.moved + abs(dx) + abs(dy)
    if drag.moved > 5 then cam.x, cam.y = cam.x - dx / cam.z, cam.y - dy / cam.z end
  elseif drag.v then
    local l, p = drag.v.line, drag.v.line.pts[drag.v.i]
    local nx, ny = snap(x), snap(y)
    if l.kind ~= "island" and (drag.v.i == 1 or drag.v.i == #l.pts) then nx = p[1] end
    if nx ~= p[1] or ny ~= p[2] then p[1], p[2] = nx, ny; dirty = true end
  elseif drag.island then
    local ox, oy = snap(x - drag.x), snap(y - drag.y)
    for i, p in ipairs(lvl.islands[drag.island]) do p[1], p[2] = drag.from[i][1] + ox, drag.from[i][2] + oy end
    dirty = true
  elseif drag.rake then rakeTo(drag.x, drag.y, x, snap(y)); drag.x, drag.y = x, snap(y); dirty = true
  elseif drag.paint then
    local n = max(1, floor(U.len(x - drag.x, y - drag.y) / 20))
    for k = 1, n do if paintAt(U.lerp(drag.x, x, k / n), U.lerp(drag.y, y, k / n)) then dirty = true end end
    drag.x, drag.y = x, y
  elseif drag.liquid then
    local l = lvl.liquids[drag.liquid]
    local ny = snap(drag.from + y - drag.y, FINE)
    if ny ~= l.y then
      local a, b = flood((l.x1 + l.x2) / 2, ny)
      if a then l.y, l.x1, l.x2 = ny, a, b; dirty = true end
    end
  elseif drag.hole then
    local h = drag.hole
    local nx = U.clamp(snap(x), T.teeX + 180, lvl.worldWidth - 60)
    if nx ~= h.x or h.y then
      local fy, e = world.geo:floorBelow(nx, y - 20)
      if fy < math.huge then h.x = nx; h.y = (e.kind == "island" or fy > world.geo:groundY(nx) + 2) and snap(fy) or nil; dirty = true end
    end
  elseif drag.thing then
    local o = drag.thing
    local nx, ny = snap(x + drag.dx, FINE), snap(y + drag.dy, FINE)
    if nx ~= o.x or ny ~= o.y then o.x, o.y = nx, ny; settle(o); dirty = true; drag.moved = true end
  end
end

local function erase(x, y)
  local r = 14 / cam.z
  if tool == "shape" or tool == "island" then
    local v = nearVertex(x, y, r)
    if v then
      local pts = v.line.pts
      if v.line.kind == "island" and #pts <= 3 then mark(); table.remove(lvl.islands, v.line.i); if lvl.islandStyle then table.remove(lvl.islandStyle, v.line.i) end
      elseif v.line.kind == "island" or v.i > 1 and v.i < #pts then mark(); table.remove(pts, v.i) else return end
      dirty = true; return true
    end
    local i = islandAt(x, y)
    if i then mark(); table.remove(lvl.islands, i); if lvl.islandStyle then table.remove(lvl.islandStyle, i) end dirty = true; return true end
  elseif tool == "liquid" then local i = liquidAt(x, y); if i then mark(); table.remove(lvl.liquids, i); dirty = true; return true end
  elseif tool == "hole" then
    local i = holeAt(x, y)
    if i and #lvl.holes > 1 then mark(); table.remove(lvl.holes, i); dirty = true; return true elseif i then say("A course needs at least one hole") end
  elseif tool == "thing" then
    if thing then thing = nil; return true end
    local o = thingAt(x, y); if o then mark(); removeThing(o); if sel == o then sel = nil end dirty = true; return true end
  elseif tool == "paint" then local keep = surf; surf = 0; mark(); if paintAt(x, y) then dirty = true end surf = keep; unmark(); return true end
end

local letGo
function S.mousereleased(mx, my, b)
  if not drag then return end
  local pan = drag.pan
  letGo(mx, my)
  if not pan then unmark() end
end
function letGo(mx, my)
  UI.mx, UI.my = mx, my
  local d = drag
  drag = nil
  local x, y = mouse()
  if d.pan then if d.moved <= 5 and d.b == 2 then if erase(x, y) then Sfx.play("click") end end return end
  if d.v or d.rake then
    if d.rake then tidy(lvl.terrain) end
    dirty = true; build(); reflood(); dirty = true
  elseif d.paint then for _, l in ipairs(lines()) do tidy(l.pts, l.closed) end dirty = true
  elseif d.hole then table.sort(lvl.holes, function(p, q) return p.x < q.x end); dirty = true
  elseif d.box then
    local x1, x2, y1, y2 = min(d.x, snap(x)), max(d.x, snap(x)), min(d.y, snap(y)), max(d.y, snap(y))
    if x2 - x1 >= 60 and y2 - y1 >= 20 then
      mark()
      local w, h = x2 - x1, y2 - y1
      local c = min(40, snap(w / 5))
      local p = h >= 40 and { { x1, y1 }, { x2, y1 }, { x2, y1 + 20 }, { x2 - c, y2 }, { x1 + c, y2 }, { x1, y1 + 20 } } or { { x1, y1 }, { x2, y1 }, { x2, y2 }, { x1, y2 } }
      lvl.islands[#lvl.islands + 1] = p
      if lvl.islandStyle then lvl.islandStyle[#lvl.islands] = lvl.islandStyle[#lvl.islands] or false end
      dirty = true; Sfx.play("thunk", 0.6)
    elseif U.len(x - d.x, y - d.y) > 8 then say("A bit bigger than that") end
  end
end
function S.wheel(y)
  if overUI() then return end
  local x0, y0 = mouse()
  cam.z = U.clamp(cam.z * 1.13 ^ y, 0.12, 2)
  local x1, y1 = mouse()
  cam.x, cam.y = cam.x + x0 - x1, cam.y + y0 - y1
end

local function turn(o, d)
  local at = 1
  local a = (o.angle or 0) % 360
  for i, v in ipairs(ANGLES) do if abs(v - a) < abs(ANGLES[at] - a) then at = i end end
  o.angle = ANGLES[(at - 1 + d) % #ANGLES + 1]
  if o.angle == 0 then o.angle = nil end
end
function S.key(k)
  if leaving then if k == "escape" then leaving = nil; return true end return false end
  local ctrl = love.keyboard.isDown("lctrl", "rctrl", "lgui", "rgui")
  if ctrl then
    if k == "z" then if love.keyboard.isDown("lshift", "rshift") then step(redo, undo) else step(undo, redo) end
    elseif k == "y" then step(redo, undo) elseif k == "s" then save() end
    return true
  end
  for _, q in ipairs(tools) do if q.key == k then tool, sel, thing = q.id, nil, nil; course = false; Sfx.play("click"); return true end end
  if k == "p" then play(); return true
  elseif k == "escape" then
    if course then course = false elseif thing then thing = nil elseif sel then sel = nil elseif drag then drag = nil; step(undo, {}) elseif not saved and #undo > 0 then leaving = true else go("board") end
    return true
  elseif sel then
    if k == "r" then mark(); turn(sel, love.keyboard.isDown("lshift", "rshift") and -1 or 1); dirty = true
    elseif k == "delete" or k == "backspace" then mark(); removeThing(sel); sel = nil; dirty = true
    elseif k == "d" then mark(); local c = U.copy(sel); c.x = c.x + 40; lvl.objects[#lvl.objects + 1] = c; sel = c; dirty = true
    elseif k == "left" or k == "right" or k == "up" or k == "down" then mark(); sel.x = sel.x + (k == "left" and -FINE or k == "right" and FINE or 0); sel.y = sel.y + (k == "up" and -FINE or k == "down" and FINE or 0); dirty = true end
  end
  return true
end

-- ── Drawing ─────────────────────────────────────────────────────────
-- Inside the course, over the top of everything.
function S.overlay(view)
  local z = cam.z
  local x, y = mouse()
  -- grid, fading out as you pull away
  local a = U.clamp((z - 0.35) * 0.5, 0, 0.22)
  if a > 0.01 then
    lg.setLineWidth(1 / z)
    for gx = floor(view.x1 / 20) * 20, view.x2, 20 do G.set("#ffffff", gx % 100 == 0 and a or a * 0.4); lg.line(gx, view.y1, gx, view.y2) end
    for gy = floor(view.y1 / 20) * 20, view.y2, 20 do G.set("#ffffff", gy % 100 == 0 and a or a * 0.4); lg.line(view.x1, gy, view.x2, gy) end
  end
  G.set("#7a2c2c", 0.8); lg.setLineWidth(2 / z); for _, ex in ipairs({ T.leftWall, lvl.worldWidth }) do G.dashed(ex, view.y1, ex, view.y2, 14 / z, 10 / z) end
  local busy = overUI() or drag and drag.pan
  if tool == "shape" or tool == "rake" or tool == "paint" or tool == "island" or drag and drag.v then
    for _, l in ipairs(lines()) do
      local n = #l.pts
      for i = 1, l.closed and n or n - 1 do
        local p, q = l.pts[i], l.pts[i % n + 1]
        if max(p[1], q[1]) > view.x1 and min(p[1], q[1]) < view.x2 then
          G.set(tool == "paint" and surfInk[p[3] or 0] or "#fff8e4", tool == "paint" and 1 or 0.75); lg.setLineWidth((tool == "paint" and 5 or 1.6) / z); lg.line(p[1], p[2], q[1], q[2])
        end
      end
      if tool == "shape" and z > 0.22 then
        for i, p in ipairs(l.pts) do
          if p[1] > view.x1 and p[1] < view.x2 then local r = 4.6 / z; G.set("#1d2a20"); lg.rectangle("fill", p[1] - r, p[2] - r, r * 2, r * 2); r = r * 0.68; G.set("#fff8e4"); lg.rectangle("fill", p[1] - r, p[2] - r, r * 2, r * 2) end
        end
      end
    end
  end
  if tool == "shape" and not busy then
    local v = drag and drag.v or not drag and nearVertex(x, y, 13 / z)
    if v and v.line.pts[v.i] then local p = v.line.pts[v.i]; G.set("#ffb04c"); lg.setLineWidth(3 / z); lg.circle("line", p[1], p[2], 10 / z); UI.cursor = "sizeall"
      if drag then G.text(("%d, %d"):format(p[1] / 10, -p[2] / 10), p[1] + 16 / z, p[2] - 30 / z, "body", 14, "#fffaf0") end
    elseif not drag then
      local e = nearEdge(x, y, 13 / z)
      if e then G.set("#ffb04c"); lg.circle("fill", snap(e.x), snap(e.y), 5 / z); UI.cursor = "hand" elseif islandAt(x, y) then UI.cursor = "sizeall" end
    end
  elseif tool == "rake" and not busy then G.set("#ffb04c"); lg.setLineWidth(3 / z); lg.line(snap(x, 40) - 20, snap(y), snap(x, 40) + 20, snap(y)); lg.setLineWidth(1.4 / z); for k = -2, 2 do lg.line(snap(x, 40) + k * 9, snap(y), snap(x, 40) + k * 9, snap(y) - 12) end
  elseif tool == "paint" and not busy then
    local e = nearEdge(x, y, 46 / z)
    if e then local q = floor(e.x / 40) * 40; G.set(surfInk[surf]); lg.circle("fill", e.x, e.y, 9 / z); G.set("#fffaf0"); lg.setLineWidth(2 / z); lg.circle("line", e.x, e.y, 9 / z) end
  elseif tool == "liquid" and not busy and not drag then
    if not liquidAt(x, y) then
      local yy = snap(y, FINE)
      local p, q = flood(x, yy)
      if p then for _, l in ipairs(liquids) do if l[1] == fluid then G.set(l[3]) end end lg.setLineWidth(3 / z); G.dashed(p, yy, q, yy, 12 / z, 7 / z) end
    else UI.cursor = "sizens" end
  elseif tool == "hole" and not busy and not drag then
    if holeAt(x, y) then UI.cursor = "sizewe"
    else local fy = world.geo:floorBelow(x, y - 20); if fy < math.huge then local hx = snap(x); G.set("#fffaf0", 0.8); lg.setLineWidth(3); lg.line(hx, fy, hx, fy - 90); lg.polygon("fill", hx, fy - 90, hx + 40, fy - 76, hx, fy - 62) end end
  elseif tool == "island" and drag and drag.box then
    local x2, y2 = snap(x), snap(y)
    G.set("#fff8e4", 0.25); lg.rectangle("fill", min(drag.x, x2), min(drag.y, y2), abs(x2 - drag.x), abs(y2 - drag.y)); G.set("#ffb04c"); lg.setLineWidth(2 / z); lg.rectangle("line", min(drag.x, x2), min(drag.y, y2), abs(x2 - drag.x), abs(y2 - drag.y))
  elseif tool == "thing" then
    if thing and not busy and not drag then
      local ghost = placeable(thing, x, y); settle(ghost)
      local o = World.addObject({ objects = {} }, ghost); o.icon = true
      lg.push(); Props.draw(o, t, nil, C.palettes[lvl.palette]); lg.pop()
      G.set("#ffb04c"); lg.setLineWidth(1.6 / z); lg.circle("line", ghost.x, ghost.y, 4 / z)
    end
    for _, o in ipairs(world.objects) do
      if o.src == sel then
        G.set("#ffb04c"); lg.setLineWidth(2 / z)
        lg.push(); lg.translate(o.hx, o.hy)
        if o.w then lg.rotate(math.rad(sel.angle or 0)); lg.rectangle("line", -o.w / 2 - 6, -o.h / 2 - 6, o.w + 12, o.h + 12, 3) else lg.circle("line", 0, o.def.critter and -o.r or 0, o.R + 7) end
        lg.pop()
      end
      if o.def.portal and o.mate and not o.second then G.set("#ffffff", 0.35); lg.setLineWidth(1.4 / z); G.dashed(o.x, o.y, o.mate.x, o.mate.y, 10, 10) end
    end
    if not busy and not thing and not drag and thingAt(x, y) then UI.cursor = "hand" end
  end
end

local ghosts = {}
local function thumb(id, x, y, w, h)
  local o = ghosts[id]
  if not o then o = World.addObject({ objects = {} }, { id = id, x = 0, y = 0 }); o.icon = true; o.moves = false; ghosts[id] = o end
  local ow, oh = o.w or o.R * 2, o.h or o.R * 2
  if o.def.critter then oh = o.r * 2.4 end
  local k = min((w - 12) / ow, (h - 12) / oh, 1.4)
  lg.push(); lg.translate(x + w / 2, y + h / 2 + (o.def.critter and o.r * k or 0)); lg.scale(k)
  Props.draw(o, t, nil, C.palettes[lvl.palette])
  lg.pop()
end

local function drawer()
  local w = 264
  local x, y, h = G.w - w - 14, 76, G.h - 76 - 60
  panel(x, y, w, h)
  G.card(x, y, w, h, { r = 4, inset = 5, blur = 14, shadow = 0.35 })
  local names = { "Course", "Lively", "Trouble", "Rocks" }
  local tx = x + 12
  for _, n in ipairs(names) do
    local on = UI.hit("group-" .. n, tx, y + 12, 58, 26)
    G.set(group == n and G.c.red or "#e6d9b6"); lg.rectangle("fill", tx, y + 12, 57, 26, 3)
    G.text(n, tx + 28.5, y + 16, "body", 13, group == n and "#fbf5e4" or G.c.ink, { align = "center" })
    if on then group = n; Sfx.play("click") end
    tx = tx + 60
  end
  local items = {}
  for _, d in ipairs(D.list) do if d.group == group then items[#items + 1] = d end end
  local cw, ch = 116, 84
  UI.scroll("drawer", x + 12, y + 48, w - 28, h - 60, math.ceil(#items / 2) * (ch + 6) + 8)
  for i, d in ipairs(items) do
    local xx, yy = ((i - 1) % 2) * (cw + 4), math.floor((i - 1) / 2) * (ch + 6)
    local on, v = UI.hit("item-" .. d.id, xx, yy, cw, ch)
    G.set(thing == d.id and "#ffe9b8" or U.mix(U.hex("#dfe6d4"), U.hex("#f2f4e6"), v)); lg.rectangle("fill", xx, yy, cw, ch, 4)
    G.set(thing == d.id and G.c.cherry or G.c.line, thing == d.id and 1 or 0.7); lg.setLineWidth(thing == d.id and 2 or 1); lg.rectangle("line", xx + 0.5, yy + 0.5, cw - 1, ch - 1, 4)
    thumb(d.id, xx, yy + 2, cw, ch - 20)
    G.text(d.name, xx + cw / 2, yy + ch - 19, "body", 11.5, G.c.ink, { align = "center" })
    if on then thing = thing ~= d.id and d.id or nil; sel = nil; Sfx.play("click") end
  end
  UI.endScroll()
end

-- The selected thing's few adjustable parts.
local function inspector()
  local def = D.by[sel.id]
  local rows = {}
  local function row(name, value, f) rows[#rows + 1] = { name, value, f } end
  local function bump(k, base, by, lo, hi) return function(d) sel[k] = U.clamp((sel[k] or base) + d * by, lo, hi); if sel[k] == base then sel[k] = nil end end end
  if def.shape == "box" or def.w then
    local thin = def.w <= 20 and 10 or 20
    row("Width", (sel.w or def.w), bump("w", def.w, thin, thin, 1200))
    if not def.net then row("Height", (sel.h or def.h), bump("h", def.h, def.h <= 20 and 10 or 20, 10, 800)) end
  elseif def.shape == "poly" then row("Size", ("%g×"):format(sel.scale or 1), bump("scale", 1, 0.25, 0.5, 4))
  elseif def.r and not def.compass then row("Size", (sel.r or def.r), bump("r", def.r, 5, 10, 90)) end
  if not (def.shape == "circle" or def.critter or def.turret or def.compass or def.spin) then row("Turned", (sel.angle or 0) .. "°", function(d) turn(sel, d) end) end
  local mv = sel.move or def.move
  if mv then
    local function m() sel.move = sel.move or U.copy(def.move); return sel.move end
    row(mv.orbit and "Radius" or "Travels", mv.dist, function(d) local q = m(); q.dist = U.clamp(q.dist + d * 20, 20, 1200) end)
    if not mv.orbit then row("Heading", (mv.angle or 0) .. "°", function(d) local q = m(); q.angle = ((q.angle or 0) + d * 45) % 360 end) end
    row("Pace", ({ "slow", "steady", "quick", "frantic" })[U.clamp(U.round(mv.speed / def.move.speed * 2), 1, 4)], function(d) local q = m(); q.speed = U.clamp(U.round(q.speed / def.move.speed * 2) + d, 1, 4) * def.move.speed / 2 end)
  end
  if def.spin and not def.rock then row("Spins", ({ "slowly", "steadily", "fast" })[U.clamp(U.round(abs(sel.spin or def.spin) / def.spin), 1, 3)] .. ((sel.spin or def.spin) < 0 and ", backwards" or ""), function(d)
    local order = { -3, -2, -1, 1, 2, 3 }; local q = U.round((sel.spin or def.spin) / def.spin); local at = 4; for i, v in ipairs(order) do if v == q then at = i end end; sel.spin = order[(at - 1 + d) % 6 + 1] * def.spin end) end
  if def.shape == "box" and not def.move and not def.spin or def.kill then
    row("Blinks", sel.flicker == "a" and "first" or sel.flicker == "b" and "second" or "no", function(d) local o = { false, "a", "b" }; local at = sel.flicker == "a" and 2 or sel.flicker == "b" and 3 or 1; sel.flicker = o[(at - 1 + d) % 3 + 1] or nil end)
  end
  local w, h = 236, 88 + #rows * 34
  local sx, sy = (sel.x - cam.x) * cam.z + G.w / 2, (sel.y - cam.y) * cam.z + G.h / 2
  local x = U.clamp(sx - w / 2, 96, G.w - w - 300)
  local R = 60 * cam.z + 40
  local y = sy - R - h > 80 and sy - R - h or min(sy + R, G.h - h - 70)
  panel(x, y, w, h)
  G.card(x, y, w, h, { r = 4, inset = 4, blur = 14, shadow = 0.4 })
  G.text(def.name, x + 16, y + 10, "title", 18, G.c.ink)
  for i, r in ipairs(rows) do
    local yy = y + 38 + (i - 1) * 34
    G.text(r[1], x + 16, yy + 5, "italic", 14.5, G.c.soft)
    local d = UI.picker("part" .. i, tostring(r[2]), x + 84, yy, w - 96, { size = 14.5, skip = true })
    if d ~= 0 then mark(); r[3](d); settle(sel); dirty = true end
  end
  local yy = y + h - 42
  if UI.button("dup", "COPY", x + 14, yy, 100, 30, { size = 13, kind = "paper", skip = true }) then S.key("d") end
  if UI.button("del", "REMOVE", x + w - 114, yy, 100, 30, { size = 13, kind = "paper", skip = true }) then S.key("delete") end
end

local function coursePanel()
  local w, h = 380, 432
  local x, y = G.w / 2 - w / 2, 80
  panel(x, y, w, h)
  G.card(x, y, w, h, { r = 5, inset = 7, blur = 24, shadow = 0.45 })
  G.text("About this course", x + w / 2, y + 14, "script", 32, G.c.red, { align = "center" })
  local yy = y + 66
  local nm = UI.input("cname", lvl.name, x + 116, yy, w - 146, { max = 24 })
  if nm ~= lvl.name then lvl.name = nm; saved = false end
  G.text("Name", x + 30, yy + 6, "title", 17, G.c.ink); yy = yy + 46
  local function pick(name, value, f) G.text(name, x + 30, yy + 4, "title", 17, G.c.ink); local d = UI.picker("c-" .. name, value, x + 116, yy, w - 146); if d ~= 0 then mark(); f(d); dirty = true end yy = yy + 40 end
  pick("Scenery", sceneNames[lvl.palette] or lvl.palette, function(d) local at = 1; for i, s in ipairs(scenes) do if s == lvl.palette then at = i end end lvl.palette = scenes[(at - 1 + d) % #scenes + 1] end)
  pick("Length", U.commas(lvl.worldWidth / 10) .. " yd", function(d)
    local to = U.clamp(snap(lvl.worldWidth + d * 2000, 1000), 2000, 120000)
    local far = to
    for _, q in ipairs(lvl.holes) do far = max(far, q.x + 300) end
    to = snap(far, GRID)
    for _, pts in ipairs({ lvl.terrain, lvl.ceiling }) do
      while #pts > 2 and pts[#pts - 1][1] >= to + 300 do table.remove(pts) end
      if pts[#pts][1] < to + 400 or #pts == 2 then pts[#pts][1] = to + 400 else pts[#pts][1] = to + 400 end
    end
    lvl.worldWidth = to
  end)
  pick("Par", (lvl.par or 20) .. " rounds", function(d) lvl.par = U.clamp((lvl.par or 20) + d, 3, 60) end)
  pick("Gravity", lvl.gravity and (lvl.gravity < 0.3 and "low, as on Mars" or "heavy") or "ordinary", function(d) local o = { false, 0.22, 0.48 }; local at = not lvl.gravity and 1 or lvl.gravity < 0.3 and 2 or 3; lvl.gravity = o[(at - 1 + d) % 3 + 1] or nil end)
  local function tick(name, on, f, xx) local c = UI.hit("t-" .. name, xx, yy, 160, 30); G.set("#fffaf0"); lg.rectangle("fill", xx + 1, yy + 6, 18, 18, 2); G.set(G.c.line); lg.setLineWidth(1.4); lg.rectangle("line", xx + 1, yy + 6, 18, 18, 2); if on then G.icon("tick", xx + 10, yy + 14, 9, G.c.cherry) end G.text(name, xx + 28, yy + 5, "body", 15, G.c.ink); if c then mark(); f(); dirty = true; Sfx.play("click") end end
  tick("A roof", lvl.ceiling ~= nil, function()
    if lvl.ceiling then lvl.ceiling = nil
    else
      local top = math.huge
      local r = {}
      local x1, x2 = lvl.terrain[1][1], lvl.terrain[#lvl.terrain][1]
      for gx = x1, x2, 800 do local m = math.huge; for q = -400, 400, 80 do m = min(m, world.geo:groundY(gx + q)) end if m == math.huge then m = 600 end r[#r + 1] = { gx, snap(m - 520) } end
      if r[#r][1] < x2 then r[#r + 1] = { x2, r[#r][2] } end
      lvl.ceiling = r
    end
  end, x + 30)
  tick("Shifting wind", lvl.windy, function() lvl.windy = not lvl.windy or nil end, x + 200); yy = yy + 34
  tick("Asteroids", lvl.asteroidStorm, function() lvl.asteroidStorm = not lvl.asteroidStorm or nil end, x + 30)
  tick("Surveyors", lvl.cartography, function() lvl.cartography = not lvl.cartography or nil end, x + 200); yy = yy + 46
  if UI.button("ok", "DONE", x + w / 2 - 70, y + h - 52, 140, 36, { size = 15 }) then course = false end
end

function S.draw(dt)
  t = t + dt
  if UI.typing ~= "cname" and not leaving then                -- fly about
    local k = love.keyboard.isDown
    if not k("lctrl", "rctrl", "lgui", "rgui") and not sel then
      local v = 15 / cam.z * dt * 60
      if k("a", "left") then cam.x = cam.x - v end if k("d", "right") then cam.x = cam.x + v end
      if k("w", "up") then cam.y = cam.y - v end if k("s", "down") then cam.y = cam.y + v end
    end
  end
  cam.x = U.clamp(cam.x, -400, lvl.worldWidth + 400)
  cam.y = U.clamp(cam.y, -4000, 3000)
  if dirty and love.timer.getTime() - builtAt > cost * 2.5 then build() end
  scene.cam.x, scene.cam.y, scene.cam.z = cam.x, cam.y, cam.z
  local hw, hh = G.w / 2 / cam.z, G.h / 2 / cam.z
  world.view.x1, world.view.x2, world.view.y1, world.view.y2 = cam.x - hw, cam.x + hw, cam.y - hh, cam.y + hh
  local t0 = love.timer.getTime()
  scene:draw(1, dt, nil)
  if fresh then fresh = false; cost = cost + love.timer.getTime() - t0 end   -- the meshes are made on the first draw
  rects = {}
  UI.muted = UI.muted or leaving

  -- top bar
  panel(0, 0, G.w, 58)
  G.set("#14261b", 0.9); lg.rectangle("fill", 0, 0, G.w, 58); G.set("#b98d3e"); lg.rectangle("fill", 0, 57, G.w, 2)
  if UI.iconButton("back", "back", 36, 29, 17, { skip = true }) then S.key("escape") end
  G.text(lvl.name, 70, 4, "script", 36, "#f3d9a0")
  local nw = G.width(lvl.name, "script", 36)
  G.text(saved and "" or "unsaved", 82 + nw, 26, "italic", 13, "#d9cba0", { alpha = 0.8 })
  local bx = G.w - 16
  local function b(id, s, w, kind, off) bx = bx - w; local on = UI.button(id, s, bx, 11, w, 36, { size = 14, kind = kind, skip = true, color = kind == "bare" and "#f0e5c8" or nil, disabled = off }); bx = bx - 8; return on end
  if b("play", "PLAY FROM HERE", 158, "red") then play() end
  if b("save", "SAVE", 76, "enamel") then save() end
  if b("course", "COURSE…", 100, "paper") then course = not course end
  if b("redo", "REDO", 68, "bare", #redo == 0) then step(redo, undo) end
  if b("undo", "UNDO", 68, "bare", #undo == 0) then step(undo, redo) end

  -- tools
  panel(0, 58, 88, #tools * 62 + 20)
  G.set("#14261b", 0.82); lg.rectangle("fill", 8, 70, 76, #tools * 62 + 4, 6)
  for i, q in ipairs(tools) do
    local y = 74 + (i - 1) * 62
    local on, v = UI.hit("tool-" .. q.id, 12, y, 68, 58, { skip = true })
    local cur = tool == q.id
    G.set(cur and G.c.cream or "#2f5a44", cur and 1 or v * 0.8); lg.rectangle("fill", 12, y, 68, 58, 5)
    local c = cur and U.hex(G.c.red) or U.hex("#f0e5c8")
    G.set(c); lg.setLineWidth(2)
    local cx, cy = 46, y + 22
    if q.id == "shape" then lg.line(cx - 17, cy + 8, cx - 3, cy - 8, cx + 17, cy + 5); for _, p in ipairs({ { -17, 8 }, { -3, -8 }, { 17, 5 } }) do lg.rectangle("fill", cx + p[1] - 3.4, cy + p[2] - 3.4, 6.8, 6.8) end
    elseif q.id == "rake" then lg.line(cx + 14, cy - 13, cx - 6, cy + 4); lg.line(cx - 14, cy - 2, cx + 3, cy + 11); for k = 0, 4 do lg.line(cx - 14 + k * 4.2, cy - 2 + k * 3.2, cx - 17 + k * 4.2, cy + 3 + k * 3.2) end
    elseif q.id == "paint" then lg.rectangle("fill", cx - 15, cy - 11, 24, 10, 2); lg.line(cx + 9, cy - 6, cx + 15, cy - 6, cx + 15, cy + 2, cx, cy + 2, cx, cy + 6); lg.rectangle("fill", cx - 2.4, cy + 5, 5, 10, 1)
    elseif q.id == "liquid" then lg.polygon("fill", cx, cy - 14, cx + 9, cy + 1, cx - 9, cy + 1); lg.circle("fill", cx, cy + 4, 9.6)
    elseif q.id == "hole" then G.icons.flag(cx, cy, 13)
    elseif q.id == "thing" then lg.rectangle("line", cx - 14, cy - 2, 14, 14); lg.circle("fill", cx + 9, cy + 5, 7); lg.polygon("fill", cx - 8, cy - 5, cx + 6, cy - 5, cx - 1, cy - 15)
    else lg.polygon("fill", cx - 17, cy - 5, cx + 17, cy - 5, cx + 15, cy + 1, cx + 6, cy + 10, cx - 7, cy + 9, cx - 15, cy + 1) end
    G.text(q.name, 46, y + 38, "body", 12, c, { align = "center" }); G.text(q.key, 75, y + 1, "italic", 10.5, c, { align = "right", alpha = 0.6 })
    if on then tool, sel, thing = q.id, nil, nil; course = false; Sfx.play("click") end
  end

  -- the current tool's paints
  local function swatches(list, cur, ink, set)
    local w = #list * 78 + 12
    local x, y = G.w / 2 - w / 2, 70
    panel(x, y, w, 58)
    G.card(x, y, w, 58, { r = 4, inset = 3, blur = 10, shadow = 0.3 })
    for i, s in ipairs(list) do
      local xx = x + 8 + (i - 1) * 78
      local on, v = UI.hit("sw" .. i, xx, y + 6, 74, 46, { skip = true })
      if cur == s[1] then G.set(G.c.brass, 0.28); lg.rectangle("fill", xx, y + 6, 74, 46, 3) end
      G.set(ink(s)); lg.rectangle("fill", xx + 12, y + 11, 50, 14 + v, 3)
      G.text(s[2], xx + 37, y + 29, "body", 12.5, G.c.ink, { align = "center" })
      if on then set(s[1]); Sfx.play("click") end
    end
  end
  if tool == "paint" then swatches(surfaces, surf, function(s) return surfInk[s[1]] end, function(v) surf = v end)
  elseif tool == "liquid" then swatches(liquids, fluid, function(s) return s[3] end, function(v) fluid = v end)
  elseif tool == "thing" then drawer(); if sel and not (drag and drag.moved) then inspector() end end
  if course then coursePanel() end

  -- the whole course, to jump about in
  local x0, x1, y = 40, G.w - 40, G.h - 22
  panel(x0 - 20, y - 14, x1 - x0 + 40, 28)
  G.set("#14261b", 0.8); lg.rectangle("fill", x0 - 20, y - 13, x1 - x0 + 40, 26, 13)
  local function at(v) return x0 + U.clamp(v / lvl.worldWidth, 0, 1) * (x1 - x0) end
  G.set("#c9a257", 0.8); lg.setLineWidth(1.4); lg.line(x0, y + 4, x1, y + 4)
  for _, h in ipairs(lvl.holes) do G.set("#e0503c"); lg.polygon("fill", at(h.x), y - 9, at(h.x) + 8, y - 6, at(h.x), y - 3); G.set("#f7efda"); lg.line(at(h.x), y + 4, at(h.x), y - 9) end
  local _, _, held = UI.hit("jump", x0, y - 13, x1 - x0, 26, { skip = true, quiet = true })
  if held then cam.x = (UI.mx - x0) / (x1 - x0) * lvl.worldWidth; local g = world.geo:groundY(cam.x); if g < math.huge then cam.y = U.approach(cam.y, g - 120, 0.2, dt) end end
  G.set("#ffe2a0", 0.35); lg.rectangle("fill", at(cam.x - hw), y - 11, max(8, at(cam.x + hw) - at(cam.x - hw)), 22, 5)

  -- a word of advice
  local tip
  for _, q in ipairs(tools) do if q.id == tool then tip = q.tip end end
  if said then said.t = said.t - dt; tip = said.s; if said.t <= 0 then said = nil end end
  if thing and not said then tip = "click to place it · hold shift to place several · right-click to put it back" end
  G.text(tip, G.w / 2 + 1, G.h - 69, "body", 14.5, "#0f1d15", { align = "center", alpha = 0.8 }); G.text(tip, G.w / 2, G.h - 70, "body", 14.5, said and "#ffd27a" or "#fffaf0", { align = "center" })

  if leaving then
    UI.muted = false
    G.set("#0f1d15", 0.5); lg.rectangle("fill", 0, 0, G.w, G.h)
    local x, y = G.w / 2 - 210, G.h / 2 - 90
    panel(0, 0, G.w, G.h)
    G.card(x, y, 420, 180, { r = 5, inset = 7, blur = 26, shadow = 0.5 })
    G.text("Leave without saving?", x + 210, y + 22, "script", 32, G.c.red, { align = "center" })
    if UI.button("l1", "SAVE AND LEAVE", x + 28, y + 84, 178, 40, { size = 14, main = true }) then save(); go("board") end
    if UI.button("l2", "JUST LEAVE", x + 214, y + 84, 178, 40, { size = 14, kind = "red" }) then go("board") end
    if UI.button("l3", "stay", x + 160, y + 134, 100, 28, { kind = "bare", font = "italic", size = 15, track = 0 }) then leaving = nil end
  end
end

return S
