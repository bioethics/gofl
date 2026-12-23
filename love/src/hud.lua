-- What's shown over the course while you play.
local G = require("src.gfx")
local U = require("src.util")
local T = require("src.tuning")
local UI = require("src.ui")
local Session = require("src.session")
local lg = love.graphics
local H = {}

local function pips(x, y, icon, n, of, color, name, cool, dim)
  G.text(name, x, y - 9, "caps", 13, G.c.soft, { track = 1.2 })
  local x0 = x + 68
  local step = of > 10 and math.max(6, 188 / of) or 21
  if of == 0 then G.text("none yet", x0 - 4, y - 9, "italic", 13, "#a3977a") return 60 end
  if of > 30 then G.icon(icon, x0 + 2, y, 8, color); G.text("× " .. n, x0 + 16, y - 10, "caps", 16, G.c.ink) return 60 end
  for i = 1, of do
    local on = i <= n
    G.icon(icon, x0 + (i - 1) * step, y, 8.6, on and color or "#cdbf9c", on and (dim or 1) or 1)
  end
  if cool and cool > 0 then G.set(G.c.brass); lg.rectangle("fill", x0 - 6, y + 11, 100 * cool, 2, 1) end
  return (of - 1) * step
end

-- Top-left: a scorecard with what's left in the bag.
function H.bag(s)
  local w = s.world
  local kit, lv = w.kit, s.lv
  local rows = 1 + (lv.slams > 0 and 1 or 0) + (lv.flaps > 0 and 1 or 0)
  local width = 164
  for _, n in ipairs({ math.max(kit.shots, lv.shots), lv.slams, lv.flaps }) do
    if n <= 30 then width = math.max(width, 106 + math.min(200, n * 21)) end
  end
  local h = 22 + rows * 27
  G.card(16, 14, width, h, { r = 4, inset = 4, blur = 10, shadow = 0.28 })
  local y = 14 + 25
  pips(32, y, "tee", kit.shots, math.max(kit.shots, lv.shots), G.c.cherry, "HITS")
  if lv.slams > 0 then y = y + 27; pips(32, y, "slam", kit.slamsLeft, lv.slams, "#2f5f7a", "SLAMS", w.slamT / T.slamCooldown, w.slamT > 0 and 0.5) end
  if lv.flaps > 0 then y = y + 27; pips(32, y, "flap", kit.flapsLeft, lv.flaps, "#5f8a4c", "FLAPS", w.flapT / T.flapCooldown, w.flapT > 0 and 0.5) end
  -- how much super flap is left in the wing
  if lv.superFlap > 0 and not w.ball.resting then
    local m = w:superFlapMax()
    local u = U.clamp((w.flapPool or 0) / m, 0, 1)
    G.set("#1a130c", 0.35); lg.rectangle("fill", 18, 14 + h + 8, width - 4, 7, 3.5); G.set("#8fd06a"); lg.rectangle("fill", 18, 14 + h + 8, (width - 4) * u, 7, 3.5)
  end
end

function H.purse(s, shown)
  if s.endless then return end
  local money = "$" .. U.commas(math.floor(shown + 0.5))
  local mw = G.width(money, "title", 30)
  local rw = s.rubiesEver > 0 and G.width(tostring(s.rubies), "title", 24) + 34 or 0
  local w = math.max(150, mw + rw + 40)
  local x = G.w - 16 - w
  G.card(x, 14, w, 74, { r = 4, inset = 4, blur = 10, shadow = 0.28 })
  G.text("ROUND " .. s.round, x + w / 2, 23, "caps", 13, G.c.soft, { align = "center", track = 2 })
  local x0 = x + (w - mw - rw) / 2
  G.text(money, x0, 40, "title", 30, G.c.moss)
  if rw > 0 then G.icon("ruby", x0 + mw + 22, 60, 8, G.c.ruby); G.text(tostring(s.rubies), x0 + mw + 34, 45, "title", 24, G.c.ruby) end
end

-- Next flag: number, distance, and what it would pay right now.
function H.next(s)
  local w = s.world
  local x = w.ball.x
  local best
  for _, c in ipairs(w.cups) do
    if not c.lid and (c.x > x - 30 or w.level.vertical) and (not best or c.x < best.x) then best = c end
  end
  if not best then return end
  local d = w.level.vertical and math.max(0, (x and w.ball.y - best.y) / T.yard) or math.abs(best.x - x) / T.yard
  local s1 = "No. " .. best.i
  local s2 = s.endless and U.commas(U.round(d)) .. " yd" or ("%s yd%s  ·  pays $%s"):format(U.commas(U.round(d)), w.level.vertical and " up" or "", U.commas(s:worth(best.i)))
  local w1, w2 = G.width(s1, "script", 27), G.width(s2, "body", 15)
  local tw = w1 + w2 + 14
  local x0 = G.w / 2 - tw / 2
  G.set("#14261b", 0.74); lg.rectangle("fill", x0 - 18, 16, tw + 36, 36, 18)
  G.set("#c9a257", 0.8); lg.setLineWidth(1); lg.rectangle("line", x0 - 15, 19, tw + 30, 30, 15)
  G.text(s1, x0, 15, "script", 27, "#ffe2a0")
  G.text(s2, x0 + w1 + 14, 24, "body", 15, "#f7efda")
end

-- Along the bottom: the whole course as a yardage strip.
function H.strip(s)
  local w = s.world
  if w.level.vertical then return end
  local x0, x1, y = 60, G.w - 60, G.h - 24
  local L = w.width
  local function at(x) return x0 + U.clamp(x / L, 0, 1) * (x1 - x0) end
  G.set("#14261b", 0.62); lg.rectangle("fill", x0 - 22, y - 13, x1 - x0 + 44, 26, 13)
  G.set("#c9a257", 0.8); lg.setLineWidth(1.4); lg.line(x0, y + 4, x1, y + 4)
  for _, l in ipairs(w.liquids) do
    G.set(({ water = "#5fb0c0", sand = "#e3cb90", lava = "#ff7a3a", void = "#8a5fd0", ink = "#0c0a0a" })[l.type]); lg.setLineWidth(3); lg.line(at(l.x1), y + 4, math.max(at(l.x1) + 2, at(l.x2)), y + 4)
  end
  if not s.endless and s.furthest > 0 then
    G.set("#d8483a", 0.9); lg.setLineWidth(1.4); lg.line(at(s.furthest), y - 6, at(s.furthest), y + 8)
  end
  for _, c in ipairs(w.cups) do
    local x = at(c.x)
    G.set("#f7efda"); lg.setLineWidth(1.2); lg.line(x, y + 4, x, y - 8)
    G.set(c.lid and "#8d8670" or s.sunk[c.i] and "#7fc08a" or "#e0503c"); lg.polygon("fill", x, y - 9, x + 8, y - 6, x, y - 3)
    if c == w.house then G.set(s.camp and "#ffd88a" or "#b9b29a"); lg.rectangle("fill", x - 12, y - 2, 8, 6); lg.polygon("fill", x - 14, y - 2, x - 2, y - 2, x - 8, y - 8) end
  end
  local bx = at(w.vehicle and w.vehicle.x or w.ball.x)
  G.set("#14261b"); lg.circle("fill", bx, y + 4, 6.5); G.set("#fffaf0"); lg.circle("fill", bx, y + 4, 4.8)
end

-- On a tall course the strip stands up.
function H.ladder(s)
  local w = s.world
  if not w.level.vertical then return end
  local x, y0, y1 = G.w - 36, 172, G.h - 60
  local top, bottom = w.cups[1].y, w.geo.teeY
  local function at(y) return U.lerp(y1, y0, U.clamp((bottom - y) / (bottom - top), 0, 1)) end
  G.set("#14261b", 0.62); lg.rectangle("fill", x - 13, y0 - 26, 26, y1 - y0 + 46, 13)
  G.set("#c9a257", 0.8); lg.setLineWidth(1.4); lg.line(x, y0, x, y1)
  for k = 1, math.floor((bottom - top) / Session.rung) do local y = at(bottom - k * Session.rung); G.set(k <= s.passed and "#7fc08a" or "#f7efda"); lg.line(x - 5, y, x + 5, y) end
  G.set("#e0503c"); lg.polygon("fill", x, y0 - 14, x + 10, y0 - 9, x, y0 - 4); G.set("#f7efda"); lg.line(x, y0 - 15, x, y0)
  G.set("#14261b"); lg.circle("fill", x, at(w.ball.y), 7); G.set("#fffaf0"); lg.circle("fill", x, at(w.ball.y), 5)
end

-- Sale items that need a launch pad: only offered while the ball is on the tee.
function H.cargo(s)
  local y = G.h - 96
  local r
  if s.world.state ~= "play" or s.world.vehicle or not s.world.ball.resting or s.result or (s.strokes > 0 and not s.endless) then return end
  for _, k in ipairs({ "glider", "missile" }) do
    if s.cargo[k] > 0 then
      local on, v = UI.hit("cargo-" .. k, 16, y, 176, 42)
      G.card(16, y - v * 2, 176, 42, { r = 4, inset = 3, blur = 9, shadow = 0.3 })
      G.icon(k, 40, y + 21 - v * 2, 11, G.c.red)
      G.text(k == "missile" and "Missile" or "Glider", 60, y + 9 - v * 2, "title", 19, G.c.ink)
      G.text((k == "missile" and "M" or "G") .. "  ×" .. s.cargo[k], 180, y + 13 - v * 2, "italic", 13, G.c.soft, { align = "right" })
      if on then r = k end
      y = y - 50
    end
  end
  return r
end

return H
