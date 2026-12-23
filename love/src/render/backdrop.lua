-- Scenery. The country behind each course is painted in advance (tools/paint) as long sheets that wrap
-- round; here they are hung one behind another, slid past at different speeds and lit for the hour.
local G = require("src.gfx")
local U = require("src.util")
local lg = love.graphics
local B = {}

local floor, sin, cos, max, min, abs, pi = math.floor, math.sin, math.cos, math.max, math.min, math.abs, math.pi
local hash, noise, lerp, clamp, mix, smooth = U.hash, U.noise, U.lerp, U.clamp, U.mix, U.smooth
local PERIOD, PRINT = 8192 / 3, 1.5                          -- how far a sheet runs before it repeats, and its texels per px
local LEVEL = 432                                            -- where the horizon stands on a 720 px screen
local skyShader, inkShader, strip, glow

-- ── Hanging the sheets ──────────────────────────────────────────────
-- Sheets are decoded on another thread and arrive when they are ready; a course waits for nobody.
local scenes, recent = {}, {}
local ask, got, worker = love.thread.getChannel("sheets.ask"), love.thread.getChannel("sheets.got"), nil
local KEEP = 3

local function receive(m)
  local sc = scenes[m.scene]
  if not sc then return end                                  -- wanted once, not any more
  local L = sc[m.i]
  if m.err then error(m.err) end
  L.img = lg.newImage(m.data, { mipmaps = true })
  L.img:setWrap("repeat", L.tile and "repeat" or "clampzero"); L.img:setFilter("linear", "linear", 4); L.img:setMipmapFilter("linear", 0.35)
  L.w, L.h = L.img:getWidth() / PRINT, L.img:getHeight() / PRINT
  L.quad = lg.newQuad(0, 0, 1, 1, L.w, L.h)
  L.age = sc.hurry and 1 or 0
  sc.left = sc.left - 1
end

function B.want(name)
  for i, n in ipairs(recent) do if n == name then table.remove(recent, i) break end end
  recent[#recent + 1] = name
  if #recent > KEEP then scenes[table.remove(recent, 1)] = nil end
  local sc = scenes[name]
  if sc then return sc end
  local src = require("data.scenery." .. name)
  sc = { ink = {}, sun = src.sun, left = #src }
  for i, c in ipairs(src.ink) do sc.ink[i] = U.hex(c) end
  for i, L in ipairs(src) do
    sc[i] = setmetatable({}, { __index = L })
    ask:push({ scene = name, i = i, file = "assets/scenes/" .. L.file })
  end
  scenes[name] = sc
  if not worker then
    worker = love.thread.newThread([[
      require("love.image")
      local ffi = require("ffi")
      local ask, got = love.thread.getChannel("sheets.ask"), love.thread.getChannel("sheets.got")
      while true do
        local m = ask:demand()
        if not m.file then return end
        local ok, d = pcall(love.image.newImageData, m.file)
        if ok then
          local p, n = ffi.cast("uint8_t*", d:getFFIPointer()), d:getWidth() * d:getHeight() * 4
          for i = 0, n - 4, 4 do                              -- colour times alpha, so edges filter cleanly
            local a = p[i + 3]
            if a == 0 then p[i], p[i + 1], p[i + 2] = 0, 0, 0
            elseif a < 255 then p[i], p[i + 1], p[i + 2] = p[i] * a / 255, p[i + 1] * a / 255, p[i + 2] * a / 255 end
          end
          m.data = d
        else m.err = tostring(d) end
        got:push(m)
      end]])
    worker:start()
  end
  return sc
end
function B.quit() if worker then ask:clear(); ask:push({}); worker:wait(); worker = nil end end

function B.update(n) for _ = 1, n or 1 do local m = got:pop(); if not m then return end; receive(m) end end
function B.ready(name) local sc = B.want(name); return sc.left == 0 end
-- Stand and wait for a scene (screenshots, tests).
function B.finish(name) local sc = B.want(name); sc.hurry = true; 
  while sc.left > 0 do
    local m = got:demand(1)
    if m then receive(m) elseif not (worker and worker:isRunning()) then error("the scenery loader stopped: " .. tostring(worker and worker:getError())) end
  end
  for _, L in ipairs(sc) do L.age = 1 end end

function B.load()
  skyShader = lg.newShader([[
    extern vec3 ink[4]; extern vec3 sun; extern vec3 at; extern float ratio; extern float haze;
    vec4 effect(vec4 k, Image t, vec2 uv, vec2 sc) {
      float y = clamp(uv.y, 0.0, 1.0) * 3.0;
      vec3 col = mix(ink[0], ink[1], clamp(y, 0.0, 1.0));
      col = mix(col, ink[2], clamp(y - 1.0, 0.0, 1.0));
      col = mix(col, ink[3], clamp(y - 2.0, 0.0, 1.0));
      vec2 d = (uv - at.xy) * vec2(ratio, 1.0);
      float r = length(d);
      float g = max(0.0, 1.0 - r / (at.z * 7.0));
      col = mix(col, sun, g * g * haze);
      col = mix(col, sun, 1.0 - smoothstep(at.z - 0.0016, at.z + 0.0016, r));
      float n = fract(sin(dot(sc, vec2(12.9898, 78.233))) * 43758.5453);
      return vec4(col + (n - 0.5) / 160.0, 1.0);
    }]])
  -- the hour, laid over a painted sheet: cooled and drained by night, warmed at either end of the day
  inkShader = lg.newShader([[
    extern vec3 tint; extern vec3 air; extern float night; extern float mist;
    vec4 effect(vec4 c, Image t, vec2 uv, vec2 sc) {
      vec4 p = Texel(t, uv);
      if (p.a < 0.004) discard;
      p.rgb /= p.a;
      float l = dot(p.rgb, vec3(0.3, 0.55, 0.15));
      vec3 q = mix(p.rgb, vec3(l), night * 0.45) * tint;
      return vec4(mix(q, air, mist), p.a) * c;
    }]])
  strip = lg.newMesh(256, "strip", "stream")
  local d = love.image.newImageData(64, 64)
  d:mapPixel(function(x, y) local r = math.sqrt((x - 31.5) ^ 2 + (y - 31.5) ^ 2) / 32; return 1, 1, 1, max(0, 1 - r) ^ 2 end)
  glow = lg.newImage(d)
  -- the bits that stand on the turf
  local v = require("data.scenery.verge")
  B.verge = { img = lg.newImage("assets/scenes/verge.png", { mipmaps = true }), quads = {} }
  B.verge.img:setFilter("linear", "linear", 4)
  for scene, kinds in pairs(v.quads) do
    B.verge.quads[scene] = {}
    for kind, list in pairs(kinds) do
      local q = {}
      for i, r in ipairs(list) do q[i] = { lg.newQuad(r[1], r[2], r[3], r[4], v.w, v.h), r[3], r[4] } end
      B.verge.quads[scene][kind] = q
    end
  end
end

-- A painted plant or rock with its feet at x, y. Returns false if this scene has none of that kind.
function B.stand(scene, kind, x, y, s, n, flip)
  local k = B.verge.quads[scene] and B.verge.quads[scene][kind]
  if not k then return false end
  local q = k[n % #k + 1]
  lg.draw(B.verge.img, q[1], x, y, 0, s / 2 * (flip and -1 or 1), s / 2, q[2] / 2, q[3] - 6)
  return true
end
-- A clipped hedge, w by h, about the origin. The painted one is 200 texels across.
function B.topiary(scene, w, h, n)
  local k = (B.verge.quads[scene] or B.verge.quads.links).cube
  if not k then return false end
  local q = k[n % #k + 1]
  lg.setColor(1, 1, 1); lg.draw(B.verge.img, q[1], 0, 0, 0, w / 200, h / 200, q[2] / 2, q[3] - 6 - 108)
  return true
end
-- A cloud w wide and h tall, sitting on y.
function B.cloud(x, y, w, h, n)
  local k = B.verge.quads.clouds.cloud
  local q = k[n % #k + 1]
  lg.draw(B.verge.img, q[1], x, y, 0, w / 372, h / 128, q[2] / 2, q[3] - 14)
end

-- ── Small movements ─────────────────────────────────────────────────
local verts = {}
local function aurora(v)
  lg.setBlendMode("add")                                      -- bright just above the hem, feathered both ways
  for k = 0, 2 do
    local c = U.hex(({ "#4fd0b0", "#58a8e8", "#a070e0" })[k + 1])
    for part = 0, 1 do
      local n = 0
      for i = 0, min(120, floor(v.w / 14) + 1) do
        local x = i * v.w / min(120, floor(v.w / 14) + 1)
        local u = (x + v.cx * 0.02) * 0.004 + k * 2
        local y = v.hz * (0.3 + k * 0.13) + sin(u * 1.7 + v.t * 0.1) * 34 + sin(u * 4.1 - v.t * 0.07) * 11
        local tall = 100 + noise(u * 3 + v.t * 0.12, k) * 120
        local a = 0.3 * (0.25 + noise(u * 7, k + 4))
        n = n + 1; verts[n] = { x, y, 0, 0, c[1], c[2], c[3], a }
        n = n + 1; verts[n] = { x, part == 0 and y - tall or y + 50, 0, 0, c[1], c[2], c[3], 0 }
      end
      strip:setVertices(verts, 1, n); strip:setDrawRange(1, n); lg.setColor(1, 1, 1); lg.draw(strip)
    end
  end
  lg.setBlendMode("alpha")
end

local function birds(v, color, n, seed)
  G.set(color, 0.75 * (1 - v.night)); lg.setLineWidth(1.3); lg.setLineJoin("none")
  local gx = (v.t * 9 + seed * 700 - v.cx * 0.05) % (v.w + 500) - 250
  for i = 1, n do
    local x = gx + (hash(i, seed) - 0.5) * 190
    local y = v.hz * (0.42 + 0.1 * sin(v.t * 0.05 + seed)) + (hash(i, seed + 1) - 0.5) * 60 + sin(v.t * 0.4 + i) * 5
    local f = sin(v.t * (4 + hash(i, 3)) + i * 2) * (sin(v.t * 0.5 + i) > -0.2 and 1 or 0.15)
    local s = 3.4 + hash(i, seed + 2) * 2
    lg.line(x - s * 1.7, y - f * s * 0.7, x - s * 0.7, y - s * 0.45, x, y, x + s * 0.7, y - s * 0.45, x + s * 1.7, y - f * s * 0.7)
  end
  lg.setLineJoin("miter")
end

local function meteors(v)                                      -- it is an asteroid storm; some of it has not landed yet
  lg.setBlendMode("add")
  for i = 1, 4 do
    local T = 5 + i * 2.3
    local k, u = floor(v.t / T + i * 0.37), (v.t / T + i * 0.37) % 1 * T
    if u < 1.5 then
      local f = u / 1.5
      local x, y = hash(k, i) * v.w * 1.2 - f * 250, -30 + f * v.hz * (0.6 + hash(k, i + 5) * 0.35)
      local L = 60 + 60 * hash(k, i + 9)
      for q = 0, 7 do local a = q / 8; G.set("#ffb060", 0.4 * (1 - a) * min(1, (1 - f) * 5)); lg.circle("fill", x + a * L * 0.42, y - a * L, (1 - a) * 2.6 + 0.4) end
    end
  end
  lg.setBlendMode("alpha")
end

local function motes(v)                                        -- something small and luminous, going about its evening
  lg.setBlendMode("add")
  for i = 1, 26 do
    local x = (hash(i, 1) * (v.w + 200) - v.cx * (0.1 + 0.2 * hash(i, 6)) + sin(v.t * 0.13 + i) * 60) % (v.w + 200) - 100
    local y = v.hz * (0.55 + hash(i, 2) * 0.75) + sin(v.t * 0.21 + i * 2.1) * 26
    local a = max(0, sin(v.t * (0.4 + hash(i, 3) * 0.5) + i * 4)) ^ 2
    local r = 5 + 7 * hash(i, 4)
    lg.setColor(1, 0.85, 0.5, a * 0.5); lg.draw(glow, x, y, 0, r / 16, r / 16, 32, 32)
    lg.setColor(1, 0.95, 0.75, a); lg.circle("fill", x, y, 1.1)
  end
  lg.setBlendMode("alpha")
end

local function sparks(v, L, x0, y0)                            -- the towers are never quite off
  lg.setBlendMode("add")
  for i, l in ipairs(L.lamps or {}) do
    if l[3] < 5 and l[2] < 0 or l[3] >= 1 and abs(l[3] - l[4]) < 0.05 then
      local beat = floor(v.t * 11)
      if hash(beat, i * 3) < 0.09 then
        local px, py = (l[1] - x0) % PERIOD + l[3] / 2, y0 + l[2] + L.top
        if px < v.w + 40 then
          G.set("#c8f0ff", 0.9); lg.setLineWidth(1.3)
          for k = 1, 6 do local qx, qy = px + (hash(k + beat, i) - 0.4) * 26, py - hash(k * 3 + beat, i) * 12 + 5; lg.line(px, py, qx, qy); px, py = qx, qy end
        end
      end
    end
  end
  lg.setBlendMode("alpha")
end

local function instruments(v, L, x0, y0)                       -- the Institute's moving parts, by number: beam, bubbles, needle, electrons
  for i, l in ipairs(L.lamps or {}) do
    local x, y, kind = (l[1] - x0) % PERIOD, y0 + l[2] + L.top, l[5]
    if x > PERIOD - 200 then x = x - PERIOD end
    if x < v.w + 200 then
      if kind == 1 then
        lg.setBlendMode("add"); lg.setColor(0.4, 0.75, 0.65, (0.22 + 0.12 * sin(v.t * 1.4)) * L.age)
        lg.draw(glow, x, y, 0, l[4] / 16, l[4] / 16, 32, 32); lg.setBlendMode("alpha")
      elseif kind == 2 then
        local u = (v.t * (0.07 + 0.06 * hash(i, 2)) + hash(i, 3)) % 1
        G.set("#f1ead0", 0.5 * L.age * min(1, min(u, 1 - u) * 8)); lg.circle("fill", x + sin(v.t * 1.3 + i) * 2, y - u * l[4], l[3])
      elseif kind == 3 then
        local a = pi * (0.80 + 1.40 * (0.62 + 0.07 * sin(v.t * 0.5) + 0.03 * sin(v.t * 1.9)))
        G.set("#c0624a", L.age); lg.setLineWidth(l[4]); lg.line(x - cos(a) * 26, y - sin(a) * 26, x + cos(a) * l[3], y + sin(a) * l[3])
        G.set("#17323b", L.age); lg.circle("fill", x, y, 13)
      else
        local a, c, s = v.t * (0.9 + 0.2 * (i % 3)) + i * 2.1, cos(l[6]), sin(l[6])
        local ex, ey = cos(a) * l[3], sin(a) * l[4]
        G.set(({ "#c0624a", "#cf9d50", "#b9e0cc" })[i % 3 + 1], L.age); lg.circle("fill", x + ex * c - ey * s, y + ex * s + ey * c, 11)
      end
    end
  end
end

local LIVE = {
  links = { [1] = function(v) birds(v, "#5d6b62", 9, 1) end },
  downs = { [1] = function(v) birds(v, "#4a5560", 14, 2) end },
  willows = { [2] = function(v) birds(v, "#4c6a62", 7, 3) end },
  mesas = { [1] = function(v) birds(v, "#6b3a35", 3, 4) end },
  ruin = { [0] = meteors },
  coils = { [0] = aurora },
  cavern = { [3] = motes },
}
local ALIAS = { ruin = "storm" }                              -- where a palette's scene goes by another name in the paint shop
function B.sheets(palette) local s = require("src.courses").palettes[palette].scene; return ALIAS[s] or s end

-- ── Drawing ─────────────────────────────────────────────────────────
-- o: env, cx, cy, t, horizon
function B.draw(pal, w, h, o)
  local name = ALIAS[pal.scene] or pal.scene
  if B.hurry then B.finish(name) else B.update(1) end
  local sc, env = B.want(name), o.env
  local hz, cx, cy, t = o.horizon or h * 0.6, o.cx or 0, o.cy or 0, o.t or 0
  local v = { w = w, h = h, cx = cx, hz = hz, t = t, night = env.night }
  local old = lg.getShader()

  skyShader:send("ink", unpack(env.sky))
  skyShader:send("sun", env.sun); skyShader:send("at", env.at); skyShader:send("haze", env.haze)
  local deep = max(hz * 1.17, 40)                             -- the sky runs a little below the horizon, behind the hills
  skyShader:send("ratio", w / deep)
  lg.setShader(skyShader); lg.setColor(1, 1, 1); lg.draw(G.pixel, 0, 0, 0, w, deep); lg.setShader()
  G.set(env.sky[4]); lg.rectangle("fill", 0, deep - 0.5, w, max(0, h - deep) + 2)
  if (env.stars or 0) > 0.02 then
    for i = 1, 130 do
      local x, y = hash(i, 1) * w, hash(i, 2) ^ 1.3 * hz
      local tw = 0.55 + 0.45 * sin(t * (0.6 + hash(i, 3)) + i)
      G.set("#fff6dc", env.stars * tw * (0.3 + hash(i, 4) * 0.7) * (1 - 0.7 * y / hz)); lg.circle("fill", x, y, 0.7 + hash(i, 5) ^ 4 * 1.6)
    end
  end
  local live = LIVE[pal.scene] or {}
  if live[0] then live[0](v) end

  for i, L in ipairs(sc) do
    if L.img then
      L.age = min(1, L.age + 0.06)
      local x0 = cx * L.p + t * (L.drift or 0)
      local y0 = L.tile and -(cy * L.py) or L.sky and (hz - LEVEL) * 0.6 or hz - L.top + (L.py and (600 - cy) * L.py or 0)
      inkShader:send("tint", env.tint); inkShader:send("air", env.sky[4]); inkShader:send("night", env.night)
      inkShader:send("mist", env.night * (L.sky and 0.1 or 0.34 * (1 - L.p / 0.36)))
      lg.setShader(inkShader); lg.setColor(1, 1, 1, L.age)
      if L.tile then
        L.quad:setViewport(x0 % L.w, -y0 % L.h, w, h, L.w, L.h); lg.draw(L.img, L.quad, 0, 0)
      else
        L.quad:setViewport(x0 % L.w, 0, w, L.h, L.w, L.h); lg.draw(L.img, L.quad, 0, y0)
        if not L.sky then
          local b, k = L.base, env.night
          local function flat(c, y, hh)
            local g = c[1] * 0.3 + c[2] * 0.55 + c[3] * 0.15
            lg.setShader(); lg.setColor(lerp(c[1], g, k * 0.45) * env.tint[1], lerp(c[2], g, k * 0.45) * env.tint[2], lerp(c[3], g, k * 0.45) * env.tint[3], L.age); lg.rectangle("fill", 0, y, w, hh)
          end
          if y0 + L.h < h then flat(b, y0 + L.h - 0.5, h - y0 - L.h + 1) end
          if L.cap and y0 > 0 then flat(L.cap, -1, y0 + 1.5) end
        end
      end
      lg.setShader()
      if pal.scene == "vault" then instruments(v, L, x0, y0)
      elseif L.lamps and (env.lamps or 0) > 0.02 then
        for _, l in ipairs(L.lamps) do
          local x = (l[1] - x0) % PERIOD
          if x < w + 60 then
            local y = y0 + L.top + l[2]
            G.set("#ffd98a", env.lamps * L.age); lg.rectangle("fill", x, y, l[3], l[4])
            lg.setBlendMode("add"); lg.setColor(1, 0.72, 0.3, 0.34 * env.lamps * L.age)
            local r = (l[3] + l[4]) * 2.6; lg.draw(glow, x + l[3] / 2, y + l[4] / 2, 0, r / 32, r / 32, 32, 32); lg.setBlendMode("alpha")
          end
        end
      end
      if pal.scene == "coils" and L.lamps then sparks(v, L, x0, y0) end
    end
    if live[i] then live[i](v) end
  end
  lg.setShader(old)
end

-- Inks at a time of day. t in 0..1, or nil for the hour each scene was painted at.
function B.env(pal, t)
  local h = U.hex
  local src = require("data.scenery." .. (ALIAS[pal.scene] or pal.scene))
  local e = { sky = {}, tint = { 1, 1, 1 }, stars = pal.stars and 0.7 or 0, night = 0, lamps = pal.dark and 1 or 0, haze = 0.5 }
  for i = 1, 4 do e.sky[i] = h(src.ink[i]) end
  if src.sun then e.at = { src.sun[1], src.sun[2] * 720 / (LEVEL * 1.17), src.sun[3] * 720 / (LEVEL * 1.17) }; e.sun = h(src.sun[4]) else e.at = { -3, -3, 0.01 }; e.sun = { 1, 1, 1 } end
  if not t or pal.still then return e end
  local gold, night
  if t < 0.42 then gold, night = 0, 0
  elseif t < 0.52 then gold, night = (t - 0.42) / 0.1, 0
  elseif t < 0.6 then gold, night = 1 - (t - 0.52) / 0.08, (t - 0.52) / 0.08
  elseif t < 0.86 then gold, night = 0, 1
  elseif t < 0.93 then gold, night = (t - 0.86) / 0.07 * 0.7, 1 - (t - 0.86) / 0.07
  else gold, night = 0.7 * (1 - (t - 0.93) / 0.07), 0 end
  gold, night = smooth(gold), smooth(night)
  local G1 = { h("#5f6f9c"), h("#a9889c"), h("#f0a880"), h("#ffc98a") }
  local N1 = { h("#0c1630"), h("#182c50"), h("#2c4c70"), h("#4a7088") }
  local V1, between = { h("#2c3160"), h("#5c4c80"), h("#a56c86"), h("#dc9a7c") }, 4 * night * (1 - night)
  for i = 1, 4 do e.sky[i] = mix(mix(mix(e.sky[i], G1[i], gold * 0.8), N1[i], night), V1[i], between * 0.75) end
  local function hour(day, dusk, dark) return { lerp(lerp(1, dusk[1], gold), dark[1], night), lerp(lerp(1, dusk[2], gold), dark[2], night), lerp(lerp(1, dusk[3], gold), dark[3], night) } end
  e.tint = hour(1, { 1.04, 0.86, 0.72 }, { 0.42, 0.55, 0.78 })
  e.tint[1], e.tint[2] = e.tint[1] + between * 0.1, e.tint[2] - between * 0.06
  e.near = hour(1, { 1, 0.9, 0.8 }, { 0.5, 0.62, 0.86 })      -- the turf stays brighter: somebody has to find the ball
  -- the light is painted from the right, so the sun keeps to that side: up from the horizon, over, and down again
  local day = t < 0.56 and t / 0.56 or (t - 0.56) / 0.44
  e.at = { lerp(0.9, 0.62, day), 0.86 - sin(clamp(day * 1.08, 0, 1) * pi) * 0.6, night > 0.5 and 0.058 or 0.075 }
  if t >= 0.56 and t < 0.86 then e.sun = h("#f4f0dc"); e.haze = 0.3 end
  e.stars, e.night = night, night
  e.lamps = max(e.lamps, clamp(night * 2 + gold * 1.2 - 0.4, 0, 1))
  return e
end

return B
