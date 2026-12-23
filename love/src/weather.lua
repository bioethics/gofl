-- What the sky gets up to: solid clouds, the birdie, wind, falling rock, and the surveyors'
-- wet ink lines on the Cartographies course.
local U = require("src.util")
local T = require("src.tuning")

local abs, sqrt, min, max, floor, sin, cos = math.abs, math.sqrt, math.min, math.max, math.floor, math.sin, math.cos
local rnd = math.random

local AST = { minT = 68, maxT = 300, most = 8, rMin = 12, rMax = 52, bias = 2.2, height = 160, spread = 0.35, vMin = 5, vMax = 10, tilt = 26,
  cluster = 0.18, lavaR = 34, lavaP = 0.3, meteorR = 26, meteorP = 0.3 }
local WIND = { accel = 0.075, floor = 0.12, cycle = 90, layer = 130, low = 0.18 }
local SURV = { n = 6, speed = 2.2, turn = 0.05, lo = 90, hi = 430, avoid = 130, cross = 13, life = 252, r = 2.6, bounce = 0.55, margin = 300 }

return function(World)

function World:skyInit()
  self.view = { x1 = -500, x2 = 780, y1 = 0, y2 = 720 }
  self.clouds = {}
  local lvl = self.level
  if not (lvl.noClouds or lvl.ceiling or lvl.asteroidStorm) then
    local seed = lvl.seed or #(lvl.name or "x") * 31
    local x, i = -200, 0
    while x < self.width + 400 do
      i = i + 1
      local s = 0.8 + U.hash(i, seed) * 0.9
      local c = { x = x, y = -350 - U.hash(i, seed + 1) * 260, s = s, puffs = {}, v = 0.08 + U.hash(i, seed + 2) * 0.12, seed = i }
      local n = 3 + floor(U.hash(i, seed + 3) * 3)
      for k = 1, n do
        local u = (k - 1) / (n - 1) - 0.5
        c.puffs[k] = { u * 110 * s, (abs(u) * 26 - 12 - U.hash(i * 7 + k, seed) * 12) * s, (30 - abs(u) * 26 + U.hash(i * 5 + k, seed) * 8) * s }
      end
      c.w = 90 * s
      self.clouds[i] = c
      x = x + 460 + U.hash(i, seed + 4) * 700
    end
  end
  self.birdie = nil
  self.birdT = 1500 + rnd() * 1800
  self.wind = lvl.windy and { t = 0, env = 0, dir = 1, strength = WIND.floor, accel = 0 } or nil
  self.rocks, self.rockT = {}, 60
  self.nibs, self.nibPrev = lvl.cartography and {} or nil, nil
end

-- ── Clouds ──────────────────────────────────────────────────────────
function World:hitClouds()
  local b = self.ball
  if b.y > -250 or #self.clouds == 0 then return end
  for _, c in ipairs(self.clouds) do
    if (c.ghost or 0) <= 0 and abs(b.x - c.x) < c.w + b.r and abs(b.y - c.y) < c.w then
      for _, p in ipairs(c.puffs) do
        local dx, dy = b.x - c.x - p[1], b.y - c.y - p[2]
        local r = p[3] * 0.92 + b.r
        local d2 = dx * dx + dy * dy
        if d2 < r * r and d2 > 1e-4 then
          local d = sqrt(d2)
          local nx, ny = dx / d, dy / d
          b.x, b.y = b.x + nx * (r - d), b.y + ny * (r - d)
          local vn = b.vx * nx + b.vy * ny
          if vn < 0 then
            b.vx, b.vy = b.vx - 1.35 * vn * nx, b.vy - 1.35 * vn * ny
            if vn < -1.5 then
              b.vx, b.vy = b.vx * 0.86, b.vy * 0.86
              if self.ticks - (c.last or -99) > 45 then self.shotSolid = "cloud"; self:emit("cloud", c, -vn) end
              c.last = self.ticks
              c.squash = 1
            end
          end
          c.settle = (c.settle or 0) + 1
          if c.settle > 28 then c.ghost, c.settle = 70, 0 end      -- it was only ever vapour
          return
        end
      end
    end
  end
end

-- ── Wind ────────────────────────────────────────────────────────────
function World:windPush()
  local w, b = self.wind, self.ball
  if not w then return end
  local h = max(0, self.geo:groundY(b.x) - b.y)
  b.vx = b.vx + w.accel * (WIND.low + (1 - WIND.low) * min(1, h / WIND.layer)) / self:stat("weight")
end
local function windTick(self)
  local w = self.wind
  w.t = w.t + 1 / 60
  local function wave(p, o) return 0.5 + 0.5 * sin(w.t * U.TAU / p + o) end
  local env = wave(22, 0) * 0.7 + wave(8.5, 1.7) * 0.24 + wave(3, 4.2) * 0.06
  local turn = cos(w.t * U.TAU / WIND.cycle)
  w.dir = turn >= 0 and 1 or -1
  local e = env * abs(turn)
  if e > 0.7 and w.env <= 0.7 then self:emit("gust", e) end
  w.env = e
  w.strength = WIND.floor + (1 - WIND.floor) * e
  w.accel = WIND.accel * w.strength * w.dir
end

-- ── Asteroid Storm ──────────────────────────────────────────────────
local function newRock(self)
  if #self.rocks >= AST.most then return end
  local v, b = self.view, self.ball
  local w = v.x2 - v.x1
  local r = AST.rMin + rnd() ^ AST.bias * (AST.rMax - AST.rMin)
  local lead = U.clamp(b.vx / 14, -1, 1) * w * 0.35
  local n, verts, a0 = 7 + floor(rnd() * 4), {}, rnd() * U.TAU
  for i = 0, n - 1 do
    local a = a0 + i / n * U.TAU + (rnd() - 0.5) * 0.3
    local d = r * (0.8 + rnd() * 0.2)
    verts[#verts + 1] = cos(a) * d; verts[#verts + 1] = sin(a) * d
  end
  local tilt = math.rad((rnd() * 2 - 1) * AST.tilt)
  local sp = AST.vMin + rnd() * (AST.vMax - AST.vMin)
  self.rocks[#self.rocks + 1] = { x = v.x1 - w * AST.spread + rnd() * w * (1 + 2 * AST.spread) + lead, y = v.y1 - AST.height - rnd() * 80,
    vx = sin(tilt) * sp, vy = cos(tilt) * sp, r = r, verts = verts, a = 0, spin = (rnd() - 0.5) * 0.12, trail = {} }
end

local function rockLands(self, r, y)
  local x = r.x
  for _, h in ipairs(self.cups) do if abs(h.x - x) < 200 then self:emit("impact", x, y, r.r); return end end
  if abs(self.geo.teeX - x) < 200 then self:emit("impact", x, y, r.r); return end
  local k = 0.3 + rnd() ^ 1.4 * 0.7
  local depth, R = r.r * 0.9 * k, r.r * 1.9 / k ^ 0.5
  local sig = R / 2.6
  self:crater(x, R, function(px)
    local u = (px - x) / sig
    local q = min(1, abs(px - x) / R)
    return depth * (1 - u * u) * math.exp(-u * u / 2) * (1 - U.smooth((q - 0.7) / 0.3))
  end)
  self:reseat()
  self:emit("impact", x, y, r.r)
  local clear = true
  for _, w in ipairs(self.liquids) do if x > w.x1 - 160 and x < w.x2 + 160 then clear = false end end
  if clear and r.r > AST.lavaR and rnd() < AST.lavaP then
    local bottom = self.geo:groundY(x)
    local top = bottom - depth * 0.45
    local x1, x2 = x, x
    while x1 > x - R and self.geo:groundY(x1 - 5) > top do x1 = x1 - 5 end
    while x2 < x + R and self.geo:groundY(x2 + 5) > top do x2 = x2 + 5 end
    if x1 > x - R and x2 < x + R and x2 - x1 > 30 then
      self.liquids[#self.liquids + 1] = { type = "lava", x1 = x1, x2 = x2, y = top, next = 60 }
      self:emit("lavaBurst", x, top)
    end
  elseif clear and r.r > AST.meteorR and rnd() < AST.meteorP then
    local s = max(0.5, floor(r.r * 0.8 / 32 * 4 + 0.5) / 4)
    self:addObject({ id = "meteor", x = x, y = self.geo:groundY(x) + 6, scale = s, angle = floor(rnd() * 24) * 15 })
  end
end

local function storm(self)
  local b = self.ball
  if self.state == "play" and not b.resting then
    self.rockT = self.rockT - 1
    if self.rockT <= 0 then
      newRock(self)
      if rnd() < AST.cluster then for _ = 1, 1 + floor(rnd() * 3) do newRock(self) end end
      local p = 1 + 0.6 * U.clamp(b.x / self.width, 0, 1)
      self.rockT = (AST.minT + rnd() * (AST.maxT - AST.minT)) / p
    end
  end
  for i = #self.rocks, 1, -1 do
    local r = self.rocks[i]
    r.trail[#r.trail + 1] = { r.x, r.y }
    if #r.trail > 14 then table.remove(r.trail, 1) end
    r.vy = r.vy + 0.05
    r.x, r.y, r.a = r.x + r.vx, r.y + r.vy, r.a + r.spin
    if not b.resting and self.state == "play" and (b.x - r.x) ^ 2 + (b.y - r.y) ^ 2 < (b.r + r.r * 0.85) ^ 2 then
      self:emit("vaporise", b.x, b.y)
      self:lose("explode", T.killHold)
    end
    local y = self.geo:groundY(r.x)
    if y < math.huge and r.y + r.r * 0.55 >= y then table.remove(self.rocks, i); rockLands(self, r, y)
    elseif r.y > self.geo.bottom + 500 then table.remove(self.rocks, i) end
  end
end

-- ── Surveyors ───────────────────────────────────────────────────────
-- Six pen-nibs draft lines across the sky. The ink is solid until it fades, and no nib will cross another's.
local function nearLine(self, me, x, y, within)
  local bd, bq = within * within, nil
  for _, s in ipairs(self.nibs) do
    if s ~= me then
      for i = 1, #s.trail, 2 do
        local q = s.trail[i]
        local d = (x - q[1]) ^ 2 + (y - q[2]) ^ 2
        if d < bd then bd, bq = d, q end
      end
      local d = (x - s.x) ^ 2 + (y - s.y) ^ 2
      if d < bd then bd, bq = d, { s.x, s.y } end
    end
  end
  if bq then return bq, sqrt(bd) end
end

local function newNib(self, inView)
  local v = self.view
  local s = { a = rnd() * U.TAU, phase = rnd() * U.TAU, trail = {}, n = 0 }
  for _ = 1, 8 do
    s.x = inView and v.x1 + rnd() * (v.x2 - v.x1) or (rnd() < 0.5 and v.x1 - SURV.margin + 40 or v.x2 + SURV.margin - 40)
    local g = self.geo:groundY(s.x)
    s.y = (g < math.huge and g or 500) - SURV.lo - rnd() * (SURV.hi - SURV.lo) * 0.8
    if not nearLine(self, nil, s.x, s.y, 60) then break end
  end
  return s
end

local function surveyors(self)
  local v, b = self.view, self.ball
  while #self.nibs < SURV.n do self.nibs[#self.nibs + 1] = newNib(self, #self.nibs < 3) end
  for i, s in ipairs(self.nibs) do
    local turn = sin(self.time * 0.7 * U.TAU + s.phase) * 0.028
    local g = self.geo:groundY(s.x)
    if g < math.huge then
      local alt = g - s.y
      if alt < 26 then s.y, s.a = g - 26, -math.pi / 2 + (rnd() - 0.5) * 0.5
      elseif alt < SURV.lo or alt > SURV.hi then
        local want = alt < SURV.lo and -math.pi / 2 or math.pi / 2
        turn = turn + U.clamp(U.turn(s.a, want) * (alt < 50 and 0.7 or 0.25), -SURV.turn, SURV.turn)
      end
    end
    local q, d = nearLine(self, s, s.x, s.y, SURV.avoid)
    if q and d > 0.01 then
      turn = turn + U.clamp(U.turn(s.a, math.atan2(s.y - q[2], s.x - q[1])) * (1 - d / SURV.avoid) * 0.6, -SURV.turn, SURV.turn)
    end
    s.a = s.a + U.clamp(turn, -SURV.turn, SURV.turn)
    local nx, ny = s.x + cos(s.a) * SURV.speed, s.y + sin(s.a) * SURV.speed
    local block = nearLine(self, s, nx, ny, SURV.cross)
    if block then
      s.a = math.atan2(s.y - block[2], s.x - block[1]) + (rnd() - 0.5) * 0.4
      nx, ny = s.x + cos(s.a) * SURV.speed, s.y + sin(s.a) * SURV.speed
      if nearLine(self, s, nx, ny, SURV.cross) then nx, ny = s.x, s.y end
    end
    s.x, s.y = nx, ny
    s.n = s.n + 1
    if s.n % 2 == 0 then
      local l = s.trail[#s.trail]
      if not l or (s.x - l[1]) ^ 2 + (s.y - l[2]) ^ 2 > 1 then s.trail[#s.trail + 1] = { s.x, s.y, self.ticks, s.n } end
    end
    while s.trail[1] and self.ticks - s.trail[1][3] > SURV.life do table.remove(s.trail, 1) end
    if s.x < v.x1 - SURV.margin or s.x > v.x2 + SURV.margin then self.nibs[i] = newNib(self, false) end
  end

  if self.state ~= "play" or b.resting or self.captor then self.nibPrev = nil; return end
  local px, py = self.nibPrev and self.nibPrev[1] or b.x, self.nibPrev and self.nibPrev[2] or b.y
  local mx, my = b.x - px, b.y - py
  local l = U.len(mx, my)
  local r = b.r + SURV.r
  if l < 200 then
    local n = max(1, math.ceil(l / 4))
    for k = 1, n do
      local x, y = px + mx * k / n, py + my * k / n
      for _, s in ipairs(self.nibs) do
        if abs(s.x - x) < 700 then
          for i = 1, #s.trail, 2 do
            local q = s.trail[i]
            local dx, dy = x - q[1], y - q[2]
            local d2 = dx * dx + dy * dy
            if d2 < r * r and d2 > 1e-6 then
              local d = sqrt(d2)
              local nx, ny = dx / d, dy / d
              b.x, b.y = q[1] + nx * r, q[2] + ny * r
              local vn = b.vx * nx + b.vy * ny
              if vn < 0 then
                local e = SURV.bounce * self:stat("bounce")
                b.vx, b.vy = b.vx - (1 + e) * vn * nx, b.vy - (1 + e) * vn * ny
                if vn < -1.2 then self:emit("thunk", -vn, s) end
              end
              self.nibPrev = { b.x, b.y }
              return
            end
          end
        end
      end
    end
  end
  self.nibPrev = { b.x, b.y }
end

-- ── Every tick ──────────────────────────────────────────────────────
function World:sky()
  local b, v = self.ball, self.view
  for _, c in ipairs(self.clouds) do
    c.x = c.x - c.v
    if c.x < -500 then c.x = self.width + 400 end
    if c.ghost and c.ghost > 0 then c.ghost = c.ghost - 1 end
    if c.settle and c.settle > 0 and self.ticks % 3 == 0 then c.settle = c.settle - 1 end
    if c.squash then c.squash = c.squash * 0.9 end
  end
  if self.wind then windTick(self) end
  if self.level.asteroidStorm then storm(self) end
  if self.nibs then surveyors(self) end

  if not (self.level.ceiling or self.level.vertical or self.level.asteroidStorm) then
    local bird = self.birdie
    if bird then
      bird.t = bird.t + 1
      bird.x = bird.x - 1.1
      bird.y = bird.y0 + sin(bird.t * 0.05) * 10
      if self.state == "play" and not b.resting and (b.x - bird.x) ^ 2 + (b.y - bird.y) ^ 2 < (18 + b.r) ^ 2 then
        b.vx, b.vy = b.vx * 0.1, 0
        self.birdie, self.birdT = nil, 3600 + rnd() * 3600
        if not self.endless then self.kit.shots = self.kit.shots + 2 end
        self:emit("birdie", b.x, b.y)
      elseif bird.x < v.x1 - 300 then self.birdie, self.birdT = nil, 2400 + rnd() * 4000 end
    else
      self.birdT = self.birdT - 1
      if self.birdT <= 0 then
        self.birdie = { x = v.x2 + 120, y0 = max(T.ceilingY, min(v.y1 + 90, 0)) - rnd() * 40, y = 0, t = 0 }
        self:emit("birdieSeen")
      end
    end
  end
end

end
