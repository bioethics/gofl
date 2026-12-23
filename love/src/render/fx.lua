-- Small paper confetti of all kinds: turf, spray, smoke, sparks, rising words.
local G = require("src.gfx")
local U = require("src.util")
local lg = love.graphics
local rnd = love.math.random
local F = {}
F.__index = F

function F.new() return setmetatable({ list = {}, words = {}, rings = {} }, F) end
function F:add(t) if #self.list < 900 then t.max = t.life; self.list[#self.list + 1] = t end end

function F:burst(n, x, y, o)
  for _ = 1, n do
    local a = (o.dir or 0) + (rnd() - 0.5) * (o.arc or math.pi * 2)
    local s = (o.speed or 3) * (0.35 + rnd() * 0.65)
    self:add { x = x + (rnd() - 0.5) * (o.spread or 0), y = y + (rnd() - 0.5) * (o.spreadY or 0), vx = math.cos(a) * s + (o.vx or 0), vy = math.sin(a) * s + (o.vy or 0),
      g = o.g or 0.15, drag = o.drag or 0.98, r = (o.r or 3) * (0.5 + rnd() * 0.7), life = (o.life or 40) * (0.6 + rnd() * 0.6), color = type(o.color) == "table" and type(o.color[1]) == "string" and U.pick(o.color, rnd) or o.color,
      shape = o.shape or "dot", a = rnd() * 6.28, spin = (rnd() - 0.5) * 0.4, grow = o.grow or -1, alpha = o.alpha or 1 }
  end
end
function F:ring(x, y, r, color, life) self.rings[#self.rings + 1] = { x = x, y = y, r = r, color = color, life = life or 24, max = life or 24 } end
function F:word(s, x, y, o) o = o or {}; self.words[#self.words + 1] = { s = s, x = x, y = y, life = o.life or 90, max = o.life or 90, size = o.size or 24, color = o.color or G.c.white, font = o.font or "script" } end

function F:tick()
  local l = self.list
  for i = #l, 1, -1 do
    local p = l[i]
    p.vx, p.vy = p.vx * p.drag, p.vy * p.drag + p.g
    p.x, p.y, p.a = p.x + p.vx, p.y + p.vy, p.a + p.spin
    p.life = p.life - 1
    if p.life <= 0 then l[i] = l[#l]; l[#l] = nil end
  end
  for i = #self.rings, 1, -1 do local r = self.rings[i]; r.life = r.life - 1; if r.life <= 0 then table.remove(self.rings, i) end end
  for i = #self.words, 1, -1 do local w = self.words[i]; w.life = w.life - 1; w.y = w.y - 0.7 * (w.life / w.max); if w.life <= 0 then table.remove(self.words, i) end end
end

function F:draw()
  for _, r in ipairs(self.rings) do
    local u = 1 - r.life / r.max
    G.set(r.color, 1 - u); lg.setLineWidth(5 * (1 - u) + 1); lg.circle("line", r.x, r.y, r.r * (1 - (1 - u) ^ 3), 48)
  end
  for _, p in ipairs(self.list) do
    local u = p.life / p.max
    G.set(p.color, p.alpha * math.min(1, u * 2))
    local r = p.grow < 0 and p.r * u ^ 0.5 or p.r * (1 + (1 - u) * p.grow)
    if p.shape == "dot" then lg.circle("fill", p.x, p.y, r)
    elseif p.shape == "line" then lg.setLineWidth(math.max(1, r * 0.5)); lg.line(p.x, p.y, p.x - p.vx * 2.2, p.y - p.vy * 2.2)
    else
      lg.push(); lg.translate(p.x, p.y); lg.rotate(p.a)
      if p.shape == "shard" then lg.polygon("fill", -r, r * 0.6, r, r * 0.3, -r * 0.1, -r) else lg.scale(1, math.abs(math.cos(p.a * 1.7)) + 0.1); lg.rectangle("fill", -r, -r * 0.6, r * 2, r * 1.2) end
      lg.pop()
    end
  end
end
function F:drawWords()
  for _, w in ipairs(self.words) do
    local u = w.life / w.max
    local pop = math.min(1, (1 - u) * 8)
    G.text(w.s, w.x + 1.5, w.y + 2, w.font, w.size, "#1a130c", { align = "center", alpha = math.min(1, u * 2.4) * 0.5 * pop })
    G.text(w.s, w.x, w.y, w.font, w.size, w.color, { align = "center", alpha = math.min(1, u * 2.4) * pop })
  end
end

return F
