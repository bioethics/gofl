local G = require("src.gfx")
local U = require("src.util")
local UI = require("src.ui")
local Save = require("src.save")
local Sfx = require("src.sfx")
local Paper = require("src.paper")
local lg = love.graphics
local S = {}
local armed = 0

local rows = {
  { "volume", "Volume", "Everything you can hear", "slider" },
  { "ambience", "Weather noise", "The wind, when there is some" },
  { "shake", "Screen shake", "For slams, explosions and other impacts" },
  { "zoom", "Camera pulls back", "Zooms out to keep a high ball and the ground both in view" },
  { "dayNight", "Day and night", "On the outdoor courses, the sun goes round" },
  { "fullscreen", "Full screen", "F11 does this too" },
  { "rules", "House rules", nil, "rules" },
}

-- Drawn as a card in the middle of whatever screen asked. True when closed.
function S.panel(dt)
  local s = Save.data.settings
  local W, H = 620, 566
  local x, y = G.w / 2 - W / 2, G.h / 2 - H / 2
  G.card(x, y, W, H, { r = 5, inset = 8, blur = 30, shadow = 0.5 })
  G.text("Settings", x + W / 2, y + 14, "script", 48, G.c.red, { align = "center" })
  G.rule(x + W / 2 - 90, y + 78, 180)
  local yy = y + 96
  for _, r in ipairs(rows) do
    local id, name, desc, kind = r[1], r[2], r[3], r[4]
    G.text(name, x + 40, yy, "title", 20, G.c.ink)
    if kind == "slider" then
      G.text(desc, x + 40, yy + 26, "italic", 13.5, G.c.soft)
      local v, held = UI.slider(id, s.volume, x + W - 230, yy + 22, 180, { lo = 0, hi = 1 })
      if v ~= s.volume then s.volume = v; s.sfx = v > 0; Sfx.apply(); if love.timer.getTime() - armed > 0.15 then armed = love.timer.getTime(); Sfx.play("bounce", 0.7) end end
    elseif kind == "rules" then
      local on = s.rules ~= "home"
      G.text(on and "Play on: a sunk ball carries on from that green while there are hits in the bag" or "Home rules: sinking any hole ends the round, with a bonus for hits to spare", x + 40, yy + 26, "italic", 13.5, G.c.soft, { wrap = W - 270, lead = 1.02 })
      if UI.button("rules", on and "PLAY ON" or "HOME RULES", x + W - 204, yy + 8, 158, 38, { kind = "paper", size = 15 }) then s.rules = on and "home" or "on" end
    else
      G.text(desc, x + 40, yy + 26, "italic", 13.5, G.c.soft)
      if UI.toggle(id, s[id], x + W - 100, yy + 8) then
        s[id] = not s[id]
        if id == "fullscreen" then require("src.app").fullscreen(s[id]) end
      end
    end
    yy = yy + 56
  end
  return UI.button("close", "DONE", x + W / 2 - 80, y + H - 60, 160, 42, { size = 17, main = true })
end

function S.enter() end
function S.leave() Save.write() end
function S.key(k) if k == "escape" then require("src.app").go("club"); return true end end
function S.draw(dt)
  Paper.room()
  if S.panel(dt) then require("src.app").go("club") end
end
return S
