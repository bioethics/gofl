-- The ball cabinet, and the Stud Book.
local G = require("src.gfx")
local U = require("src.util")
local UI = require("src.ui")
local B = require("src.balls")
local A = require("src.achievements")
local C = require("src.courses")
local Save = require("src.save")
local Sfx = require("src.sfx")
local Paper = require("src.paper")
local Ball = require("src.render.ballart")
local lg = love.graphics
local S = { vignette = 0.3 }
local tab, look, t, sire, dam, litter, picking, sure, naming, chosen

local function go(...) return require("src.app").go(...) end
function S.enter(a)
  tab, t = a.tab or 1, 0
  look = B.selected()
  sire, dam, litter, picking, sure, naming, chosen = nil, nil, nil, "sire", nil, nil, nil
end
function S.leave() Save.write() end
function S.key(k) if k == "escape" then if naming then naming = nil else go("club") end return true end end

-- A wooden pigeonhole.
local function hole(x, y, w, h, v, sel)
  G.set("#3a2417"); lg.rectangle("fill", x, y, w, h, 3)
  G.set("#4b3021"); lg.rectangle("fill", x + 4, y + 7, w - 8, h - 11, 2)
  G.set("#000000", 0.28); lg.polygon("fill", x + 4, y + 7, x + w - 4, y + 7, x + w - 12, y + 18, x + 12, y + 18)
  if sel then G.set("#e8c77a", 0.10); lg.rectangle("fill", x + 4, y + 7, w - 8, h - 11, 2) end
  G.set(sel and "#e8c77a" or "#7d5536", sel and 1 or 0.6 + v * 0.4); lg.setLineWidth(sel and 2.4 or 1.4); lg.rectangle("line", x, y, w, h, 3)
end
local function size(b, max) return U.clamp(9 + b.radius * 2.6, 14, max or 46) end

-- One line per stat: a brass scale with a bob on it. compare draws the parent's mark faintly.
local function statRows(b, x, y, w, o)
  o = o or {}
  local lh = o.lh or 21
  for i, st in ipairs(B.stats) do
    local v = B.stat(b, st.key)
    local yy = y + (i - 1) * lh
    G.text(st.name, x, yy, "body", o.size or 14, G.c.ink)
    local bx, bw = x + (o.gap or 96), w - (o.gap or 96)
    local mid = bx + bw / 2
    local function at(q) return mid + U.clamp((q - 1) / 0.95, -1, 1) * bw / 2 end
    local cy = yy + lh * 0.5
    G.set("#d3c6a4"); lg.setLineWidth(1.4); lg.line(bx, cy, bx + bw, cy); G.set("#a89a74"); lg.line(mid, cy - 4, mid, cy + 4)
    if math.abs(v - 1) > 0.02 then
      G.set(v > 1 and "#5f8a4c" or "#b8553c"); lg.setLineWidth(4); lg.line(mid, cy, at(v), cy); lg.circle("fill", at(v), cy, 4.4)
    else G.set("#a89a74"); lg.circle("fill", mid, cy, 3) end
  end
  return y + #B.stats * lh
end
local function traits(b, x, y, w)
  for k, sp in pairs(B.specials) do
    if B.special(b, k) then
      G.set(G.c.brass, 0.16); lg.rectangle("fill", x, y, w, 38, 3)
      G.text(sp.name, x + 10, y + 2, "title", 16, G.c.red); G.text(sp.desc, x + 10, y + 19, "italic", 12.5, G.c.soft); y = y + 43
    end
  end
  return y
end

local function cabinet(dt)
  local x0, y0 = math.max(40, G.w / 2 - 580), 150
  local cw, ch, gap = 146, 148, 10
  local W = cw * 4 + gap * 3 + 32
  G.shadow(x0, y0, W, 540, 4, 24, 0.5, 8)
  G.set("#5b3b28"); lg.rectangle("fill", x0, y0, W, 540, 4); G.set("#7d5536"); lg.rectangle("fill", x0, y0, W, 5, 3)
  for i, b in ipairs(B.catalogue) do
    local x, y = x0 + 16 + ((i - 1) % 4) * (cw + gap), y0 + 18 + math.floor((i - 1) / 4) * (ch + gap)
    local own = B.owned(b)
    local on, v = UI.hit("ball" .. i, x, y, cw, ch, { main = i == 1 })
    hole(x, y, cw, ch, v, look == b)
    local r = size(b)
    G.set("#000000", 0.3); lg.ellipse("fill", x + cw / 2, y + ch - 36, r * 0.8, 5)
    Ball.draw(b, x + cw / 2, y + ch - 36 - r - v * 5, r, { turn = v * 0.5 + (look == b and t * 0.5 or 0), alpha = own and 1 or 0.4 })
    G.text(b.name, x + cw / 2, y + ch - 26, "body", 13, own and "#f3e6c4" or "#b8a57e", { align = "center" })
    if not own then
      if b.ach then G.icon("ribbon", x + 18, y + 26, 8, "#d9a441") end
      G.icon("star", x + cw - 40, y + 25, 7, G.c.gold); G.text(b.stars, x + cw - 30, y + 17, "caps", 15, "#f3e6c4")
    end
    if B.selected() == b then G.icon("flag", x + 18, y + 26, 9, "#e8553c") end
    if on then look = b; sure = nil; Sfx.play("click") end
  end
  -- the kennel
  local ky = y0 + 18 + 2 * (ch + gap) + 6
  G.text("FROM THE KENNEL", x0 + 18, ky, "caps", 13, "#e8c77a", { track = 3 })
  G.text(("%d of %d"):format(#Save.data.stud, B.kennelSize), x0 + W - 18, ky - 1, "italic", 14, "#d9cba0", { align = "right" })
  local kw = (W - 32 - gap * 3) / 4
  for i = 1, B.kennelSize do
    local b = Save.data.stud[i]
    local x, y = x0 + 16 + ((i - 1) % 4) * (kw + gap), ky + 24 + math.floor((i - 1) / 4) * 82
    local on, v = UI.hit("stud" .. i, x, y, kw, 74, { disabled = not b })
    hole(x, y, kw, 74, v, look == b and b)
    if b then
      local r = size(b, 18)
      Ball.draw(b, x + 28, y + 40, r, { turn = v + (look == b and t * 0.5 or 0) })
      G.text(b.name, x + 52, y + 22, "body", 12.5, "#f3e6c4", { wrap = kw - 58, lead = 0.96 })
      if B.selected() == b then G.icon("flag", x + kw - 14, y + 20, 7, "#e8553c") end
      if on then look = b; sure = nil; Sfx.play("click") end
    end
  end

  -- the label
  local x, w = x0 + W + 28, math.min(500, G.w - x0 - W - 68)
  local b = look
  G.card(x, y0, w, 540, { r = 4, inset = 7, blur = 22, shadow = 0.45 })
  local r = size(b, 44)
  G.set("#e3d5b0"); lg.circle("fill", x + 84, y0 + 84, 56); G.set(G.c.brass); lg.setLineWidth(1.4); lg.circle("line", x + 84, y0 + 84, 56)
  Ball.draw(b, x + 84, y0 + 84, r, { turn = t * 0.5 })
  local tw = w - 180
  if naming == b then b.name = UI.input("name", b.name, x + 156, y0 + 32, tw, { max = 22 })
  else
    local fs = 28
    while G.width(b.name, "title", fs) > tw do fs = fs - 1 end
    G.text(b.name, x + 156, y0 + 34, "title", fs, G.c.ink)
  end
  G.text(b.desc or "", x + 156, y0 + 72, "italic", 14.5, G.c.soft, { wrap = tw, lead = 1.05 })
  if b.bred then G.text("Generation " .. b.gen, x + 156, y0 + 112, "italic", 13, G.c.brass) end
  local yy = statRows(b, x + 28, y0 + 158, w - 56, { lh = 20, gap = 110 })
  yy = traits(b, x + 26, yy + 8, w - 52)
  local by = y0 + 540 - 62
  if B.owned(b) then
    local bw = (w - 60 - (b.bred and 2 or 1) * 8) / (b.bred and 3 or 2)
    local bagged = B.selected() == b
    if UI.button("use", bagged and "IN THE BAG" or "PUT IN THE BAG", x + 30, by, bw, 40, { size = b.bred and 13 or 15, kind = bagged and "paper" or "red", disabled = bagged }) then B.select(b) end
    if UI.button("range", "TRY ON THE RANGE", x + 38 + bw, by, bw, 40, { size = b.bred and 13 or 15, kind = "paper" }) then go("play", { course = C.range, ball = b, back = "balls" }) end
    if b.bred then
      if UI.button("free", sure and "REALLY?" or "LET GO", x + 46 + bw * 2, by, bw, 40, { size = 13, kind = "paper" }) then
        if sure then B.release(b); look, sure = B.selected(), nil; Sfx.play("lost") else sure = true end
      end
      if UI.button("rename", naming and "done" or "rename", x + w - 96, y0 + 110, 76, 24, { kind = "bare", font = "italic", size = 14, track = 0 }) then naming = not naming and b or nil; if naming then UI.typing = "name" else UI.typing = nil; Save.write() end end
    end
  else
    local can = Save.data.stars >= b.stars
    if b.ach then G.text("Or earn it: " .. A.by[b.ach].desc:gsub(" Earns.*", ""):gsub(" The Cube.*", ""), x + 30, by - 26, "italic", 13, G.c.soft, { wrap = w - 60 }) end
    local bw = (w - 68) / 2
    if UI.button("buy", "BUY FOR " .. b.stars, x + 30, by, bw, 40, { size = 15, kind = "red", icon = "star", iconColor = "#ffd77a", disabled = not can, sound = "purchase" }) then if B.buy(b) then B.select(b) end end
    if UI.button("range", "TRY ON THE RANGE", x + 38 + bw, by, bw, 40, { size = 15, kind = "paper" }) then go("play", { course = C.range, ball = b, back = "balls" }) end
  end
end

-- ── The Stud Book ───────────────────────────────────────────────────
local function parentCard(b, role, x, y, w, h)
  local mine = picking == role and not litter
  local on, v = UI.hit("slot-" .. role, x, y, w, h, { disabled = litter ~= nil })
  G.card(x, y, w, h, { r = 4, inset = 6, blur = 16, shadow = 0.4, line = mine and G.c.cherry or G.c.line, lineWidth = mine and 2 or 1.2 })
  G.text(role == "sire" and "SIRE" or "DAM", x + w / 2, y + 18, "caps", 13, G.c.brass, { align = "center", track = 4 })
  if b then
    Ball.draw(b, x + w / 2, y + 78, size(b, 34), { turn = t * 0.4 * (role == "sire" and 1 or -1) })
    local fs = 21; while G.width(b.name, "title", fs) > w - 30 do fs = fs - 1 end
    G.text(b.name, x + w / 2, y + 120, "title", fs, G.c.ink, { align = "center" })
    statRows(b, x + 18, y + 156, w - 36, { lh = 18.5, size = 12.5, gap = 82 })
  else
    G.set("#d3c6a4"); lg.setLineWidth(1.6); for k = 0, 15 do lg.arc("line", "open", x + w / 2, y + 78, 28, k * 0.3927, k * 0.3927 + 0.22, 4) end
    G.text(mine and "pick one from the shelf below" or "and the other", x + w / 2, y + 126, "italic", 15, G.c.soft, { align = "center", wrap = w - 40 })
  end
  if on then picking = role; Sfx.play("click") end
end

local function studbook(dt)
  local cx = G.w / 2
  local y0, h = 150, 404
  local pw = 234
  local full = #Save.data.stud >= B.kennelSize
  local mid = math.min(620, G.w - pw * 2 - 100)
  local X = cx - (pw * 2 + mid) / 2
  parentCard(sire, "sire", X, y0, pw, h); parentCard(dam, "dam", X + pw + mid, y0, pw, h)
  if not litter then
    G.text("The Stud Book", cx, y0 + 34, "script", 54, "#f3d9a0", { align = "center" })
    G.text("Two balls go in, three come out. Each youngster takes after one parent or the other, trait by trait, with a wobble, and now and then something neither of them had. You may keep one.", cx, y0 + 112, "italic", 16, "#e9dcb6", { align = "center", wrap = mid - 90, lead = 1.2 })
    local ok = sire and dam
    local msg = full and "The kennel is full. Let one go first." or ok and Save.data.stars < B.breedCost and "The stud fee is two stars." or ok and "" or "Choose a pair."
    G.text(msg, cx, y0 + 236, "pencil", 24, "#ffe2a0", { align = "center" })
    if UI.button("breed", "INTRODUCE THEM", cx - 130, y0 + 280, 260, 52, { size = 18, kind = "red", icon = "heart", disabled = not ok or full or Save.data.stars < B.breedCost, sound = "reward", main = true }) then
      Save.data.stars = Save.data.stars - B.breedCost
      litter = B.litter(sire, dam); chosen = nil; litter.t = 0
      Save.write()
    end
    G.text("stud fee", cx - 34, y0 + 348, "italic", 15, "#d9cba0", { align = "center" }); UI.stars(B.breedCost, cx + 6, y0 + 348, 17, "#f7efda")
  else
    litter.t = litter.t + dt
    local w = (mid - 40 - 20) / 3
    G.text("A fine litter", cx, y0 - 14, "script", 40, "#f3d9a0", { align = "center" })
    for i, b in ipairs(litter) do
      local x = cx - mid / 2 + 20 + (i - 1) * (w + 10)
      local k = U.smooth(U.clamp(litter.t * 2.4 - (i - 1) * 0.5, 0, 1))
      local y = y0 + 44 + (1 - k) * 60
      local on, v = UI.hit("pup" .. i, x, y, w, 320)
      G.card(x, y - v * 3, w, 320, { r = 4, inset = 4, blur = 14, shadow = 0.4 * k, line = chosen == i and G.c.cherry or G.c.line, lineWidth = chosen == i and 2.4 or 1.2, fill = b.mutant and "#f1ecd9" or nil })
      Ball.draw(b, x + w / 2, y + 40 - v * 3, size(b, 24) * k, { turn = t * 0.6 + i })
      G.text(b.name, x + w / 2, y + 70, "title", 14.5, G.c.ink, { align = "center", wrap = w - 14, lead = 1 })
      for q, st in ipairs(B.stats) do                      -- a tighter table: up or down against the average
        local val = B.stat(b, st.key)
        local yy = y + 108 + (q - 1) * 14.5
        G.text(st.name, x + 12, yy, "body", 11, G.c.soft)
        local n = U.clamp(U.round((val - 1) / st.pip), -5, 5)
        if n == 0 then G.set("#b7aa86"); lg.circle("fill", x + w - 44, yy + 8, 1.6) end
        for m = 1, math.abs(n) do G.set(n > 0 and "#5f8a4c" or "#b8553c"); local px = x + w - 44 + (n > 0 and 1 or -1) * m * 5.6; lg.polygon("fill", px - 2, yy + (n > 0 and 11 or 5), px + 2, yy + (n > 0 and 11 or 5), px, yy + (n > 0 and 5 or 11)) end
      end
      local yy = y + 286
      local names = {}
      for id, sp in pairs(B.specials) do if B.special(b, id) then names[#names + 1] = sp.name end end
      if #names > 0 then G.text(table.concat(names, ", "), x + w / 2, yy, "title", 14, G.c.red, { align = "center" }) elseif b.mutant then G.text("sport!", x + w / 2, yy - 3, "pencil", 19, G.c.cherry, { align = "center" }) end
      if on then chosen = i; Sfx.play("click") end
    end
    if UI.button("keep", "KEEP THIS ONE", cx - 176, y0 + 374, 200, 42, { size = 15, kind = "red", disabled = not chosen, sound = "reward", main = true }) then
      local b = litter[chosen]
      if B.keep(b) then
        A.fire("bred", {})
        look, litter, tab, sire, dam, picking = b, nil, 1, nil, nil, "sire"
        naming = b; UI.typing = "name"
        return
      end
    end
    if UI.button("none", "NONE OF THEM", cx + 34, y0 + 374, 142, 42, { size = 14, kind = "paper" }) then litter = nil end
  end
  -- the shelf
  local all = {}
  for _, b in ipairs(B.all()) do if B.owned(b) then all[#all + 1] = b end end
  local sy = G.h - 134
  local n = #all
  local cw = math.min(108, (G.w - 100) / n)
  G.set("#5b3b28"); lg.rectangle("fill", 0, sy + 92, G.w, 42); G.set("#8a6040"); lg.rectangle("fill", 0, sy + 92, G.w, 5); G.set("#000000", 0.2); lg.rectangle("fill", 0, sy + 97, G.w, 4)
  for i, b in ipairs(all) do
    local x = cx - n * cw / 2 + (i - 1) * cw
    local on, v = UI.hit("shelf" .. i, x, sy, cw, 126, { disabled = litter ~= nil })
    local r = size(b, 30)
    local used = b == sire or b == dam
    Ball.draw(b, x + cw / 2, sy + 92 - r - v * 7, r, { turn = v * 0.7, alpha = (litter or used) and 0.45 or 1 })
    local fs = 13; while G.width(b.name, "body", fs) > cw - 4 and fs > 9 do fs = fs - 0.5 end
    G.text(b.name, x + cw / 2, sy + 103, "body", fs, "#f3e6c4", { align = "center" })
    if on and not used then
      if picking == "sire" then sire, picking = b, dam and "sire" or "dam" else dam, picking = b, sire and "dam" or "sire" end
      if sire and not dam then picking = "dam" elseif dam and not sire then picking = "sire" end
      Sfx.play("click")
    end
  end
end

function S.draw(dt)
  t = t + dt
  if Paper.header(tab == 1 and "The Ball Cabinet" or "The Stud Book", tab == 1 and "one goes in the bag; the rest watch" or nil) then go("club") end
  local x0 = math.max(40, G.w / 2 - 580)
  local was = tab
  tab = Paper.tabs("ballstab", { "CABINET", "STUD BOOK" }, tab, x0, 106)
  if was ~= tab then naming = nil; UI.typing = nil end
  if tab == 1 then cabinet(dt) else studbook(dt) end
end

return S
