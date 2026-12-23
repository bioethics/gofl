-- The simulation. One fixed tick at a time, no drawing, no menus: it only knows about a ball,
-- a course, and what the ball runs into. Everything interesting is announced through emit().
local U = require("src.util")
local T = require("src.tuning")
local G = require("src.geometry")
local D = require("src.defs")
local B = require("src.balls")

local abs, sqrt, min, max, floor, sin, cos, ceil = math.abs, math.sqrt, math.min, math.max, math.floor, math.sin, math.cos, math.ceil
local rnd = math.random

local World = {}
World.__index = World

function World.new(level, ballDef, kit)
  local w = setmetatable({}, World)
  w.level = level
  w.ears = {}
  w.time, w.ticks = 0, 0
  w.width = level.worldWidth
  w.gravity = level.gravity or T.gravity
  w.lid = level.noCeiling and -math.huge or T.ceilingY
  w.kit = kit or { shots = 3, slams = 0, flaps = 0, superSlam = 0, superFlap = 0, drive = 0 }
  w.liquids = U.copy(level.liquids or {})
  w.geo = G.build(level)
  w.ball = { x = 0, y = 0, vx = 0, vy = 0, r = 6, a = 0, spin = 0, resting = true, def = ballDef or B.by.classic }
  w.ball.r = w.ball.def.radius
  w.cups = {}
  for i, c in ipairs(w.geo.cups) do w.cups[i] = { x = c.x, y = c.y, i = i } end
  w.state = "play"                       -- play · sinking · held · over
  w.hold = { kind = nil, t = 0 }
  w.slow, w.slowTarget = 1, 1
  w.objects = {}
  for _, o in ipairs(level.objects or {}) do w:addObject(o) end
  w:pairPortals()
  w:hazardInit()
  w:critterInit()
  w:skyInit()
  w:vehicleInit()
  w:placeOnTee()
  return w
end

function World:on(fn) self.ears[#self.ears + 1] = fn end
function World:emit(name, a, b, c) for i = 1, #self.ears do self.ears[i](name, a, b, c) end end
function World:stat(k) return B.stat(self.ball.def, k) end
function World:special(k) return B.special(self.ball.def, k) end

-- ── Objects ─────────────────────────────────────────────────────────
function World:addObject(src)
  local def = D.by[src.id]
  if not def then return end
  local o = { src = src, def = def, id = src.id, x = src.x, y = src.y, hx = src.x, hy = src.y,
    a = math.rad(src.angle or 0), vx = 0, vy = 0, va = 0, scale = src.scale or 1 }
  o.w, o.h, o.r = src.w or def.w, src.h or def.h, src.r or def.r
  o.move, o.spin, o.flicker = src.move or def.move, src.spin or def.spin, src.flicker
  if def.critter then o.scale = o.r / def.r end
  if def.shape == "poly" then
    o.verts, o.R = {}, 0
    for i = 1, #def.verts, 2 do
      local x, y = def.verts[i] * o.scale, def.verts[i + 1] * o.scale
      o.verts[i], o.verts[i + 1] = x, y
      o.R = max(o.R, U.len(x, y))
    end
  elseif o.w then o.R = U.len(o.w, o.h) / 2
  else o.R = o.r end
  o.mt, o.md = (src.phase or 0), 1
  if o.move then o.moves = true end
  if def.mag then o.field = o.r * def.field end
  self.objects[#self.objects + 1] = o
  return o
end

function World:removeObject(o)
  for i, q in ipairs(self.objects) do
    if q == o then table.remove(self.objects, i); o.gone = true; break end
  end
  if o.def.portal then self:pairPortals() end
end

function World:pairPortals()
  local last, n = nil, 0
  for _, o in ipairs(self.objects) do
    if o.def.portal then
      if last then last.mate, o.mate, last.second, o.second = o, last, nil, true; n = n + 1; last.pair, o.pair = n, n; last = nil
      else o.mate, o.pair, last = nil, n + 1, o end
    end
  end
end

-- 1 = solid, 0 = gone; two seconds each way, "a" and "b" taking turns.
function World:flickerOn(o)
  if not o.flicker then return 1 end
  local p, fade = 120, 13
  local t = (self.ticks + (o.flicker == "b" and p or 0)) % (p * 2)
  if t >= p then return 0 end
  if t < fade then return t / fade end
  if t > p - fade then return (p - t) / fade end
  return 1
end

function World:moveObjects()
  for _, o in ipairs(self.objects) do
    if o.spin then o.a = o.a + o.spin; o.va = o.spin end
    local m = o.move
    if m then
      local px, py = o.x, o.y
      if m.orbit then
        o.mt = o.mt + m.speed
        o.x, o.y = o.hx + cos(o.mt) * m.dist, o.hy + sin(o.mt) * m.dist
      else
        o.mt = o.mt + m.speed * o.md
        if o.mt >= m.dist then o.mt, o.md = m.dist, -1 elseif o.mt <= 0 then o.mt, o.md = 0, 1 end
        local a = math.rad(m.angle or 0)
        o.x, o.y = o.hx + cos(a) * o.mt, o.hy + sin(a) * o.mt
      end
      o.vx, o.vy = o.x - px, o.y - py
      if self.ticks <= 1 and m.orbit then o.vx, o.vy = 0, 0 end
    end
  end
end

-- Overlap of a disc with one object: depth, nx, ny.
local function boxTouch(o, px, py, r)
  local c, s = cos(o.a), sin(o.a)
  local dx, dy = px - o.x, py - o.y
  local lx, ly = dx * c + dy * s, -dx * s + dy * c
  local hw, hh = o.w / 2, o.h / 2
  local qx, qy = U.clamp(lx, -hw, hw), U.clamp(ly, -hh, hh)
  local nx, ny, pen
  if qx == lx and qy == ly then                 -- centre inside: nearest face
    local ex, ey = hw - abs(lx), hh - abs(ly)
    if ex < ey then nx, ny, pen = lx < 0 and -1 or 1, 0, ex + r
    else nx, ny, pen = 0, ly < 0 and -1 or 1, ey + r end
  else
    nx, ny = lx - qx, ly - qy
    local d = sqrt(nx * nx + ny * ny)
    if d >= r then return nil end
    nx, ny, pen = nx / d, ny / d, r - d
  end
  return pen, nx * c - ny * s, nx * s + ny * c
end

local function polyTouch(o, px, py, r)
  local c, s = cos(o.a), sin(o.a)
  local dx, dy = px - o.x, py - o.y
  local lx, ly = dx * c + dy * s, -dx * s + dy * c
  local v, n = o.verts, #o.verts
  local best, bx, by = 1e18, 0, 0
  local jx, jy = v[n - 1], v[n]
  for i = 1, n, 2 do
    local ix, iy = v[i], v[i + 1]
    local qx, qy = U.closest(lx, ly, jx, jy, ix, iy)
    local d = (lx - qx) ^ 2 + (ly - qy) ^ 2
    if d < best then best, bx, by = d, qx, qy end
    jx, jy = ix, iy
  end
  local d = sqrt(best)
  local inside = U.pointInPoly(lx, ly, v)
  if not inside and d >= r then return nil end
  local nx, ny
  if d < 1e-5 then nx, ny = 0, -1
  else nx, ny = (lx - bx) / d, (ly - by) / d; if inside then nx, ny = -nx, -ny end end
  return inside and r + d or r - d, nx * c - ny * s, nx * s + ny * c
end

function World.touchObject(o, px, py, r)
  local shape = o.def.shape
  if shape == "box" then return boxTouch(o, px, py, r)
  elseif shape == "poly" then return polyTouch(o, px, py, r)
  elseif shape == "circle" then
    local dx, dy = px - o.x, py - o.y
    local d = sqrt(dx * dx + dy * dy)
    if d >= r + o.r then return nil end
    if d < 1e-4 then return r + o.r, 0, -1 end
    return r + o.r - d, dx / d, dy / d
  end
end

-- ── Contact ─────────────────────────────────────────────────────────
-- Push the ball out along the normal and reflect it, measured against the surface's own motion.
-- Returns impact speed.
function World:respond(nx, ny, pen, bounce, svx, svy, drag, rest, ref)
  local b = self.ball
  b.x, b.y = b.x + nx * pen, b.y + ny * pen
  if ny < -0.5 then
    local g = self.ground
    g.on, g.nx, g.ny, g.drag, g.rest, g.ref, g.vx, g.vy = true, nx, ny, drag, rest, ref, svx, svy
  end
  local vn = (b.vx - svx) * nx + (b.vy - svy) * ny
  if vn >= 0 then return 0 end
  local e = bounce * self:stat("bounce")
  if vn > -0.95 and bounce < 1 then e = 0 end     -- roll, don't chatter
  b.vx, b.vy = b.vx - (1 + e) * vn * nx, b.vy - (1 + e) * vn * ny
  return -vn
end

function World:loud(imp) return 0.25 + 0.75 * min(1, imp / 12), min(1, imp / 12) end

function World:hitCourse()
  local b = self.ball
  for _ = 1, 4 do
    local pen, nx, ny, e = self.geo:touch(b.x, b.y, b.r)
    if not pen then return end
    if e.s == 5 and not b.resting then self:die("death"); return end
    local m = T.surfaces[e.s]
    local svx, svy = 0, 0
    if e.wavy then
      local w = e.a.wave or e.b.wave
      local v = (w.vy or 0) * 0.6
      svx, svy = w.nx * v, w.ny * v
    end
    local rest, drag = m.rest, m.drag
    if e.s == 3 and not self.pad.off then rest, drag = -1, 0.998 end
    local imp = self:respond(nx, ny, pen, m.bounce, svx, svy, drag, rest, e)
    if imp > 0.95 then
      self.shotSolid = "ground"
      self:emit("bounce", imp, m.sound, e)
    end
    if imp > 0 and imp * m.bounce * self:stat("bounce") < 1.5 then     -- the turf's small, steady toll on a rolling ball
      local sp = U.len(b.vx, b.vy)
      if sp > 0 then local k = max(0, sp - T.rollDec) / sp; b.vx, b.vy = b.vx * k, b.vy * k end
    end
    if pen < 0.01 then return end
  end
end

function World:hitObjects(near)
  local b = self.ball
  for i = 1, #near do
    local o = near[i]
    if not o.gone then
      if o.def.portal then self:portal(o)
      elseif o.def.shape ~= "field" and self:flickerOn(o) >= 0.5 then
        local pen, nx, ny = World.touchObject(o, b.x, b.y, b.r)
        if pen then
          local svx, svy = o.vx, o.vy
          if o.spin then
            local rx, ry = b.x - nx * b.r - o.x, b.y - ny * b.r - o.y
            svx, svy = svx - o.spin * ry, svy + o.spin * rx
          end
          local d = o.def
          if d.glass and -((b.vx - svx) * nx + (b.vy - svy) * ny) >= d.glass then
            b.vx, b.vy = b.vx * d.keep, b.vy * d.keep
            self:emit("glass", o)
            self:removeObject(o)
          else
            local before = b.vx * nx + b.vy * ny
            local imp = self:respond(nx, ny, pen, d.bounce, svx, svy, d.drag, d.rest or 0.64, o)
            if d.bumper and imp > 0 then                -- a bumper always means it
              local out = b.vx * nx + b.vy * ny
              if out < 5 then b.vx, b.vy = b.vx + (5 - out) * nx, b.vy + (5 - out) * ny end
              o.hit = self.ticks
              self.ground.on = false
              self:emit("bumper", o, imp)
            elseif imp > 0.95 then
              o.hit = self.ticks
              self:emit("thunk", imp, o)
            end
            if imp > 0 and d.drag < 1 and before < 0 then
              local tx, ty = -ny, nx
              local vt = (b.vx - svx) * tx + (b.vy - svy) * ty
              b.vx, b.vy = b.vx + vt * (d.drag - 1) * tx, b.vy + vt * (d.drag - 1) * ty
            end
          end
        end
      end
    end
  end
end

-- ── The Cube ────────────────────────────────────────────────────────
-- A square with real corners: each one collides, and the leverage makes it tumble.
function World:hitCourseCube()
  local b = self.ball
  local hs = b.r * 0.86
  local I = (2 / 3) * hs * hs
  local rc = 1.5
  local loud, le = 0, nil
  for _ = 1, 5 do
    local c, s = cos(b.a), sin(b.a)
    local bp, bnx, bny, be, brx, bry = 0
    for k = 0, 3 do
      local lx = (k == 1 or k == 2) and hs or -hs
      local ly = k >= 2 and hs or -hs
      local rx, ry = lx * c - ly * s, lx * s + ly * c
      local pen, nx, ny, e = self.geo:touch(b.x + rx, b.y + ry, rc)
      if not pen then                                  -- a corner can pass a full ball-width through
        local p2, n2x, n2y, e2 = self.geo:touch(b.x + rx, b.y + ry, rc + 6)
        if p2 and p2 > 6 then pen, nx, ny, e = p2 - 6, n2x, n2y, e2 end
      end
      if pen and pen > bp then bp, bnx, bny, be, brx, bry = pen, nx, ny, e, rx, ry end
    end
    -- the edges of the world can also poke a face between corners
    local p3, n3x, n3y, e3 = self.geo:touch(b.x, b.y, hs * 0.96)
    if p3 and p3 > bp then bp, bnx, bny, be, brx, bry = p3, n3x, n3y, e3, -n3x * hs, -n3y * hs end
    if bp <= 0 then break end
    if be.s == 5 and not b.resting then self:die("death"); return end
    local m = T.surfaces[be.s]
    b.x, b.y = b.x + bnx * bp, b.y + bny * bp
    if bny < -0.5 then
      local g = self.ground
      g.on, g.nx, g.ny, g.drag, g.rest, g.ref, g.vx, g.vy = true, bnx, bny, m.drag, m.rest, be, 0, 0
    end
    local cvx, cvy = b.vx - b.spin * bry, b.vy + b.spin * brx
    local vn = cvx * bnx + cvy * bny
    if vn < 0 then
      local e = min(0.8, m.bounce * self:stat("bounce") * 0.55)
      if vn > -0.6 then e = 0 end
      local rn = brx * bny - bry * bnx
      local j = -(1 + e) * vn / (1 + rn * rn / I)
      b.vx, b.vy = b.vx + j * bnx, b.vy + j * bny
      b.spin = b.spin + rn * j / I
      local tx, ty = -bny, bnx
      local rt = brx * ty - bry * tx
      local mu = be.s == 2 and 0.04 or be.s == 1 and 0.7 or 0.45
      local jt = U.clamp(-(cvx * tx + cvy * ty) / (1 + rt * rt / I), -mu * j, mu * j)
      b.vx, b.vy = b.vx + jt * tx, b.vy + jt * ty
      b.spin = b.spin + rt * jt / I
      if -vn > loud then loud, le = -vn, be end
    end
  end
  if loud > 0.95 then self.shotSolid = "ground"; self:emit("bounce", loud, T.surfaces[le.s].sound, le) end
  b.spin = U.clamp(b.spin, -0.6, 0.6)
end

-- ── Slinging ────────────────────────────────────────────────────────
-- Drag vector (ball minus pointer) → launch velocity before wobble, wobble half-angle, share of reach.
function World:swing(dx, dy)
  local boost = 1 + self.kit.drive * T.driveStep * self:stat("driveStr")
  local reach = T.maxDrag * boost
  local raw = U.len(dx, dy)
  if raw < 6 then return nil end
  local d = min(raw, reach)
  local over = boost > 1 and max(0, d - T.maxDrag) / (reach - T.maxDrag) or 0
  local acc = self:stat("accuracy")
  local cone = math.rad(T.driveCone) * self.kit.drive * over / acc + math.rad(7) * max(0, 1 / acc - 1) * min(1, d / T.maxDrag)
  local p = T.power * self:stat("power") * d
  return dx / raw * p, dy / raw * p, cone, d / reach, d, over
end

function World:shoot(dx, dy)
  local b = self.ball
  if not b.resting or self.state ~= "play" or self.vehicle then return false end
  if self.kit.shots <= 0 and not self.endless then return false end
  local vx, vy, cone, share = self:swing(dx, dy)
  if not vx then return false end
  local a = math.atan2(vy, vx) + (rnd() * 2 - 1) * cone
  local sp = U.len(vx, vy)
  b.vx, b.vy = cos(a) * sp, sin(a) * sp
  b.resting = false
  if self:special("cube") then b.spin = U.sign(b.vx) * (0.12 + rnd() * 0.12) end
  if not self.endless then self.kit.shots = self.kit.shots - 1 end
  self.kit.slamsLeft, self.kit.flapsLeft = self.kit.slams, self.kit.flaps
  self:shotReset()
  self.shotFromX, self.shotFromY = b.x, b.y
  self:emit("shot", share)
  return true
end

function World:superFlapMax()
  return self.kit.superFlap > 0 and floor((T.superFlapBase + T.superFlapPerLevel * self.kit.superFlap) * self:stat("superFlapTime")) or 0
end
function World:superSlamMax() return max(1, T.superSlamFrames * self.kit.superSlam) end

function World:shotReset()
  self.slamT, self.flapT = 0, 0
  self.slamQueued, self.flapQueued = false, false
  self.slamHeld, self.charge, self.frozen, self.superUsed = false, 0, false, false
  self.flapHeld, self.flapHold, self.gliding = false, 0, false
  self.flapPool = self:superFlapMax()
  self.pad = { t = 0, off = false, fade = 0, x = 0 }
  self.fan = { t = 0, off = false, fade = 0, held = false }
  self.calm, self.float = 0, 0
  self.shotSolid = nil
  self:critterShot()
end

function World:airborne()
  local b = self.ball
  if b.resting then return false, 0 end
  if self:inVoid() then return true, 999 end
  local y = self.geo:floorBelow(b.x, b.y)
  local h = y - (b.y + b.r)
  return h > 0, h
end

-- Slam: tap to spike the ball at the ground; hold (once you own Super Slam) to hang in the air and charge.
function World:slamPress()
  if self.ball.resting or self.state ~= "play" or self.vehicle or self.captor then return end
  if self.kit.slamsLeft <= 0 and not self.endless then self:emit("denied"); return end
  self.slamHeld, self.charge, self.frozen = true, 0, false
end
function World:slamRelease()
  if not self.slamHeld then return end
  self.slamHeld = false
  local b = self.ball
  if self.frozen then
    self.frozen = false
    if b.resting then return end
    local share = U.clamp((self.charge - T.superSlamHold) / self:superSlamMax(), 0, 1)
    b.vx = self.keepVx
    b.vy = self.keepVy + T.slam * (1 + share * self.kit.superSlam * 0.5) * self:stat("slam") * self:stat("superSlam")
    self.superUsed = true
    self.slamT = T.slamCooldown
    if not self.endless then self.kit.slamsLeft = self.kit.slamsLeft - 1 end
    self:emit("superSlam", share)
  elseif self.slamT > 0 then
    if self.slamT <= T.slamBuffer then self.slamQueued = true else self:emit("denied") end
  else self:slam() end
  self.charge = 0
end
function World:slam()
  if self.kit.slamsLeft <= 0 and not self.endless then return end
  local up, h = self:airborne()
  if not up or h <= T.slamMinHeight then return end
  local b = self.ball
  b.vy = b.vy + T.slam * self:stat("slam")
  b.vx = b.vx * T.slamKeepX
  if not self.endless then self.kit.slamsLeft = self.kit.slamsLeft - 1 end
  self.slamT = T.slamCooldown
  self.compassRide = nil
  self:emit("slam")
end

function World:flapPress()
  if self.ball.resting or self.state ~= "play" or self.vehicle or self.captor or self.frozen then return end
  if not self:airborne() then return end
  if self.kit.superFlap > 0 and (self.flapPool > 0 or self.endless) then self.flapHeld, self.flapHold = true, 0 end
  if self.flapT > 0 then self.flapQueued = true; return end
  self:doFlap()
end
function World:flapRelease() self.flapHeld, self.flapHold, self.gliding = false, 0, false end
function World:doFlap()
  if self.kit.flapsLeft <= 0 and not self.endless then
    if self.flapPool <= 0 then self:emit("denied") end
    return
  end
  local b = self.ball
  if b.resting then return end
  b.vy = b.vy - T.flap * self:stat("flapUp")
  b.vx = b.vx + (b.vx >= 0 and 1 or -1) * T.flap * T.flapFwd * self:stat("flapFwd")
  if not self.endless then self.kit.flapsLeft = self.kit.flapsLeft - 1 end
  self.flapT = T.flapCooldown
  self.compassRide = nil
  self:emit("flap")
end

-- ── Coming to grief ─────────────────────────────────────────────────
-- The ball vanishes for a moment and returns to wherever it last lay still.
function World:lose(kind, ticks)
  if self.state ~= "play" then return end
  local b = self.ball
  self.state = "held"
  self.hold.kind, self.hold.t, self.hold.x, self.hold.y = kind, ticks, b.x, b.y
  b.vx, b.vy, b.spin = 0, 0, 0
  self.slamHeld, self.frozen, self.gliding, self.flapHeld, self.captor, self.compassRide = false, false, false, false, nil, nil
end
function World:die(why)
  if self.state ~= "play" then return end
  self:emit("explosion", self.ball.x, self.ball.y, 90, why)
  self:lose("explode", T.killHold)
end

function World:placeOnTee()
  local b = self.ball
  b.r = b.def.radius
  b.x, b.y = self.geo.teeX, self.geo.teeY - b.r * (self:special("cube") and 0.86 or 1)
  b.vx, b.vy, b.spin, b.a, b.resting = 0, 0, 0, 0, true
  self.restX, self.restY = b.x, b.y
  self.ground = { on = false }
  self.state = "play"
  self.kit.slamsLeft, self.kit.flapsLeft = self.kit.slams, self.kit.flaps
  self:shotReset()
  self.ride = nil
  self.wasResting = true
  self.peakX = b.x
  self:critterRespawn()
end

-- A sunk cup is lidded for the rest of the round, and the ball starts again from on top of it.
function World:playOn(cup)
  local b = self.ball
  cup.lid = true
  b.x, b.y = cup.x, cup.y + T.cup.lip - b.r * (self:special("cube") and 0.86 or 1)
  b.vx, b.vy, b.spin, b.a, b.resting = 0, 0, 0, 0, true
  self.restX, self.restY, self.state, self.ride, self.wasResting = b.x, b.y, "play", nil, true
  self.sink = nil
  self:shotReset()
end
function World:hitLids()
  local b = self.ball
  local c = T.cup
  for _, h in ipairs(self.cups) do
    if h.lid and abs(b.x - h.x) < c.mouth + 2 then
      local over = b.y + b.r - h.y - c.lip
      if over > 0 and over < b.r * 2 + 14 then self:respond(0, -1, over, T.surfaces[0].bounce, 0, 0, T.surfaces[0].drag, T.surfaces[0].rest, h) end
    end
  end
end
function World:onLid()
  local b = self.ball
  for _, h in ipairs(self.cups) do
    if h.lid and abs(b.x - h.x) < T.cup.mouth + 2 and abs(b.y + b.r - h.y - T.cup.lip) < 4 then return true end
  end
end

-- ── One tick ────────────────────────────────────────────────────────
function World:physics()
  local b = self.ball
  local g = self.ground

  -- things that keep hold of a parked ball, or shift it
  if b.resting then
    local o = self.ride
    if o then
      if o.wavy then
        local y = self.geo:floorBelow(b.x, b.y - 60)
        if y < math.huge then b.y = y - b.r end
      elseif o.gone or self:flickerOn(o) < 0.5 then b.resting, self.ride = false, nil
      else
        b.x, b.y = b.x + o.vx, b.y + o.vy
        if o.spin and not World.touchObject(o, b.x, b.y, b.r + 2.5) then b.resting, self.ride = false, nil end
      end
    end
    if b.resting then return end
  end

  -- holding Z: hang in the air and wind up
  if self.slamHeld and self.kit.superSlam > 0 and not self.superUsed and self.slamT == 0 then
    self.charge = min(self.charge + 1, self:superSlamMax() + T.superSlamHold)
    if self.charge >= T.superSlamHold then
      if not self.frozen then self.frozen, self.keepVx, self.keepVy = true, b.vx, b.vy; self:emit("charge") end
      b.vx, b.vy = 0, 0
      return
    end
  end

  -- holding X: sustained flight
  if self.flapHeld and (self.flapPool > 0 or self.endless) then
    self.flapHold = self.flapHold + 1
    if self.flapHold >= T.superFlapHold and not self.gliding then self.gliding = true; self:emit("superFlap") end
  end
  if self.gliding then
    if not self.endless then self.flapPool = self.flapPool - 1 end
    b.vy = max(b.vy - T.superFlapLift * self:stat("flapUp"), min(b.vy, -T.superFlapMaxVy))
    b.vx = b.vx + (b.vx >= 0 and 1 or -1) * T.superFlapBoost * self:stat("flapFwd")
    if self.flapPool <= 0 and not self.endless then self.gliding, self.flapHeld, self.flapPool = false, false, 0 end
  end

  b.vy = b.vy + self.gravity * self:stat("weight")
  local over = self.lid - b.y
  if over > 0 then b.vy = b.vy + over ^ 0.75 * T.ceilingPull end
  local drag = (1 - (1 - T.airDrag) / self:stat("glide")) * self:inkDrag()
  b.vx, b.vy = b.vx * drag, b.vy * drag

  self:fields()

  local sp = U.len(b.vx, b.vy)
  local n = min(60, max(1, ceil(sp / (b.r * 0.8))))
  local share = (max(1, ceil(sp / (b.r * 0.9))) + 1) / n
  local near = {}
  local reach = sp + b.r + 8
  for _, o in ipairs(self.objects) do
    local R = o.R + reach
    if abs(o.x - b.x) < R and abs(o.y - b.y) < R then near[#near + 1] = o end
  end
  g.on = false
  local cube = self:special("cube")
  local inVoid = self:inVoid()
  for _ = 1, n do
    b.x, b.y = b.x + b.vx / n, b.y + b.vy / n
    if cube then b.a = b.a + b.spin / n end
    self:hitObjects(near)
    self:tug(share)
    inVoid = self:inVoid()
    if inVoid then self:voidWalls(inVoid)
    elseif cube then self:hitCourseCube() else self:hitCourse() end
    self:hitLids()
    self:hitSand()
    self:hitClouds()
    if self.state ~= "play" then return end
    if not inVoid and self:checkCup() then return end
  end

  -- the edges of the property
  local L, R = T.leftWall + b.r, self.width - b.r
  if b.x < L or b.x > R then
    local side = b.x < L and 1 or -1
    b.x = side == 1 and L or R
    if self.level.boundaryDrop then
      if b.vx * side < 0 or b.vy < 0 then
        b.vx, b.vy = side * (2.4 + abs(b.vx) * 0.35), abs(b.vy) * 0.35 + 5.5
        self:emit("zap", b.x, b.y)
      end
    elseif b.vx * side < 0 then
      local s = abs(b.vx)
      b.vx = -b.vx * T.surfaces[0].bounce * self:stat("bounce")
      self.shotSolid = "wall"
      if s > 1 then self:emit("edge", side == 1 and "back" or "far", s) end
    end
  end

  -- rolling, slowing, stopping
  if g.on then
    b.vx, b.vy = g.vx + (b.vx - g.vx) * g.drag, g.vy + (b.vy - g.vy) * g.drag
    local s = U.len(b.vx - g.vx, b.vy - g.vy)
    if s < 1.4 then self.calm = self.calm + 1 else self.calm = 0 end
    local still = s < T.stopFloor and abs(g.nx) < g.rest
    if cube then still = still and abs(b.spin) < 0.03 or (self.calm > 40 and abs(b.spin) < 0.12) end
    if still or self.calm > 110 and g.rest > 0 then
      b.vx, b.vy, b.spin, b.resting = 0, 0, 0, true
      if cube then
        local q = math.pi / 2
        local flat = math.atan2(g.ny, g.nx) + q
        local snapped = flat + U.round((b.a - flat) / q) * q
        if abs(U.turn(b.a, snapped)) < 0.35 then b.a = snapped end
      end
      local ref = g.ref
      self.ride = ref and (ref.wavy or ref.def and (ref.moves or ref.spin or ref.flicker)) and ref or nil
      return
    end
    if not cube then b.spin = (b.vx * -g.ny + b.vy * g.nx) / b.r end
  else self.calm = 0 end
  if not cube then b.a = b.a + b.spin end

  if b.y > self.geo.bottom + 1400 then
    self:emit("lost")
    self:lose("gone", 30)
  end
end

function World:checkCup()
  local b = self.ball
  local c = T.cup
  for _, h in ipairs(self.cups) do
    if not h.lid and abs(b.x - h.x) < c.mouth and b.y + b.r > h.y + c.depth * 0.5 and b.y < h.y + c.depth + 4 then
      self.state = "sinking"
      self.sink = { cup = h, t = 0, x = b.x, y = b.y }
      b.vx, b.vy, b.spin, b.resting = 0, 0, 0, true
      self:emit("sink", h)
      return true
    end
  end
end

function World:tick()
  self.ticks = self.ticks + 1
  self.time = self.time + 1 / 60
  self.geo:animate(self.time)
  self:moveObjects()

  local b = self.ball
  if self.state == "held" then
    self.hold.t = self.hold.t - 1
    if self.hold.t <= 0 then
      b.x, b.y, b.vx, b.vy, b.resting = self.restX, self.restY, 0, 0, true
      self.state = "play"
      self.fan.held = self:inFan()
      self.wasResting = false
      self.ride = nil
      self:critterRespawn()
      self:emit("respawn", self.hold.kind)
    end
  elseif self.state == "sinking" then
    local s = self.sink
    s.t = s.t + 1
    local k = min(1, s.t / 12)
    b.x, b.y = U.lerp(s.x, s.cup.x, k), U.lerp(s.y, s.cup.y + T.cup.depth - b.r, k)
    if s.t >= T.sinkTicks then self.state = "over"; self:emit("sunk", s.cup) end
  elseif self.state == "play" then
    if not self.captor then self:physics() end
    if self.state == "play" then
      self:hazards()
      self:sweepResting()
    end
    if b.x > self.peakX and self.state == "play" then self.peakX = b.x end
  end

  self:critters()
  self:sky()
  self:vehicleTick()

  if self.slamT > 0 and self.state == "play" then
    self.slamT = self.slamT - 1
    if self.slamT == 0 then
      if self.slamQueued then self.slamQueued = false; self:slam() else self:emit("slamReady") end
    end
  end
  if self.flapT > 0 then
    self.flapT = self.flapT - 1
    if self.flapT == 0 and self.flapQueued then self.flapQueued = false; if self:airborne() then self:doFlap() end end
  end

  if self.state == "play" and b.resting and not self.wasResting then
    self.restX, self.restY = b.x, b.y
    self.gliding, self.flapHeld, self.slamHeld, self.frozen = false, false, false, false
    self:emit("rest")
  end
  if self.state == "play" then self.wasResting = b.resting end
end

-- A parked ball whose support has wandered off waits a beat, then remembers gravity.
function World:sweepResting()
  local b = self.ball
  if not b.resting or self.ride then self.float = 0; return end
  if self.ticks % 6 ~= 0 then return end
  local r = b.r + 2.5
  local held = self.geo:touch(b.x, b.y, r) or self:onSand() or self:onLid()
  if not held then
    for _, o in ipairs(self.objects) do
      if o.def.shape ~= "field" and not o.moves and not o.spin and abs(o.x - b.x) < o.R + r and abs(o.y - b.y) < o.R + r
        and self:flickerOn(o) >= 0.5 and World.touchObject(o, b.x, b.y, r) then held = true; break end
    end
  end
  if held then self.float = 0 else
    self.float = self.float + 6
    if self.float > 30 then b.resting = false; self.float = 0 end
  end
end

-- Dotted-line preview: a few points of the flight a swing would give, ignoring what's in the way.
function World:preview(dx, dy, steps)
  local vx, vy, cone, share, d, over = self:swing(dx, dy)
  if not vx then return nil end
  local b = self.ball
  local pts, x, y = {}, b.x, b.y
  local grav, drag = self.gravity * self:stat("weight"), 1 - (1 - T.airDrag) / self:stat("glide")
  for i = 1, steps or 34 do
    vy = vy + grav
    vx, vy = vx * drag, vy * drag
    local nx, ny = x + vx, y + vy
    if i > 2 and self.geo:ray(x, y, nx, ny) then break end
    x, y = nx, ny
    pts[#pts + 1] = x; pts[#pts + 1] = y
    if self.portals then
      for _, o in ipairs(self.objects) do
        if o.def.portal and o.mate and U.len(x - o.x, y - o.y) < o.r * 0.8 then
          vx, vy = World.portalTurn(vx, vy, o, o.mate)
          x, y = o.mate.x, o.mate.y
          pts.jump = pts.jump or {}
          pts.jump[#pts / 2 + 1] = true
        end
      end
    end
  end
  return pts, cone, share, d, over
end

require("src.hazards")(World)
require("src.critters")(World)
require("src.weather")(World)
require("src.vehicles")(World)

return World
