-- Forces and dangers fixed to the course: fields, liquids, nets, portals, hot boxes.
local U = require("src.util")
local T = require("src.tuning")

local abs, sqrt, min, max, floor, sin, cos = math.abs, math.sqrt, math.min, math.max, math.floor, math.sin, math.cos
local rnd = math.random

return function(World)

function World:hazardInit()
  self.pad = { t = 0, off = false, fade = 0, x = 0 }
  self.fan = { t = 0, off = false, fade = 0, held = false }
  self.spits, self.drips = {}, {}
  self.portals = U.find(self.objects, function(o) return o.def.portal end) and true or nil
  self.ink, self.splots = 0, {}
  self.bichos = U.copy(self.level.bichos or {})
  self.capes = U.copy(self.level.capes or {})
  for _, w in ipairs(self.liquids) do w.type = w.type or "water"; w.next = 60 + rnd() * 60 end
end

-- ── Liquids ─────────────────────────────────────────────────────────
function World:inVoid()
  local b = self.ball
  for _, w in ipairs(self.liquids) do
    if w.type == "void" and b.x >= w.x1 and b.x <= w.x2 and b.y > w.y then return w end
  end
end
function World:voidWalls(w)
  local b = self.ball
  if w.x2 - w.x1 <= b.r * 2 + 1 then return end
  local e = T.surfaces[0].bounce * self:stat("bounce") * 0.5
  if b.x - b.r < w.x1 then b.x = w.x1 + b.r; if b.vx < 0 then b.vx = -b.vx * e end
  elseif b.x + b.r > w.x2 then b.x = w.x2 - b.r; if b.vx > 0 then b.vx = -b.vx * e end end
end

function World:inLiquid(kind)
  local b = self.ball
  for _, w in ipairs(self.liquids) do
    if (kind and w.type == kind or not kind and (w.type == "water" or w.type == "lava"))
      and b.x >= w.x1 and b.x <= w.x2 and b.y + b.r * 0.4 > w.y then return w end
  end
end

function World:onSand()
  local b = self.ball
  for _, w in ipairs(self.liquids) do
    if w.type == "sand" and b.x >= w.x1 and b.x <= w.x2 and abs(b.y + b.r - w.y) < 4 then return w end
  end
end

function World:skip(loss, lift)
  local b = self.ball
  if not self:special("skim") or b.vy <= 0.3 or abs(b.vx) < T.skimMin or abs(b.vx) < b.vy * 0.7 then return false end
  b.vy = -abs(b.vy) * lift
  b.vx = b.vx * loss
  return true
end

function World:hitSand()
  local b = self.ball
  if b.resting then return end
  for _, w in ipairs(self.liquids) do
    if w.type == "sand" and b.x >= w.x1 and b.x <= w.x2 then
      local over = b.y + b.r - w.y
      if over > 0 and over < 60 then
        if self:skip(T.skimSand, 0.45) then
          b.y = w.y - b.r
          self:emit("splash", b.x, w.y, "sand", 0.3)
          return
        end
        local imp = self:respond(0, -1, over, T.surfaces[0].bounce * 0.55, 0, 0, 0.84, 1, w)
        if imp > 0.95 then self.shotSolid = "sand"; self:emit("sand", imp, b.x, w.y) end
      end
    end
  end
end

-- ── Fields: everything that pushes without touching ─────────────────
function World:fanForce()
  local b, fx, fy, R = self.ball, 0, 0, T.fanRange
  for _, e in ipairs(self.geo.fans) do
    local ax, ay = e.a[1], e.a[2]
    local rx, ry = b.x - ax, b.y - ay
    local d = rx * e.nx + ry * e.ny
    if d > 0 and d < R then
      local t = (rx * (e.b[1] - ax) + ry * (e.b[2] - ay)) / (e.len * e.len)
      if t > -0.05 and t < 1.05 then
        local s = T.fanStrength * (1 - d / R)
        fx, fy = fx + e.nx * s, fy + e.ny * s
      end
    end
  end
  return fx, fy
end
function World:inFan() local x, y = self:fanForce(); return x ~= 0 or y ~= 0 end

function World:runFans()
  local f, b = self.fan, self.ball
  if f.fade > 0 and f.off then f.fade = f.fade - 1 end
  if f.held or f.off or #self.geo.fans == 0 then return end
  local fx, fy = self:fanForce()
  if fx == 0 and fy == 0 then f.t = 0; return end
  f.t = f.t + 1
  if f.t >= T.fanTicks then f.off, f.fade = true, T.wind_down; self:emit("powerDown"); return end
  local m = sqrt(fx * fx + fy * fy)
  local capped = min(m, T.fanStrength * 1.25)
  local k = capped / m / self:stat("weight")
  b.vx, b.vy = b.vx + fx * k, b.vy + fy * k
  if b.resting and capped / self:stat("weight") > 0.1 then b.resting, self.ride = false, nil end
end

function World:runPads()
  local p, b = self.pad, self.ball
  if p.off then if p.fade > 0 then p.fade = p.fade - 1 end return end
  if #self.geo.pads == 0 then return end
  local y, e = self.geo:floorBelow(b.x, b.y)
  local d = y - (b.y + b.r)
  if e and e.s == 3 and e.kind == "ground" and d >= -2 and d < T.repulsorField then
    if not p.on or abs(b.x - p.x) > 180 then p.t, p.x = 0, b.x end
    if not p.on then self:emit("powerUp") end
    p.on = true
    p.t = p.t + 1
    if p.t >= T.repulsorTicks then p.off, p.on, p.fade = true, false, T.wind_down; self:emit("powerDown"); return end
    b.vy = max(b.vy - T.repulsorLift * (1 - max(0, d) / T.repulsorField), -14)
    b.resting = false
  else p.on, p.t = false, 0 end
end

function World:fields()
  local b = self.ball
  -- a compass rose has the ball on rails
  local ride = self.compassRide
  if ride then
    ride.t = ride.t - 1
    if ride.t <= 0 or U.len(b.vx - ride.x * ride.v, b.vy - ride.y * ride.v) > 2.6 then self.compassRide = nil
    else b.vx, b.vy = ride.x * ride.v, ride.y * ride.v end
  end

  for _, o in ipairs(self.objects) do if o.def.net then self:netTick(o) end end
  self:windPush()
end

-- Magnets and fans act on every step of the ball's path rather than once a
-- tick, so a ball shoved while travelling fast is shoved harder. k is the
-- share of one such step (plus one, for the step in which the furniture moves).
function World:tug(k)
  local b = self.ball
  for _, o in ipairs(self.objects) do
    local d = o.def
    if d.mag then
      local dx, dy = b.x - o.x, b.y - o.y
      if abs(dx) < o.field and abs(dy) < o.field then
        local l = sqrt(dx * dx + dy * dy)
        local dead = o.r + b.r + 2
        if l > dead and l < o.field then
          local t = (l - dead) / (o.field - dead)
          local f = d.mag * 4 * t * (1 - t) / l * 40 * self:stat("magnet") * k
          b.vx, b.vy = b.vx - dx / l * f, b.vy - dy / l * f
        end
      end
    elseif d.fan then
      local a = o.a - math.pi / 2
      local fx, fy = cos(a), sin(a)
      local rx, ry = b.x - o.x, b.y - o.y
      local reach = d.reach * o.w / d.w
      local fwd = rx * fx + ry * fy
      if fwd > 0 and fwd < reach and abs(rx * -fy + ry * fx) <= o.w / 2 + b.r then
        local s = d.fan * (1 - fwd / reach) / self:stat("weight") * k
        b.vx, b.vy = b.vx + fx * s, b.vy + fy * s
      end
    end
  end
end

-- Ttéia: gold thread that takes the ball in, stretches, and slings it back the way it came.
function World:netTick(o)
  local b = self.ball
  local n = o.net or { side = 0, sag = 0, lit = 0, x = o.x, y = o.y }
  o.net = n
  n.lit = n.lit * 0.86
  local ux, uy = cos(o.a), sin(o.a)
  local nx, ny = sin(o.a), -cos(o.a)
  local rx, ry = b.x - o.x, b.y - o.y
  local along, s = rx * ux + ry * uy, rx * nx + ry * ny
  if abs(along) > o.w / 2 * 1.05 or abs(s) > 145 then n.side, n.sag = 0, n.sag * 0.8; return end
  local va = b.vx * nx + b.vy * ny
  if n.side == 0 then n.side = abs(va) > 0.05 and (va < 0 and 1 or -1) or (s >= 0 and 1 or -1) end
  local pen = -n.side * s
  if pen <= 0 then n.sag = n.sag * 0.8; return end
  b.vx, b.vy = b.vx + n.side * nx * 0.022 * pen, b.vy + n.side * ny * 0.022 * pen
  if n.side * va < 0 then b.vx, b.vy = b.vx - nx * va * 0.05, b.vy - ny * va * 0.05 end
  local sp = U.len(b.vx, b.vy)
  if sp > 34 then b.vx, b.vy = b.vx * 34 / sp, b.vy * 34 / sp end
  if n.sag < 1 then self:emit("twang", o) end
  n.sag, n.x, n.y, n.lit = pen, b.x, b.y, 1
end

-- ── Portals ─────────────────────────────────────────────────────────
function World.portalTurn(vx, vy, from, to)
  local c1, s1, c2, s2 = cos(from.a), sin(from.a), cos(to.a), sin(to.a)
  local vn, vt = vx * c1 + vy * s1, -vx * s1 + vy * c1
  local out = max(abs(vn), 1.2)
  return out * c2 - vt * s2, out * s2 + vt * c2
end

function World:portal(o)
  local b = self.ball
  local dx, dy = b.x - o.x, b.y - o.y
  local d2 = dx * dx + dy * dy
  if self.portalLock then
    local p = self.portalLock
    if (b.x - p.x) ^ 2 + (b.y - p.y) ^ 2 > (p.r + b.r + 10) ^ 2 then self.portalLock = nil end
  end
  if d2 > (o.r + b.r + 12) ^ 2 or b.resting then return end
  local c, s = cos(o.a), sin(o.a)
  local lx, ly = dx * c + dy * s, -dx * s + dy * c
  local rx = o.r * 0.4
  if o.mate and not self.portalLock and lx > -rx * 0.2 then
    if d2 < o.r * o.r and d2 > 1e-4 then             -- a gentle tug toward the throat, nothing at the rim
      local d = sqrt(d2)
      local t = max(0, (d - o.r * 0.5) / (o.r * 0.5))
      local f = 0.2 * 4 * t * (1 - t)
      b.vx, b.vy = b.vx - dx / d * f, b.vy - dy / d * f
    end
    if (lx / (rx + b.r)) ^ 2 + (ly / (o.r + b.r)) ^ 2 <= 1 then
      local m = o.mate
      local vx, vy = World.portalTurn(b.vx, b.vy, o, m)
      local sp = U.len(vx, vy)
      if sp < 3 then vx, vy = vx * 3 / sp, vy * 3 / sp end
      self:emit("portal", o, m)
      b.vx, b.vy = vx, vy
      b.x, b.y = m.x + cos(m.a) * m.r * 0.2, m.y + sin(m.a) * m.r * 0.2
      self.portalLock = m
      return
    end
  end
  -- the slab behind it is solid
  local px, py = 5 + b.r - abs(lx + rx + 2), o.r * 1.05 + b.r - abs(ly)
  if px > 0 and py > 0 then
    local nx, ny, pen
    if px < py then nx, ny, pen = lx < -rx - 2 and -1 or 1, 0, px else nx, ny, pen = 0, ly < 0 and -1 or 1, py end
    local imp = self:respond(nx * c - ny * s, nx * s + ny * c, pen, T.surfaces[0].bounce, 0, 0, 0.978, 0.64, o)
    if imp > 0.95 then self:emit("thunk", imp, o) end
  end
end

-- ── Tropicália: bichos (hinged, swinging plates) and capes (ribbons that carry you) ──
function World:runBichos()
  local b = self.ball
  for _, q in ipairs(self.bichos) do
    q.theta = (q.theta or q.phase) + q.omega
    q.lit = (q.lit or 0) * 0.9
    local reach = q.reach + b.r + 6
    if self.state == "play" and not b.resting and abs(b.x - q.x) < reach and abs(b.y - q.y) < reach then
      for _, p in ipairs(q.plates) do
        local a = q.theta + p.off
        local ca, sa = cos(a), sin(a)
        local cx, cy = U.closest(b.x, b.y, q.x + ca * p.r0, q.y + sa * p.r0, q.x + ca * (p.r0 + p.len), q.y + sa * (p.r0 + p.len))
        local nx, ny = b.x - cx, b.y - cy
        local d = sqrt(nx * nx + ny * ny)
        local pen = b.r + p.ht - d
        if pen > 0 then
          if d < 1e-4 then nx, ny, d = -sa, ca, 1 end
          nx, ny = nx / d, ny / d
          local svx, svy = -q.omega * (cy - q.y), q.omega * (cx - q.x)
          b.x, b.y = b.x + nx * pen, b.y + ny * pen
          local ux, uy = b.vx - svx, b.vy - svy
          local un = ux * nx + uy * ny
          if un < 0 then
            b.vx, b.vy = ux - 1.62 * un * nx + svx, uy - 1.62 * un * ny + svy
            if un < -1 then q.lit = 1; self.shotSolid = "object"; self:emit("thunk", -un, q) end
          else b.vx, b.vy = b.vx + svx * 0.5, b.vy + svy * 0.5 end
        end
      end
    end
  end
  for _, c in ipairs(self.capes) do
    c.lit = (c.lit or 0) * 0.85
    if self.state == "play" and not b.resting then
      local cx, cy = U.closest(b.x, b.y, c.ax, c.ay, c.bx, c.by)
      if U.len(b.x - cx, b.y - cy) <= c.hw + b.r then
        local sp = U.len(b.vx, b.vy)
        b.vx, b.vy = b.vx + (c.fx * sp - b.vx) * 0.19, b.vy + (c.fy * sp - b.vy) * 0.19
        if b.vx * c.fx + b.vy * c.fy < 12.5 then b.vx, b.vy = b.vx + c.fx * 0.95, b.vy + c.fy * 0.95 end
        if c.lit < 0.1 then self:emit("whoosh") end
        c.lit = 1
      end
    end
  end
end

-- ── Once a tick, after the ball has moved ───────────────────────────
function World:inkDrag() return self.ink > 0 and U.lerp(1, 0.968, self.ink / 6) or 1 end

function World:hazards()
  local b = self.ball
  self:runPads()
  self:runFans()
  if #self.bichos > 0 or #self.capes > 0 then self:runBichos() end

  local target = 1
  for _, o in ipairs(self.objects) do
    local d = o.def
    if d.fan and b.resting then                          -- a fan can blow a parked ball loose
      local a = o.a - math.pi / 2
      local rx, ry = b.x - o.x, b.y - o.y
      local reach = d.reach * o.w / d.w
      local fwd = rx * cos(a) + ry * sin(a)
      if fwd > 0 and fwd < reach and abs(rx * -sin(a) + ry * cos(a)) <= o.w / 2 and not self.fan.held
        and d.fan * (1 - fwd / reach) / self:stat("weight") > self.gravity * 1.1 then b.resting = false end
    elseif d.slow then
      local c, s = cos(o.a), sin(o.a)
      local dx, dy = b.x - o.x, b.y - o.y
      if abs(dx * c + dy * s) <= o.w / 2 and abs(-dx * s + dy * c) <= o.h / 2 then
        target = d.slow
        if not o.inside then o.inside = true; self:emit("slowIn", o) end
      else o.inside = nil end
    elseif d.kill and not b.resting and self:flickerOn(o) >= 0.5 then
      local c, s = cos(o.a), sin(o.a)
      local dx, dy = b.x - o.x, b.y - o.y
      local lx, ly = dx * c + dy * s, -dx * s + dy * c
      local ex, ey = lx - U.clamp(lx, -o.w / 2, o.w / 2), ly - U.clamp(ly, -o.h / 2, o.h / 2)
      if ex * ex + ey * ey < b.r * b.r then self:die("hotbox"); return end
    elseif d.compass then
      o.cool = max(0, (o.cool or 0) - 1)
      o.pulse = (o.pulse or 0) * 0.92
      local sp = U.len(b.vx, b.vy)
      if not b.resting and o.cool == 0 and U.len(b.x - o.x, b.y - o.y) < o.r + b.r and sp > 0.2 then
        local dx, dy
        if abs(b.vx) >= abs(b.vy) then dx, dy = U.sign(b.vx), 0 else dx, dy = 0, U.sign(b.vy) end
        local v = U.clamp(sp * 0.9, 7.5, 15)
        b.x, b.y = o.x + dx * (o.r + b.r + 1), o.y + dy * (o.r + b.r + 1)
        b.vx, b.vy = dx * v, dy * v
        self.compassRide = { x = dx, y = dy, v = v, t = 60 }
        o.cool, o.pulse, o.needle = 40, 1, math.atan2(dy, dx)
        self:emit("compass", o)
      end
    elseif d.drip then
      o.dripT = (o.dripT or 30 + rnd() * 150) - 1
      if o.dripT <= 0 then
        o.dripT = 60 + rnd() * 150
        if abs(o.x - b.x) < 1200 then
          local tip = 0
          for i = 2, #o.verts, 2 do tip = max(tip, o.verts[i]) end
          self.drips[#self.drips + 1] = { x = o.x, y = o.y + tip, vy = 0 }
        end
      end
    end
  end
  self.slowTarget = target

  for i = #self.drips, 1, -1 do
    local d = self.drips[i]
    d.vy = d.vy + 0.22
    d.y = d.y + d.vy
    if not b.resting and (d.x - b.x) ^ 2 + (d.y - b.y) ^ 2 < (b.r + 5) ^ 2 then
      table.remove(self.drips, i); self:die("lava"); return
    end
    local y = self.geo:floorBelow(d.x, d.y - 20)
    if d.y >= y or d.y > self.geo.bottom + 200 then table.remove(self.drips, i); self:emit("sizzle", d.x, y) end
  end

  for _, w in ipairs(self.liquids) do
    if w.type == "lava" and w.x2 > b.x - 1400 and w.x1 < b.x + 1400 then
      w.next = w.next - 1
      if w.next <= 0 then
        w.next = max(12, (60 + rnd() * 60) * 400 / max(60, w.x2 - w.x1))
        local h = 70 + rnd() * 180
        self.spits[#self.spits + 1] = { x = w.x1 + 14 + rnd() * max(0, w.x2 - w.x1 - 28), y = w.y, vx = (rnd() - 0.5) * 1.6, vy = -sqrt(0.6 * h), floor = w.y }
      end
    end
  end
  for i = #self.spits, 1, -1 do
    local s = self.spits[i]
    s.vy = s.vy + 0.3
    s.x, s.y = s.x + s.vx, s.y + s.vy
    if not b.resting and (s.x - b.x) ^ 2 + (s.y - b.y) ^ 2 < (b.r + 7) ^ 2 then
      table.remove(self.spits, i); self:die("lava"); return
    end
    if s.vy > 0 and s.y > s.floor then table.remove(self.spits, i) end
  end

  if b.resting then self.inkVx, self.inkVy = 0, 0 end
  local w = self:inLiquid()
  if w then
    if self:skip(T.skimWater, 0.42) then
      b.y = w.y - b.r * 0.5
      self:emit("splash", b.x, w.y, w.type, 0.5)
    elseif w.type == "lava" then
      self:emit("lava", b.x, b.y)
      self:emit("explosion", b.x, b.y, 90, "lava")
      self:lose("explode", T.lavaHold)
      return
    else
      self:emit("water", b.x, w.y)
      self:emit("splash", b.x, w.y, "water", 1)
      self:lose("sunk", T.waterHold)
      return
    end
  end

  local v = self:inVoid()
  if v and not b.resting then
    local depth = b.y - v.y
    if depth > T.voidSlow then
      local k = 1 - T.voidDrag * min(1, (depth - T.voidSlow) / (T.voidDeath - T.voidSlow))
      b.vx, b.vy = b.vx * k, b.vy * k
    end
    if depth > T.voidDeath then self:emit("void", b.x, b.y); self:lose("void", T.waterHold); return end
  end

  -- sumi ink: soaks in, weighs the ball down, comes off a splotch at a time
  local inked = self:inLiquid("ink")
  if inked then
    if self.ink < 6 then self:emit("splash", b.x, inked.y, "ink", 0.6) end
    self.ink = 6
    b.vx, b.vy = b.vx * 0.96, b.vy * 0.96
  elseif self.ink > 0 then
    local dv = U.len(b.vx - (self.inkVx or b.vx), b.vy - (self.inkVy or b.vy))
    if dv > 3.2 then
      local lobes = {}
      for i = 1, 3 do lobes[i] = { (rnd() - 0.5) * 12, (rnd() - 0.5) * 5, 2 + rnd() * 4 } end
      self.splots[#self.splots + 1] = { x = b.x, y = b.y + b.r, r = (5 + rnd() * 6) * (0.65 + 0.55 * self.ink / 6), t = 0, lobes = lobes }
      self.ink = self.ink - 1
      self:emit("splot")
    end
  end
  self.inkVx, self.inkVy = b.vx, b.vy
  for i = #self.splots, 1, -1 do
    local s = self.splots[i]
    s.t = s.t + 1
    if s.t > 420 then table.remove(self.splots, i) end
  end
end

end
