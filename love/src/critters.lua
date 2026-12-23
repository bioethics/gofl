-- The locals: eyed creatures that fetch the ball, and turrets that object to it.
local U = require("src.util")

local abs, sqrt, min, max, floor, sin, cos = math.abs, math.sqrt, math.min, math.max, math.floor, math.sin, math.cos
local rnd = math.random

local HOP, GRACE = 0.42, 70
local TUR = { range = 950, reload = 115, turn = 0.09, start = 2.4, speed = 5.2, accel = 0.16, steer = 0.034, life = 300,
  blast = 95, push = 9.5, muzzle = 30, grace = 75 }

return function(World)

function World:critterInit()
  self.grace, self.turretGrace = GRACE, TUR.grace
  self.rockets = {}
  for _, o in ipairs(self.objects) do
    if o.def.critter then
      local y = self.geo:groundY(o.x)
      o.c = { x = o.x, y = y < math.huge and y or o.y, home = o.x, dir = rnd() < 0.5 and -1 or 1, state = "walk", timer = 30 + rnd() * 90,
        spd = 0, alert = 0, step = rnd() * 6, lean = 0, ex = 0, ey = 0, blink = 0, hop = 0, hopV = 0, hopCd = 0, fix = 0, cd = 0, spit = 0, stuck = 0, t = floor(rnd() * 1000), target = o.x }
    elseif o.def.turret then
      o.t = { aim = -math.pi / 2, cd = TUR.reload, recoil = 0, flash = 0, quiet = false }
    end
  end
end

function World:critterShot()
  for _, o in ipairs(self.objects) do if o.t then o.t.quiet = false end end
end

function World:critterRespawn()
  self.grace, self.turretGrace = GRACE, TUR.grace
  self.rockets = {}
  self.captor = nil
  self:critterShot()
  local x = self.ball.x
  for _, o in ipairs(self.objects) do
    local c = o.c
    if c and abs(c.x - x) < 170 then
      local side = c.home >= x and 1 or -1
      c.x = x + side * 200
      local y = self.geo:groundY(c.x)
      if y < math.huge then c.y = y end
      c.state, c.spd, c.fix, c.alert, c.hop, c.hopV, c.dir = "walk", 0, 0, 0, 0, 0, side
    end
  end
end

local function blocked(self, c, k, R, x)
  local y = self.geo:groundY(x)
  if y == math.huge or abs(y - c.y) > k.step or c.y - y > k.step * 0.6 then return true end
  for _, w in ipairs(self.liquids) do
    if w.type ~= "sand" and x >= w.x1 and x <= w.x2 and y > w.y + 2 then return true end
  end
  for _, h in ipairs(self.cups) do if abs(x - h.x) < 24 and not h.gone then return true end end
  for _, o in ipairs(self.objects) do
    if o.def.shape ~= "field" and abs(o.x - x) < o.R + 6 and World.touchObject(o, x, c.y - R * 0.5, 4) then return true end
  end
  return false
end

local function critter(self, o)
  local c, k, b = o.c, o.def.critter, self.ball
  local R = o.r
  c.t = c.t + 1
  c.spit, c.cd, c.hopCd = max(0, c.spit - 1), max(0, c.cd - 1), max(0, c.hopCd - 1)
  if c.hop > 0 or c.hopV > 0 then
    c.hop = c.hop + c.hopV
    c.hopV = c.hopV - HOP
    if c.hop <= 0 then c.hop, c.hopV = 0, 0 end
  end
  if self.captor == o then
    c.alert = U.lerp(c.alert, 1, 0.2)
    c.ex, c.ey = c.ex * 0.8, U.lerp(c.ey, 0.5, 0.2)
    b.x, b.y = c.x, c.y - c.hop - R
    self.gulp = self.gulp - 1
    if self.gulp <= 0 then
      self.captor = nil
      b.x = c.x - (o.def.critter.catch * o.scale + b.r + 6)
      b.y = min(c.y - c.hop - R * 0.6, self.geo:groundY(b.x) - b.r - 1)
      b.vx, b.vy, b.resting = -2.4, 1.1, false
      c.state, c.timer, c.spit, c.alert = "gloat", 28, 110, 1
      self:emit("spit", c.x - R * 0.4, c.y - R)
    end
    return
  end
  if self.state ~= "play" then return end

  local dx, dy = b.x - c.x, b.y - (c.y - R)
  local adx = abs(dx)
  local aware = adx < k.sightX * 1.1 and abs(dy) < k.sightUp
  local sees = not b.resting and adx < k.sightX and dy < R * 1.5 and dy > -k.sightUp
  local far = abs(c.x - c.home) > k.leash
  if sees and not far and c.spit == 0 and c.cd == 0 then
    if c.state ~= "chase" then self:emit("spot", o) end
    c.state, c.fix, c.target = "chase", k.fix, b.x + b.vx * k.lead
  elseif c.state == "chase" then
    if b.resting then c.fix = min(c.fix, 24) end
    c.fix = c.fix - 1
    if c.fix <= 0 or far then c.state = "home" end
  end
  c.alert = U.lerp(c.alert, (c.state == "chase" or c.state == "gloat") and 1 or aware and 0.16 or 0, 0.12)

  local want, dir = 0, c.dir
  if c.state == "gloat" then
    c.timer = c.timer - 1
    if c.timer <= 0 then c.state, c.timer = "walk", 40 end
  elseif c.state == "chase" then
    if abs(c.target - c.x) > R * 0.6 then dir, want = U.sign(c.target - c.x), k.chase end
  elseif c.state == "home" then
    dir, want = U.sign(c.home - c.x), max(k.walk, 0.7) * 1.6
    if abs(c.x - c.home) < 8 then c.state, c.timer = "pause", 40 + rnd() * 60 end
  elseif not k.still then
    if c.x > c.home + k.range then c.dir, c.state = -1, "walk" elseif c.x < c.home - k.range then c.dir, c.state = 1, "walk" end
    dir = c.dir
    c.timer = c.timer - 1
    if c.timer <= 0 then
      if c.state == "walk" then c.state, c.timer = "pause", 20 + rnd() * 55
      else
        c.state, c.timer = "walk", 45 + rnd() * 130
        local toward = U.sign(c.home - c.x); if toward == 0 then toward = 1 end
        dir = rnd() < 0.55 + 0.3 * min(1, abs(c.x - c.home) / k.range) and toward or -toward
      end
    end
    want = c.state == "walk" and k.walk or 0
  end
  c.dir = dir ~= 0 and dir or 1
  c.spd = c.spd + (want - c.spd) * 0.18
  local x0, stop = c.x, false
  if c.spd > 0.02 then
    stop = blocked(self, c, k, R, c.x + c.dir * (R + 8))
    if stop then
      c.spd = 0
      if c.state == "walk" then c.dir, c.timer = -c.dir, max(c.timer, 40) elseif c.state == "home" then c.state, c.timer = "pause", 30 end
    else c.x = c.x + c.dir * c.spd end
  end
  if c.state == "chase" and stop then
    c.stuck = c.stuck + 1
    if c.stuck > 26 then c.state, c.fix, c.cd, c.stuck = "home", 0, 90, 0 end
  else c.stuck = 0 end
  c.x = U.clamp(c.x, R + 4, self.width - R - 4)
  local y = self.geo:groundY(c.x)
  if y < math.huge then c.y = y end
  if c.state == "chase" and c.hop == 0 and c.hopCd == 0 then
    local above = c.y - R - b.y
    if adx < R * 2.2 and above > R * 0.4 and above < k.jump * k.jump / (2 * HOP) + R + b.r + 6 then c.hopV, c.hopCd = k.jump, 70; c.hop = 0.01 end
  end
  local moved = abs(c.x - x0)
  c.step = c.step + 0.05 + moved * 0.16
  c.lean = c.lean + (U.clamp(c.dir * moved * 0.07, -0.4, 0.4) - c.lean) * 0.15
  local tx, ty
  if aware then local a = math.atan2(dy, dx); tx, ty = cos(a), sin(a) else tx, ty = cos(c.t * 0.013) * 0.45, sin(c.t * 0.017) * 0.28 end
  c.ex, c.ey = c.ex + (tx - c.ex) * 0.2, c.ey + (ty - c.ey) * 0.2
  if c.blink > 0 then c.blink = c.blink - 1 elseif rnd() < 0.004 then c.blink = 7 end

  if not b.resting and self.grace <= 0 and c.spit == 0 and not self.captor and not self.vehicle then
    local reach = k.catch * o.scale + b.r
    if (b.x - c.x) ^ 2 + (b.y - (c.y - c.hop - R)) ^ 2 < reach * reach then
      self.captor, self.gulp = o, 30
      b.vx, b.vy = 0, 0
      self.compassRide = nil
      self:emit("gulp", o)
    end
  end
end

function World:blast(x, y, r, push, bearer)
  local b = self.ball
  local dx, dy = b.x - x, b.y - y
  local d = sqrt(dx * dx + dy * dy)
  if d > r or self.state ~= "play" or self.captor then return end
  if d < 1e-3 then dx, dy, d = 0, -1, 1 end
  local f = push * (1 - min(d, r) / r) / self:stat("weight")
  b.vx, b.vy = b.vx + dx / d * f, b.vy + dy / d * f
  if f > 0.6 then b.resting, self.ride = false, nil end
end

local function turrets(self)
  local b = self.ball
  if self.turretGrace > 0 then self.turretGrace = self.turretGrace - 1 end
  for _, o in ipairs(self.objects) do
    local t = o.t
    if t then
      local dx, dy = b.x - o.x, b.y - o.y
      t.aim = t.aim + U.turn(t.aim, math.atan2(dy, dx)) * TUR.turn
      t.recoil, t.flash, t.cd = t.recoil * 0.7, max(0, t.flash - 1), max(0, t.cd - 1)
      if t.cd == 0 and not t.quiet and self.turretGrace == 0 and not b.resting and dx * dx + dy * dy < TUR.range ^ 2
        and abs(U.turn(t.aim, math.atan2(dy, dx))) < 0.35 then
        local mx, my = o.x + cos(t.aim) * TUR.muzzle, o.y + sin(t.aim) * TUR.muzzle
        if not self.geo:ray(mx, my, b.x, b.y, 0.02) then
          self.rockets[#self.rockets + 1] = { x = mx, y = my, vx = cos(t.aim) * TUR.start, vy = sin(t.aim) * TUR.start, life = TUR.life, arm = 3, src = t }
          t.cd, t.recoil, t.flash = TUR.reload, 7, 7
          self:emit("turretFire", mx, my)
        end
      end
    end
  end
  for i = #self.rockets, 1, -1 do
    local r = self.rockets[i]
    r.arm = r.arm - 1
    local cur = math.atan2(r.vy, r.vx)
    local want = math.atan2(b.y - r.y, b.x - r.x) + (b.resting and math.pi or 0)
    local a = cur + U.clamp(U.turn(cur, want), -TUR.steer, TUR.steer)
    local sp = min(TUR.speed, U.len(r.vx, r.vy) + TUR.accel)
    local px, py = r.x, r.y
    r.vx, r.vy = cos(a) * sp, sin(a) * sp
    r.x, r.y = r.x + r.vx, r.y + r.vy
    r.life = r.life - 1
    local hx, hy = self.geo:ray(px, py, r.x, r.y)
    if hx then r.x, r.y = hx, hy end
    local tag = r.arm <= 0 and (r.x - b.x) ^ 2 + (r.y - b.y) ^ 2 < (6 + b.r) ^ 2
    if tag then r.src.quiet = true end
    if hx or tag or r.life <= 0 then
      table.remove(self.rockets, i)
      self:emit("explosion", r.x, r.y, TUR.blast, "rocket")
      self:blast(r.x, r.y, TUR.blast, TUR.push)
    end
  end
end

function World:critters()
  if self.grace > 0 then self.grace = self.grace - 1 end
  local bx = self.ball.x
  for _, o in ipairs(self.objects) do
    if o.c and (abs(o.c.x - bx) < 2400 or self.captor == o) then critter(self, o) end
  end
  if self.state == "play" then turrets(self) end
end

end
