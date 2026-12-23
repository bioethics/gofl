-- Order a course: a form, filled in at the greenkeeper's hatch.
local G = require("src.gfx")
local U = require("src.util")
local UI = require("src.ui")
local C = require("src.courses")
local Save = require("src.save")
local Sfx = require("src.sfx")
local World = require("src.world")
local Paper = require("src.paper")
local Scene = require("src.render.scene")
local lg = love.graphics
local S = { vignette = 0.3 }
local o, seed, view, dirty, at

local function go(...) return require("src.app").go(...) end
local function dice() return love.math.random(1, 99999) end
local extras = { { "cave", "A roof" }, { "ponds", "Ponds" }, { "sand", "Sandtraps" }, { "lava", "Lava" }, { "boulders", "Boulders" }, { "magnets", "Magnets" }, { "crags", "Floating crags" }, { "compasses", "Compasses" },
  { "wind", "Shifting wind" }, { "surveyors", "Surveyors" }, { "storm", "Asteroids" }, { "lowg", "Low gravity" } }
local looks = { "links", "hills", "ponds", "desert", "mars", "polarity", "underground", "storm", "windward", "tropicalia", "cartography", "vault" }
local lookNames = { links = "Seaside links", hills = "Rolling hills", ponds = "Willow ponds", desert = "Desert", mars = "Mars", polarity = "Aurora", underground = "Cavern", storm = "End of days", windward = "Alpine", tropicalia = "Tropicália", cartography = "Old map", vault = "Research institute" }

function S.enter()
  local c = Save.data.custom
  o = { relief = c.relief or 1, length = c.length or 1, rough = c.rough or 0.5, ice = c.ice or 0, palette = c.palette or "links", with = U.copy(c.with or { ponds = true, sand = true }) }
  seed, dirty, at = c.seed or dice(), true, 2
end
function S.leave() Save.data.custom = U.copy(o); Save.data.custom.seed = seed; Save.write(); view = nil end
function S.resized() dirty = true end
function S.key(k) if k == "escape" then go("club"); return true end end

local function preview(w, h)
  local course = C.custom(U.copy(o), seed)
  local world = World.new(course.make(seed))
  local sc = Scene.new(world, o.palette)
  for _ = 1, 90 do world:tick(); sc:tick() end
  sc.frozenCam = true
  view = { sc = sc, world = world, x = 600 }
end

function S.draw(dt)
  if Paper.header("Order a Course", "laid out overnight, to your specification") then go("club") end
  local W = math.min(1180, G.w - 60)
  local x0, y0, h = G.w / 2 - W / 2, 116, G.h - 140
  local fw = 500
  G.card(x0, y0, fw, h, { r = 4, inset = 7, blur = 20, shadow = 0.45 })
  local x, y, w = x0 + 32, y0 + 26, fw - 64
  local function slide(key, name, lo, hi, words, step)
    G.text(name, x, y, "title", 18, G.c.ink)
    local v = o[key]
    G.text(words[U.clamp(math.floor((v - lo) / (hi - lo) * #words) + 1, 1, #words)], x, y + 23, "italic", 13.5, G.c.soft)
    local nv = UI.slider(key, v, x + 180, y + 16, w - 190, { lo = lo, hi = hi, step = step })
    if nv ~= v then o[key] = nv; dirty = true end
    y = y + 50
  end
  slide("relief", "Hills", 0.2, 2.2, { "nearly flat", "gentle", "proper hills", "steep", "unreasonable" }, 0.2)
  slide("length", "Length", 0.6, 1.8, { "a quick nine, in seventeen holes", "regulation", "a long walk", "bring sandwiches" }, 0.1)
  slide("rough", "Rough", 0, 1.5, { "mown to the edges", "some", "plenty", "hire a goat" }, 0.1)
  slide("ice", "Ice", 0, 1.5, { "none to speak of", "patches", "sheets", "mostly" }, 0.1)
  G.text("Put in", x, y + 2, "title", 18, G.c.ink); y = y + 30
  local cw = w / 3
  for i, e in ipairs(extras) do
    local xx, yy = x + ((i - 1) % 3) * cw, y + math.floor((i - 1) / 3) * 34
    local on, v = UI.hit("with-" .. e[1], xx, yy, cw - 6, 30)
    G.set("#fffaf0"); lg.rectangle("fill", xx + 1, yy + 6, 18, 18, 2); G.set(v > 0.3 and G.c.brass or G.c.line); lg.setLineWidth(1.4); lg.rectangle("line", xx + 1, yy + 6, 18, 18, 2)
    if o.with[e[1]] then G.icon("tick", xx + 10, yy + 14, 9, G.c.cherry) end
    G.text(e[2], xx + 27, yy + 5, "body", 14.5, G.c.ink)
    if on then o.with[e[1]] = not o.with[e[1]] or nil; dirty = true; Sfx.play("click") end
  end
  y = y + 4 * 34 + 12
  G.text("Scenery", x, y + 4, "title", 18, G.c.ink)
  local k = U.find and nil
  local i0 = 1; for i, l in ipairs(looks) do if l == o.palette then i0 = i end end
  local d = UI.picker("look", lookNames[o.palette], x + 120, y, w - 130)
  if d ~= 0 then o.palette = looks[(i0 - 1 + d) % #looks + 1]; dirty = true end
  y = y + 42
  G.text("Plot no.", x, y + 4, "title", 18, G.c.ink)
  local d2 = UI.picker("seed", tostring(seed), x + 120, y, w - 260)
  if d2 ~= 0 then seed = math.max(1, seed + d2); dirty = true end
  if UI.button("dice", "ANOTHER", x + w - 116, y - 2, 106, 34, { kind = "paper", size = 14, sound = "page" }) then seed = dice(); dirty = true end

  -- a window onto it
  local px, pw = x0 + fw + 24, W - fw - 24
  local ph = h - 80
  if dirty then dirty = nil; preview() end
  G.shadow(px, y0, pw, ph, 3, 22, 0.5, 8)
  G.set("#f6eeda"); lg.rectangle("fill", px, y0, pw, ph, 3)
  local v = view
  local ix, iy, iw, ih = px + 10, y0 + 10, pw - 20, ph - 20
  local gw, gh = G.w, G.h
  v.x = v.x + dt * 90
  if v.x > v.world.width - 700 then v.x = 600 end
  local gy = v.world.geo:groundY(v.x)
  local lo = math.huge
  for q = -2, 2 do lo = math.min(lo, v.world.geo:groundY(v.x + q * 150)) end
  v.y = v.y and U.approach(v.y, lo, 0.02, dt) or lo
  local q = 0.72
  G.w, G.h = iw / q, ih / q
  v.sc.cam.x, v.sc.cam.y, v.sc.cam.z = v.x, v.y - G.h * 0.12, 1
  v.world.view.x1, v.world.view.x2 = v.x - 900, v.x + 900
  lg.push("all")
  local sx, sy = lg.transformPoint(ix, iy); local ex, ey = lg.transformPoint(ix + iw, iy + ih)
  lg.setScissor(sx, sy, ex - sx, ey - sy)
  lg.translate(ix, iy); lg.scale(q)
  v.sc:draw(1, dt)
  G.w, G.h = gw, gh
  lg.pop()
  G.set("#1d3326", 0.8); lg.setLineWidth(1); lg.rectangle("line", ix, iy, iw, ih)
  if UI.button("play", "PLAY IT", px + pw / 2 - 236, y0 + h - 58, 180, 48, { size = 19, kind = "red", main = true, sound = "page" }) then go("play", { course = C.custom(U.copy(o), seed), back = "custom" }) end
  if UI.button("draw", "TAKE IT TO THE DRAWING BOARD", px + pw / 2 - 46, y0 + h - 58, 290, 48, { size = 14, kind = "paper", sound = "page" }) then
    local lvl = C.custom(U.copy(o), seed).make(seed)
    lvl.palette = o.palette; lvl.name = "Plot " .. seed
    go("editor", { level = lvl })
  end
end
function S.tick() if view then view.world:tick(); view.sc:tick() end end

return S
