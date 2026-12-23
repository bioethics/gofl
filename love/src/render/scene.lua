-- Puts a world on screen: camera, scenery, course, creatures, weather, and what the ball leaves behind.
local G = require("src.gfx")
local U = require("src.util")
local T = require("src.tuning")
local C = require("src.courses")
local Save = require("src.save")
local Sfx = require("src.sfx")
local Backdrop = require("src.render.backdrop")
local Ground = require("src.render.ground")
local Props = require("src.render.props")
local Fx = require("src.render.fx")
local Ball = require("src.render.ballart")
local lg = love.graphics
local floor, sin, cos, max, min, abs, pi = math.floor, math.sin, math.cos, math.max, math.min, math.abs, math.pi
local hash, lerp, clamp, mix, shade, hex, approach = U.hash, U.lerp, U.clamp, U.mix, U.shade, U.hex, U.approach

local S = {}
S.__index = S
local flat

function S.load()
  Ground.load(); Ball.load(); Backdrop.load()
  flat = lg.newShader([[extern vec3 tint; vec4 effect(vec4 c, Image t, vec2 uv, vec2 sc) { vec4 p = Texel(t, uv) * c; return vec4(p.rgb * tint, p.a); }]])
end

function S.new(world, palette, o)
  local s = setmetatable({ w = world, pal = C.palettes[palette], fx = Fx.new(), t = 0, shake = 0, trail = {}, o = o or {} }, S)
  s.ground = Ground.new(world, s.pal)
  s.cam = { x = world.ball.x + 200, y = world.ball.y - 120, z = 1, panX = 0, panY = 0 }
  s.day = s.o.day or 0.1
  s.prev = { x = world.ball.x, y = world.ball.y, a = 0 }
  s.squash = 0
  s:plant()
  world:on(function(...) s:hear(...) end)
  return s
end

-- ── What we hear and see when things happen ─────────────────────────
function S:hear(e, a, b, c)
  local w, fx, pal = self.w, self.fx, self.pal
  local bl = w.ball
  local x, y = bl.x, bl.y
  local turf = { pal.turf[1], pal.edge, pal.rough }
  if e == "bounce" then
    local g, r = w:loud(a)
    Sfx.play(b, g, 0.8 + r * 0.5)
    local n = floor(min(14, a * 0.9))
    if b == "bounceIce" then fx:burst(n, x, y + bl.r, { dir = -pi / 2, arc = 2.4, speed = 1 + a * 0.2, color = { "#e8f8fc", "#bfe4ee" }, r = 2, life = 26 })
    else fx:burst(n, x, y + bl.r, { dir = -pi / 2, arc = 2.6, speed = 1 + a * 0.22, color = b == "bumper" and { "#dc5c66", "#fff0dc" } or turf, r = 2.4, life = 30, shape = "chip" }) end
    if a > 9 then self.shake = max(self.shake, a * 0.25) end
    self.squash = min(0.34, a * 0.024)
  elseif e == "thunk" then
    local g, r = w:loud(a)
    Sfx.play(b.spin and b.def and b.def.rock and "bounce" or "thunk", g, 0.8 + r * 0.5)
    fx:burst(floor(min(8, a)), x, y, { speed = 1.6, color = { "#f4ecd8", "#b98d3e" }, r = 1.8, life = 20 })
    self.squash = min(0.3, a * 0.02)
  elseif e == "bumper" then
    Sfx.play("bumper", 0.9, 0.9 + min(0.6, b * 0.03)); fx:ring(a.x, a.y, a.r + 34, "#ffe9b0", 18)
    fx:burst(10, x, y, { speed = 4, color = { "#ffe08a", "#f4ecd8", "#b8352c" }, r = 2.6, life = 26 })
  elseif e == "sand" then
    Sfx.play("sand", w:loud(a)); fx:burst(floor(6 + min(26, a * 2)), b, c, { dir = -pi / 2, arc = 1.9, speed = 1.5 + a * 0.3, color = { "#ecd6a0", "#d8b877", "#fbeecb" }, r = 2.2, life = 34, g = 0.22 })
  elseif e == "splash" then
    local cols = c == "sand" and { "#ecd6a0", "#fbeecb" } or c == "ink" and { "#1c1814", "#3a332c" } or c == "lava" and { "#ffb03c", "#e8481c" } or { "#e8f8f6", "#8fd0d8", "#4f9fae" }
    local k = ({ sink = 1 })[1] or 1
    Sfx.play(c == "sand" and "sand" or "splash", 0.5)
    fx:burst(22, a, b, { dir = -pi / 2, arc = 1.6, speed = 6, color = cols, r = 3, life = 44, g = 0.26 })
    fx:ring(a, b, 40 * k, cols[1], 26)
  elseif e == "water" then Sfx.play("splash", 0.9)
  elseif e == "lava" then Sfx.play("lavaBurst")
  elseif e == "explosion" then
    Sfx.play(c >= 200 and "explosionBig" or "explosion", c >= 200 and 1 or 0.7); self:boom(a, b, c)
  elseif e == "impact" then
    local near = 1 - min(1, abs(a - self.cam.x) / 1100)
    if near > 0 then
      Sfx.play("asteroidImpact", 0.15 + near * 0.6); self.shake = max(self.shake, near * c * 0.2)
      fx:burst(26, a, b, { dir = -pi / 2, arc = 2, speed = 7, color = { pal.soil[1], pal.edge, "#ffb060" }, r = 4.5, life = 60, g = 0.2, shape = "chip" })
      fx:burst(10, a, b, { dir = -pi / 2, arc = 2.6, speed = 1.6, color = { "#3a2c30", "#54404a" }, r = 14, life = 80, g = -0.02, grow = 1.4, alpha = 0.6 })
    end
  elseif e == "lavaBurst" then Sfx.play("lavaBurst", 0.6)
  elseif e == "vaporise" then Sfx.play("ballVaporize"); fx:burst(30, a, b, { speed = 6, color = { "#ffe0a0", "#ff7a3a", "#f4ecd8" }, r = 3.4, life = 40 })
  elseif e == "shot" then
    Sfx.play("shot", 0.5 + a * 0.5, 0.85 + a * 0.4)
    fx:burst(12, x, y + bl.r, { dir = -pi / 2, arc = 2, speed = 3.4, color = turf, r = 2.8, life = 36, shape = "chip", g = 0.2 })
    self.trail = {}; self.cam.panX, self.cam.panY = 0, 0
  elseif e == "charge" then Sfx.play("superSlamCharge")
  elseif e == "slam" then Sfx.play("slam"); fx:ring(x, y, 34, "#f4ecd8", 16); self.shake = max(self.shake, 4); self.slamTrail = 22
  elseif e == "superSlam" then Sfx.play("superSlam", 0.7 + a * 0.3); fx:ring(x, y, 90, "#ffd27a", 24); fx:burst(24, x, y, { speed = 7, color = { "#ffd27a", "#fff4d8" }, r = 3, life = 28, shape = "line" }); self.shake = max(self.shake, 9); self.slamTrail = 34
  elseif e == "flap" then Sfx.play("flap"); fx:burst(7, x, y + bl.r, { dir = pi / 2, arc = 1.1, speed = 2.6, color = "#ffffff", r = 5, life = 26, g = 0, drag = 0.93, alpha = 0.7 })
  elseif e == "superFlap" then Sfx.play("superFlap")
  elseif e == "denied" then Sfx.play("slamDenied"); self.denied = 14
  elseif e == "glass" then
    Sfx.play("glassShatter"); fx:burst(30, a.x, a.y, { speed = 4, spread = 8, spreadY = a.h, vx = bl.vx * 0.3, color = { "#dff5f7", "#a8d8de", "#ffffff" }, r = 5, life = 60, g = 0.28, shape = "shard" })
  elseif e == "portal" then Sfx.play("portal"); fx:ring(a.x, a.y, 50, "#ffffff", 18); fx:ring(b.x, b.y, 60, "#ffffff", 22); self.cut = true
  elseif e == "twang" then Sfx.play("twang")
  elseif e == "whoosh" then Sfx.play("flap", 0.8, 0.8)
  elseif e == "compass" then Sfx.play("quill")
  elseif e == "splot" then Sfx.play("splash", 0.18, 1.3)
  elseif e == "slowIn" then Sfx.play("repulsorOff", 0.7)
  elseif e == "powerUp" then Sfx.play("repulsorOn") elseif e == "powerDown" then Sfx.play("repulsorOff")
  elseif e == "cloud" then Sfx.play("bounceSoft", 0.9); fx:burst(16, x, y, { speed = 2.4, color = "#ffffff", r = 8, life = 44, g = 0.01, alpha = 0.8 }); fx:word("bonk", x, y - 30, { size = 26 })
  elseif e == "birdieSeen" then if #self.fx.list < 1 then Sfx.play("birdie", 0.3) end
  elseif e == "birdie" then Sfx.play("birdie"); Sfx.play("reward", 0.8); fx:word("Birdie!", a, b - 34, { size = 40, color = "#ffe08a" }); fx:burst(26, a, b, { speed = 4, color = { "#ffffff", "#f0d060", "#5fa8c8" }, r = 3.4, life = 80, g = 0.04, drag = 0.95, shape = "chip" })
  elseif e == "spot" then if abs(a.c.x - x) < 900 then Sfx.play("enemySpot", 0.8); fx:word("!", a.c.x, a.c.y - a.r * 3, { size = 30, font = "title", color = "#ffe08a", life = 36 }) end
  elseif e == "gulp" then Sfx.play("enemyCatch"); fx:word("gulp", x, y - 46, { size = 24 })
  elseif e == "spit" then Sfx.play("flap", 0.7, 0.8); fx:burst(8, a, b, { dir = pi, arc = 1, speed = 4, color = "#d8f0e0", r = 2.4, life = 28 })
  elseif e == "turretFire" then if abs(a - self.cam.x) < 1100 then Sfx.play("turretFire", 0.8); fx:burst(6, a, b, { speed = 1.4, color = "#d8d0c0", r = 5, life = 26, g = -0.02, alpha = 0.6 }) end
  elseif e == "gust" then Sfx.play("windGust", a)
  elseif e == "void" or e == "lost" then Sfx.play("lost")
  elseif e == "zap" then Sfx.play("slamDenied"); fx:burst(12, a, b, { speed = 4, color = { "#fff0a0", "#ffffff" }, r = 2, life = 18, shape = "line" })
  elseif e == "edge" then Sfx.play("thunk", 0.7)
  elseif e == "launch" then Sfx.play(a == "missile" and "missileLaunch" or "flap")
  elseif e == "sputter" then Sfx.play("slamDenied")
  elseif e == "vehicleDone" then
    if a == "tee" then Sfx.play("reward"); fx:word("New tee", b, c - 60, { size = 34 }) end
    self.trail = {}
  elseif e == "sizzle" then if abs(a - self.cam.x) < 700 then Sfx.play("lavaBurst", 0.12, 1.4); fx:burst(4, a, b, { dir = -pi / 2, arc = 1, speed = 2, color = "#ff8a3c", r = 2, life = 20 }) end
  elseif e == "debris" then fx:burst(10, a.x, a.y, { speed = 6, color = { "#8a7f72", "#c9a24b", "#5a5048" }, r = 5, life = 60, g = 0.25, shape = "shard" })
  elseif e == "sink" then
    Sfx.play("sink"); fx:burst(30, a.x, a.y, { dir = -pi / 2, arc = 1.3, speed = 7, color = { "#f4ecd8", "#d9a441", "#b8352c", "#3f7a47", "#5fa8c8" }, r = 4, life = 90, g = 0.12, drag = 0.97, shape = "chip" }); fx:ring(a.x, a.y, 70, "#fff4d8", 30)
  elseif e == "paid" then Sfx.play("reward"); if b > 0 then fx:word("$" .. U.commas(b), a.x, a.y - 96, { size = 44, color = "#ffe08a", life = 110 }) else fx:word("Lovely", a.x, a.y - 96, { size = 40, color = "#ffe08a" }) end
  elseif e == "house" then fx:word("The halfway house is open", a.x, a.y - 150, { size = 34, color = "#fff3d0", life = 170 })
  elseif e == "tee" or e == "respawn" then self.trail = {}
  end
end

function S:boom(x, y, r)
  local fx = self.fx
  self.shake = max(self.shake, r * 0.09)
  fx:ring(x, y, r, "#fff0c0", 20)
  fx:burst(floor(r * 0.22), x, y, { speed = r * 0.06, color = { "#ffd27a", "#ff7a3a", "#e8481c", "#fff4d8" }, r = r * 0.06, life = 40, g = 0.05, drag = 0.93 })
  fx:burst(floor(r * 0.1), x, y, { speed = r * 0.02, color = { "#4a4046", "#6a5c5c", "#8a7a70" }, r = r * 0.16, life = 70, g = -0.03, grow = 1.1, alpha = 0.7, drag = 0.95 })
end

-- ── Planting: verge scenery that sits just behind the turf ──────────
function S:plant()
  local w, pal = self.w, self.pal
  local kinds = ({ links = { "round", "gorse", "poplar", "fence", "gorse", "round" }, mesas = { "saguaro", "stones", "saguaro" }, downs = { "round", "blossom", "fence", "gorse" }, willows = { "willow", "reeds", "reeds", "round" },
    alps = { "pine", "pine", "stones" }, domes = { "stones" }, ruin = { "dead", "stones" }, coils = { "lamp" }, cavern = { "shroom", "stones" } })[pal.scene]
  self.verge = {}
  if not kinds then return end
  for i = 0, floor(w.width / 170) do
    local q = hash(i, 91)
    if q < 0.62 then
      local x = i * 170 + hash(i, 92) * 120
      local y, clear = w.geo:groundY(x), true
      if y == math.huge then clear = false end
      for _, c in ipairs(w.cups) do if abs(c.x - x) < 150 then clear = false end end
      if abs(x - w.geo.teeX) < 170 then clear = false end
      for _, l in ipairs(w.liquids) do if x > l.x1 - 50 and x < l.x2 + 50 then clear = false end end
      for _, o in ipairs(w.objects) do if abs(o.x - x) < o.R + 60 and abs(o.y - y) < o.R + 160 then clear = false end end
      if clear and (abs(w.geo:groundY(x - 20) - y) > 14 or abs(w.geo:groundY(x + 20) - y) > 14 or w.geo:roofAbove(x, y) > y - 260) then clear = false end
      if clear then self.verge[#self.verge + 1] = { x = x, kind = kinds[floor(hash(i, 93) * #kinds) + 1], s = 0.75 + hash(i, 94) * 0.6, i = i } end
    end
  end
end

function S:drawVerge(view, env)
  local pal, w = self.pal, self.w
  local c1, c2 = mix(hex(pal.far[3]), hex(pal.turf[1]), 0.45), mix(hex(pal.far[3]), hex(pal.rough), 0.55)
  for _, v in ipairs(self.verge) do
    if v.x > view.x1 - 120 and v.x < view.x2 + 120 then
      local y = w.geo:groundY(v.x) + 5
      local s = v.s
      if Backdrop.trees[v.kind] then Backdrop.trees[v.kind](v.x, y, (v.kind == "poplar" and 130 or v.kind == "willow" and 120 or v.kind == "dead" and 80 or v.kind == "saguaro" and 74 or 96) * s, c1, c2)
      elseif v.kind == "blossom" then Backdrop.trees.round(v.x, y, 92 * s, hex("#f2c2c0"), hex("#c98f98"))
      elseif v.kind == "gorse" then
        for k = 0, 6 do G.set(k % 2 == 0 and c2 or c1); lg.circle("fill", v.x + (k - 3) * 9 * s, y - 8 * s - hash(k + v.i, 2) * 9 * s, (9 + hash(k + v.i, 3) * 6) * s) end
        for k = 0, 11 do G.set("#f0cf4c"); lg.circle("fill", v.x + (hash(k + v.i, 4) - 0.5) * 62 * s, y - 6 - hash(k + v.i, 5) * 20 * s, 2) end
      elseif v.kind == "stones" then
        for k = 0, 2 do local r = (10 + hash(k + v.i, 2) * 13) * s; G.set(shade(hex(pal.far[3]), -0.12)); lg.ellipse("fill", v.x + (k - 1) * 20 * s, y - r * 0.4, r, r * 0.75); G.set(shade(hex(pal.far[3]), 0.12)); lg.ellipse("fill", v.x + (k - 1) * 20 * s - r * 0.15, y - r * 0.52, r * 0.75, r * 0.5) end
      elseif v.kind == "reeds" then
        for k = 0, 9 do
          local x, h = v.x + (k - 5) * 6 * s, (26 + hash(k + v.i, 2) * 34) * s
          local lean = sin(self.t * 1.1 + k + v.i) * 2.4
          G.set(k % 2 == 0 and c1 or c2); lg.setLineWidth(2); lg.line(x, y, x + lean * 0.4, y - h * 0.5, x + lean, y - h)
          if hash(k + v.i, 3) < 0.4 then G.set("#7a5236"); lg.ellipse("fill", x + lean, y - h, 2.6, 7) end
        end
      elseif v.kind == "fence" then
        G.set(mix(hex("#e6dcc4"), hex(pal.far[3]), 0.35)); lg.setLineWidth(3)
        for k = -2, 2 do local x = v.x + k * 24; lg.line(x, w.geo:groundY(x) + 4, x, w.geo:groundY(x) - 24) end
        for r = 0, 1 do local pts = {}; for k = -2, 2 do local x = v.x + k * 24; pts[#pts + 1] = x; pts[#pts + 1] = w.geo:groundY(x) - 20 + r * 11 end; lg.line(pts) end
      elseif v.kind == "lamp" then
        G.set("#0d1626"); lg.setLineWidth(4); lg.line(v.x, y, v.x, y - 92 * s); G.set("#8fd0ee", 0.14); lg.circle("fill", v.x, y - 98 * s, 32); G.set("#c8ecfa"); lg.circle("fill", v.x, y - 98 * s, 8)
      elseif v.kind == "shroom" then
        for k = -1, 1 do local h = (22 + hash(k + v.i, 2) * 26) * s; local x = v.x + k * 17 * s
          G.set(shade(hex(pal.far[1]), 0.3)); lg.rectangle("fill", x - 2.5, y - h, 5, h); G.set("#e8b860", 0.13); lg.circle("fill", x, y - h, h * 0.9); G.set("#c98a44"); lg.arc("fill", x, y - h + 4, 11 * s, pi, pi * 2, 20); G.set("#f0d8a0"); lg.circle("fill", x - 3, y - h - 1, 1.6) end
      end
    end
  end
end

-- ── Camera ──────────────────────────────────────────────────────────
function S:focus() local v = self.w.vehicle; if v then return v.x, v.y, v.vx, v.vy end local b = self.w.ball; return b.x, b.y, b.vx, b.vy end

function S:updateCamera(dt)
  local c, w = self.cam, self.w
  local x, y, vx, vy = self:focus()
  if w.state == "held" then x, y, vx, vy = w.hold.x, w.hold.y, 0, 0; if w.hold.t < 20 then x, y = w.restX, w.restY end end
  local floorY = min(w.geo:groundY(x), 1e6)
  if floorY >= 1e6 then floorY = y end
  local zoomOn = Save.data.settings.zoom
  local tx, ty, tz
  if w.level.vertical then
    tz = min(1, G.w / (w.width + 40) * 1.0)
    tx, ty = w.width / 2, y - 60 - clamp(-vy * 6, -160, 160)
    ty = min(ty, w.geo.teeY - G.h * 0.32 / tz + 40)
  else
    local h = max(0, floorY - y)
    tz = zoomOn and clamp((G.h - 90) / (h * 1.12 + 420), 0.46, w.ball.resting and 1.14 or 1) or 1
    if self.aim then tz = min(tz, zoomOn and lerp(1, 0.66, self.aim.over or 0) or 1) end
    local ahead = G.w * 0.14 / tz
    tx = x + ahead + clamp(vx * 13, -260, 300)
    -- keep both ball and the ground beneath it in frame, ground resting around the lower third
    local below = min(floorY, y + (G.h * 0.62) / tz)
    ty = below - G.h * 0.2 / tz
    if y < ty - G.h * 0.4 / tz then ty = y + G.h * 0.4 / tz end
    if w.level.ceiling then ty = lerp(ty, y - 20, 0.45) end
  end
  tx, ty = tx + c.panX, ty + c.panY
  local half = G.w / 2 / tz
  if not w.level.vertical then tx = clamp(tx, T.leftWall + half - 60, max(T.leftWall + half, w.width - half + 60)) end
  if self.cut then self.cut = nil; if abs(tx - c.x) > G.w * 0.8 then c.x, c.y = lerp(c.x, tx, 0.7), lerp(c.y, ty, 0.7) end end
  if abs(tx - c.x) > 3200 then c.x, c.y = tx, ty end
  local fast = clamp((abs(vx) + abs(vy)) / 40, 0, 1)
  c.x = approach(c.x, tx, 0.07 + fast * 0.08, dt)
  c.y = approach(c.y, ty, 0.07 + fast * 0.07, dt)
  c.z = approach(c.z, tz, tz < c.z and 0.06 or 0.025, dt)
  self.shake = self.shake * 0.88 ^ (dt * 60)
  local hw, hh = G.w / 2 / c.z, G.h / 2 / c.z
  w.view.x1, w.view.x2, w.view.y1, w.view.y2 = c.x - hw, c.x + hw, c.y - hh, c.y + hh
end
function S:toWorld(sx, sy) local c = self.cam; return (sx - G.w / 2) / c.z + c.x, (sy - G.h / 2) / c.z + c.y end
function S:toScreen(x, y) local c = self.cam; return (x - c.x) * c.z + G.w / 2, (y - c.y) * c.z + G.h / 2 end

-- Called once per simulation tick, before the world moves.
function S:before() local b = self.w.ball; self.prev.x, self.prev.y, self.prev.a = b.x, b.y, b.a end
function S:tick()
  local w, b = self.w, self.w.ball
  self.fx:tick()
  self.squash = self.squash * 0.8
  if self.slamTrail then self.slamTrail = self.slamTrail - 1; if self.slamTrail <= 0 then self.slamTrail = nil end end
  if self.denied then self.denied = self.denied - 1; if self.denied <= 0 then self.denied = nil end end
  if U.len(b.x - self.prev.x, b.y - self.prev.y) > 120 then self.prev.x, self.prev.y = b.x, b.y; self.trail[#self.trail + 1] = false end
  if not b.resting and w.state == "play" and not w.captor then self.trail[#self.trail + 1] = { b.x, b.y, self.slamTrail and 1 or 0 }
  elseif #self.trail > 0 then table.remove(self.trail, 1) end
  if #self.trail > 46 then table.remove(self.trail, 1) end
  if w.gliding and w.ticks % 3 == 0 then self.fx:burst(2, b.x, b.y + b.r, { dir = pi / 2, arc = 0.9, speed = 3, color = "#ffffff", r = 4, life = 22, g = 0, alpha = 0.6 }) end
  if w.frozen and w.ticks % 2 == 0 then
    local a = love.math.random() * 6.28; local r = 46
    self.fx:add { x = b.x + cos(a) * r, y = b.y + sin(a) * r, vx = -cos(a) * 3, vy = -sin(a) * 3, g = 0, drag = 1, r = 2.6, life = 14, color = "#ffd27a", shape = "line", a = 0, spin = 0, grow = -1, alpha = 1 }
  end
  if w.vehicle and not w.vehicle.dead and w.vehicle.kind == "missile" then
    local v = w.vehicle
    self.fx:burst(2, v.x - cos(v.a) * 16, v.y - sin(v.a) * 16, { dir = v.a + pi, arc = 0.5, speed = 3, color = w.steer.boost and { "#ffd27a", "#ff7a3a" } or { "#e8e0d0", "#c8bfb0" }, r = 6, life = 34, g = -0.01, grow = 0.8, alpha = 0.7 })
  end
  for _, r in ipairs(w.rockets) do if w.ticks % 2 == 0 then self.fx:burst(1, r.x, r.y, { speed = 0.6, color = "#d8d0c4", r = 4.5, life = 30, g = -0.01, alpha = 0.6 }) end end
  if Save.data.settings.dayNight and not self.pal.still then self.day = (self.day + 1 / (60 * 260)) % 1 end
  self:hums()
end

function S:hums()
  local w, b = self.w, self.w.ball
  local pull, push, box = 0, 0, 0
  local live = not b.resting and w.state == "play"
  if live then
    for _, o in ipairs(w.objects) do
      if o.def.mag then
        local d = U.len(b.x - o.x, b.y - o.y)
        if d < o.field then local k = 1 - d / o.field; if o.def.mag > 0 then pull = max(pull, k) else push = max(push, k) end end
      elseif o.def.fan and abs(b.x - o.x) < 300 and abs(b.y - o.y) < 300 then box = max(box, 1 - U.len(b.x - o.x, b.y - o.y) / 300) end
    end
  end
  Sfx.loop("magnet", pull); Sfx.loop("repel", push); Sfx.loop("fanbox", box)
  local fx, fy = 0, 0
  if live and #w.geo.fans > 0 then fx, fy = w:fanForce() end
  Sfx.loop("fan", min(1, U.len(fx, fy) * 1.6))
  local sp = U.len(b.vx, b.vy)
  local whistle = live and not w.ground.on and clamp((sp - 14) / 40, 0, 0.8) or 0
  Sfx.loop("wind", max(w.wind and Save.data.settings.ambience and 0.15 + w.wind.env * 0.75 or 0, whistle * 0.7), 0.8 + (w.wind and w.wind.env or whistle) * 0.7)
  Sfx.loop("roll", live and w.ground.on and clamp(sp / 16, 0, 1) or 0, 0.7 + sp * 0.03)
  Sfx.loop("engine", w.vehicle and not w.vehicle.dead and w.vehicle.kind == "missile" and (w.steer.boost and 1 or 0.6) or 0, w.steer.boost and 1.4 or 1)
end

-- ── Drawing ─────────────────────────────────────────────────────────
local function cloudDraw(c, pal, env)
  local ghost = (c.ghost or 0) > 0 and 0.35 or 0.94
  local sq = 1 - (c.squash or 0) * 0.12
  lg.push(); lg.translate(c.x, c.y); lg.scale(1 + (1 - sq), sq)
  local lo, hi = mix(env.sky[2], hex("#8a9ab0"), 0.35), mix(hex("#ffffff"), env.sky[3], 0.18)
  G.set(lo, ghost); for _, p in ipairs(c.puffs) do lg.circle("fill", p[1], p[2] + 5, p[3], 32) end
  local l, r, low = 0, 0, 0
  for _, p in ipairs(c.puffs) do l, r, low = min(l, p[1] - p[3]), max(r, p[1] + p[3]), max(low, p[2] + p[3]) end
  l, r = l - 4 * c.s, r + 4 * c.s
  lg.rectangle("fill", l, low - 19 * c.s, r - l, 24 * c.s, 12 * c.s)
  G.set(hi, ghost); for _, p in ipairs(c.puffs) do lg.circle("fill", p[1] - 2, p[2] - 2, p[3] * 0.93, 32) end
  lg.rectangle("fill", l + 2 * c.s, low - 21 * c.s, r - l - 6 * c.s, 19 * c.s, 9.5 * c.s)
  lg.pop()
end

local function birdDraw(b, t)
  lg.push(); lg.translate(b.x, b.y); lg.scale(-1, 1)
  local f = sin(t * 11)
  G.set("#2f5f8a"); lg.polygon("fill", -16, -1, -30, -7, -27, 5)
  G.set("#5f9fc8"); lg.ellipse("fill", 0, 0, 18, 10, 28); G.set("#f6e8c8"); lg.ellipse("fill", 3, 4, 12, 5.5, 20)
  G.set("#5f9fc8"); lg.circle("fill", 14, -6, 7.5); G.set("#e0a040"); lg.polygon("fill", 20, -8, 30, -5, 20, -2)
  G.set("#1c1c1c"); lg.circle("fill", 16.5, -7.5, 1.5)
  G.set("#3f7fae"); lg.polygon("fill", -8, -3, 8, -3, -4, -4 - f * 19); lg.polygon("fill", -8, -3, 6, -3, -12, -2 - f * 15)
  lg.pop()
end

function S:flags(view, env, session)
  local w, t = self.w, self.t
  for _, c in ipairs(w.cups) do
    if c.x > view.x1 - 100 and c.x < view.x2 + 100 then
      local x, y = c.x, c.y + T.cup.depth
      if c.lid then
        G.set(c.gone and "#1a1214" or shade(hex(self.pal.turf[1]), 0.05)); lg.rectangle("fill", x - T.cup.mouth, c.y + T.cup.lip, T.cup.mouth * 2, 7, 2)
        if not c.gone then G.set(G.c.brass); lg.rectangle("fill", x - 9, c.y + T.cup.lip - 1.5, 18, 3, 1) end
      end
      local top = c.y - 92
      local down = c.lid and 46 or 0
      G.set("#fbf6e8"); lg.setLineWidth(3.2); lg.line(x, y - (c.lid and 24 or 0), x, top)
      G.set("#c8bfa8"); lg.setLineWidth(1.2); lg.line(x + 1.2, y - (c.lid and 24 or 0), x + 1.2, top)
      G.set(G.c.brass); lg.circle("fill", x, top, 3.6)
      local col = hex(self.pal.accent)
      if c.lid then col = hex("#9a937f") elseif session and session.sunk[c.i] then col = hex("#3f7a55") end
      local wind = w.wind and w.wind.dir * (0.4 + w.wind.env) or 1
      local pts, n = {}, 9
      local function wave(u) return sin(t * 5 - u * 4 + c.i) * 3.4 * u end
      for k = 0, n - 1 do
        local u1, u2 = k / n, (k + 1) / n
        local h1, h2 = 15 * (1 - u1 * 0.72), 15 * (1 - u2 * 0.72)
        local x1, x2 = x + u1 * 46 * U.sign(wind), x + u2 * 46 * U.sign(wind)
        local m1, m2 = top + 17 + down + wave(u1), top + 17 + down + wave(u2)
        G.set(shade(col, sin(t * 5 - u1 * 4 + c.i + 1) * 0.1)); lg.polygon("fill", x1, m1 - h1, x2, m2 - h2, x2, m2 + h2, x1, m1 + h1)
      end
      G.text(tostring(c.i), x + 14 * U.sign(wind), top + 9 + down + wave(0.25), "caps", 15, "#fff8e8", { align = "center" })
    end
  end
end

function S:tee(view)
  local w = self.w
  local x, y = w.geo.teeX, w.geo.teeY
  if x < view.x1 - 200 or x > view.x2 + 100 then return end
  for _, s in ipairs({ -30, 30 }) do G.set(shade(hex(self.pal.accent), -0.2)); lg.circle("fill", x + s, y - 4, 5); G.set(self.pal.accent); lg.circle("fill", x + s - 0.6, y - 4.8, 4) end
  local bx, by = x - 96, w.geo:groundY(x - 96)
  if by < math.huge and abs(by - y) < 40 then
    G.set("#5a4330"); lg.rectangle("fill", bx - 24, by - 46, 4, 50); lg.rectangle("fill", bx + 20, by - 46, 4, 50)
    G.set("#7a2c2c"); lg.rectangle("fill", bx - 34, by - 62, 68, 34, 3); G.set("#f4ecd8"); lg.setLineWidth(1.2); lg.rectangle("line", bx - 31, by - 59, 62, 28, 2)
    G.text("TEE", bx, by - 55, "caps", 18, "#f4ecd8", { align = "center", track = 2 })
  end
end

-- The halfway house, standing behind its green. The ground is drawn over its foundations.
function S:findSite(c)
  local w, best = self.w, 1e9
  for off = -420, 420, 20 do
    if abs(off) >= 140 then
      local x, lo, hi = c.x + off, 1e9, -1e9
      for q = -60, 60, 20 do local g = w.geo:groundY(x + q); lo, hi = min(lo, g), max(hi, g == math.huge and 1e9 or g) end
      local cost = (hi - lo) * 6 + abs(off) + (off > 0 and 60 or 0)
      for _, l in ipairs(w.liquids) do if x + 80 > l.x1 and x - 80 < l.x2 then cost = cost + 900 end end
      for _, o in ipairs(w.objects) do if abs(o.x - x) < 190 and abs(o.y - lo) < 260 then cost = cost + 500 end end
      for _, h in ipairs(w.cups) do if abs(h.x - x) < 100 then cost = cost + 900 end end
      if cost < best then best, self.site = cost, x end
    end
  end
  self.site = self.site or c.x - 170
  return self.site
end
function S:house(view, open)
  local w = self.w
  local x = self.site or self:findSite(w.house)
  if x < view.x1 - 120 or x > view.x2 + 120 then return end
  local y = -math.huge
  local lo = math.huge
  for q = -60, 60, 20 do local g = w.geo:groundY(x + q); if g < math.huge then y = max(y, g); lo = min(lo, g) end end
  if y == -math.huge then return end
  y = max(lo, y - 26)
  local wall, roof = "#efe4c8", shade(hex(self.pal.accent), -0.15)
  G.set("#6b5140"); lg.rectangle("fill", x - 62, y - 4, 124, 60)
  G.set(wall); lg.rectangle("fill", x - 56, y - 58, 112, 56)
  G.set(shade(hex(wall), -0.12)); lg.rectangle("fill", x + 22, y - 58, 34, 56)
  G.set(roof); lg.polygon("fill", x - 70, y - 56, x + 70, y - 56, x + 50, y - 92, x - 50, y - 92)
  G.set(shade(roof, -0.25)); lg.polygon("fill", x + 26, y - 56, x + 70, y - 56, x + 50, y - 92, x + 26, y - 92)
  G.set("#a5674a"); lg.rectangle("fill", x + 30, y - 110, 12, 24)
  G.set(open and "#ffd88a" or "#46525a")
  lg.rectangle("fill", x - 46, y - 44, 22, 20); lg.rectangle("fill", x + 28, y - 44, 20, 20)
  G.set("#fffaf0"); lg.setLineWidth(1.5)
  for _, q in ipairs({ { x - 46, 22 }, { x + 28, 20 } }) do lg.rectangle("line", q[1], y - 44, q[2], 20); lg.line(q[1] + q[2] / 2, y - 44, q[1] + q[2] / 2, y - 24) end
  G.set(open and "#5c3a28" or roof); lg.rectangle("fill", x - 14, y - 42, 24, 40)
  if open then G.set("#ffd88a"); lg.rectangle("fill", x - 11, y - 39, 18, 37) else G.set("#e9c766"); lg.circle("fill", x + 5, y - 21, 1.8) end
  G.set("#1f3f2f"); lg.rectangle("fill", x - 48, y - 82, 72, 18, 2)
  G.text(open and "HALFWAY" or "CLOSED", x - 12, y - 80, "caps", 12, "#f4ecd8", { align = "center", track = 1.5 })
end

-- Red marker peg at the furthest point reached in earlier rounds.
function S:peg(view, x)
  if x and math.abs(x - self.w.ball.x) < 40 and self.w.ball.resting then return end
  if not x or x < view.x1 - 60 or x > view.x2 + 60 or x < self.w.geo.teeX + 300 then return end
  local y = self.w.geo:groundY(x)
  if y == math.huge then return end
  G.set("#f4ecd8"); lg.setLineWidth(3); lg.line(x, y + 4, x, y - 40)
  G.set(G.c.red); lg.polygon("fill", x, y - 42, x - 44, y - 42, x - 36, y - 33, x - 44, y - 24, x, y - 24)
  G.text("best", x - 18, y - 42, "pencil", 16, "#f4ecd8", { align = "center" })
end

function S:ballTrail(bx, by)
  local tr = self.trail
  local r = self.w.ball.r
  local n = #tr
  for i = 2, n do
    local a, b = tr[i - 1], tr[i]
    if a and b then
      local u = i / n
      if b[3] == 1 then G.set("#ffb04c", u * 0.7) else G.set("#fffaf0", u * u * 0.42) end
      lg.setLineWidth(max(0.6, r * 1.5 * u * (b[3] == 1 and 1.2 or 0.8)))
      lg.line(a[1], a[2], i == n and bx or b[1], i == n and by or b[2])
    end
  end
end

function S:drawAim()
  local a = self.aim
  if not a then return end
  local w, b = self.w, self.w.ball
  local pts, cone, share, d, over = w:preview(a.dx, a.dy, 40)
  if not pts then return end
  a.share, a.over = share, over
  -- the elastic
  local k = d / max(1, U.len(a.dx, a.dy))
  local px, py = b.x - a.dx * k * 0.5, b.y - a.dy * k * 0.5
  local hot = mix(hex("#fff4dc"), hex("#ff6a3c"), share)
  G.set("#1a130c", 0.35); lg.setLineWidth(5); lg.line(b.x + 1, b.y + 2, px + 1, py + 2)
  G.set(hot); lg.setLineWidth(3.4 - share * 1.4); lg.line(b.x, b.y, px, py)
  G.set("#1a130c", 0.4); lg.circle("fill", px + 1, py + 2, 8); G.set(G.c.brass); lg.circle("fill", px, py, 8); G.set("#fff4dc"); lg.circle("fill", px, py, 4.5)
  -- wobble
  if cone > 0.004 then
    local ang = math.atan2(a.dy, a.dx)
    G.set("#fff4dc", 0.16); lg.arc("fill", "pie", b.x, b.y, 90 + share * 90, ang - cone, ang + cone, 16)
  end
  for i = 1, #pts, 2 do
    local u = i / #pts
    if (i + 1) / 2 % 2 == 0 then
      G.set("#1a130c", 0.3 * (1 - u)); lg.circle("fill", pts[i] + 1, pts[i + 1] + 1.5, 4.4 - u * 2.4)
      G.set("#fffaf0", 1 - u * 0.75); lg.circle("fill", pts[i], pts[i + 1], 4 - u * 2.4)
    end
  end
end

function S:drawBall(x, y, a, tint)
  local w, b = self.w, self.w.ball
  if w.state == "held" or w.vehicle or w.state == "over" then return end
  if w.captor then return end
  local sp = U.len(b.vx, b.vy)
  local alpha, r = 1, b.r
  if w.state == "sinking" then r = b.r * (1 - U.smooth((w.sink.t - 18) / 22) * 0.35) end
  local st = clamp((sp - 12) / 120, 0, 0.16)
  lg.push(); lg.translate(x, y)
  if self.env.night > 0.2 or self.pal.dark then G.set("#fff0c8", 0.16); lg.circle("fill", 0, 0, r * 3.2) G.set("#fff0c8", 0.12); lg.circle("fill", 0, 0, r * 2.1) end
  local turn = a
  if st > 0.01 and not b.def.specials.cube then
    local ang = math.atan2(b.vy, b.vx)
    lg.rotate(ang); lg.scale(1 + st, 1 - st); lg.rotate(-ang)
  elseif self.squash > 0.02 and not b.def.specials.cube then
    local g = w.ground
    local ang = g and g.nx and math.atan2(g.ny, g.nx) or -pi / 2
    lg.rotate(ang); lg.scale(1 - self.squash, 1 + self.squash * 0.7); lg.rotate(-ang)
  end
  local bright = { max(0.75, tint[1]), max(0.75, tint[2]), max(0.8, tint[3]) }
  Ball.draw(b.def, 0, 0, r, { turn = turn, alpha = alpha, tint = bright, ink = w.ink / 6 * 0.85, zoom = self.cam.z })
  if w.frozen then local k = clamp((w.charge - T.superSlamHold) / w:superSlamMax(), 0, 1); G.set("#ffd27a"); lg.setLineWidth(3); lg.arc("line", "open", 0, 0, r + 11, -pi / 2, -pi / 2 + k * pi * 2, 40) end
  lg.pop()
end

function S:nature(view)                                      -- bichos, capes, survey lines, splots
  local w, t = self.w, self.t
  for _, c in ipairs(w.capes) do
    if max(c.ax, c.bx) > view.x1 - 80 and min(c.ax, c.bx) < view.x2 + 80 then
      local dx, dy = c.bx - c.ax, c.by - c.ay
      local l = U.len(dx, dy); local ux, uy = dx / l, dy / l
      G.set(c.color, 0.22 + (c.lit or 0) * 0.3); lg.setLineWidth(c.hw * 2); lg.line(c.ax, c.ay, c.bx, c.by)
      for _, s in ipairs(c.ribbons) do
        local pts = {}
        for k = 0, 14 do
          local u = k / 14
          local o = s.off * c.hw * 0.7 + sin(u * 7 - t * s.speed * 1.6 + s.phase) * c.hw * 0.3
          pts[#pts + 1] = c.ax + dx * u - uy * o; pts[#pts + 1] = c.ay + dy * u + ux * o
        end
        G.set(s.color, 0.9); lg.setLineWidth(s.width); lg.line(pts)
      end
      G.set("#fff8e8", 0.85)
      for k = 0, 2 do local u = (k / 3 + t * 0.5) % 1; local x, y = c.ax + dx * u, c.ay + dy * u; lg.polygon("fill", x + ux * 10, y + uy * 10, x - ux * 5 - uy * 8, y - uy * 5 + ux * 8, x - ux * 5 + uy * 8, y - uy * 5 - ux * 8) end
    end
  end
  for _, q in ipairs(w.bichos) do
    if abs(q.x - (view.x1 + view.x2) / 2) < (view.x2 - view.x1) / 2 + q.reach then
      for _, p in ipairs(q.plates) do
        local a = (q.theta or q.phase) + p.off
        lg.push(); lg.translate(q.x, q.y); lg.rotate(a)
        local c = hex(p.color)
        G.set(shade(c, -0.3)); lg.rectangle("fill", p.r0 - p.ht, -p.ht + 2, p.len + p.ht * 2, p.ht * 2, p.ht)
        G.set(mix(c, { 1, 1, 1 }, (q.lit or 0) * 0.5)); lg.rectangle("fill", p.r0 - p.ht, -p.ht, p.len + p.ht * 2, p.ht * 2 - 2, p.ht)
        G.set(shade(c, 0.3)); lg.polygon("fill", p.r0 + 4, -p.ht * 0.55, p.r0 + p.len, -p.ht * 0.2, p.r0 + 4, p.ht * 0.3)
        lg.pop()
      end
      G.set("#231318"); lg.circle("fill", q.x, q.y, q.hub); G.set(q.color); lg.circle("fill", q.x, q.y, q.hub * 0.6)
    end
  end
  if w.nibs then
    for _, s in ipairs(w.nibs) do
      local tr = s.trail
      for i = 2, #tr do
        local a, b = tr[i - 1], tr[i]
        local age = (w.ticks - b[3]) / 252
        G.set("#231d16", 0.9 * (1 - age ^ 3)); lg.setLineWidth(4.6 - age * 1.6)
        lg.line(a[1], a[2], b[1], b[2])
        if b[4] % 60 == 0 then local nx, ny = -(b[2] - a[2]), b[1] - a[1]; local l = max(0.1, U.len(nx, ny)); lg.setLineWidth(1.4); lg.line(b[1] - nx / l * 8, b[2] - ny / l * 8, b[1] + nx / l * 8, b[2] + ny / l * 8) end
      end
      lg.push(); lg.translate(s.x, s.y); lg.rotate(s.a)
      G.set("#c9a24b"); lg.polygon("fill", 6, 0, -8, -6, -18, -4, -18, 4, -8, 6); G.set("#231d16"); lg.setLineWidth(1); lg.line(4, 0, -9, 0); lg.circle("fill", -9, 0, 1.6)
      G.set("#8a3a2c"); lg.push(); lg.translate(-18, 0); lg.rotate(-0.5); lg.rectangle("fill", -34, -3, 34, 6, 3); lg.pop()
      lg.pop()
    end
  end
  for _, s in ipairs(w.splots) do
    local a = 0.8 * min(1, (420 - s.t) / 120)
    G.set("#15110f", a); lg.ellipse("fill", s.x, s.y, s.r * 1.5, s.r * 0.55)
    for _, l in ipairs(s.lobes) do lg.circle("fill", s.x + l[1], s.y + l[2], l[3]) end
  end
end

function S:weather(view)
  local w, t = self.w, self.t
  if w.wind then
    local k = w.wind
    lg.setLineWidth(1.6)
    for i = 1, 26 do
      local sp = 260 + hash(i, 2) * 420
      local span = view.x2 - view.x1 + 400
      local x = view.x1 - 200 + ((hash(i, 1) * span + self.gale * sp) % span)
      local y = view.y1 + hash(i, 3) * (view.y2 - view.y1)
      local l = (26 + hash(i, 4) * 70) * (0.3 + k.env) * k.dir
      G.set("#ffffff", (0.10 + hash(i, 5) * 0.3) * (0.25 + k.env)); lg.line(x, y, x - l * 0.5, y + sin(t * 2 + i) * 3, x - l, y)
    end
  end
end

function S:vehicle()
  local v = self.w.vehicle
  if not v then return end
  for i = 2, #v.trail do local u = i / #v.trail; G.set("#fffaf0", u * 0.35); lg.setLineWidth(u * 6); lg.line(v.trail[i - 1][1], v.trail[i - 1][2], v.trail[i][1], v.trail[i][2]) end
  lg.push(); lg.translate(v.x, v.y); lg.rotate(v.a)
  if v.kind == "missile" then
    G.set("#7a2c2c"); lg.polygon("fill", -16, -5, -26, -13, -22, -3); lg.polygon("fill", -16, 5, -26, 13, -22, 3)
    G.set("#d8ceb4"); lg.rectangle("fill", -20, -6, 32, 12, 3); G.set("#f4ecd8"); lg.rectangle("fill", -20, -6, 32, 7, 3)
    G.set("#b8352c"); lg.polygon("fill", 11, -6, 26, 0, 11, 6); lg.rectangle("fill", -8, -6, 5, 12)
    G.set("#2f5f7a"); lg.circle("fill", 4, -1, 3)
  else
    if math.cos(v.a) < 0 then lg.scale(1, -1) end
    G.set("#cfc4a8"); lg.polygon("fill", 26, 0, -20, 4, -13, 13); G.set("#fffaf0"); lg.polygon("fill", 26, 0, -24, -10, -16, 2); G.set("#e6dcc4"); lg.polygon("fill", 26, 0, -16, 2, -20, 5)
    G.set("#2f5f7a", 0.8); lg.setLineWidth(1); lg.line(-14, -5, 14, -2)
  end
  lg.pop()
end

local WHITE = { 1, 1, 1 }
-- session is optional (the editor and posters draw without one).
function S:draw(alpha, dt, session, hide)
  local w, c, pal = self.w, self.cam, self.pal
  self.t = self.t + dt
  self.gale = (self.gale or 0) + (w.wind and w.wind.dir * w.wind.strength or 0) * dt
  if not self.frozenCam then self:updateCamera(dt) end
  local env = Backdrop.env(pal, Save.data.settings.dayNight and self.day or nil)
  if pal.scene == "links" and not Save.data.settings.dayNight then env = Backdrop.env(pal) end
  self.env = env
  local tint = env.tint
  local hw, hh = G.w / 2 / c.z, G.h / 2 / c.z
  local view = { x1 = c.x - hw, x2 = c.x + hw, y1 = c.y - hh, y2 = c.y + hh }

  local horizon = w.level.vertical and G.h * 0.62 or clamp(G.h * 0.6 + (340 - c.y) * 0.1 * c.z, G.h * 0.5, G.h * 1.05)
  Backdrop.draw(pal, G.w, G.h, { env = env, cx = c.x, cy = c.y, t = self.t, horizon = horizon })

  local sx, sy = 0, 0
  if Save.data.settings.shake and self.shake > 0.2 then sx, sy = (love.math.random() - 0.5) * self.shake * 2, (love.math.random() - 0.5) * self.shake * 2 end
  lg.push()
  lg.translate(G.w / 2 + sx, G.h / 2 + sy); lg.scale(c.z); lg.translate(-c.x, -c.y)

  flat:send("tint", tint)
  local function lit() lg.setShader(flat) end
  local function inView(x, y, r) return x > view.x1 - r and x < view.x2 + r and y > view.y1 - r and y < view.y2 + r end

  lit()
  self:drawVerge(view, env)
  for _, k in ipairs(w.clouds) do if inView(k.x, k.y, 200) then cloudDraw(k, pal, env) end end
  if w.birdie then birdDraw(w.birdie, self.t) end
  for _, o in ipairs(w.objects) do
    if o.moves and inView(o.x, o.y, o.R + 400) then Props.track(o) end
  end
  for _, o in ipairs(w.objects) do                           -- what sits behind the ball
    if o.def.shape == "field" and not o.def.critter and not o.def.turret and inView(o.x, o.y, o.R + 60) then
      local on = w:flickerOn(o)
      if on > 0 then Props.draw(o, self.t, w, pal) end
      lit()
    end
  end
  lg.setShader()
  self.ground:liquids(view, self.t, tint, env)
  lit()
  self:nature(view)
  for _, s in ipairs(w.level.socks or {}) do
    if inView(s.x, s.y, 120) then
      local k = w.wind or { env = 0, dir = 1 }
      G.set("#d8d0bc"); lg.setLineWidth(3); lg.line(s.x, s.y + 4, s.x, s.y - 54)
      lg.push(); lg.translate(s.x, s.y - 50); lg.scale(k.dir, 1); lg.rotate((1 - k.env) * 1.2 + sin(self.t * 6) * 0.05)
      for q = 0, 4 do G.set(q % 2 == 0 and "#d8542c" or "#f4ecd8"); lg.polygon("fill", q * 11, -8 + q * 0.9, q * 11 + 11, -7 + q * 0.9, q * 11 + 11, 7 - q * 0.9, q * 11, 8 - q * 0.9) end
      lg.pop()
    end
  end
  for _, s in ipairs(w.spits) do G.set("#ff7a2c"); lg.circle("fill", s.x, s.y, 7); G.set("#ffd870"); lg.circle("fill", s.x - 1, s.y - 1, 4) end
  if not hide then self:flags(view, env, session) end
  for _, o in ipairs(w.objects) do                           -- hanging and buried rock goes in behind the soil
    if o.def.rock and inView(o.x, o.y, o.R + 20) then Props.draw(o, self.t, w, pal) end
  end
  for _, o in ipairs(w.objects) do if o.id == "tower" and inView(o.x, o.y, o.R) then Props.draw(o, self.t, w, pal) end end
  lg.setShader()
  if not hide and w.house then self:house(view, session and session.camp) end
  self.ground:draw(view, self.t, tint, w.wind and w.wind.dir * w.wind.env or 0)
  lit()
  if not hide then self:tee(view); if session and not session.endless and session.round > 1 then self:peg(view, session.furthest) end end
  for _, o in ipairs(w.objects) do
    if o.def.shape ~= "field" and not o.def.rock and o.id ~= "tower" and inView(o.x, o.y, o.R + 20) then
      local on = w:flickerOn(o)
      if on > 0.02 then
        if o.flicker then lg.setShader() end
        if on < 0.98 then G.set("#ffffff", 0.5 * (1 - on)) end
        if on >= 0.5 then Props.draw(o, self.t, w, pal) end
        lit()
      end
      if on < 0.5 and o.flicker then lg.push(); lg.translate(o.x, o.y); lg.rotate(o.a); G.set("#ffffff", 0.4); lg.setLineWidth(1.5); G.dashed(-o.w / 2, -o.h / 2, o.w / 2, -o.h / 2, 6, 6); G.dashed(o.w / 2, o.h / 2, -o.w / 2, o.h / 2, 6, 6); G.dashed(-o.w / 2, o.h / 2, -o.w / 2, -o.h / 2, 6, 6); G.dashed(o.w / 2, -o.h / 2, o.w / 2, o.h / 2, 6, 6); lg.pop() end
    end
  end
  for _, o in ipairs(w.objects) do
    if (o.def.critter or o.def.turret) and inView(o.c and o.c.x or o.x, o.c and o.c.y or o.y, 160) then Props.draw(o, self.t, w, pal) end
  end
  if w.level.boundaryDrop then
    lg.setShader()
    for _, x in ipairs({ T.leftWall, w.width }) do
      G.set("#fff0a0", 0.5 + 0.3 * sin(self.t * 8)); lg.setLineWidth(2)
      local f = floor(self.t * 12)
      local py, px = floor(view.y1 / 30) * 30, x
      while py < view.y2 do local qx = x + (hash(py + f, 1) - 0.5) * 14; lg.line(px, py, qx, py + 30); px, py = qx, py + 30 end
    end
  end
  lg.setShader()
  for _, d in ipairs(w.drips) do G.set("#ff8a3c"); lg.ellipse("fill", d.x, d.y, 3.6, 6) end
  for _, r in ipairs(w.rockets) do
    lg.push(); lg.translate(r.x, r.y); lg.rotate(math.atan2(r.vy, r.vx)); G.set("#7a2c2c"); lg.polygon("fill", -9, -7, -4, 0, -9, 7); G.set("#f4ecd8"); lg.rectangle("fill", -9, -3.6, 14, 7.2, 2); G.set("#b8352c"); lg.polygon("fill", 5, -3.6, 12, 0, 5, 3.6); G.set("#ffd27a"); lg.circle("fill", -11, 0, 3 + love.math.random() * 2); lg.pop()
  end
  for _, r in ipairs(w.rocks) do
    for i = 1, #r.trail do local u = i / #r.trail; G.set(i % 2 == 0 and "#ff7a2c" or "#ffd070", u * 0.45); lg.circle("fill", r.trail[i][1], r.trail[i][2], r.r * u * 0.85) end
    lg.push(); lg.translate(r.x, r.y); lg.rotate(r.a); G.set("#2c2028"); lg.polygon("fill", r.verts); G.set("#ff8a3c"); lg.setLineWidth(3); lg.polygon("line", r.verts); G.set("#4c3a40"); lg.circle("fill", -r.r * 0.2, -r.r * 0.2, r.r * 0.36); lg.pop()
  end
  local bx, by, ba = lerp(self.prev.x, w.ball.x, alpha), lerp(self.prev.y, w.ball.y, alpha), lerp(self.prev.a, w.ball.a, alpha)
  if w.ball.resting then bx, by, ba = w.ball.x, w.ball.y, w.ball.a end
  self:ballTrail(bx, by)
  self:drawAim()
  if not hide then self:drawBall(bx, by, ba, tint) end
  self:vehicle()
  self.fx:draw()
  self:weather(view)
  self.fx:drawWords()
  if self.over then self.over(view) end
  lg.pop()
  lg.setShader()
end

return S
