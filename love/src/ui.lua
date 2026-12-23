-- Immediate-mode controls: every screen asks "was this clicked?" as it draws itself.
-- Works with a mouse, or with arrows and Enter (which is also how a gamepad gets about).
local G = require("src.gfx")
local U = require("src.util")
local Sfx = require("src.sfx")
local lg = love.graphics
local UI = { mx = 0, my = 0, ox = 0, oy = 0, nav = false, items = {}, state = {}, wheel = 0 }

function UI.begin(dt)
  UI.dt = dt
  local mx, my = G.mouse()
  if mx ~= UI.rawx or my ~= UI.rawy then if UI.rawx and U.len(mx - UI.rawx, my - UI.rawy) > 2 then UI.nav = false end UI.rawx, UI.rawy = mx, my end
  UI.mx, UI.my, UI.ox, UI.oy = mx, my, 0, 0
  UI.last, UI.items = UI.items, {}
  UI.muted, UI.clip, UI.cursor = false, nil, nil
end

function UI.finish()
  if UI.released then UI.active = nil end
  UI.pressed, UI.released, UI.wheel, UI.trigger, UI.right = false, false, 0, nil, false
  if UI.navKey then UI.move(UI.navKey); UI.navKey = nil end
  if UI.nav and #UI.items > 0 then
    local ok; for _, i in ipairs(UI.items) do if i.id == UI.focus then ok = true end end
    if not ok then
      local best = UI.items[1]
      for _, i in ipairs(UI.items) do if i.main then best = i end end
      UI.focus = best.id
    end
  end
  local c = UI.cursor or "arrow"
  if c ~= UI.shown then UI.shown = c; pcall(function() love.mouse.setCursor(love.mouse.getSystemCursor(c)) end) end
end

-- Arrow keys walk to the nearest control in that direction.
function UI.move(k)
  local cur
  for _, i in ipairs(UI.items) do if i.id == UI.focus then cur = i end end
  if not UI.nav or not cur then UI.nav = true; if not cur then UI.focus = nil end return end
  local dx, dy = k == "right" and 1 or k == "left" and -1 or 0, k == "down" and 1 or k == "up" and -1 or 0
  local best, score
  for _, i in ipairs(UI.items) do
    if i ~= cur then
      local ax = dx > 0 and i.x - (cur.x + cur.w) or dx < 0 and cur.x - (i.x + i.w) or dy > 0 and i.y - (cur.y + cur.h) or cur.y - (i.y + i.h)
      if ax > -6 then
        local cross = dx ~= 0 and math.max(0, math.max(i.y, cur.y) - math.min(i.y + i.h, cur.y + cur.h)) or dy ~= 0 and math.max(0, math.max(i.x, cur.x) - math.min(i.x + i.w, cur.x + cur.w)) or 0
        local mid = dx ~= 0 and math.abs(i.y + i.h / 2 - cur.y - cur.h / 2) or math.abs(i.x + i.w / 2 - cur.x - cur.w / 2)
        local s = math.max(0, ax) + cross * 4 + mid * 0.3
        if not score or s < score then best, score = i, s end
      end
    end
  end
  if best then UI.focus = best.id; Sfx.play("hover", 0.5) end
end
function UI.keypressed(k)
  if k == "up" or k == "down" or k == "left" or k == "right" then UI.navKey = k; return true end
  if (k == "return" or k == "kpenter") and UI.nav and UI.focus then UI.trigger = UI.focus; return true end
end

function UI.shift(x, y) UI.ox, UI.oy = UI.ox + x, UI.oy + y; lg.translate(x, y) end

-- The one primitive: returns clicked, how hovered (0–1, eased), held down.
function UI.hit(id, x, y, w, h, o)
  o = o or {}
  local sx, sy = x + UI.ox, y + UI.oy
  local c = UI.clip
  local over = not UI.muted and not o.disabled and UI.mx >= sx and UI.mx < sx + w and UI.my >= sy and UI.my < sy + h
  if c and (UI.mx < c[1] or UI.mx > c[1] + c[3] or UI.my < c[2] or UI.my > c[2] + c[4]) then over = false end
  local s = UI.state[id]
  if not s then s = { v = 0 }; UI.state[id] = s end
  if not UI.muted and not o.disabled and not o.skip then UI.items[#UI.items + 1] = { id = id, x = sx, y = sy, w = w, h = h, main = o.main } end
  local focus = UI.nav and UI.focus == id and not UI.muted
  local hot = over and not UI.nav or focus
  if hot and not s.hot and not o.quiet then Sfx.play("hover", 0.35) end
  s.hot = hot
  s.v = U.approach(s.v, hot and 1 or 0, 0.25, UI.dt)
  if s.v < 0.01 then s.v = 0 end
  if over and not o.plain then UI.cursor = "hand" end
  if UI.pressed and over then UI.active = id end
  local clicked = UI.released and UI.active == id and over or UI.trigger == id and not UI.muted
  return clicked, s.v, UI.active == id, over
end

local function label(s, x, y, w, h, font, size, color, o)
  local f = G.font(font, size)
  G.text(s, x, y + (h - f:getHeight()) / 2 + (font == "caps" and size * 0.1 or 0), font, size, color, o)
end
UI.label = label

-- kind: "enamel" (green plate), "red", "paper", "brass", "bare"
function UI.button(id, s, x, y, w, h, o)
  o = o or {}
  local clicked, v, held = UI.hit(id, x, y, w, h, o)
  local kind = o.kind or "enamel"
  local dy = held and 1.5 or -v * 1.5
  local size = o.size or 17
  local a = o.disabled and 0.45 or 1
  if kind == "bare" then
    label(s, x + w / 2, y + dy, w, h, o.font or "caps", size, U.mix(U.hex(o.color or G.c.ink), U.hex(o.hot or G.c.cherry), v), { align = "center", track = o.track or 1.5, alpha = a })
    if v > 0 then G.set(o.hot or G.c.cherry, v * 0.8); local tw = G.width(s, o.font or "caps", size, o.track or 1.5); lg.setLineWidth(1.5); lg.line(x + w / 2 - tw / 2 * v, y + h / 2 + size * 0.75 + dy, x + w / 2 + tw / 2 * v, y + h / 2 + size * 0.75 + dy) end
  else
    local fill = ({ enamel = "#24513a", red = "#8c2f2b", paper = "#f8f1df", brass = "#c79a48" })[kind]
    local ink = ({ enamel = "#f7efda", red = "#fbeedd", paper = "#2a251c", brass = "#2a1f0e" })[kind]
    local line = ({ enamel = "#c9a257", red = "#d8a869", paper = "#b9a679", brass = "#f0d594" })[kind]
    if not o.disabled then G.shadow(x, y, w, h, 5, 7 + v * 3, 0.3 + v * 0.08, 3 + v * 2) end
    G.set(U.shade(U.hex(fill), kind == "paper" and v * 0.5 or v * 0.12), a); lg.rectangle("fill", x, y + dy, w, h, 5, 5)
    if kind ~= "paper" then G.set("#ffffff", 0.07 * a); lg.rectangle("fill", x, y + dy, w, h * 0.48, 5, 5) end
    G.set(line, (0.75 + v * 0.25) * a); lg.setLineWidth(1.2); lg.rectangle("line", x + 3.5, y + 3.5 + dy, w - 7, h - 7, 3, 3)
    local tw = G.width(s, o.font or "caps", size, o.track or 1.2)
    local tx = x + w / 2
    if o.icon then
      G.icon(o.icon, x + w / 2 - tw / 2 - 5, y + h / 2 + dy, size * 0.5, o.iconColor or line, a); tx = tx + size * 0.5 + 2
    end
    label(s, tx, y + dy, w, h, o.font or "caps", size, ink, { align = "center", track = o.track or 1.2, alpha = a })
    if o.key then label(o.key, x + w - 12, y + dy, w, h, "italic", 13, ink, { align = "right", alpha = 0.6 * a }) end
  end
  if clicked and not o.mute then Sfx.play(o.sound or "click") end
  return clicked, v
end

function UI.iconButton(id, icon, x, y, r, o)
  o = o or {}
  local clicked, v, held = UI.hit(id, x - r, y - r, r * 2, r * 2, o)
  local dy = held and 1 or -v
  G.set(o.fill or "#24513a", (o.alpha or 1)); lg.circle("fill", x, y + dy, r, 32)
  G.set(o.line or "#c9a257", 0.6 + v * 0.4); lg.setLineWidth(1.2); lg.circle("line", x, y + dy, r - 2.5, 32)
  G.icon(icon, x, y + dy, r * 0.46, U.mix(U.hex(o.color or "#f7efda"), U.hex("#ffe2a0"), v))
  if clicked then Sfx.play("click") end
  return clicked, v
end

-- A switch, drawn as a ball that rolls between two ends of a brass slot.
function UI.toggle(id, on, x, y, o)
  local clicked, v = UI.hit(id, x, y, 54, 28, o)
  local s = UI.state[id]
  s.on = U.approach(s.on or (on and 1 or 0), on and 1 or 0, 0.25, UI.dt)
  G.set(U.mix(U.hex("#b8ab8a"), U.hex("#3f7a55"), s.on)); lg.rectangle("fill", x, y, 54, 28, 14)
  G.set("#000000", 0.14); lg.rectangle("line", x + 1, y + 1, 52, 26, 13)
  G.set("#1a130c", 0.25); lg.circle("fill", x + 14 + s.on * 26, y + 15.5, 11)
  G.set("#fffaf0"); lg.circle("fill", x + 14 + s.on * 26, y + 14, 10.5 + v * 0.8)
  G.set("#d8ceb4"); for k = 0, 4 do local a = k * 1.256 + s.on * 5; lg.circle("fill", x + 14 + s.on * 26 + math.cos(a) * 5, y + 14 + math.sin(a) * 5, 1.2) end
  if clicked then Sfx.play("click") end
  return clicked
end

function UI.slider(id, value, x, y, w, o)
  o = o or {}
  local lo, hi = o.lo or 0, o.hi or 1
  local clicked, v, held = UI.hit(id, x - 10, y - 14, w + 20, 28, o)
  if held then
    local q = U.clamp((UI.mx - UI.ox - x) / w, 0, 1)
    value = lo + q * (hi - lo)
    if o.step then value = U.snap(value, o.step) end
  end
  local u = (value - lo) / (hi - lo)
  G.set("#b9a679"); lg.rectangle("fill", x, y - 2, w, 4, 2); G.set("#3f7a55"); lg.rectangle("fill", x, y - 2, w * u, 4, 2)
  if o.step and (hi - lo) / o.step <= 12 then for k = 0, U.round((hi - lo) / o.step) do G.set("#8a7a54"); lg.rectangle("fill", x + k * o.step / (hi - lo) * w - 0.7, y + 5, 1.4, 4) end end
  G.set("#1a130c", 0.25); lg.circle("fill", x + w * u, y + 2, 10); G.set("#fffaf0"); lg.circle("fill", x + w * u, y, 9.5 + v); G.set("#c9a257"); lg.setLineWidth(1.4); lg.circle("line", x + w * u, y, 8 + v)
  return value, held
end

-- ‹ value ›
function UI.picker(id, s, x, y, w, o)
  o = o or {}
  local r = 0
  if UI.iconButton(id .. "<", "back", x + 15, y + 15, 14, o) then r = -1 end
  if UI.iconButton(id .. ">", "arrow", x + w - 15, y + 15, 14, o) then r = 1 end
  label(s, x + w / 2, y, w, 30, o.font or "body", o.size or 17, o.color or G.c.ink, { align = "center" })
  return r
end

-- Scrolling window: UI.scroll(id, x, y, w, h, contentHeight) … draw … UI.endScroll()
function UI.scroll(id, x, y, w, h, tall)
  id = "scroll:" .. id                                     -- a button may well have the same name
  local s = UI.state[id] or { y = 0, to = 0 }
  UI.state[id] = s
  local room = math.max(0, tall - h)
  local sx, sy = x + UI.ox, y + UI.oy
  local over = not UI.muted and UI.mx >= sx and UI.mx < sx + w + 14 and UI.my >= sy and UI.my < sy + h
  if over and UI.wheel ~= 0 then s.to = s.to - UI.wheel * 64 end
  if UI.nav and not UI.muted then                          -- keep the focused control in sight
    for _, i in ipairs(UI.last) do
      if i.id == UI.focus and i.x >= sx and i.x < sx + w and i.scroll == id then
        if i.y < sy + 10 then s.to = s.to - (sy + 10 - i.y) * 0.2 elseif i.y + i.h > sy + h - 10 then s.to = s.to + (i.y + i.h - sy - h + 10) * 0.2 end
      end
    end
  end
  if room > 0 then
    local th = math.max(40, h * h / tall)
    local ty = y + (h - th) * s.y / room
    local _, v, held = UI.hit(id .. "|bar", x + w + 2, y, 12, h, { skip = true, quiet = true })
    if held then s.to = U.clamp((UI.my - sy - th / 2) / (h - th), 0, 1) * room; s.y = s.to end
    G.set("#000000", 0.1); lg.rectangle("fill", x + w + 6, y, 4, h, 2); G.set(G.c.brass, 0.7 + v * 0.3); lg.rectangle("fill", x + w + 5, ty, 6, th, 3)
  end
  s.to = U.clamp(s.to, 0, room)
  s.y = U.approach(s.y, s.to, 0.22, UI.dt)
  lg.push("all")
  local px, py = lg.transformPoint(x, y)
  local qx, qy = lg.transformPoint(x + w, y + h)
  lg.setScissor(px, py, math.max(0, qx - px), math.max(0, qy - py))
  UI.stack = { UI.ox, UI.oy, UI.clip, id, #UI.items }
  UI.clip = { sx, sy, w, h }
  UI.ox, UI.oy = UI.ox + x, UI.oy + y - s.y
  lg.translate(x, y - s.y)
  return s.y
end
function UI.endScroll()
  local s = UI.stack
  UI.ox, UI.oy, UI.clip = s[1], s[2], s[3]
  for i = s[5] + 1, #UI.items do UI.items[i].scroll = s[4] end
  lg.pop()
end

-- Single-line text entry.
function UI.input(id, text, x, y, w, o)
  o = o or {}
  local clicked = UI.hit(id, x, y, w, 34, o)
  if clicked then UI.typing = id elseif UI.released and UI.typing == id and UI.active ~= id then UI.typing = nil end
  local on = UI.typing == id
  if on and UI.typed then
    for _, k in ipairs(UI.typed) do
      if k == "\b" then text = text:gsub("[%z\1-\127\194-\244][\128-\191]*$", "") elseif #text < (o.max or 28) then text = text .. k end
    end
  end
  if on then UI.typed = {} end
  G.set("#fffaf0"); lg.rectangle("fill", x, y, w, 34, 3); G.set(on and G.c.brass or G.c.line); lg.setLineWidth(on and 2 or 1.2); lg.rectangle("line", x, y, w, 34, 3)
  label(text .. (on and love.timer.getTime() % 1 < 0.5 and "|" or ""), x + 10, y, w, 34, "body", 17, G.c.ink)
  if text == "" and not on then label(o.hint or "", x + 10, y, w, 34, "italic", 16, G.c.soft) end
  return text
end
function UI.textinput(t) if UI.typing then UI.typed = UI.typed or {}; UI.typed[#UI.typed + 1] = t; return true end end

-- Little brass medal with a star count.
function UI.stars(n, x, y, size, color, align)
  local w = G.width(tostring(n), "caps", size) + size * 1.1
  if align == "right" then x = x - w elseif align == "center" then x = x - w / 2 end
  G.icon("star", x + size * 0.45, y + size * 0.5, size * 0.52, G.c.gold)
  G.text(tostring(n), x + size * 1.1, y, "caps", size, color or G.c.ink)
  return w
end

return UI
