-- The exotics: a demolition missile that remodels the course, and a paper glider that moves your tee.
local U = require("src.util")

local abs, sqrt, min, max, sin, cos = math.abs, math.sqrt, math.min, math.max, math.sin, math.cos
local rnd = math.random

local M = { speed = 5, angle = -math.pi * 5 / 12, thrust = 0.3, boost = 0.6, turn = 0.05, gravity = 0.14, drag = 0.996, top = 24, life = 360,
  r = 7, blast = 350, sink = 80, lift = 150 }
local P = { speed = 9.5, angle = -math.pi / 3.2, turn = 0.052, floor = 0.35, wobble = 0.05, gravity = 0.12, align = 0.12, drag = 0.998,
  cruise = 16, boost = 0.55, top = 42, jerk = 0.012, bias = 0.009, damp = 0.9, stall = 3, drop = 0.05, life = 480, sink = 1.6 }

return function(World)

function World:vehicleInit() self.steer = { left = false, right = false, boost = false } end

function World:launchVehicle(kind)
  local b = self.ball
  if self.vehicle or not b.resting or self.state ~= "play" then return false end
  local K = kind == "missile" and M or P
  self.vehicle = { kind = kind, x = b.x, y = b.y - b.r - 8, a = K.angle, vx = cos(K.angle) * K.speed, vy = sin(K.angle) * K.speed,
    speed = K.speed, life = K.life, max = K.life, dead = false, flutter = 0, wander = 0, trail = {} }
  self:emit("launch", kind)
  return true
end

-- Every solid thing the missile can't fly through.
local function strikes(self, v)
  for _, o in ipairs(self.objects) do
    if o.def.shape ~= "field" or o.def.kill or o.def.turret then
      if abs(o.x - v.x) < o.R + M.r and abs(o.y - v.y) < o.R + M.r then
        if o.def.shape == "field" or World.touchObject(o, v.x, v.y, M.r) then return true end
      end
    end
  end
end

function World:crater(cx, R, depthAt)
  local strip = {}
  local x0, x1 = max(self.geo.raw[1][1] + 1, cx - R), min(self.geo.raw[#self.geo.raw][1] - 1, cx + R)
  local step = max(8, 2 * R / 48)
  local x = x0
  while x <= x1 do
    local y = self.geo:groundY(x)
    if y < math.huge then strip[#strip + 1] = { x, y + depthAt(x), 0 } end
    x = x + step
  end
  self.geo:splice(x0, x1, strip)
  for i, c in ipairs(self.geo.cups) do self.cups[i].y = c.y end
end

function World:reseat()                         -- after the ground has moved under things
  local b = self.ball
  local y = self.geo:groundY(b.x)
  if y < math.huge and (b.resting and not self.ride or b.y + b.r > y and b.y - y < 80) then b.y = y - b.r end
  local ry = self.geo:groundY(self.restX)
  if ry < math.huge then self.restY = ry - b.r end
  for _, o in ipairs(self.objects) do
    if o.c then local y = self.geo:groundY(o.c.x); if y < math.huge then o.c.y = y end end
  end
end

local function detonate(self, v)
  local cx, cy = v.x, v.y
  self:crater(cx, M.blast, function(x) return M.sink * U.smooth(1 - abs(x - cx) / M.blast) end)
  if self.geo.ceilingRaw then
    for _, p in ipairs(self.geo.ceilingRaw) do
      local d = abs(p[1] - cx)
      if d < M.blast then p[2] = p[2] - M.lift * U.smooth(1 - d / M.blast) end
    end
    self.geo:finish(self.geo.teeX)
  end
  for i = #self.objects, 1, -1 do
    local o = self.objects[i]
    if abs(o.x - cx) < M.blast * 0.4 and abs(o.y - cy) < 700 then self:emit("debris", o); self:removeObject(o) end
  end
  for _, w in ipairs(self.liquids) do                -- lakes find their new shoreline
    if w.x2 > cx - M.blast and w.x1 < cx + M.blast and w.type ~= "void" then
      for _ = 1, 60 do if self.geo:groundY(w.x1 - 6) > w.y then w.x1 = w.x1 - 6 else break end end
      for _ = 1, 60 do if self.geo:groundY(w.x2 + 6) > w.y then w.x2 = w.x2 + 6 else break end end
    end
  end
  self:emit("explosion", cx, cy, 260, "missile")
  self.vehicle = nil
  self:reseat()
  self:emit("vehicleDone", "missile", cx, cy)
end

function World:vehicleTick()
  local v = self.vehicle
  if not v then return end
  local s = self.steer
  local tr = v.trail
  tr[#tr + 1] = { v.x, v.y }
  if #tr > 22 then table.remove(tr, 1) end

  if v.kind == "missile" then
    if not v.dead then
      if s.left then v.a = v.a - M.turn end
      if s.right then v.a = v.a + M.turn end
      local t = M.thrust + (s.boost and M.boost or 0)
      v.vx, v.vy = v.vx + cos(v.a) * t, v.vy + sin(v.a) * t
      v.life = v.life - 1
      if v.life <= 0 then v.dead = true; self:emit("sputter") end
    else v.a = v.a + U.turn(v.a, math.atan2(v.vy, v.vx)) * 0.08 end
    v.vx, v.vy = v.vx * M.drag, (v.vy + M.gravity) * M.drag
    local sp = U.len(v.vx, v.vy)
    if sp > M.top then v.vx, v.vy, sp = v.vx * M.top / sp, v.vy * M.top / sp, M.top end
    v.speed = sp
    local px, py = v.x, v.y
    v.x, v.y = v.x + v.vx, v.y + v.vy
    local hx, hy = self.geo:ray(px, py, v.x, v.y)
    if hx then v.x, v.y = hx, hy end
    if hx or strikes(self, v) or v.x < -350 or v.x > self.width + 350 or v.y > self.geo.bottom + 600 then
      v.x = U.clamp(v.x, self.geo.raw[1][1] + 60, self.geo.raw[#self.geo.raw][1] - 60)
      detonate(self, v)
    end
    return
  end

  if not v.dead then
    local stab = v.life / P.life
    local turn = P.turn * (P.floor + (1 - P.floor) * stab)
    if s.left then v.a = v.a - turn end
    if s.right then v.a = v.a + turn end
    v.a = v.a + (rnd() * 2 - 1) * P.wobble * (1 - stab)
    local over = max(0, (v.speed - P.cruise) / (P.top - P.cruise))
    if over > 0 then
      v.wander = (v.wander + P.bias + (rnd() - 0.5) * P.jerk) * P.damp
      v.a = v.a + v.wander * over
    else v.wander = v.wander * 0.5 end
    if v.speed < P.stall then v.a = v.a + U.turn(v.a, math.pi / 2) * P.drop * (1 - v.speed / P.stall) end
    v.vy = v.vy + P.gravity
    local va = math.atan2(v.vy, v.vx)
    local sp = min(U.len(v.vx, v.vy) * P.drag + (s.boost and P.boost or 0), P.top)
    va = va + U.turn(va, v.a) * P.align
    v.vx, v.vy, v.speed = cos(va) * sp, sin(va) * sp, sp
    v.life = v.life - 1
    if v.life <= 0 then v.dead = true; self:emit("sputter") end
  else
    v.flutter = v.flutter + 0.16
    v.vx, v.vy = sin(v.flutter) * 1.3, P.sink
    v.a = math.pi / 2 + sin(v.flutter)
  end
  v.x, v.y = v.x + v.vx, v.y + v.vy
  if v.x < -150 or v.x > self.width + 150 then v.x = U.clamp(v.x, -150, self.width + 150); v.a = math.pi - v.a; v.vx = -v.vx end
  for _, w in ipairs(self.liquids) do
    if w.type ~= "sand" and v.x >= w.x1 and v.x <= w.x2 and v.y >= w.y - 2 and v.y < w.y + 200 then
      self.vehicle = nil
      self:emit("splash", v.x, w.y, w.type, 0.7)
      self:emit("vehicleDone", "ditched", v.x, w.y)
      return
    end
  end
  local roof = self.geo:roofAbove(v.x, v.y)
  if v.y - 3 <= roof and not v.dead then v.y, v.dead, v.life = roof + 4, true, 0; self:emit("sputter") end
  local y = self.geo:groundY(v.x)
  if v.y + 3 >= y or v.y > self.geo.bottom + 600 then
    self.vehicle = nil
    -- the new tee keeps clear of cups and water
    local tx = U.clamp(U.snap(v.x, 10), 60, self.width - 300)
    for _ = 1, 40 do
      local bad
      for _, h in ipairs(self.cups) do if abs(h.x - tx) < 200 then bad = true end end
      for _, w in ipairs(self.liquids) do if tx > w.x1 - 70 and tx < w.x2 + 70 then bad = true end end
      if not bad then break end
      tx = max(60, tx - 40)
    end
    self.geo:finish(tx)
    self:placeOnTee()
    self:emit("vehicleDone", "tee", tx, self.geo.teeY)
  end
end

end
