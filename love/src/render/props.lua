-- Every object in the catalogue, drawn flat with one light from the upper left.
-- Also used by the editor's palette and the Driving Range signs.
local G = require("src.gfx")
local U = require("src.util")
local Backdrop = require("src.render.backdrop")
local lg = love.graphics
local floor, sin, cos, max, min, abs, pi = math.floor, math.sin, math.cos, math.max, math.min, math.abs, math.pi
local hash, shade, mix, hex = U.hash, U.shade, U.mix, U.hex
local P = {}

local WOOD, BRICK, STONE, SAND, STEEL, BRASS, CREAM, RED, GREEN = hex("#a9794a"), hex("#a5523c"), hex("#a39d8c"), hex("#d3a768"), hex("#5f7480"), hex("#c99c46"), hex("#f4ecd8"), hex("#b8352c"), hex("#3f7a47")
local INK = hex("#2a221c")

local function plate(w, h, c, r)                       -- a lit slab about the origin
  G.set(shade(c, -0.34)); lg.rectangle("fill", -w / 2, -h / 2, w, h, r or 2)
  G.set(c); lg.rectangle("fill", -w / 2, -h / 2, w - 1.5, h - 2.5, r or 2)
  G.set(shade(c, 0.32)); lg.rectangle("fill", -w / 2 + 1, -h / 2, w - 3, min(2.5, h * 0.25), 1)
end

-- Rock-like outlines: fill, then edges lit by which way they face.
local tris = {}
local function rock(o, c, spec)
  local k = o.def.id .. "/" .. o.scale
  local v = o.verts
  if not tris[k] then local ok, r = pcall(love.math.triangulate, v); tris[k] = ok and r or {} end
  G.set(c)
  for _, tr in ipairs(tris[k]) do lg.polygon("fill", tr) end
  local n = #v
  -- inner facets: chords from the middle of the shape, half of them shaded
  local cx, cy = 0, 0
  for i = 1, n, 2 do cx, cy = cx + v[i], cy + v[i + 1] end
  cx, cy = cx / (n / 2), cy / (n / 2)
  local area = 0
  for i = 1, n, 2 do local j = i + 2 > n and 1 or i + 2; area = area + v[i] * v[j + 1] - v[j] * v[i + 1] end
  local sgn = area >= 0 and 1 or -1
  local lx, ly = cos(-2.2 - o.a), sin(-2.2 - o.a)      -- the light stays put while the rock turns
  local wide = U.clamp(o.R * 0.07, 2.2, 9)
  lg.setLineWidth(wide)
  lg.setLineJoin("none")
  for i = 1, n, 2 do
    local j = i + 2 > n and 1 or i + 2
    local dx, dy = v[j] - v[i], v[j + 1] - v[i + 1]
    local l = max(0.01, U.len(dx, dy))
    local nx, ny = dy / l * sgn, -dx / l * sgn
    local q = nx * lx + ny * ly
    G.set(shade(c, q > 0 and q * (spec or 0.32) or q * 0.42))
    local ox, oy = nx * wide * 0.46, ny * wide * 0.46
    lg.line(v[i] - ox, v[i + 1] - oy, v[j] - ox, v[j + 1] - oy)
  end
  lg.setLineJoin("miter")
  G.set(shade(c, -0.2))
  for k2 = 1, floor(U.clamp(o.R / 18, 2, 9)) do        -- pits
    local i = floor(hash(k2, #v) * (n / 2)) * 2 + 1
    local u = 0.25 + hash(k2, 7) * 0.45
    lg.ellipse("fill", U.lerp(cx, v[i], u), U.lerp(cy, v[i + 1], u), 1.6 + hash(k2, 8) * o.R * 0.035, 1.2 + hash(k2, 9) * o.R * 0.02)
  end
end

local D = {}

-- The humble cube takes its material from where it finds itself.
local masonry = { mesas = "#c9935c", domes = "#a85a3c", vault = "#c9a45a", cavern = "#7a6450", ruin = "#6a5148", coils = "#4c5c7c", wall = "#8a83ac", alps = "#8d999c", charts = "#d8c9a0", concrete = "#d9cfb6" }
D["block"] = function(o, t, world, pal)
  local w, h, c = o.w, o.h, GREEN
  local m = pal and masonry[pal.scene]
  if m then
    c = hex(m); plate(w, h, c, 3)
    lg.setLineWidth(1.6); G.set(shade(c, -0.22)); lg.rectangle("line", -w / 2 + w * 0.14, -h / 2 + h * 0.14, w * 0.72, h * 0.72, 2)
    G.set(shade(c, 0.22)); lg.line(-w / 2 + w * 0.14 + 1.5, h / 2 - h * 0.14 + 1.5, w / 2 - w * 0.14 + 1.5, h / 2 - h * 0.14 + 1.5, w / 2 - w * 0.14 + 1.5, -h / 2 + h * 0.14 + 1.5)
    G.set(shade(c, -0.16)); G.lozenge(0, 0, min(w, h) * 0.17)
    return
  end
  if min(w, h) / max(w, h) > 0.6 and Backdrop.topiary(pal and pal.scene, w, h, floor((o.x or 0) / 40)) then return end
  G.set(shade(c, -0.35)); lg.rectangle("fill", -w / 2, -h / 2, w, h, 7)
  local n = max(2, floor(w / 13))
  for i = 0, n do local x = -w / 2 + 6 + i * (w - 12) / n; G.set(shade(c, -0.35)); lg.circle("fill", x, h / 2 - 4, 6.5); lg.circle("fill", x, -h / 2 + 5, 6.5) end
  G.set(c); lg.rectangle("fill", -w / 2 + 2, -h / 2 + 1, w - 9, h - 9, 6)
  for i = 0, n do local x = -w / 2 + 6 + i * (w - 16) / n; lg.circle("fill", x, -h / 2 + 5, 6) end
  for i = 1, floor(w * h / 330) do
    G.set(shade(c, hash(i, 3) < 0.55 and 0.18 or -0.16))
    lg.circle("fill", (hash(i, 1) - 0.5) * (w - 18), (hash(i, 2) - 0.5) * (h - 16), 1.8 + hash(i, 4) * 1.6)
  end
end
D["plank"] = function(o)
  plate(o.w, o.h, WOOD, 2)
  G.set(shade(WOOD, -0.2)); lg.setLineWidth(1)
  for k = 1, max(1, floor(o.h / 9)) do local y = -o.h / 2 + k * o.h / (max(1, floor(o.h / 9)) + 1); lg.line(-o.w / 2 + 4, y, o.w / 2 - 6, y) end
  G.set(BRASS); for _, s in ipairs({ -1, 1 }) do lg.circle("fill", s * (o.w / 2 - 7), 0, 2) end
end
D["wall"] = function(o)
  local w, h = o.w, o.h
  G.set(shade(BRICK, -0.45)); lg.rectangle("fill", -w / 2, -h / 2, w, h, 1)
  local bh = 8
  for r = 0, floor(h / bh) - 1 do
    local off, x = (r % 2) * 9, -w / 2
    while x < w / 2 do
      local x2 = min(w / 2, x + (x == -w / 2 and 18 - off or 18))
      if x2 - x > 2 then G.set(shade(BRICK, (hash(r * 7 + x, 2) - 0.5) * 0.3)); lg.rectangle("fill", x + 0.8, -h / 2 + r * bh + 0.8, x2 - x - 1.6, bh - 1.6) end
      x = x2
    end
  end
  G.set(shade(STONE, 0.2)); lg.rectangle("fill", -w / 2 - 2, -h / 2 - 1, w + 4, 5, 1)
end
D["tower"] = function(o)
  local w, h = o.w, o.h
  plate(w, h, STONE, 2)
  for r = 0, floor(h / 20) - 1 do
    for k = 0, 1 do
      G.set(shade(STONE, (hash(r * 3 + k, 4) - 0.6) * 0.3)); lg.rectangle("fill", -w / 2 + 2 + (k * w / 2) + (r % 2) * 5 - (r % 2) * k * 10, -h / 2 + 11 + r * 20, w / 2 - 4, 17, 2)
    end
  end
  G.set(shade(STONE, 0.28)); lg.rectangle("fill", -w / 2 - 4, -h / 2 - 1, w + 8, 9, 2)
end
D["sandbox"] = function(o)
  plate(o.w, o.h, SAND, 4)
  for k = 1, floor(o.h / 12) do
    G.set(shade(SAND, k % 2 == 0 and -0.1 or 0.1)); local y = -o.h / 2 + k * 12
    if y < o.h / 2 - 6 then lg.rectangle("fill", -o.w / 2 + 3, y, o.w - 8, 4 + hash(k, 2) * 3, 2) end
  end
end
D["ice-shelf"] = function(o)
  plate(o.w, o.h, hex("#a9dcea"), 2)
  G.set("#e6f8fc"); for i = 0, floor(o.w / 26) - 1 do local x = -o.w / 2 + 12 + i * 26; lg.polygon("fill", x, o.h / 2 - 2, x + 9, o.h / 2 - 2, x + 4, o.h / 2 + 6 + hash(i, 2) * 12) end
end
D["glass"] = function(o)
  G.set("#bfe6ea", 0.42); lg.rectangle("fill", -o.w / 2, -o.h / 2, o.w, o.h, 1)
  G.set("#ffffff", 0.75); lg.setLineWidth(1.4); lg.rectangle("line", -o.w / 2 + 0.7, -o.h / 2 + 0.7, o.w - 1.4, o.h - 1.4)
  lg.line(-o.w / 2 + 2, -o.h * 0.1, o.w / 2 - 2, -o.h * 0.22); lg.line(-o.w / 2 + 2, o.h * 0.05, o.w / 2 - 2, -o.h * 0.07)
  G.set(BRASS); lg.rectangle("fill", -o.w / 2 - 3, -o.h / 2 - 3, o.w + 6, 5, 1); lg.rectangle("fill", -o.w / 2 - 3, o.h / 2 - 2, o.w + 6, 5, 1)
end
D["girder"] = function(o)
  local w, h, flip = o.w, o.h, o.h > o.w
  if flip then lg.push(); lg.rotate(pi / 2); w, h = h, w end
  plate(w, h, STEEL, 1)
  G.set(shade(STEEL, -0.28)); lg.rectangle("fill", -w / 2 + 2, -h / 2 + h * 0.28, w - 4, h * 0.44)
  G.set(shade(STEEL, 0.12)); lg.setLineWidth(1.6)
  local n = max(1, floor(w / 26))
  for i = 0, n - 1 do local x = -w / 2 + (i + 0.5) * w / n; lg.line(x - 6, h * 0.2, x, -h * 0.2, x + 6, h * 0.2) end
  G.set(shade(STEEL, 0.35)); for i = 0, n do local x = -w / 2 + 4 + i * (w - 8) / n; lg.circle("fill", x, -h / 2 + 2.6, 1.3); lg.circle("fill", x, h / 2 - 3.4, 1.3) end
  if flip then lg.pop() end
end

D["bumper"] = function(o, t, w)
  local age = o.hit and w and (w.ticks - o.hit) or 99
  local k = age < 14 and 1 + sin(age / 14 * pi) * 0.22 or 1
  local r = o.r * k
  if age < 20 then G.set("#fff3c8", 0.5 * (1 - age / 20)); lg.circle("fill", 0, 0, r + 14) end
  G.set(shade(RED, -0.4)); lg.circle("fill", 0, 1.5, r); G.set(RED); lg.circle("fill", 0, 0, r - 0.5)
  G.set(CREAM); lg.circle("fill", 0, 0, r * 0.72); G.set(RED); lg.circle("fill", 0, 0, r * 0.52)
  G.set(CREAM); G.icons.star(0, 0, r * 0.38)
  G.set("#ffffff", 0.35); lg.arc("fill", "closed", 0, 0, r * 0.95, pi * 1.12, pi * 1.62, 20)
  G.set(BRASS); lg.setLineWidth(max(1.6, r * 0.09)); lg.circle("line", 0, 0, r - 1)
end
D["bounce-pad"] = function(o, t, w)
  local age = o.hit and w and (w.ticks - o.hit) or 99
  local lift = age < 16 and sin(age / 16 * pi) * 9 or 0
  local n = max(2, floor(o.w / 34))
  G.set(shade(STEEL, 0.1)); lg.setLineWidth(2.2)
  for i = 0, n - 1 do
    local x, pts = -o.w / 2 + (i + 0.5) * o.w / n, {}
    for q = 0, 6 do pts[#pts + 1] = x + (q % 2 == 0 and -5 or 5); pts[#pts + 1] = o.h / 2 - q / 6 * (o.h - 6 + lift) end
    lg.line(pts)
  end
  G.set(shade(WOOD, -0.35)); lg.rectangle("fill", -o.w / 2, o.h / 2 - 4, o.w, 4, 1)
  lg.push(); lg.translate(0, -o.h / 2 + 4 - lift); plate(o.w, 8, RED, 3)
  G.set(CREAM); for i = 0, n do lg.rectangle("fill", -o.w / 2 + 6 + i * (o.w - 20) / n, -3, 7, 5, 1) end
  lg.pop()
end
local function barber(o, c1, c2)
  plate(o.w, o.h, c1, 3)
  lg.stencil(function() lg.rectangle("fill", -o.w / 2 + 1, -o.h / 2 + 1, o.w - 3, o.h - 4, 2) end, "replace", 1)
  lg.setStencilTest("equal", 1)
  G.set(c2); for x = -o.w / 2 - o.h, o.w / 2, 18 do lg.polygon("fill", x, o.h / 2, x + 8, o.h / 2, x + 8 + o.h, -o.h / 2, x + o.h, -o.h / 2) end
  lg.setStencilTest()
end
D["mover"] = function(o)
  barber(o, CREAM, hex("#3f7f8a"))
  G.set(BRASS); for _, s in ipairs({ -1, 1 }) do lg.circle("fill", s * (o.w / 2 - 3), 0, min(4, o.h / 2 + 1)) end
end
D["spinner"] = function(o)
  barber(o, CREAM, RED)
  G.set(BRASS); lg.circle("fill", 0, 0, 6); G.set(shade(BRASS, -0.4)); lg.circle("fill", 0, 0, 2.4)
end
D["windmill"] = function(o)
  local v = o.verts
  local ok = tris["windmill" .. o.scale]
  if not ok then local a, r = pcall(love.math.triangulate, v); ok = a and r or {}; tris["windmill" .. o.scale] = ok end
  G.set(CREAM); for _, tr in ipairs(ok) do lg.polygon("fill", tr) end
  G.set(shade(WOOD, -0.2)); lg.setLineWidth(2.2); lg.polygon("line", v)
  local R = o.R
  lg.setLineWidth(1.1); G.set(shade(WOOD, 0.05))
  for k = 0, 3 do
    lg.push(); lg.rotate(k * pi / 2)
    lg.line(0, 0, 0, -R * 0.94)
    lg.pop()
  end
  G.set(RED); lg.circle("fill", 0, 0, R * 0.1); G.set(BRASS); lg.circle("fill", 0, 0, R * 0.05)
end
D["orbiter"] = function(o)
  G.set(shade(BRASS, -0.35)); lg.circle("fill", 0, 1.5, o.r); G.set(BRASS); lg.circle("fill", 0, 0, o.r - 0.6)
  G.set(shade(BRASS, -0.22)); lg.setLineWidth(1.6); lg.ellipse("line", 0, 0, o.r * 0.95, o.r * 0.34); lg.ellipse("line", 0, 0, o.r * 0.34, o.r * 0.95)
  G.set("#ffffff", 0.6); lg.circle("fill", -o.r * 0.36, -o.r * 0.4, o.r * 0.17)
end
D["fan-cube"] = function(o, t)
  plate(o.w, o.h, hex("#3f7f8a"), 4)
  local r = min(o.w, o.h) * 0.38
  G.set("#1c2d33"); lg.circle("fill", 0, 0, r)
  lg.push(); lg.rotate(t * 14); G.set(CREAM); for k = 0, 3 do lg.rotate(pi / 2); lg.polygon("fill", 0, 0, r * 0.28, -r * 0.86, -r * 0.3, -r * 0.78) end lg.pop()
  G.set(BRASS); lg.circle("fill", 0, 0, r * 0.17); lg.setLineWidth(2); lg.circle("line", 0, 0, r)
  G.set(CREAM); lg.polygon("fill", -7, -o.h / 2 + 7, 7, -o.h / 2 + 7, 0, -o.h / 2 + 1)
end
D["tteia"] = function(o, t)
  local n, c = o.src and o.src.threads or 7, hex(o.src and o.src.color or "#ffd23f")
  local net = o.net or { sag = 0, lit = 0, x = o.x, y = o.y }
  local bx, by = net.x - o.x, net.y - o.y
  local ca, sa = cos(-o.a), sin(-o.a)
  local lx, ly = bx * ca - by * sa, bx * sa + by * ca
  lg.setLineWidth(1.5)
  for i = 0, n - 1 do
    local y = (i / (n - 1) - 0.5) * 24
    G.set(mix(c, { 1, 1, 1 }, net.lit * 0.5), 0.75 + 0.25 * sin(t * 2 + i) * 0.5)
    if net.sag > 1 then lg.line(-o.w / 2, y, lx, ly + y * 0.3, o.w / 2, y) else lg.line(-o.w / 2, y, 0, y + sin(t * 2.4 + i) * 1.2, o.w / 2, y) end
  end
  G.set(shade(c, -0.45)); for _, s in ipairs({ -1, 1 }) do lg.rectangle("fill", s * o.w / 2 - 4, -17, 8, 34, 3) end
  G.set(c); for _, s in ipairs({ -1, 1 }) do lg.rectangle("fill", s * o.w / 2 - 4, -17, 5, 32, 2) end
end
local function magnet(o, c, t, dir)
  local r = o.r
  if o.field and not o.icon then                         -- field rings creep the way the force goes
    lg.setLineWidth(1.3)
    for k = 0, 3 do
      local u = ((k + t * 0.35 * dir) / 4) % 1
      G.set(c, 0.26 * sin(u * pi)); lg.circle("line", 0, 0, U.lerp(r, o.field, u), 64)
    end
  end
  G.set(shade(c, -0.45)); lg.circle("fill", 0, 1.5, r); G.set(shade(c, -0.15)); lg.circle("fill", 0, 0, r - 0.5)
  G.set(CREAM); lg.circle("fill", 0, 0, r * 0.78)
  lg.setLineWidth(r * 0.27)
  G.set(c); lg.arc("line", "open", 0, r * 0.02, r * 0.36, pi, pi * 2, 20)
  lg.line(-r * 0.36, 0, -r * 0.36, r * 0.24); lg.line(r * 0.36, 0, r * 0.36, r * 0.24)
  G.set(INK); lg.line(-r * 0.36, r * 0.24, -r * 0.36, r * 0.46); lg.line(r * 0.36, r * 0.24, r * 0.36, r * 0.46)
end
D["magnet"] = function(o, t) magnet(o, hex("#c8382e"), t, -1) end
D["anti-magnet"] = function(o, t) lg.push(); lg.rotate(pi); lg.pop(); magnet(o, hex("#2f6fb0"), t, 1) end
P.portalColors = { { "#4fb0d8", "#e08a3c" }, { "#b06fd0", "#6fbf5a" }, { "#e0607a", "#4fc0a8" }, { "#e0c040", "#6a78d8" } }
D["portal"] = function(o, t)
  local pair = P.portalColors[((o.pair or 1) - 1) % #P.portalColors + 1]
  local second = o.mate and o.second
  local c = hex(second and pair[2] or pair[1])
  local r = o.r
  if not o.mate and not o.icon then c = hex("#8a8578") end
  if o.mount then                                         -- a plate on the wall, and two arms out to the ring
    local m = o.mount
    G.set(shade(STEEL, -0.15)); for _, s in ipairs({ -1, 1 }) do lg.rectangle("fill", -m, s * r * 0.55 - 4, max(0, m - r * 0.3), 8) end
    G.set(shade(STEEL, -0.35)); lg.rectangle("fill", -m, -r * 0.8, 7, r * 1.6, 2)
    G.set(BRASS); for _, s in ipairs({ -1, 1 }) do lg.circle("fill", -m + 3.5, s * r * 0.7, 2.2) end
  else                                                    -- nothing behind it: clamped top and bottom
    G.set(shade(STEEL, -0.35)); for _, s in ipairs({ -1, 1 }) do lg.rectangle("fill", -13, s * r - 5, 26, 10, 3) end
  end
  G.set(shade(c, -0.55)); lg.ellipse("fill", 0, 0, r * 0.4, r, 40)
  for k = 0, 3 do
    local u = 1 - ((k / 4 + t * 0.45) % 1)
    G.set(mix(c, { 1, 1, 1 }, (1 - u) * 0.55), 0.35 + 0.5 * (1 - u)); lg.setLineWidth(3); lg.ellipse("line", 0, 0, r * 0.38 * u, r * 0.95 * u, 32)
  end
  G.set(c); lg.setLineWidth(5); lg.ellipse("line", 0, 0, r * 0.4, r, 40); G.set(shade(c, 0.5)); lg.setLineWidth(1.5); lg.ellipse("line", -1, -1, r * 0.4, r, 40)
end
D["compass"] = function(o, t)
  local r, g, ink = o.r, hex("#c9a24b"), hex("#2a241c")
  local pulse = o.pulse or 0
  if pulse > 0.02 then G.set(g, pulse * 0.6); lg.setLineWidth(2); lg.circle("line", 0, 0, r * (2 - pulse)) end
  G.set("#f7f0dc"); lg.circle("fill", 0, 0, r); G.set(ink); lg.setLineWidth(1.6); lg.circle("line", 0, 0, r); lg.setLineWidth(0.8); lg.circle("line", 0, 0, r * 0.86)
  for q = 0, 7 do
    local a, l = q * pi / 4, q % 2 == 0 and r * 0.96 or r * 0.6
    G.set(q % 2 == 0 and g or ink); lg.polygon("fill", 0, 0, cos(a - 0.5) * r * 0.2, sin(a - 0.5) * r * 0.2, cos(a) * l, sin(a) * l)
    G.set(q % 2 == 0 and shade(g, -0.35) or shade(ink, 0.3)); lg.polygon("fill", 0, 0, cos(a + 0.5) * r * 0.2, sin(a + 0.5) * r * 0.2, cos(a) * l, sin(a) * l)
  end
  G.set(RED); lg.push(); lg.rotate(o.needle or -pi / 4 + sin(t) * 0.1); lg.polygon("fill", r * 0.74, 0, 0, -r * 0.09, 0, r * 0.09); lg.pop()
  G.set(ink); lg.circle("fill", 0, 0, r * 0.09)
end
D["slowzone"] = function(o, t)
  local w, h = o.w, o.h
  G.set("#cfe0f0", 0.16); lg.rectangle("fill", -w / 2, -h / 2, w, h, 10)
  G.set("#eaf4fb", 0.65); lg.setLineWidth(1.6)
  local s = t * 6
  G.dashed(-w / 2 + 8, -h / 2, w / 2 - 8, -h / 2, 9, 7, -s); G.dashed(w / 2, -h / 2 + 8, w / 2, h / 2 - 8, 9, 7, -s)
  G.dashed(w / 2 - 8, h / 2, -w / 2 + 8, h / 2, 9, 7, -s); G.dashed(-w / 2, h / 2 - 8, -w / 2, -h / 2 + 8, 9, 7, -s)
  for i = 1, floor(w * h / 2600) do
    local u = (hash(i, 3) + t * 0.03 * (0.5 + hash(i, 4))) % 1
    G.set("#ffffff", 0.35 * sin(u * pi)); lg.circle("fill", (hash(i, 1) - 0.5) * (w - 16) + sin(t * 0.6 + i) * 4, h / 2 - 8 - u * (h - 16), 1.5 + hash(i, 5) * 2.4)
  end
end
D["killbox"] = function(o, t)
  local w, h, c = o.w, o.h, hex("#e0382f")
  G.set("#1c0d10", 0.82); lg.rectangle("fill", -w / 2, -h / 2, w, h, 2)
  G.set(c, 0.35 + 0.15 * sin(t * 6)); lg.setLineWidth(1)
  for x = -w / 2 + 14, w / 2 - 6, 14 do lg.line(x, -h / 2, x, h / 2) end for y = -h / 2 + 14, h / 2 - 6, 14 do lg.line(-w / 2, y, w / 2, y) end
  G.set(c); lg.setLineWidth(3); lg.rectangle("line", -w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3, 2)
  G.set("#ffd0a0", 0.9); lg.setLineWidth(1.4)
  local f = floor(t * 14)
  if w > h then
    local px, py = -w / 2, 0
    for k = 1, max(3, floor(w / 18)) do local qx, qy = -w / 2 + k * w / max(3, floor(w / 18)), (hash(k + f, 2) - 0.5) * h * 0.7; lg.line(px, py, qx, qy); px, py = qx, qy end
  else
    local px, py = 0, -h / 2
    for k = 1, max(3, floor(h / 18)) do local qx, qy = (hash(k + f, 2) - 0.5) * w * 0.7, -h / 2 + k * h / max(3, floor(h / 18)); lg.line(px, py, qx, qy); px, py = qx, qy end
  end
end
D["turret"] = function(o, t)
  local r = o.r
  local tt = o.t or { aim = -2.4, recoil = 0, flash = 0 }
  lg.push(); lg.rotate(tt.aim - o.a); lg.translate(-tt.recoil, 0)
  G.set(shade(STEEL, -0.45)); lg.rectangle("fill", 0, -6, r + 12, 12, 2); G.set(shade(STEEL, 0.05)); lg.rectangle("fill", 0, -6, r + 12, 8, 2)
  G.set(RED); lg.rectangle("fill", r + 5, -7.5, 8, 15, 2)
  if tt.flash > 0 then G.set("#fff0b0", tt.flash / 7); G.icons.star(r + 24, 0, 16) end
  lg.pop()
  local foot = max(r * 0.6, o.mount or r * 0.9)           -- down to whatever it's bolted to
  G.set(shade(STEEL, -0.35)); lg.arc("fill", 0, r * 0.35, r, pi, pi * 2, 28); lg.rectangle("fill", -r * 1.1, r * 0.3, r * 2.2, foot - r * 0.3, 2)
  G.set(STEEL); lg.arc("fill", -1, r * 0.33, r * 0.92, pi, pi * 1.95, 28); lg.rectangle("fill", -r * 1.1, r * 0.3, r * 2.1, foot - r * 0.48, 2)
  G.set(shade(STEEL, 0.4)); lg.arc("fill", -r * 0.25, r * 0.12, r * 0.4, pi, pi * 1.6, 14)
  local hot = tt.cd and tt.cd < 40 and not tt.quiet
  G.set(hot and "#ff5a3c" or "#ffd27a"); lg.circle("fill", 0, -r * 0.1, r * 0.16)
end

-- A creature: a soft body, too few legs, and one very attentive eye (the skitter has two).
function P.critter(o, t, holding)
  local c, r = o.c, o.r
  if not c then c = { lean = 0, step = 0, hop = 0, alert = 0.2, ex = 0.4, ey = -0.1, blink = 0, state = "walk", timer = 0 } end
  local kind = o.def.id
  local body = kind == "skitter" and hex("#5a4a6a") or kind == "watcher" and hex("#3d5a5c") or hex("#4a3a5c")
  lg.push(); lg.translate(0, -c.hop)
  local squash = 1 + sin(c.step * 2) * 0.04 - (holding and 0.06 or 0)
  local legs = kind == "skitter" and 3 or kind == "watcher" and 2 or 4
  G.set(shade(body, -0.35)); lg.setLineWidth(max(3, r * 0.2))
  for i = 1, legs do
    local x = (i / (legs + 1) - 0.5) * r * 1.7
    local ph = sin(c.step * 2.4 + i * pi)
    local kx, ky = x + ph * r * 0.22, -max(0, ph) * r * 0.2
    lg.line(x, -r * 0.6, x + ph * r * 0.1, -r * 0.3, kx, ky); lg.ellipse("fill", kx + 1.5, ky - 1, r * 0.17, r * 0.09)
  end
  lg.translate(0, -r * 0.3); lg.rotate(c.lean)
  local w, h = r * 1.0 * squash, r * 1.05 / squash
  G.set(shade(body, -0.3)); lg.ellipse("fill", 0, -r * 0.75, w, h, 36)
  G.set(body); lg.ellipse("fill", -r * 0.05, -r * 0.79, w * 0.93, h * 0.93, 36)
  G.set(shade(body, 0.16)); lg.ellipse("fill", -r * 0.32, -r * 1.28, w * 0.36, h * 0.2, 20)
  if kind == "lurker" then for k = -1, 1 do G.set(shade(body, -0.3)); lg.polygon("fill", k * r * 0.4 - r * 0.13, -r * 1.62 + abs(k) * r * 0.14, k * r * 0.4 + r * 0.13, -r * 1.62 + abs(k) * r * 0.14, k * r * 0.52, -r * 2.05 + abs(k) * r * 0.2) end end
  if kind == "watcher" then G.set(shade(body, -0.3)); lg.setLineWidth(2.4); lg.line(0, -r * 1.75, r * 0.1, -r * 2.15); G.set("#e0b04c"); lg.circle("fill", r * 0.1, -r * 2.2, r * 0.14) end
  local function eye(x, y, er)
    G.set("#fbf6e6"); lg.circle("fill", x, y, er, 28)
    local px, py = x + c.ex * er * 0.42, y + c.ey * er * 0.42
    local open = er * (0.42 + c.alert * 0.16)
    G.set(o.def.iris); lg.circle("fill", px, py, open, 22); G.set("#17120e"); lg.circle("fill", px, py, open * 0.55, 18); G.set("#ffffff"); lg.circle("fill", px - open * 0.3, py - open * 0.35, open * 0.24)
    if c.blink > 0 or c.state == "gloat" then G.set(body); lg.rectangle("fill", x - er - 1, y - er - 1, er * 2 + 2, c.state == "gloat" and er * 0.9 or er * 2 + 2)
    elseif c.alert > 0.5 then G.set(shade(body, -0.25)); lg.push(); lg.translate(x, y - er); lg.rotate((x > 0 and 1 or -1) * 0.18 * (kind == "skitter" and -1 or 0) + 0.12); lg.rectangle("fill", -er * 1.1, -er * 0.18, er * 2.2, er * 0.45, 2); lg.pop() end
  end
  if kind == "skitter" then eye(-r * 0.34, -r * 0.92, r * 0.34); eye(r * 0.36, -r * 0.92, r * 0.34) else eye(0, -r * 0.9, r * 0.52) end
  if holding then G.set("#2a1a20"); lg.ellipse("fill", 0, -r * 0.2, r * 0.34, r * 0.12) elseif c.state == "gloat" then G.set("#2a1a20"); lg.setLineWidth(2); lg.arc("line", "open", 0, -r * 0.35, r * 0.3, 0.2, pi - 0.2, 12) end
  lg.pop()
end

local rocks = { sandstone = hex("#cf9f62"), meteor = hex("#4c4450") }
function P.draw(o, t, w, pal)
  local d = o.def
  lg.push()
  if d.critter then
    lg.translate(o.c and o.c.x or o.x, (o.c and o.c.y or o.y) + 2)
    P.critter(o, t, w and w.captor == o)
    lg.pop(); return
  end
  lg.translate(o.x, o.y)
  if o.moves and o.move.orbit then                       -- orbiters trail their arm
    G.set(BRASS, 0.55); lg.setLineWidth(2); lg.line(0, 0, o.hx - o.x, o.hy - o.y); lg.circle("fill", o.hx - o.x, o.hy - o.y, 5)
  end
  lg.rotate(o.a)
  if D[d.id] then D[d.id](o, t, w, pal)
  elseif d.verts then
    local c = rocks[d.rock] or pal and mix(hex(pal.soil[1]), hex(pal.far[3]), 0.2) or hex("#8a6a50")
    rock(o, c)
    if d.drip then G.set("#ff8a3c", 0.75 + 0.25 * sin(t * 4 + o.x)); local tip = 0; for i = 2, #o.verts, 2 do tip = max(tip, o.verts[i]) end; lg.circle("fill", 0, tip - 3, 4.5) end
  end
  lg.pop()
end
P.palette = D

-- Tracks and rails for things that travel, drawn under them.
function P.track(o)
  local m = o.move
  if not m then return end
  G.set("#2a221c", 0.22); lg.setLineWidth(2)
  if m.orbit then lg.circle("line", o.hx, o.hy, m.dist, 48)
  else
    local a = math.rad(m.angle or 0)
    local x2, y2 = o.hx + cos(a) * m.dist, o.hy + sin(a) * m.dist
    G.dashed(o.hx, o.hy, x2, y2, 5, 6)
    lg.circle("fill", o.hx, o.hy, 3.5); lg.circle("fill", x2, y2, 3.5)
  end
end

return P
