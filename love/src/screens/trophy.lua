-- The trophy room: what you've done, the honours board, and what your stars will buy.
local G = require("src.gfx")
local U = require("src.util")
local UI = require("src.ui")
local A = require("src.achievements")
local B = require("src.balls")
local C = require("src.courses")
local Session = require("src.session")
local Save = require("src.save")
local Sfx = require("src.sfx")
local Paper = require("src.paper")
local lg = love.graphics
local S = { vignette = 0.3 }
local wipe

local function go(...) return require("src.app").go(...) end
function S.enter() wipe = 0 end
function S.leave() Save.write() end
function S.key(k) if k == "escape" then go("club"); return true end end

function S.draw(dt)
  if Paper.header("The Trophy Room", ("%d of %d achievements"):format(A.count(), #A.list)) then go("club") end
  local W = math.min(1200, G.w - 60)
  local x0, y0, h = G.w / 2 - W / 2, 116, G.h - 140
  local lw = 372
  -- records
  G.card(x0, y0, lw, h, { r = 4, inset = 7, blur = 20, shadow = 0.45 })
  local x, y = x0 + 28, y0 + 22
  G.text("For the record", x, y - 4, "script", 34, G.c.red)
  y = y + 48
  local st = Save.data.stats
  local half = (lw - 56) / 2
  for i, r in ipairs({ { "Holes sunk", U.commas(st.holesSunk) }, { "Courses", U.commas(st.coursesCompleted) }, { "Hits taken", U.commas(st.shots) }, { "Earned", "$" .. U.commas(st.earned) }, { "Furthest", U.commas(math.floor(st.longest / 10)) .. " yd" }, { "Balls bred", tostring(st.balls) } }) do
    local xx = x + ((i - 1) % 2) * (half + 8)
    G.text(r[1], xx, y, "body", 14.5, G.c.ink); G.text(r[2], xx + half - 8, y - 1, "bold", 15, G.c.moss, { align = "right" })
    G.set(G.c.line, 0.6); lg.setLineWidth(0.8); lg.line(xx, y + 23, xx + half - 8, y + 23)
    if i % 2 == 0 then y = y + 29 end
  end
  -- the honours board: best round per course
  y = y + 8
  G.text("COURSES", x, y, "caps", 13, G.c.brass, { track = 3 }); y = y + 21
  local col = half
  for i, c in ipairs(C.list) do
    local sc = Save.data.scores[c.id]
    local xx, yy = x + ((i - 1) % 2) * col, y + math.floor((i - 1) / 2) * 23
    if sc then G.icon(G.tiers[math.max(1, sc.tier)].icon, xx + 7, yy + 9, 7, G.tiers[math.max(1, sc.tier)].color) else G.set("#d3c6a4"); lg.circle("fill", xx + 7, yy + 10, 3) end
    G.text(c.name .. (sc and "  " .. sc.best or ""), xx + 20, yy, "body", 13.5, sc and G.c.ink or "#a3977a")
  end
  y = y + 7 * 23 + 14
  -- perks
  G.text("PRIVILEGES OF MEMBERSHIP", x, y, "caps", 13, G.c.brass, { track = 3 }); y = y + 22
  for _, p in ipairs(Session.perks) do
    local own = Save.data.perks[p.id]
    G.text(p.name, x, y, "title", 17, G.c.ink); G.text(p.desc, x, y + 21, "italic", 12, G.c.soft, { wrap = lw - 156, lead = 0.96 })
    if own then
      if UI.toggle("perk-" .. p.id, own == "on", x0 + lw - 86, y + 6) then Save.data.perks[p.id] = own == "on" and "off" or "on"; Save.write() end
    elseif UI.button("perk-" .. p.id, tostring(p.stars), x0 + lw - 96, y + 4, 68, 32, { kind = Save.data.stars >= p.stars and "red" or "paper", icon = "star", iconColor = G.c.gold, size = 15, disabled = Save.data.stars < p.stars, sound = "purchase" }) then
      Save.data.stars = Save.data.stars - p.stars; Save.data.perks[p.id] = "on"; Save.write()
    end
    y = y + 52
  end
  -- achievements
  local ax, aw = x0 + lw + 22, W - lw - 40
  local cols = aw > 760 and 3 or 2
  local cw = (aw - (cols - 1) * 10) / cols
  local rows = math.ceil(#A.list / cols)
  UI.scroll("ach", ax, y0, aw, h, rows * 88)
  for i, a in ipairs(A.list) do
    local xx, yy = ((i - 1) % cols) * (cw + 10), math.floor((i - 1) / cols) * 88
    local got = A.earned(a.id)
    UI.hit("ach" .. i, xx, yy, cw, 78, { quiet = true, plain = true })
    G.set(got and "#f4ecd8" or "#24483a"); lg.rectangle("fill", xx, yy, cw, 78, 4)
    G.set(got and G.c.line or "#5f7f6a", got and 1 or 0.6); lg.setLineWidth(1); lg.rectangle("line", xx + 4, yy + 4, cw - 8, 70, 3)
    G.icon(got and "ribbon" or "lock", xx + 28, yy + 38, got and 15 or 10, got and G.c.gold or "#6d8f7b")
    G.text(a.name, xx + 54, yy + 11, "title", 17, got and G.c.ink or "#d9cba0")
    G.text(a.desc, xx + 54, yy + 34, "italic", 12.5, got and G.c.soft or "#a9b89a", { wrap = cw - 74, lead = 1 })
    UI.stars("+" .. a.stars, xx + cw - 12, yy + 13, 14, got and G.c.ink or "#d9cba0", "right")
  end
  UI.endScroll()
  -- start again
  wipe = math.max(0, wipe - dt)
  if UI.button("wipe", wipe > 0 and "sure? this forgets everything" or "start over from nothing", x0 + lw / 2 - 130, y0 + h - 34, 260, 24, { kind = "bare", font = "italic", size = 13, track = 0, color = "#8a7f68", skip = true }) then
    if wipe > 0 then Save.reset(); Sfx.apply(); wipe = 0; go("club", { title = true }) else wipe = 4 end
  end
end

return S
