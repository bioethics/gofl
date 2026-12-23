-- Everything that comes up on paper during play: the scorecard with the pro shop, the pause card,
-- the certificate at the end.
local G = require("src.gfx")
local U = require("src.util")
local UI = require("src.ui")
local Session = require("src.session")
local Save = require("src.save")
local Sfx = require("src.sfx")
local Facts = require("data.facts")
local lg = love.graphics
local M = {}

local heads = { out = { "Out of hits", "The ball is where you left it. It will be on the tee by morning." }, sunk = { "Well played", nil }, back = { "Where were we?", "Your bag is as you left it." } }

function M.newFact() Save.data.facts = (Save.data.facts * 31 + love.math.random(97)) % #Facts; return Facts[Save.data.facts + 1] end

local icons = { shots = { "tee", "#b8352c" }, slams = { "slam", "#2f5f7a" }, flaps = { "flap", "#5f8a4c" }, drive = { "club", "#8a5a2c" }, superSlam = { "superSlam", "#2f5f7a" }, superFlap = { "superFlap", "#5f8a4c" } }

local function item(s, it, x, y, w, h)
  local open, why = s:available(it)
  local cost = s:cost(it)
  local can = open and s.money >= cost
  local on, v, held = UI.hit("shop-" .. it.id, x, y, w, h, { quiet = not can })
  local a = open and 1 or 0.45
  local dy = held and can and 1 or -v * (can and 2 or 0)
  if can then G.shadow(x, y, w, h, 4, 7 + v * 5, 0.2 + v * 0.12, 3) end
  G.set(can and U.mix(U.hex("#fbf5e4"), U.hex("#ffffff"), v) or U.hex("#efe6cd")); lg.rectangle("fill", x, y + dy, w, h, 4)
  G.set(G.c.line, can and 1 or 0.6); lg.setLineWidth(1.1); lg.rectangle("line", x + 0.5, y + 0.5 + dy, w - 1, h - 1, 4)
  local ic = icons[it.id]
  G.set(ic[2], 0.14 * a); lg.circle("fill", x + 30, y + h / 2 + dy, 20)
  G.icon(open and ic[1] or "lock", x + 30, y + h / 2 + dy, open and 12 or 9, open and ic[2] or G.c.soft, a)
  G.text(it.name, x + 60, y + 9 + dy, "title", 19, G.c.ink, { alpha = a })
  G.text(open and it.blurb or why, x + 60, y + 34 + dy, "italic", 12.5, G.c.soft, { wrap = w - 148, lead = 0.98, alpha = open and 1 or 0.8 })
  -- how many you have
  local n = s.lv[it.id]
  local nx = x + 60 + G.width(it.name, "title", 19) + 10
  if it.max then for k = 1, it.max do G.set(k <= n and G.c.brass or "#d3c6a4", a); lg.circle("fill", nx + 4 + (k - 1) * 9, y + 21 + dy, 3) end
  elseif n > 0 then G.text("× " .. n, nx, y + 13 + dy, "body", 14, G.c.brass, { alpha = a }) end
  -- the price tag
  if open then
    local label = "$" .. U.commas(cost)
    local pw = math.max(50, G.width(label, "caps", 17) + 22)
    local px = x + w - pw - 10
    local on2 = s.sale and s.sale.id == it.id
    G.set(on2 and G.c.cherry or can and "#24513a" or "#b9ad8c"); lg.polygon("fill", px, y + h / 2 - 14 + dy, px + pw, y + h / 2 - 14 + dy, px + pw, y + h / 2 + 14 + dy, px, y + h / 2 + 14 + dy, px - 9, y + h / 2 + dy)
    G.set("#fbf5e4"); lg.circle("fill", px - 1, y + h / 2 + dy, 2.2)
    G.text(label, px + pw / 2 + 2, y + h / 2 - 9 + dy, "caps", 17, "#fbf5e4", { align = "center" })
    if on2 then G.text(math.floor(s.sale.off * 100 + 0.5) .. "% off", px + pw / 2, y + h / 2 - 34 + dy, "pencil", 19, G.c.cherry, { align = "center" }) end
    G.text(it.key, x + w - 8, y + h - 19 + dy, "italic", 12, G.c.soft, { align = "right", alpha = 0.7 })
  end
  if on then M.buy(s, it) end
end

function M.buy(s, it)
  if s:buy(it) then Sfx.play("purchase"); M.bump = 1 else Sfx.play("slamDenied") end
end

-- k: how far the sheet has slid in (0–1). Returns "next" when the player moves on.
function M.round(s, k, dt)
  local r = s.result
  local W, H = 940, 590
  local x, y = G.w / 2 - W / 2, G.h / 2 - H / 2 - 6 + (1 - k) * (G.h * 0.9)
  M.bump = math.max(0, (M.bump or 0) - dt * 3)
  G.card(x, y, W, H, { r = 5, inset = 8, blur = 30, shadow = 0.5 })
  local act
  -- left: the scorecard
  local L = 318
  G.set("#efe5c9"); lg.rectangle("fill", x + 14, y + 14, L, H - 28, 3)
  local cx = x + 14 + L / 2
  G.text(s.course.name:upper(), cx, y + 30, "caps", 13, G.c.brass, { align = "center", track = 3 })
  local head = heads[r.kind]
  G.text(r.kind == "sunk" and (r.sunk > 2 and "Splendid" or r.sunk == 2 and "Handsomely done" or "Well played") or head[1], cx, y + 44, "script", 42, G.c.red, { align = "center" })
  G.text("Round " .. s.round, cx, y + 98, "italic", 16, G.c.soft, { align = "center" })
  G.rule(x + 40, y + 126, L - 52)
  local ly = y + 140
  local shown = r.lines
  local from = math.max(1, #shown - 7)
  if from > 1 then G.text(("and %d more above"):format(from - 1), cx, ly, "italic", 13, G.c.soft, { align = "center" }); ly = ly + 22 end
  for i = from, #shown do
    local l = shown[i]
    G.text(l[1], x + 38, ly, "body", 17, G.c.ink)
    if l.first then G.icon("ruby", x + 38 + G.width(l[1], "body", 17) + 14, ly + 12, 6, G.c.ruby) end
    local amount = "$" .. U.commas(l[2])
    G.text(amount, x + L - 10, ly, "body", 17, G.c.moss, { align = "right" })
    local x1, x2 = x + 38 + G.width(l[1], "body", 17) + (l.first and 26 or 8), x + L - 18 - G.width(amount, "body", 17)
    G.set(G.c.line); for q = x1, x2, 6 do lg.circle("fill", q, ly + 17, 0.8) end
    if l.note then G.text(l.note, x + 52, ly + 20, "pencil", 17, G.c.cherry); ly = ly + 14 end
    ly = ly + 27
  end
  if #shown == 0 and head[2] then ly = ly + G.text(head[2], cx, ly, "italic", 15, G.c.soft, { align = "center", wrap = L - 60 }) + 8 end
  if r.total > 0 and #shown > 1 then
    G.set(G.c.line); lg.setLineWidth(1); lg.line(x + 38, ly + 2, x + L - 10, ly + 2)
    G.text("Round total", x + 38, ly + 8, "italic", 16, G.c.ink); G.text("$" .. U.commas(r.total), x + L - 10, ly + 8, "bold", 17, G.c.moss, { align = "right" })
  end
  if r.house then G.text("The halfway house is open.\nYou'll start from No. " .. s.half, cx, y + H - 222, "pencil", 21, G.c.moss, { align = "center" })
  elseif r.record and r.kind ~= "back" then G.text("furthest yet: " .. U.commas(math.floor(r.reach / 10)) .. " yd", cx, y + H - 196, "pencil", 21, G.c.cherry, { align = "center" }) end
  -- the purse
  local py = y + H - 164
  G.set("#24513a"); lg.rectangle("fill", x + 34, py, L - 40, 66, 4); G.set("#c9a257", 0.8); lg.setLineWidth(1); lg.rectangle("line", x + 37.5, py + 3.5, L - 47, 59, 3)
  G.text("IN THE PURSE", x + 52, py + 12, "caps", 12, "#d9cba0", { track = 2 })
  G.text("$" .. U.commas(s.money), x + 52, py + 25, "title", 30 + M.bump * 3, "#ffe2a0")
  if s.rubiesEver > 0 then G.icon("ruby", x + L - 52, py + 41, 10, "#e0436c"); G.text(tostring(s.rubies), x + L - 36, py + 25, "title", 28, "#ffd3dc") end
  if UI.button("next", r.kind == "back" and "TEE OFF" or "NEXT ROUND", x + 34, y + H - 84, L - 40, 50, { size = 20, key = "space", kind = "red", main = true, sound = "page" }) then act = "next" end

  -- right: the shop
  local sx, sw = x + L + 34, W - L - 54
  G.text("The Pro Shop", sx, y + 20, "script", 40, G.c.moss)
  G.text("open between rounds, and only then", sx + G.width("The Pro Shop", "script", 40) + 16, y + 42, "italic", 14, G.c.soft)
  local cw, ch, gap = (sw - 12) / 2, 78, 10
  for i, it in ipairs(Session.stock) do
    item(s, it, sx + (i > 3 and cw + 12 or 0), y + 78 + ((i - 1) % 3) * (ch + gap), cw, ch)
  end
  local ey = y + 78 + 3 * (ch + gap) + 4
  -- the ruby counter
  local e = s.exotic
  G.set("#6b1f38", 0.08); lg.rectangle("fill", sx, ey, sw, 70, 4); G.set(G.c.ruby, 0.4); lg.setLineWidth(1); lg.rectangle("line", sx + 0.5, ey + 0.5, sw - 1, 69, 4)
  if e then
    local q = Session.exotics[e.id]
    local can = s.rubies >= e.price
    G.icon(e.id, sx + 34, ey + 35, 15, G.c.red)
    G.text(q.name, sx + 66, ey + 12, "title", 20, G.c.ink); G.text(q.blurb .. ".", sx + 66, ey + 38, "italic", 13.5, G.c.soft)
    if UI.button("exotic", (e.price .. (e.price == 1 and " RUBY" or " RUBIES")), sx + sw - 136, ey + 16, 122, 38, { kind = can and "red" or "paper", disabled = not can, icon = "ruby", iconColor = "#ffb8c8", size = 15, sound = "purchase" }) then s:buyExotic() end
  else
    G.icon("ruby", sx + 34, ey + 35, 11, G.c.ruby, 0.7)
    local n = s.rubiesEver
    G.text(n == 0 and "The locked cabinet" or n < 3 and "The locked cabinet" or "Sold. Something else tomorrow, perhaps", sx + 62, ey + 13, "title", 19, G.c.ink, { alpha = 0.8 })
    G.text(n < 3 and "Sink a hole for the first time and it gives up a ruby. Bring three and we'll talk." or "The cabinet is restocked every round.", sx + 62, ey + 38, "italic", 13.5, G.c.soft)
  end
  -- clipping
  local fy = ey + 86
  local fh = y + H - 22 - fy
  local size = 16
  while G.wrapHeight(M.fact, "italic", size, sw - 40, 1.12) > fh - 34 and size > 10 do size = size - 0.5 end
  G.set(G.c.brass, 0.5); lg.setLineWidth(0.8); lg.line(sx, fy, sx + sw, fy); lg.line(sx, fy + 3, sx + sw, fy + 3)
  G.text("GOFL FACT", sx + sw / 2, fy + 13, "caps", 12, G.c.cherry, { align = "center", track = 4 })
  local th = G.wrapHeight(M.fact, "italic", size, sw - 40, 1.12)
  G.text(M.fact, sx + sw / 2, fy + 32 + math.max(0, (fh - 40 - th) / 2), "italic", size, G.c.ink, { align = "center", wrap = sw - 40, lead = 1.12 })
  return act
end

-- The certificate.
function M.finish(s, k, dt)
  local r = s.result
  local W, H = 700, 560
  local x, y = G.w / 2 - W / 2, G.h / 2 - H / 2 + (1 - k) * G.h * 0.9
  local act
  G.card(x, y, W, H, { r = 4, inset = 10, blur = 34, shadow = 0.55, line = G.c.brass, lineWidth = 2 })
  G.set(G.c.brass, 0.7); lg.setLineWidth(0.8); lg.rectangle("line", x + 16, y + 16, W - 32, H - 32, 2)
  for _, c in ipairs({ { x + 24, y + 24 }, { x + W - 24, y + 24 }, { x + 24, y + H - 24 }, { x + W - 24, y + H - 24 } }) do G.set(G.c.brass); G.lozenge(c[1], c[2], 6) end
  local cx = x + W / 2
  G.text("THE INTERNATIONAL GOFL FEDERATION", cx, y + 38, "caps", 13, G.c.brass, { align = "center", track = 4 })
  G.text("certifies, with something like enthusiasm, that you finished", cx, y + 62, "italic", 16, G.c.soft, { align = "center" })
  G.text(s.course.name, cx, y + 82, "script", 66, G.c.red, { align = "center" })
  local tier = G.tiers[r.tier]
  G.set(tier.color, 0.13); lg.circle("fill", cx, y + 240, 58)
  local pop = U.smooth(math.min(1, k)) 
  G.icon(tier.icon, cx, y + 240, 36 * pop, tier.color)
  G.text(tier.name, cx, y + 306, "title", 26, G.c.ink, { align = "center" })
  local over = s.round - s.course.par
  G.text(("in %d rounds, %s"):format(s.round, over == 0 and "exactly par" or over < 0 and (-over) .. " under par" or over .. " over par"), cx, y + 340, "body", 18, G.c.ink, { align = "center" })
  if not s.unranked then
    G.text(("%d of %d holes sunk  ·  $%s earned%s"):format((function() local n = 0; for _ in pairs(s.sunk) do n = n + 1 end return n end)(), s.holes, U.commas(s.earned), r.best and "  ·  your best yet" or ""), cx, y + 368, "italic", 15, G.c.soft, { align = "center" })
    G.rule(cx - 110, y + 402, 220)
    local str = "+" .. r.stars
    G.icon("star", cx - 26, y + 432, 14, G.c.gold); G.text(str, cx - 4, y + 416, "title", 28, G.c.ink)
  else G.text("Unranked, but we saw it.", cx, y + 368, "italic", 15, G.c.soft, { align = "center" }) end
  if r.tier < 3 then G.text(("Record form is %d rounds"):format(s.course.super), cx, y + 456, "pencil", 19, G.c.cherry, { align = "center" }) end
  if UI.button("again", "PLAY IT AGAIN", cx - 214, y + H - 74, 200, 46, { size = 17 }) then act = "again" end
  if UI.button("home", "CLUBHOUSE", cx + 14, y + H - 74, 200, 46, { size = 17, kind = "red", main = true }) then act = "home" end
  return act
end

function M.pause(s, k, dt, back)
  local ranked = not s.endless
  local W, H = 360, ranked and 398 or 292
  local x, y = G.w / 2 - W / 2, G.h / 2 - H / 2 + (1 - k) * 60
  local act
  G.card(x, y, W, H, { r = 5, inset = 8, blur = 30, shadow = 0.5 })
  local cx = x + W / 2
  G.text(s.course.name:upper(), cx, y + 26, "caps", 13, G.c.brass, { align = "center", track = 3 })
  G.text("Paused", cx, y + 38, "script", 48, G.c.red, { align = "center" })
  local yy = y + 110
  local function b(id, label, kind, sound) if UI.button(id, label, x + 40, yy, W - 80, 42, { kind = kind, size = 16, sound = sound, main = id == "resume" }) then act = id end yy = yy + 52 end
  b("resume", "CARRY ON")
  if ranked then b("walk", "WALK IN AND CASH UP", "paper"); b("restart", s.confirm and "SURE? CLICK AGAIN" or "START THE COURSE OVER", "paper") end
  b("settings", "SETTINGS", "paper"); b("home", back == "editor" and "BACK TO THE EDITOR" or back == "board" and "BACK TO THE DRAWING BOARD" or "BACK TO THE CLUBHOUSE", "paper", "page")
  return act
end

return M
