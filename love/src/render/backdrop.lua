-- Scenery: the flat, layered distance you see behind play and on the course posters.
-- Everything is laid out by hash, so a given hill always has the same trees on it.
local G = require("src.gfx")
local U = require("src.util")
local lg = love.graphics
local B = {}

local floor, sin, cos, max, min, abs = math.floor, math.sin, math.cos, math.max, math.min, math.abs
local hash, noise, lerp, clamp, mix, shade, smooth = U.hash, U.noise, U.lerp, U.clamp, U.mix, U.shade, U.smooth
local skyShader, strip

function B.load()
  skyShader = lg.newShader([[
    extern vec3 a; extern vec3 b; extern vec3 c; extern vec3 sun; extern vec3 at; extern float rays; extern float ratio; extern float bands;
    vec4 effect(vec4 k, Image t, vec2 uv, vec2 sc) {
      float y = uv.y;
      if (bands > 0.0) { float g = y * bands; y = (floor(g) + smoothstep(0.38, 0.62, fract(g))) / bands; }
      vec3 col = y < 0.5 ? mix(a, b, smoothstep(0.0, 1.0, y * 2.0)) : mix(b, c, smoothstep(0.0, 1.0, y * 2.0 - 1.0));
      vec2 d = (uv - at.xy) * vec2(ratio, 1.0);
      float r = length(d);
      float ang = atan(d.y, d.x);
      float ray = smoothstep(-0.06, 0.06, sin(ang * 18.0));
      col = mix(col, sun, rays * ray * 0.20 * (1.0 - smoothstep(0.1, 1.15, r)));
      col = mix(col, sun, 0.22 * (1.0 - smoothstep(at.z * 1.9, at.z * 1.9 + 0.003, r)));
      col = mix(col, sun, 0.30 * (1.0 - smoothstep(at.z * 1.4, at.z * 1.4 + 0.003, r)));
      col = mix(col, sun, 1.0 - smoothstep(at.z, at.z + 0.003, r));
      return vec4(col, 1.0);
    }]])
  strip = lg.newMesh(1024, "strip", "stream")
end

-- One silhouette. f(x) gives the ridge's height above `base`.
local verts = {}
local function ridge(v, p, base, color, f)
  local step = v.step or 8
  local n = 0
  local x0 = v.cx * p
  local r, g, b = color[1], color[2], color[3]
  for i = 0, math.ceil(v.w / step) + 1 do
    local sx = i * step - (x0 % step)
    local y = base - f(floor((x0 + sx) / step + 0.5) * step)
    n = n + 1; verts[n] = verts[n] or {}
    local q = verts[n]; q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8] = sx, y, 0, 0, r, g, b, 1
    n = n + 1; verts[n] = verts[n] or {}
    q = verts[n]; q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8] = sx, v.h + 4, 0, 0, r, g, b, 1
    if n >= 1022 then break end
  end
  strip:setVertices(verts, 1, n)
  strip:setDrawRange(1, n)
  lg.setColor(1, 1, 1)
  lg.draw(strip)
end

-- Calls fn(screenX, cellIndex, worldX) for each cell of width `cell` on a layer.
local function cells(v, p, cell, pad, fn)
  local x0 = v.cx * p
  for i = floor((x0 - pad) / cell), floor((x0 + v.w + pad) / cell) do
    fn(i * cell - x0, i, i * cell)
  end
end

local function hills(freq, amp, seed) return function(x) return noise(x * freq, seed) * amp + noise(x * freq * 2.7, seed + 9) * amp * 0.22 end end
B.hills = hills

-- ── Bits of scenery ─────────────────────────────────────────────────
local function roundTree(x, y, s, c, dark)
  G.set(dark); lg.rectangle("fill", x - s * 0.06, y - s * 0.5, s * 0.12, s * 0.55)
  lg.circle("fill", x, y - s * 0.75, s * 0.42); lg.circle("fill", x - s * 0.26, y - s * 0.55, s * 0.28); lg.circle("fill", x + s * 0.28, y - s * 0.56, s * 0.27)
  G.set(c); lg.circle("fill", x - s * 0.08, y - s * 0.8, s * 0.33); lg.circle("fill", x - s * 0.3, y - s * 0.58, s * 0.2)
end
local function poplar(x, y, s, c, dark)
  G.set(dark); lg.ellipse("fill", x, y - s * 0.62, s * 0.17, s * 0.62)
  G.set(c); lg.ellipse("fill", x - s * 0.045, y - s * 0.66, s * 0.1, s * 0.5)
end
local function pine(x, y, s, c, dark)
  G.set(dark); lg.rectangle("fill", x - s * 0.05, y - s * 0.2, s * 0.1, s * 0.25)
  for k = 0, 2 do
    local w, yy = s * (0.36 - k * 0.09), y - s * (0.12 + k * 0.28)
    G.set(dark); lg.polygon("fill", x - w, yy, x + w, yy, x, yy - s * 0.45)
    G.set(c); lg.polygon("fill", x - w, yy, x - w * 0.1, yy, x, yy - s * 0.45)
  end
end
local function willow(x, y, s, c, dark)
  G.set(dark); lg.setLineWidth(s * 0.08); lg.line(x, y, x - s * 0.05, y - s * 0.6)
  lg.ellipse("fill", x, y - s * 0.72, s * 0.52, s * 0.3)
  for k = -4, 4 do
    local l = s * (0.32 + 0.2 * hash(k + floor(x), 3))
    G.set(k % 2 == 0 and c or dark); lg.ellipse("fill", x + k * s * 0.12, y - s * 0.6 + l * 0.35, s * 0.06, l * 0.65)
  end
  G.set(c); lg.ellipse("fill", x - s * 0.1, y - s * 0.78, s * 0.36, s * 0.18)
end
local function saguaro(x, y, s, c, dark)
  G.set(dark)
  lg.rectangle("fill", x - s * 0.08, y - s, s * 0.16, s * 1.05, s * 0.08)
  lg.rectangle("fill", x + s * 0.2, y - s * 0.78, s * 0.12, s * 0.36, s * 0.06); lg.rectangle("fill", x, y - s * 0.52, s * 0.3, s * 0.11, s * 0.05)
  lg.rectangle("fill", x - s * 0.32, y - s * 0.66, s * 0.12, s * 0.3, s * 0.06); lg.rectangle("fill", x - s * 0.3, y - s * 0.45, s * 0.3, s * 0.11, s * 0.05)
  G.set(c); lg.rectangle("fill", x - s * 0.05, y - s * 0.96, s * 0.05, s, s * 0.02)
end
local function deadTree(x, y, s, c, dark)
  G.set(dark); lg.setLineWidth(s * 0.07)
  lg.line(x, y + 3, x + s * 0.04, y - s * 0.7); lg.setLineWidth(s * 0.045)
  lg.line(x + s * 0.02, y - s * 0.35, x - s * 0.26, y - s * 0.75, x - s * 0.24, y - s * 0.95)
  lg.line(x + s * 0.03, y - s * 0.48, x + s * 0.28, y - s * 0.8); lg.line(x + s * 0.04, y - s * 0.7, x - s * 0.06, y - s * 1.05)
end
B.trees = { round = roundTree, poplar = poplar, pine = pine, willow = willow, saguaro = saguaro, dead = deadTree }

local function clubhouse(x, y, s, wall, roof, lit)
  G.set(shade(wall, -0.18)); lg.rectangle("fill", x + s * 0.9, y - s * 0.62, s * 0.8, s * 0.66)
  G.set(wall); lg.rectangle("fill", x - s, y - s * 0.7, s * 1.95, s * 0.75)
  G.set(roof); lg.polygon("fill", x - s * 1.12, y - s * 0.68, x + s * 1.05, y - s * 0.68, x + s * 0.8, y - s * 1.12, x - s * 0.85, y - s * 1.12)
  lg.polygon("fill", x + s * 0.88, y - s * 0.6, x + s * 1.8, y - s * 0.6, x + s * 1.62, y - s * 0.92, x + s * 0.95, y - s * 0.92)
  G.set(shade(roof, -0.25)); lg.polygon("fill", x - s * 0.62, y - s * 0.68, x + s * 0.02, y - s * 0.68, x - s * 0.3, y - s * 1.26)
  G.set(wall); lg.polygon("fill", x - s * 0.5, y - s * 0.68, x - s * 0.1, y - s * 0.68, x - s * 0.3, y - s * 1.05)
  G.set(shade(wall, -0.35)); lg.rectangle("fill", x + s * 0.4, y - s * 1.32, s * 0.12, s * 0.32); lg.rectangle("fill", x - s * 0.72, y - s * 1.28, s * 0.12, s * 0.26)
  G.set(lit or shade(roof, -0.4))
  for k = 0, 5 do lg.rectangle("fill", x - s * 0.85 + k * s * 0.31, y - s * 0.52, s * 0.16, s * 0.26) end
  for k = 0, 1 do lg.rectangle("fill", x + s * 1.08 + k * s * 0.3, y - s * 0.44, s * 0.14, s * 0.22) end
  G.set(shade(roof, -0.4)); lg.setLineWidth(1); lg.line(x + s * 0.7, y - s * 1.1, x + s * 0.7, y - s * 1.75)
end

local function lighthouse(x, y, s, c, band, lit)
  G.set(c); lg.polygon("fill", x - s * 0.16, y, x + s * 0.16, y, x + s * 0.1, y - s * 1.1, x - s * 0.1, y - s * 1.1)
  G.set(band); lg.polygon("fill", x - s * 0.145, y - s * 0.28, x + s * 0.145, y - s * 0.28, x + s * 0.13, y - s * 0.52, x - s * 0.13, y - s * 0.52)
  lg.rectangle("fill", x - s * 0.14, y - s * 1.14, s * 0.28, s * 0.05); lg.polygon("fill", x - s * 0.11, y - s * 1.32, x + s * 0.11, y - s * 1.32, x, y - s * 1.48)
  G.set(lit or shade(c, 0.4)); lg.rectangle("fill", x - s * 0.08, y - s * 1.32, s * 0.16, s * 0.18)
end

local function treesOn(v, p, base, f, cell, seed, odds, size, kind, c, dark)
  cells(v, p, cell, 60, function(sx, i, wx)
    if hash(i, seed) < odds then
      local o = hash(i, seed + 1) * cell * 0.8
      B.trees[kind](sx + o, base - f(wx + o) + 2, size * (0.7 + hash(i, seed + 2) * 0.6), c, dark)
    end
  end)
end

-- ── The scenes ──────────────────────────────────────────────────────
-- v: w, h, cx (camera x), hz (horizon y), t (seconds), far = {three colours}, pal, lit (window light or nil), sky3
local S = {}

function S.links(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  local sea = mix(f1, U.hex("#4f93a0"), 0.6)
  G.set(sea); lg.rectangle("fill", 0, v.hz - 34, v.w, 90)
  G.set(shade(sea, 0.35), 0.8); lg.setLineWidth(1.2)
  for k = 0, 26 do
    local y = v.hz - 30 + (k % 6) * 8
    local x = (hash(k, 4) * 1.4 * v.w - v.cx * 0.03 + sin(v.t * 0.4 + k) * 5) % (v.w * 1.2) - 60
    lg.line(x, y, x + 14 + hash(k, 5) * 30, y)
  end
  cells(v, 0.04, 520, 60, function(sx, i)
    local x, y, s = sx + hash(i, 8) * 300 + sin(v.t * 0.05 + i) * 20, v.hz - 24 + hash(i, 6) * 10, 12 + hash(i, 7) * 8
    G.set(G.c.cream); lg.polygon("fill", x, y - s * 1.7, x, y - 2, x - s * 0.75, y - 2); lg.polygon("fill", x + 1.5, y - s * 1.4, x + 1.5, y - 2, x + s * 0.55, y - 2)
    G.set("#6b3527"); lg.polygon("fill", x - s * 0.7, y, x + s * 0.7, y, x + s * 0.45, y + 4, x - s * 0.5, y + 4)
  end)
  local h1 = function(x) return max(0, noise(x * 0.0021, 3) - 0.42) * 175 end
  cells(v, 0.09, 1500, 120, function(sx, i, wx)
    local o = 300 + hash(i, 31) * 500
    if h1(wx + o) > 12 then lighthouse(sx + o, v.hz + 8 - h1(wx + o) + 3, 40, U.hex(G.c.cream), U.hex("#b8553c"), v.lit) end
  end)
  ridge(v, 0.09, v.hz + 8, f1, h1)
  local h2 = hills(0.0026, 92, 11)
  treesOn(v, 0.2, v.hz + 40, h2, 46, 21, 0.34, 21, "round", mix(f2, f3, 0.25), mix(f2, f3, 0.7))
  ridge(v, 0.2, v.hz + 40, f2, h2)
  ridge(v, 0.2, v.hz + 58, mix(f2, f3, 0.28), function(x) return h2(x) * 0.72 + noise(x * 0.011, 5) * 12 end)
  local h3 = hills(0.0019, 100, 17)
  cells(v, 0.36, 2600, 260, function(sx, i, wx)
    local o = 900 + hash(i, 41) * 700
    clubhouse(sx + o, v.hz + 92 - h3(wx + o) + 6, 46, U.hex(G.c.cream), U.hex("#8a4433"), v.lit)
  end)
  treesOn(v, 0.36, v.hz + 92, h3, 88, 23, 0.5, 46, "round", mix(f3, f2, 0.35), shade(f3, -0.16))
  treesOn(v, 0.36, v.hz + 92, h3, 210, 27, 0.35, 74, "poplar", mix(f3, f2, 0.3), shade(f3, -0.2))
  ridge(v, 0.36, v.hz + 92, f3, h3)
  ridge(v, 0.36, v.hz + 118, shade(f3, -0.1), function(x) return h3(x) * 0.7 + noise(x * 0.008, 15) * 18 end)
end

function S.downs(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  local h0, h1, h2, h3 = hills(0.0016, 120, 2), hills(0.002, 120, 5), hills(0.0023, 112, 7), hills(0.0018, 110, 9)
  ridge(v, 0.05, v.hz + 4, mix(f1, v.sky3, 0.45), h0)
  ridge(v, 0.11, v.hz + 26, f1, h1)
  treesOn(v, 0.11, v.hz + 26, function(x) return h1(x) - 3 end, 34, 13, 0.3, 14, "round", mix(f1, f2, 0.4), mix(f1, f2, 0.9))
  cells(v, 0.2, 230, 200, function(sx, i, wx)           -- hedged fields
    local o = hash(i, 3) * 90
    G.set(mix(f2, U.hex(({ "#e0c968", "#a8b95a", "#d99a5a", "#8fae62" })[floor(hash(i, 4) * 4) + 1]), 0.5))
    local a, b = wx + o, wx + o + 150
    ;(function() end)()
    v.fields = v.fields or {}
    v.fields[#v.fields + 1] = { a - v.cx * 0.2, b - v.cx * 0.2, a, b, { lg.getColor() } }
  end)
  ridge(v, 0.2, v.hz + 54, f2, h2)
  for _, q in ipairs(v.fields or {}) do
    lg.setColor(q[5])
    local y1, y2 = v.hz + 54 - h2(q[3]) + 12, v.hz + 54 - h2(q[4]) + 12
    lg.polygon("fill", q[1] + 14, y1, q[2] + 4, y2, q[2] - 20, y2 + 30, q[1] - 16, y1 + 34)
    G.set(mix(f2, f3, 0.8)); lg.setLineWidth(2); lg.line(q[1] + 14, y1, q[2] + 4, y2, q[2] - 20, y2 + 30, q[1] - 16, y1 + 34, q[1] + 14, y1)
  end
  v.fields = nil
  cells(v, 0.34, 1900, 160, function(sx, i, wx)          -- parish church
    local o = 500 + hash(i, 51) * 800
    local x, y = sx + o, v.hz + 100 - h3(wx + o) + 5
    local c = U.hex("#e6dcc4")
    G.set(shade(c, -0.2)); lg.rectangle("fill", x, y - 26, 52, 28)
    G.set("#7a5548"); lg.polygon("fill", x - 2, y - 25, x + 56, y - 25, x + 46, y - 42, x + 4, y - 42)
    G.set(c); lg.rectangle("fill", x - 16, y - 50, 20, 52)
    G.set("#6a4a44"); lg.polygon("fill", x - 19, y - 49, x + 7, y - 49, x - 6, y - 92)
    G.set(v.lit or shade(c, -0.5)); lg.rectangle("fill", x - 9, y - 38, 6, 11, 3); for k = 0, 2 do lg.rectangle("fill", x + 12 + k * 13, y - 19, 5, 11, 2.5) end
  end)
  treesOn(v, 0.34, v.hz + 100, h3, 96, 33, 0.52, 50, "round", U.hex("#e3b9ae"), U.hex("#b98f8c"))
  treesOn(v, 0.34, v.hz + 100, h3, 130, 37, 0.4, 44, "round", mix(f3, f2, 0.5), shade(f3, -0.15))
  ridge(v, 0.34, v.hz + 100, f3, h3)
  cells(v, 0.34, 74, 20, function(sx, i, wx)            -- sheep
    if hash(i, 61) < 0.3 then
      local o = hash(i, 62) * 50
      local x, y = sx + o + sin(v.t * 0.12 + i * 3) * 5, v.hz + 100 - h3(wx + o) + 22 + hash(i, 63) * 24
      G.set("#3c3a34"); lg.rectangle("fill", x - 4, y, 1.6, 5); lg.rectangle("fill", x + 3, y, 1.6, 5); lg.circle("fill", x + 7.5, y - 3.5, 2.6)
      G.set("#f6f1e2"); lg.ellipse("fill", x, y - 2.5, 7, 4.6)
    end
  end)
end

function S.willows(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  local h1, h2, h3 = hills(0.0019, 130, 4), hills(0.0024, 90, 6), hills(0.0021, 66, 8)
  ridge(v, 0.06, v.hz + 6, mix(f1, v.sky3, 0.4), h1)
  G.set(v.sky3, 0.45); lg.rectangle("fill", 0, v.hz - 18, v.w, 16)
  ridge(v, 0.14, v.hz + 30, f1, h2)
  treesOn(v, 0.14, v.hz + 30, h2, 40, 15, 0.42, 34, "poplar", mix(f1, f2, 0.4), mix(f1, f2, 0.95))
  local lake = mix(f1, v.sky3, 0.55)                     -- mere, with what stands behind it upside down
  G.set(lake); lg.rectangle("fill", 0, v.hz + 30, v.w, 70)
  G.set(shade(lake, 0.45), 0.7); lg.setLineWidth(1.3)
  for k = 0, 22 do
    local x = (hash(k, 14) * 1.3 * v.w - v.cx * 0.16 + sin(v.t * 0.5 + k) * 6) % (v.w * 1.2) - 60
    lg.line(x, v.hz + 38 + (k % 7) * 8, x + 20 + hash(k, 15) * 46, v.hz + 38 + (k % 7) * 8)
  end
  treesOn(v, 0.32, v.hz + 108, h3, 230, 25, 0.62, 104, "willow", mix(f3, f2, 0.55), shade(f3, -0.05))
  ridge(v, 0.32, v.hz + 108, f3, h3)
  cells(v, 0.32, 22, 10, function(sx, i, wx)             -- reeds
    if hash(i, 71) < 0.55 then
      local x, s = sx + hash(i, 72) * 18, 16 + hash(i, 73) * 22
      local y, lean = v.hz + 110 - h3(wx), sin(v.t * 0.9 + i) * 1.6
      G.set(shade(f3, -0.1)); lg.setLineWidth(1.4); lg.line(x, y, x + lean, y - s)
      if hash(i, 74) < 0.45 then G.set("#6a4a34"); lg.ellipse("fill", x + lean, y - s, 1.9, 5) end
    end
  end)
end

function S.mesas(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  local function mesa(freq, amp, seed)
    return function(x) local n = noise(x * freq, seed) + (noise(x * freq * 5, seed + 3) - 0.5) * 0.08; return (smooth((n - 0.42) * 7) * 0.62 + smooth((n - 0.66) * 9) * 0.38) * amp + 14 + noise(x * freq * 3, seed + 1) * 10 end
  end
  local function bands(p, base, f, c, k, gap)
    ridge(v, p, base, shade(c, 0.12), f)
    ridge(v, p, base, c, function(x) return f(x) - 7 end)
    for i = 1, k do ridge(v, p, base, mix(c, shade(c, -0.22), i / k), function(x) return min(f(x) - 9, f(x) * (1 - i * 0.17) + (noise(x * 0.02, i) - 0.5) * 5 - gap * i * 0.2) end) end
  end
  bands(0.06, v.hz + 14, mesa(0.0017, 150, 3), f1, 3, 12)
  bands(0.15, v.hz + 44, mesa(0.0021, 170, 7), f2, 4, 14)
  local h3 = function(x) return noise(x * 0.0016, 12) * 86 + 10 end
  treesOn(v, 0.33, v.hz + 104, h3, 170, 17, 0.45, 62, "saguaro", mix(U.hex("#6f8a56"), f3, 0.25), mix(U.hex("#41603f"), f3, 0.25))
  ridge(v, 0.33, v.hz + 104, f3, h3)
  ridge(v, 0.33, v.hz + 126, shade(f3, -0.12), function(x) return h3(x) * 0.7 + sin(x * 0.012) * 8 + 8 end)
end

function S.domes(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  G.set("#f0d0a8", 0.9); lg.circle("fill", v.w * 0.3 - v.cx * 0.004 % (v.w * 0.3), v.h * 0.16, 17); G.set(mix(v.sky2, U.hex("#f0d0a8"), 0.55)); lg.circle("fill", v.w * 0.3 - v.cx * 0.004 % (v.w * 0.3) + 6, v.h * 0.16 + 3, 13)
  G.set("#e6b890", 0.8); lg.circle("fill", v.w * 0.42 - v.cx * 0.003 % (v.w * 0.3), v.h * 0.27, 7)
  local peak = function(x)                               -- one enormous shield volcano, repeated politely
    local u = (x % 1800) / 1800 - 0.5
    local k = max(0, 1 - abs(u) * 2.6)
    return smooth(k) * 170 - (k > 0.86 and (k - 0.86) * 150 or 0) + noise(x * 0.012, 4) * 10
  end
  ridge(v, 0.05, v.hz + 10, f1, peak)
  ridge(v, 0.05, v.hz + 22, mix(f1, f2, 0.4), function(x) return peak(x + 60) * 0.8 end)
  local h2 = function(x) return abs(noise(x * 0.004, 8) - 0.5) * 150 + noise(x * 0.02, 9) * 14 + 16 end
  ridge(v, 0.14, v.hz + 44, f2, h2)
  local h3 = hills(0.0019, 78, 13)
  cells(v, 0.33, 1150, 220, function(sx, i, wx)          -- a settlement under glass
    local o = 200 + hash(i, 21) * 600
    local x, y, r = sx + o, v.hz + 104 - h3(wx + o) + 16, 44 + hash(i, 22) * 34
    G.set("#bfe0dc", 0.28); lg.arc("fill", x, y, r, math.pi, math.pi * 2, 32)
    G.set(mix(f3, U.hex("#3d6b52"), 0.7)); for k = -2, 2 do poplar(x + k * r * 0.3, y, r * (0.45 + hash(i * 5 + k, 1) * 0.25), mix(f3, U.hex("#5f9a6a"), 0.7), mix(f3, U.hex("#3d6b52"), 0.7)) end
    G.set(v.lit or U.hex("#ffd98a")); for k = -1, 1 do lg.rectangle("fill", x + k * r * 0.34 - 4, y - 13, 7, 9) end
    G.set("#e8f6f2", 0.75); lg.setLineWidth(1.6); lg.arc("line", "open", x, y, r, math.pi, math.pi * 2, 32)
    lg.setLineWidth(0.8); lg.arc("line", "open", x, y, r * 0.99, math.pi * 1.15, math.pi * 1.45, 12); lg.line(x, y, x, y - r); lg.ellipse("line", x, y, r * 0.5, r, 24)
  end)
  ridge(v, 0.33, v.hz + 104, f3, h3)
  cells(v, 0.33, 210, 60, function(sx, i, wx)            -- craters
    if hash(i, 31) < 0.6 then
      local o, r = hash(i, 32) * 100, 16 + hash(i, 33) * 22
      local x, y = sx + o, v.hz + 104 - h3(wx + o) + 30 + hash(i, 34) * 26
      G.set(shade(f3, 0.16)); lg.ellipse("fill", x, y, r, r * 0.3); G.set(shade(f3, -0.24)); lg.ellipse("fill", x + 1, y + 1.5, r * 0.82, r * 0.22)
    end
  end)
end

function S.alps(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  local function range(p, base, cell, tall, c, seed)
    cells(v, p, cell, cell * 1.6, function(sx, i)
      local x, hgt = sx + hash(i, seed) * cell * 0.5, tall * (0.55 + hash(i, seed + 1) * 0.6)
      local wl, wr = cell * (0.72 + hash(i, seed + 2) * 0.4), cell * (0.72 + hash(i, seed + 3) * 0.4)
      local y = base - hgt
      G.set(shade(c, 0.1)); lg.polygon("fill", x - wl, base + 90, x, y, x + wr, base + 90)
      G.set(shade(c, -0.14)); lg.polygon("fill", x, y, x + wr, base + 90, x + wr * 0.2, base + 90, x - cell * 0.07, y + hgt * 0.62, x + cell * 0.05, y + hgt * 0.34)
      local k = 0.34 + hash(i, seed + 4) * 0.12
      local span = hgt + 90
      local yl, yr = y + span * k, y + span * k
      G.set(mix(U.hex("#ffffff"), c, 0.06)); lg.polygon("fill", x, y, x - wl * k, yl, x - wl * k * 0.62, yl - 9)
      lg.polygon("fill", x, y, x - wl * k * 0.62, yl - 9, x - wl * k * 0.36, yl + 10); lg.polygon("fill", x, y, x - wl * k * 0.36, yl + 10, x - wl * k * 0.06, yl - 6)
      G.set(mix(U.hex("#cfdde4"), c, 0.2)); lg.polygon("fill", x, y, x - wl * k * 0.06, yl - 6, x + wr * k * 0.34, yr + 7)
      lg.polygon("fill", x, y, x + wr * k * 0.34, yr + 7, x + wr * k * 0.6, yr - 8); lg.polygon("fill", x, y, x + wr * k * 0.6, yr - 8, x + wr * k, yr)
    end)
  end
  range(0.04, v.hz - 10, 260, 170, f1, 3)
  G.set(v.sky3, 0.5); lg.rectangle("fill", 0, v.hz - 6, v.w, 22)
  range(0.1, v.hz + 26, 340, 150, f2, 13)
  local h3 = hills(0.0026, 92, 5)
  treesOn(v, 0.3, v.hz + 104, h3, 44, 41, 0.62, 58, "pine", mix(f3, U.hex("#4f6b5c"), 0.6), mix(shade(f3, -0.25), U.hex("#2f473f"), 0.5))
  ridge(v, 0.3, v.hz + 104, mix(f3, U.hex("#e8eeee"), 0.5), h3)
  ridge(v, 0.3, v.hz + 112, f3, function(x) return h3(x) - 2 + noise(x * 0.03, 7) * 7 end)
end

function S.ruin(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  local function skyline(p, base, c, seed, tall)          -- a city the storm got to first
    cells(v, p, 62, 80, function(sx, i)
      local w, h = 34 + hash(i, seed) * 34, tall * (0.35 + hash(i, seed + 1) ^ 2 * 0.9)
      local x, bite = sx + hash(i, seed + 2) * 14, 8 + hash(i, seed + 3) * 26
      G.set(c); lg.polygon("fill", x, base + 60, x, base - h, x + w * 0.35, base - h + bite * 0.4, x + w * 0.6, base - h + bite, x + w, base - h + bite * 0.5, x + w, base + 60)
      G.set(shade(c, 0.22), 0.6)
      for r = 0, floor(h / 15) - 1 do for k = 0, 2 do if hash(i * 31 + r * 7 + k, seed) < 0.22 then lg.rectangle("fill", x + 6 + k * 11, base - h + 32 + r * 15, 5, 7) end end end
    end)
  end
  skyline(0.05, v.hz + 14, f1, 3, 150)
  G.set(v.sky3, 0.22); lg.rectangle("fill", 0, v.hz - 24, v.w, 60)
  skyline(0.12, v.hz + 40, f2, 13, 120)
  local h3 = hills(0.0022, 64, 9)
  treesOn(v, 0.3, v.hz + 104, h3, 130, 27, 0.6, 62, "dead", f3, shade(f3, -0.2))
  ridge(v, 0.3, v.hz + 104, f3, h3)
end

function S.coils(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  lg.setBlendMode("add")                                  -- aurora: bright just above the hem, feathered both ways
  for k = 0, 2 do
    local c = U.hex(({ "#4fd0b0", "#58a8e8", "#a070e0" })[k + 1])
    for part = 0, 1 do
      local n = 0
      for i = 0, floor(v.w / 14) + 1 do
        local x = i * 14
        local u = (x + v.cx * 0.02) * 0.004 + k * 2
        local y = v.h * (0.13 + k * 0.06) + sin(u * 1.7 + v.t * 0.1) * 30 + sin(u * 4.1 - v.t * 0.07) * 10
        local tall = 80 + noise(u * 3 + v.t * 0.12, k) * 100
        local a = 0.26 * (0.25 + noise(u * 7, k + 4))
        n = n + 1; verts[n] = { x, y, 0, 0, c[1], c[2], c[3], a }
        n = n + 1; verts[n] = { x, part == 0 and y - tall or y + 74, 0, 0, c[1], c[2], c[3], 0 }
      end
      strip:setVertices(verts, 1, n); strip:setDrawRange(1, n); lg.setColor(1, 1, 1); lg.draw(strip)
    end
  end
  lg.setBlendMode("alpha")
  ridge(v, 0.06, v.hz + 12, f1, function(x) return abs(noise(x * 0.005, 3) - 0.5) * 190 + 20 end)
  local h2 = hills(0.0022, 80, 7)
  ridge(v, 0.14, v.hz + 44, f2, h2)
  local h3 = hills(0.002, 70, 12)
  cells(v, 0.32, 420, 120, function(sx, i, wx)            -- induction towers
    local o = 80 + hash(i, 15) * 180
    local x, s = sx + o, 92 + hash(i, 16) * 50
    local y = v.hz + 104 - h3(wx + o) + 8
    G.set(shade(f3, 0.16)); lg.setLineWidth(2.4)
    lg.line(x - s * 0.18, y, x - s * 0.05, y - s * 0.8); lg.line(x + s * 0.18, y, x + s * 0.05, y - s * 0.8); lg.setLineWidth(1.2)
    for k = 0, 4 do local a, b = k / 5, (k + 1) / 5; lg.line(x - s * lerp(0.18, 0.05, a), y - s * 0.8 * a, x + s * lerp(0.18, 0.05, b), y - s * 0.8 * b); lg.line(x + s * lerp(0.18, 0.05, a), y - s * 0.8 * a, x - s * lerp(0.18, 0.05, b), y - s * 0.8 * b) end
    G.set(shade(f3, 0.3)); lg.ellipse("fill", x, y - s * 0.86, s * 0.2, s * 0.075); lg.ellipse("fill", x, y - s * 0.95, s * 0.12, s * 0.05)
    if hash(floor(v.t * 9) + i * 7, 5) < 0.12 then
      G.set("#c8f0ff", 0.9); lg.setLineWidth(1.4)
      local px, py = x, y - s * 0.95
      for k = 1, 6 do local qx, qy = px + (hash(k + floor(v.t * 9), i) - 0.35) * 34, py - hash(k * 3 + floor(v.t * 9), i) * 13 + 3; lg.line(px, py, qx, qy); px, py = qx, qy end
    end
  end)
  ridge(v, 0.32, v.hz + 104, f3, h3)
end

function S.cavern(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  local function fangs(p, base, amp, freq, seed, c, roof)
    local f = function(x) local n = noise(x * freq, seed); return n ^ 3 * amp + noise(x * freq * 4, seed + 1) ^ 2 * amp * 0.25 + 10 end
    if roof then
      lg.push(); lg.translate(0, roof * 2); lg.scale(1, -1)
      local h = v.h; v.h = roof * 2 + 40; ridge(v, p, roof * 2 - 10, c, f); v.h = h
      lg.pop()
    end
    ridge(v, p, base, c, f)
  end
  local glow = mix(f1, U.hex("#c98a4a"), 0.35)
  for k = 0, 13 do local q = 1 - k / 14; G.set(glow, 0.075); lg.ellipse("fill", v.w * 0.5, v.hz - 20, v.w * 0.72 * q, 190 * q, 64) end
  fangs(0.05, v.hz + 40, 210, 0.009, 3, f1, 40)
  fangs(0.13, v.hz + 70, 220, 0.0075, 9, f2, 18)
  cells(v, 0.3, 240, 80, function(sx, i)                  -- crystals and a few luminous toadstools
    local x, y = sx + hash(i, 5) * 160, v.hz + 118
    if hash(i, 6) < 0.5 then
      local c = U.hex(hash(i, 7) < 0.5 and "#6fc0c8" or "#c890d8")
      for k = -2, 2 do
        local s, l = 30 + hash(i * 7 + k, 8) * 50, k * 0.24
        G.set(shade(c, -0.35 + (k % 2) * 0.12), 0.85)
        lg.polygon("fill", x + k * 9 - 6, y, x + k * 9 + sin(l) * s - 5, y - s * 0.85, x + k * 9 + sin(l) * s, y - s, x + k * 9 + sin(l) * s + 5, y - s * 0.8, x + k * 9 + 6, y)
      end
    elseif hash(i, 6) < 0.85 then
      for k = 0, 2 do
        local s, tx = 20 + hash(i * 5 + k, 9) * 26, x + k * 20 - 20
        G.set(shade(f3, 0.25)); lg.rectangle("fill", tx - 2, y - s, 4, s + 6)
        G.set("#e8b860", 0.16); lg.circle("fill", tx, y - s, s * 0.8)
        G.set("#d89a4c"); lg.arc("fill", tx, y - s + 3, s * 0.42, math.pi, math.pi * 2, 20)
      end
    end
  end)
  fangs(0.3, v.hz + 122, 70, 0.006, 14, f3)
end

function S.vault(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  local gold = U.hex("#c9a553")
  cells(v, 0.1, 420, 420, function(sx, i)                 -- receding deco arches
    local x, y = sx + 210, v.hz + 110
    G.set(f1); lg.rectangle("fill", x - 210, 0, 420, y)
    for k = 0, 3 do
      local r = 168 - k * 26
      G.set(mix(f1, mix(v.sky3, gold, 0.18), k / 4 + 0.08))
      lg.rectangle("fill", x - r, v.hz - 120, r * 2, 300); lg.arc("fill", x, v.hz - 120, r, math.pi, math.pi * 2, 48)
    end
    G.set(gold, 0.5); lg.setLineWidth(1.6)
    for k = -4, 4 do local a = -math.pi / 2 + k * 0.3; lg.line(x + cos(a) * 30, v.hz - 120 + sin(a) * 30, x + cos(a) * 82, v.hz - 120 + sin(a) * 82) end
    lg.arc("line", "open", x, v.hz - 120, 26, math.pi, math.pi * 2, 24)
  end)
  cells(v, 0.24, 560, 120, function(sx)                   -- near columns
    local x = sx + 60
    G.set(f2); lg.rectangle("fill", x - 36, -4, 72, v.h + 8)
    G.set(shade(f2, 0.12)); for k = -2, 2 do lg.rectangle("fill", x + k * 13 - 3, -4, 5, v.h + 8) end
    G.set(shade(f2, -0.2)); lg.rectangle("fill", x + 27, -4, 9, v.h + 8)
    G.set(gold, 0.75)
    for k = 0, 2 do lg.rectangle("fill", x - 44 + k * 5, 64 + k * 9, 88 - k * 10, 4) end
    G.set(f2); lg.rectangle("fill", x - 48, 0, 96, 62)
    G.set("#ffe2a0", 0.1); lg.circle("fill", x, 190, 90); G.set("#ffe2a0", 0.16); lg.circle("fill", x, 190, 46)
    G.set(gold); lg.polygon("fill", x - 12, 176, x + 12, 176, x + 7, 214, x - 7, 214); G.set("#fff0c4"); lg.arc("fill", x, 177, 15, math.pi, math.pi * 2, 20)
  end)
  G.set(f3); lg.rectangle("fill", 0, v.hz + 104, v.w, v.h)
  G.set(gold, 0.35); lg.rectangle("fill", 0, v.hz + 104, v.w, 2); lg.rectangle("fill", 0, v.hz + 110, v.w, 1)
end

function S.wall(v)
  local f1, f2, f3 = v.far[1], v.far[2], v.far[3]
  local p = 0.55
  local ox, oy = v.cx * p, (v.cy or 0) * p
  local bw, bh = 132, 66
  G.set(f2, 0.94); lg.rectangle("fill", 0, 0, v.w, v.h)
  for r = floor(oy / bh) - 1, floor((oy + v.h) / bh) + 1 do
    for c = floor(ox / bw) - 1, floor((ox + v.w) / bw) + 1 do
      local x, y = c * bw + (r % 2) * bw / 2 - ox, r * bh - oy
      local q = hash(c * 13 + r * 57, 3)
      G.set(mix(f2, q < 0.5 and f1 or f3, 0.1 + abs(q - 0.5) * 0.5)); lg.rectangle("fill", x + 1.5, y + 1.5, bw - 3, bh - 3, 3)
      G.set(shade(f2, 0.25), 0.35); lg.rectangle("fill", x + 4, y + 3, bw - 8, 2)
      if hash(c * 7 + r * 31, 9) < 0.05 then              -- lancet windows
        G.set(shade(f3, -0.35)); lg.rectangle("fill", x + 48, y - 26, 34, 82); lg.arc("fill", x + 65, y - 26, 17, math.pi, math.pi * 2, 20)
        G.set(v.lit or U.hex("#ffdf9a"), v.lit and 1 or 0.55); lg.rectangle("fill", x + 53, y - 24, 24, 75); lg.arc("fill", x + 65, y - 24, 12, math.pi, math.pi * 2, 20)
        G.set(shade(f3, -0.35)); lg.rectangle("fill", x + 64, y - 36, 2, 88); lg.rectangle("fill", x + 52, y + 8, 26, 2)
      elseif hash(c * 5 + r * 17, 4) < 0.06 then           -- ivy
        for k = 0, 9 do G.set(mix(U.hex("#4f7f5a"), f2, hash(k, c) * 0.5)); lg.circle("fill", x + 20 + hash(k + c, 1) * 70, y + hash(k + r, 2) * 70 - 10, 7 + hash(k, 5) * 6) end
      end
    end
  end
end

function S.concrete(v)                                     -- cut paper, more or less after Oiticica
  cells(v, 0.05, 300, 320, function(sx, i)
    local x, y, r, k = sx + hash(i, 1) * 120, v.hz - 60 - hash(i, 2) * 260, 60 + hash(i, 3) * 110, hash(i, 4)
    G.set(U.hex(({ "#ffc84a", "#ff8a4e", "#f8e6c0", "#f77a56", "#ffd98a" })[floor(hash(i, 5) * 5) + 1]))
    if k < 0.3 then lg.arc("fill", x, y, r, 0, math.pi, 40)
    elseif k < 0.55 then lg.push(); lg.translate(x, y); lg.rotate(math.rad(({ 0, 15, 45, -15 })[floor(hash(i, 6) * 4) + 1])); lg.rectangle("fill", -r * 0.6, -r * 0.6, r * 1.2, r * 1.2); lg.pop()
    elseif k < 0.8 then lg.circle("fill", x, y, r * 0.7, 48)
    else for q = 0, 5 do lg.rectangle("fill", x - r + q * r * 0.36, y - r * 0.6, r * 0.17, r * 1.2) end end
  end)
  cells(v, 0.12, 380, 380, function(sx, i)
    local w, h = 180 + hash(i, 11) * 200, 90 + hash(i, 12) * 170
    G.set(U.hex(({ "#d8406a", "#ffc84a", "#2f56b8", "#1a937f", "#f8e6c0", "#b8305c" })[floor(hash(i, 13) * 6) + 1]))
    if hash(i, 14) < 0.5 then lg.polygon("fill", sx, v.hz + 60, sx + w, v.hz + 60, sx + w, v.hz + 60 - h)
    else lg.rectangle("fill", sx, v.hz + 60 - h, w * 0.6, h) end
  end)
  G.set(v.far[2]); lg.rectangle("fill", 0, v.hz + 58, v.w, v.h)
  cells(v, 0.3, 270, 120, function(sx, i)                  -- palms, reduced to their geometry
    if hash(i, 21) < 0.6 then
      local x, y, s = sx + hash(i, 22) * 120, v.hz + 112, 120 + hash(i, 23) * 70
      G.set("#7a2e4a"); lg.setLineWidth(7); lg.line(x, y, x + s * 0.12, y - s)
      for k = 0, 6 do
        local a = -math.pi * (0.02 + k * 0.16)
        G.set(k % 2 == 0 and U.hex("#1c8a52") or U.hex("#34b060"))
        lg.push(); lg.translate(x + s * 0.12, y - s); lg.rotate(a + sin(v.t * 0.6 + i + k) * 0.03); lg.polygon("fill", 0, -5, s * 0.36, -12, s * 0.62, 9, s * 0.3, 7, 0, 5); lg.pop()
      end
    end
  end)
  G.set(v.far[3]); lg.rectangle("fill", 0, v.hz + 110, v.w, v.h)
end

function S.charts(v)                                        -- contour lines, graticule, sea monsters
  local ink, gold = v.ink, U.hex("#c9a24b")
  G.set(ink, 0.1); lg.setLineWidth(1)
  local gx, gy = 120, 120
  for x = -(v.cx * 0.1 % gx), v.w, gx do lg.line(x, 0, x, v.h) end
  for y = 40, v.h, gy do lg.line(0, y, v.w, y) end
  for k = 0, 8 do
    local pts = {}
    for i = 0, floor(v.w / 16) + 1 do
      local x = i * 16
      local u = (x + v.cx * 0.12) * 0.003
      pts[#pts + 1] = x; pts[#pts + 1] = v.hz + 40 - (noise(u, 3) * 230 + noise(u * 2.6, 5) * 60) * (1 - k * 0.105) + k * 13
    end
    G.set(ink, k % 4 == 0 and 0.42 or 0.2); lg.setLineWidth(k % 4 == 0 and 1.5 or 0.9); lg.line(pts)
  end
  cells(v, 0.12, 900, 200, function(sx, i)
    local x, y, k = sx + hash(i, 2) * 500, 130 + hash(i, 3) * 160, hash(i, 4)
    if k < 0.5 then                                         -- rose
      for q = 0, 15 do
        local a, r = q * math.pi / 8, q % 4 == 0 and 58 or q % 2 == 0 and 40 or 24
        G.set(q % 4 == 0 and gold or ink, q % 4 == 0 and 0.75 or 0.35)
        lg.polygon("fill", x, y, x + cos(a - 0.2) * r * 0.28, y + sin(a - 0.2) * r * 0.28, x + cos(a) * r, y + sin(a) * r)
      end
      G.set(ink, 0.45); lg.setLineWidth(1); lg.circle("line", x, y, 46, 48); lg.circle("line", x, y, 50, 48)
    else                                                    -- here be
      G.set(ink, 0.5); lg.setLineWidth(3)
      for q = 0, 2 do lg.arc("line", "open", x + q * 44, y + 20, 20 - q * 3, math.pi, math.pi * 2, 20) end
      lg.line(x - 20, y + 20, x - 26, y - 16, x - 38, y - 22); lg.circle("fill", x - 38, y - 21, 6)
      lg.setLineWidth(1); for q = 0, 5 do lg.arc("line", "open", x - 40 + q * 30, y + 28, 10, 0, math.pi, 12) end
      G.text("here be bunkers", x + 24, y + 36, "italic", 15, ink, { align = "center", alpha = 0.6 })
    end
  end)
  ridge(v, 0.3, v.hz + 100, v.far[2], hills(0.002, 90, 11))
  local h = hills(0.002, 90, 11)
  local pts = {}
  for i = 0, floor(v.w / 10) + 1 do local x = i * 10; pts[#pts + 1] = x; pts[#pts + 1] = v.hz + 100 - h(x + v.cx * 0.3) end
  G.set(ink, 0.7); lg.setLineWidth(1.6); lg.line(pts)
  cells(v, 0.3, 14, 10, function(sx, i, wx)                 -- hachures
    local y = v.hz + 100 - h(wx); G.set(ink, 0.28); lg.setLineWidth(1); lg.line(sx, y + 4, sx - 3, y + 14 + hash(i, 8) * 16)
  end)
end

-- env: { a, b, c } sky, sun colour, sun at {x, y, r}, rays, stars 0..1, lit
function B.draw(pal, w, h, o)
  local env = o.env
  skyShader:send("a", { env.sky[1][1], env.sky[1][2], env.sky[1][3] })
  skyShader:send("b", { env.sky[2][1], env.sky[2][2], env.sky[2][3] })
  skyShader:send("c", { env.sky[3][1], env.sky[3][2], env.sky[3][3] })
  skyShader:send("sun", { env.sun[1], env.sun[2], env.sun[3] })
  skyShader:send("at", env.at); skyShader:send("rays", env.rays or 0); skyShader:send("ratio", w / (h * 0.86)); skyShader:send("bands", o.bands or 0)
  local old = lg.getShader()
  lg.setShader(skyShader); lg.setColor(1, 1, 1); lg.draw(G.pixel, 0, 0, 0, w, h * 0.86); lg.setShader()
  G.set(env.sky[3]); lg.rectangle("fill", 0, h * 0.86 - 1, w, h * 0.14 + 2)
  if (env.stars or 0) > 0.02 then
    for i = 1, 110 do
      local x, y = hash(i, 1) * w, hash(i, 2) ^ 1.3 * h * 0.62
      local tw = 0.55 + 0.45 * sin(o.t * (0.6 + hash(i, 3)) + i)
      G.set("#fff6dc", env.stars * tw * (0.3 + hash(i, 4) * 0.7)); lg.circle("fill", x, y, 0.7 + hash(i, 5) ^ 4 * 1.6)
    end
  end
  lg.setShader(old)
  local v = { w = w, h = h, cx = o.cx or 0, cy = o.cy, hz = o.horizon or h * 0.62, t = o.t or 0, far = env.far, lit = env.lit, sky2 = env.sky[2], sky3 = env.sky[3], ink = U.hex(pal.ink), step = o.step }
  S[pal.scene](v)
end

-- Inks at a time of day. t in 0..1, or nil for the poster hour.
function B.env(pal, t)
  local h = U.hex
  local e = { sky = { h(pal.sky[1]), h(pal.sky[2]), h(pal.sky[3]) }, sun = h(pal.sun), far = { h(pal.far[1]), h(pal.far[2]), h(pal.far[3]) },
    tint = { 1, 1, 1 }, at = { 0.74, 0.3, 0.075 }, rays = pal.dark and 0 or 1, stars = pal.stars and 0.7 or 0, night = 0 }
  if pal.scene == "cavern" or pal.scene == "vault" or pal.scene == "charts" or pal.scene == "wall" then e.at = { -3, -3, 0.01 }; e.rays = 0 end
  if pal.scene == "charts" then e.rays = 0 end
  if pal.dark and pal.scene == "coils" then e.at = { 0.78, 0.2, 0.045 } end
  if pal.scene == "concrete" then e.at = { 0.7, 0.34, 0.12 } end
  if pal.scene == "ruin" then e.at = { 0.7, 0.62, 0.13 } end
  if not t or pal.still then return e end
  local gold, night
  if t < 0.42 then gold, night = 0, 0
  elseif t < 0.52 then gold, night = (t - 0.42) / 0.1, 0
  elseif t < 0.6 then gold, night = 1 - (t - 0.52) / 0.08, (t - 0.52) / 0.08
  elseif t < 0.86 then gold, night = 0, 1
  elseif t < 0.93 then gold, night = (t - 0.86) / 0.07 * 0.7, 1 - (t - 0.86) / 0.07
  else gold, night = 0.7 * (1 - (t - 0.93) / 0.07), 0 end
  gold, night = smooth(gold), smooth(night)
  local G1, N1 = { h("#5f6f9c"), h("#e0a080"), h("#ffc27a") }, { h("#0f1a33"), h("#22385c"), h("#4a6a86") }
  for i = 1, 3 do
    e.sky[i] = mix(mix(e.sky[i], G1[i], gold * 0.75), N1[i], night)
    e.far[i] = mix(mix(e.far[i], h("#a8685c"), gold * (0.32 - i * 0.05)), mix(h("#2c4660"), h("#14243a"), (i - 1) / 2), night * 0.86)
  end
  e.tint = { lerp(lerp(1, 1.0, gold), 0.5, night), lerp(lerp(1, 0.9, gold), 0.62, night), lerp(lerp(1, 0.8, gold), 0.86, night) }
  local day = t < 0.56 and t / 0.56 or (t - 0.56) / 0.44
  e.at = { 0.14 + day * 0.72, 0.5 - sin(day * math.pi) * 0.34, night > 0.5 and 0.042 or 0.07 }
  if t >= 0.56 and t < 0.86 then e.sun = h("#f4f0dc") end
  e.rays = (1 - night) * 0.9
  e.stars = night
  e.night = night
  if night > 0.25 or gold > 0.75 then e.lit = h("#ffd27a") end
  return e
end

return B
