-- Shared furniture for the clubhouse's back rooms.
local G = require("src.gfx")
local U = require("src.util")
local UI = require("src.ui")
local lg = love.graphics
local P = {}
local wall

function P.argyle(h)
  if not wall then
    local w, h = 144, 240
    wall = lg.newCanvas(w, h, { msaa = 4 })
    wall:setWrap("repeat", "repeat"); wall:setFilter("linear", "linear")
    lg.push("all"); lg.origin(); lg.setCanvas(wall); lg.setScissor()
    G.set("#1f4431"); lg.rectangle("fill", 0, 0, w, h)
    G.set("#1a3b2a"); lg.polygon("fill", w / 2, 0, w, h / 2, w / 2, h, 0, h / 2)
    G.set("#c9a257", 0.2); lg.setLineWidth(1.2)
    for _, o in ipairs({ -w / 2, w / 2 }) do lg.line(o, 0, o + w, h); lg.line(o + w, 0, o, h) end
    lg.pop()
  end
  lg.setColor(1, 1, 1)
  lg.draw(wall, lg.newQuad(0, 0, G.w, h or G.h, 144, 240), 0, 0)
end

function P.room() P.argyle() end

-- Header with a way back. Returns true when asked to leave.
function P.header(title, sub)
  P.argyle()
  G.set("#0c1a11", 0.22); lg.rectangle("fill", 0, 0, G.w, 92)
  G.set("#b98d3e"); lg.rectangle("fill", 0, 91, G.w, 3); G.set("#e8c77a"); lg.rectangle("fill", 0, 91, G.w, 1)
  local back = UI.iconButton("back", "back", 52, 46, 20)
  local w = G.width(title, "script", 54)
  G.text(title, 92, 6, "script", 54, "#0c1a11", { alpha = 0.5 }); G.text(title, 90, 3, "script", 54, "#f3d9a0")
  if sub then G.text(sub, 90 + w + 22, 38, "italic", 16, "#d9cba0") end
  UI.stars(require("src.save").data.stars, G.w - 40, 34, 22, "#f7efda", "right")
  return back
end

-- A row of tabs; returns the chosen one.
function P.tabs(id, names, at, x, y)
  for i, n in ipairs(names) do
    local w = G.width(n, "caps", 15, 1.5) + 36
    local on, v = UI.hit(id .. i, x, y, w, 36)
    local sel = i == at
    G.set(sel and G.c.cream or "#2f5a44", sel and 1 or 0.8 + v * 0.2); lg.polygon("fill", x + 6, y, x + w - 6, y, x + w, y + 36, x, y + 36)
    G.text(n, x + w / 2, y + 11, "caps", 15, sel and G.c.red or "#f0e5c8", { align = "center", track = 1.5 })
    if on then at = i; require("src.sfx").play("page") end
    x = x + w + 4
  end
  return at
end

return P
