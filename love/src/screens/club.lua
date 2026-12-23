-- The clubhouse: a title card over a living course, then a green room hung with posters.
local G = require("src.gfx")
local U = require("src.util")
local UI = require("src.ui")
local C = require("src.courses")
local Save = require("src.save")
local Sfx = require("src.sfx")
local World = require("src.world")
local Scene = require("src.render.scene")
local Poster = require("src.poster")
local Paper = require("src.paper")
local Facts = require("data.facts")
local lg = love.graphics
local S = { vignette = 0.3 }

local go = function(...) return require("src.app").go(...) end
local t, title, scroll, scrollTo, scene, world, fact, factAt
local cards = {}

function S.enter(a)
  t = 0
  title = a.title and 1 or nil
  S.leaving = nil
  scroll = scroll or 0
  scrollTo = scrollTo or 0
  fact, factAt = Facts[love.math.random(#Facts)], 0
  cards = {}
  for _, c in ipairs(C.list) do cards[#cards + 1] = c end
  cards[#cards + 1] = C.range
  if title then
    local l = C.by.classic.make(1)
    l.objects = {}                                 -- nothing floating in front of the lettering
    world = World.new(l)
    scene = Scene.new(world, "links")
    scene.frozenCam = true
    scene.day = 0.12
    scene.cam.x, scene.cam.y, scene.cam.z = 3300, 470, 1
  else world, scene = nil, nil end
end
function S.leave() scene, world = nil, nil end
function S.resized() end

function S.tick()
  if scene then world:tick(); scene:tick() end
end

function S.key(k)
  if title then S.open(); return true end
  if k == "escape" then return true end
end
function S.mousepressed() if title and t > 0.4 then S.open(); return true end end
function S.pad(b, down) if title and down then S.open(); return true end end
function S.open() if not S.leaving then S.leaving = 0; Sfx.play("shot", 0.8) end end
function S.wheel(y) if not title then scrollTo = scrollTo - y * 120 end end

local function drawTitle(dt)
  local x = scene.cam.x + dt * 26
  if x > world.width - 1500 then x = 700 end
  scene.cam.x = x
  local g = math.huge
  for k = -3, 3 do g = math.min(g, world.geo:groundY(x + k * 160)) end
  scene.cam.y = U.approach(scene.cam.y, g - 90, 0.01, dt)
  local hw, hh = G.w / 2, G.h / 2
  world.view.x1, world.view.x2, world.view.y1, world.view.y2 = x - hw, x + hw, scene.cam.y - hh, scene.cam.y + hh
  scene:draw(1, dt)
  local k = U.smooth(math.min(1, t * 1.2))
  local out = S.leaving and U.smooth(math.min(1, S.leaving * 1.6)) or 0
  local y = G.h * 0.27 - (1 - k) * 30 - out * 260
  local cx = G.w / 2
  G.set("#14261b", 0.32 * k * (1 - out)); lg.rectangle("fill", 0, 0, G.w, G.h)
  -- a roundel, a wordmark, a rule
  G.text("Gofl", cx + 5, y - 75 + 7, "script", 190, "#0c1a11", { align = "center", alpha = 0.5 * k })
  G.text("Gofl", cx, y - 75, "script", 190, "#fbf0d2", { align = "center", alpha = k })
  local ry = y + 196
  G.set("#e3bd6c", k); lg.setLineWidth(1.6); lg.line(cx - 250, ry, cx - 26, ry); lg.line(cx + 26, ry, cx + 250, ry); lg.setLineWidth(0.8); lg.line(cx - 250, ry + 5, cx - 26, ry + 5); lg.line(cx + 26, ry + 5, cx + 250, ry + 5)
  G.lozenge(cx, ry + 2, 10)
  G.text("EST. 1431", cx, ry + 20, "caps", 17, "#fbf0d2", { align = "center", track = 6, alpha = k })
  G.text("The ball will be what it is, and so will the game.", cx, ry + 48, "italic", 19, "#fbf0d2", { align = "center", alpha = k * 0.92 })
  if t > 1.2 and not S.leaving then G.text("press anything", cx, G.h - 92 + math.sin(t * 2.4) * 3, "pencil", 30, "#fffaf0", { align = "center", alpha = math.min(1, t - 1.2) * (0.75 + 0.25 * math.sin(t * 2.4)) }) end
end

local function drawWall()
  local dy = 566
  Paper.argyle(dy)
  G.set("#0c1a11", 0.18); lg.rectangle("fill", 0, 0, G.w, 96)
  -- wainscot
  G.set("#4e3222"); lg.rectangle("fill", 0, dy, G.w, G.h - dy)
  G.set("#7d5536"); lg.rectangle("fill", 0, dy, G.w, 10); G.set("#9a6c46"); lg.rectangle("fill", 0, dy, G.w, 3); G.set("#000000", 0.25); lg.rectangle("fill", 0, dy + 10, G.w, 5)
  local n = math.ceil(G.w / 210)
  for i = 0, n do
    local x = G.w / 2 + (i - n / 2) * 210 - 105
    G.set("#432a1c"); lg.rectangle("fill", x + 8, dy + 26, 194, G.h - dy - 44, 2)
    G.set("#5b3b28"); lg.rectangle("fill", x + 12, dy + 30, 186, G.h - dy - 52, 2)
    G.set("#6d4830"); lg.rectangle("fill", x + 12, dy + 30, 186, 2); G.set("#2f1d13"); lg.rectangle("fill", x + 12, G.h - 24, 186, 2)
  end
end

local function plaque(c, x, y, w)
  local run = Save.data.runs[c.id]
  local sc = Save.data.scores[c.id]
  if c.endless then G.text("no scorecard", x + w / 2, y + 2, "italic", 14, "#d9cba0", { align = "center" }) return end
  if sc then
    local tier = G.tiers[math.max(1, sc.tier)]
    G.icon(tier.icon, x + 24, y + 11, 11, U.shade(U.hex(tier.color), 0.25))
    G.text("Best " .. sc.best, x + 44, y + 1, "body", 15, "#f7efda")
  else G.text("not yet finished", x + 14, y + 1, "italic", 14, "#c9bb92") end
  G.text("Par " .. c.par, x + w - 12, y + 1, "body", 15, "#d9cba0", { align = "right" })
  if run then G.text("round " .. (run.round + 1) .. " waiting", x + w / 2, y + 21, "pencil", 19, "#ffe2a0", { align = "center" }) end
end

local function clubhouse(dt)
  drawWall()
  -- header
  G.text("Gofl", 40, -4, "script", 78, "#0c1a11", { alpha = 0.5 }); G.text("Gofl", 38, -8, "script", 78, "#f3d9a0")
  local x = G.w - 40
  local function tab(id, s, to)
    local w = G.width(s, "caps", 16, 1.5) + 34
    x = x - w
    if UI.button(id, s, x, 28, w, 38, { kind = "bare", size = 16, color = "#f7efda", hot = "#ffd77a", sound = "page" }) then go(to, {}) end
  end
  tab("settings", "SETTINGS", "settings"); tab("board", "DRAWING BOARD", "board"); tab("custom", "ORDER A COURSE", "custom"); tab("trophy", "TROPHY ROOM", "trophy"); tab("balls", "BALL CABINET", "balls")
  UI.stars(Save.data.stars, x - 12, 36, 20, "#f7efda", "right")

  -- posters on a rail
  local pw, gap = Poster.w + 16, 26
  local group = 70                                          -- breathing room between the three hangings
  local xs, pos = {}, 60
  for i, c in ipairs(cards) do
    if i > 1 and cards[i - 1].group ~= c.group then pos = pos + group end
    xs[i] = pos; pos = pos + pw + gap
  end
  local total = pos - gap + 60
  local room = math.max(0, total - G.w)
  if UI.nav then for i, c in ipairs(cards) do if UI.focus == "course" .. i then scrollTo = xs[i] + pw / 2 - G.w / 2 end end end
  scrollTo = U.clamp(scrollTo, 0, room)
  scroll = U.approach(scroll, scrollTo, 0.14, dt)
  G.set("#b98d3e"); lg.rectangle("fill", 0, 118, G.w, 4); G.set("#e8c77a"); lg.rectangle("fill", 0, 118, G.w, 1.4); G.set("#000000", 0.22); lg.rectangle("fill", 0, 122, G.w, 4)
  local names = { links = "Championship Links", expedition = "Expeditions, new ground every time", range = "Round the back" }
  local hot
  for i, c in ipairs(cards) do
    local cx = xs[i] - scroll
    if i == 1 or cards[i - 1].group ~= c.group then
      local s = names[c.group]
      local w = G.width(s, "italic", 16) + 28
      if cx + w > -40 and cx < G.w then G.card(cx, 104, w, 30, { r = 2, inset = 3, blur = 5, shadow = 0.3 }); G.text(s, cx + 14, 109, "italic", 16, G.c.ink) end
    end
    if cx > -pw - 40 and cx < G.w + 20 then
      local y = 160
      local on, v = UI.hit("course" .. i, cx, y, pw, Poster.h + 74, { main = Save.data.settings.last == c.id or i == 1 and not Save.data.settings.last })
      G.set("#d9cba0", 0.7); lg.setLineWidth(1); lg.line(cx + pw / 2, 122, cx + 12, y + 2 - v * 5); lg.line(cx + pw / 2, 122, cx + pw - 12, y + 2 - v * 5)
      Poster.draw(c, cx, y, v)
      plaque(c, cx, y + Poster.h + 84, pw)
      if v > 0.3 then hot = c end
      if on then
        Sfx.play("page")
        Save.data.settings.last = c.id
        go("play", { course = c, run = Save.data.runs[c.id] })
      end
    end
  end
  if room > 0 then                                          -- arrows at the edges, when there's more that way
    if scrollTo > 2 and UI.iconButton("left", "back", 26, 290, 19, { skip = true }) then scrollTo = scrollTo - G.w * 0.7 end
    if scrollTo < room - 2 and UI.iconButton("right", "arrow", G.w - 26, 290, 19, { skip = true }) then scrollTo = scrollTo + G.w * 0.7 end
  end

  -- a fact, pinned to the panelling
  factAt = factAt + dt
  if factAt > 14 then fact, factAt = Facts[love.math.random(#Facts)], 0 end
  local fw = math.min(760, G.w - 420)
  local size = #fact > 260 and 13 or #fact > 170 and 15 or 17
  local fh = G.wrapHeight(fact, "italic", size, fw - 60, 1.15)
  local ch = math.max(84, fh + 50)
  local fx, fy = G.w / 2 - fw / 2, 583 + math.max(0, (G.h - 592 - ch) / 2)
  local a = math.min(1, factAt * 2, (14 - factAt) * 2)
  G.card(fx, fy, fw, ch, { r = 2, inset = 5, blur = 8, shadow = 0.4 })
  G.set(G.c.brass); lg.circle("fill", fx + 14, fy + 14, 3.6); lg.circle("fill", fx + fw - 14, fy + 14, 3.6)
  G.text("GOFL FACT", G.w / 2, fy + 13, "caps", 13, G.c.cherry, { align = "center", track = 4 })
  G.text(fact, G.w / 2, fy + 32, "italic", size, G.c.ink, { align = "center", wrap = fw - 60, lead = 1.15, alpha = a })
end

function S.draw(dt)
  t = t + dt
  if title then
    if S.leaving then S.leaving = S.leaving + dt end
    drawTitle(dt)
    Poster.press(cards)
    if S.leaving and S.leaving > 0.35 and not S.sent then S.sent = true; go("club", {}) end
    return
  end
  S.sent = nil
  Poster.press(cards)
  clubhouse(dt)
end

return S
