-- Turns a level's drawn outlines into the solid course the ball meets:
-- levels tees and greens, cuts cups, subdivides rippling surfaces, and files every
-- edge in a spatial hash. A vertex is {x, y, surface, ...}; its surface code covers
-- the edge that leaves it.
local U = require("src.util")
local T = require("src.tuning")

local floor, sqrt, abs, min, max, sin = math.floor, math.sqrt, math.abs, math.min, math.max, math.sin
local CELL, COL = 160, 128

-- The cup: a worn hollow in the green, then a proper straight-sided hole.
T.cup = { dish = 58, lip = 7, mouth = 24, base = 20, depth = 32 }
do
  local c = T.cup
  c.outline = { { -c.dish, 0 }, { -c.mouth, c.lip }, { -c.base, c.depth }, { c.base, c.depth }, { c.mouth, c.lip }, { c.dish, 0 } }
end

local G = {}
G.__index = G

-- ── Finding ground on a raw outline ─────────────────────────────────
-- Edge of `pts` whose surface lies at x: topmost, or nearest to wantY.
local function edgeAt(pts, x, wantY, closed)
  local best, bi, by
  local n = #pts
  for i = 1, closed and n or n - 1 do
    local a, b = pts[i], pts[i % n + 1]
    if a[1] < b[1] and x >= a[1] and x <= b[1] then        -- left→right edges face up
      local y = a[2] + (b[2] - a[2]) * (x - a[1]) / (b[1] - a[1])
      local d = wantY and abs(y - wantY) or y
      if not best or d < best then best, bi, by = d, i, y end
    end
  end
  return bi, by
end
G.edgeAt = edgeAt

-- Levels the ground for `half` px either side of x and eases back into the slope over `ramp`.
-- With `cup`, cuts the hole in the middle. Overhangs and cliffs nearby are left alone.
local function level(pts, x, y0, half, ramp, cup)
  local i, y = edgeAt(pts, x, y0)
  if not i then return nil end
  y = U.round(y)
  local function heightOn(k, px)
    local a, b = pts[k], pts[k + 1]
    return a[2] + (b[2] - a[2]) * (px - a[1]) / (b[1] - a[1])
  end
  local left, right = {}, {}
  local steps = { half + ramp * 0.33, half + ramp * 0.66, half + ramp }
  -- walk outward on each side along edges that keep heading the same way
  local lo, l = i, nil
  local blockedL, blockedR
  for _, d in ipairs(steps) do
    local px = x - d
    while pts[lo][1] > px do
      if lo == 1 or pts[lo - 1][1] >= pts[lo][1] then blockedL = pts[lo][1]; break end
      lo = lo - 1
    end
    if blockedL then break end
    local k = U.smooth((d - half) / ramp)
    table.insert(left, 1, { px, U.lerp(y, heightOn(lo, px), k), k > 0.6 and pts[lo][3] or 0 })
  end
  local hi = i
  for _, d in ipairs(steps) do
    local px = x + d
    while pts[hi + 1][1] < px do
      if hi + 1 >= #pts or pts[hi + 2][1] <= pts[hi + 1][1] then blockedR = pts[hi + 1][1]; break end
      hi = hi + 1
    end
    if blockedR then break end
    local k = U.smooth((d - half) / ramp)
    right[#right + 1] = { px, U.lerp(y, heightOn(hi, px), k), 0 }
  end
  if #right > 0 then right[#right][3] = pts[hi][3] or 0 end
  local gl = max(x - half, blockedL and blockedL + 1 or -math.huge)
  local gr = min(x + half, blockedR and blockedR - 1 or math.huge)
  local mid = { { gl, y, 0, green = true } }
  if cup then
    local c = T.cup
    for k, p in ipairs(c.outline) do
      if x + p[1] > gl and x + p[1] < gr then
        mid[#mid + 1] = { x + p[1], y + p[2], 0, green = true, cup = k >= 2 and k <= 4 or nil }
      end
    end
  end
  mid[#mid + 1] = { gr, y, blockedR and pts[hi][3] or 0 }
  local out = {}
  for k = 1, lo do out[#out + 1] = pts[k] end
  for _, p in ipairs(left) do out[#out + 1] = p end
  for _, p in ipairs(mid) do out[#out + 1] = p end
  for _, p in ipairs(right) do out[#out + 1] = p end
  for k = hi + 1, #pts do out[#out + 1] = pts[k] end
  -- vertices swallowed by the levelled stretch
  local res = {}
  for _, p in ipairs(out) do
    local q = res[#res]
    if not (q and abs(q[1] - p[1]) < 0.5 and abs(q[2] - p[2]) < 0.5) then res[#res + 1] = p end
  end
  for k = #pts, 1, -1 do pts[k] = nil end
  for k, p in ipairs(res) do pts[k] = p end
  return y
end
G.level = level

local function carvePoly(poly, x, y0)          -- cup straight into an island's flat top
  local i, y = edgeAt(poly, x, y0, true)
  if not i then return nil end
  local a, b = poly[i], poly[i % #poly + 1]
  local c = T.cup
  local ins = {}
  for k, p in ipairs(c.outline) do
    local px = x + p[1]
    if px > a[1] + 1 and px < b[1] - 1 then ins[#ins + 1] = { px, y + p[2], 0, green = true, cup = k >= 2 and k <= 4 or nil } end
  end
  if #ins > 0 then ins[#ins][3] = a[3] or 0 end
  for k, p in ipairs(ins) do table.insert(poly, i + k, p) end
  return y
end

-- ── Rippling surfaces ───────────────────────────────────────────────
local function isWavy(s) return s == 6 or s == 7 or s == 8 end
G.isWavy = isWavy

local function densify(pts, closed, flip)
  local out, i, n = {}, 1, #pts
  local function at(k) return pts[(k - 1) % n + 1] end
  while i <= n do
    local s = pts[i][3] or 0
    if not isWavy(s) or (not closed and i == n) then
      out[#out + 1] = pts[i]; i = i + 1
    else
      local j, total = i, 0
      while (closed and j <= n or j < n) and (at(j)[3] or 0) == s do
        total = total + U.len(at(j + 1)[1] - at(j)[1], at(j + 1)[2] - at(j)[2]); j = j + 1
      end
      local step = U.clamp(T.surfaces[s].wave / 12, 6, 14)
      local run = 0
      for k = i, j - 1 do
        local a, b = at(k), at(k + 1)
        local dx, dy = b[1] - a[1], b[2] - a[2]
        local l = U.len(dx, dy)
        local m = max(1, U.round(l / step))
        local nx, ny = dy / l, -dx / l
        if flip then nx, ny = -nx, -ny end
        for q = 0, m - 1 do
          local f = q / m
          local x, y = a[1] + dx * f, a[2] + dy * f
          out[#out + 1] = { x, y, s, wave = { s = s, at = run + l * f, total = total, x = x, y = y, nx = nx, ny = ny } }
        end
        run = run + l
      end
      i = j
    end
  end
  return out
end

function G.waveOffset(w, t)
  local c = T.surfaces[w.s]
  local k = U.TAU / c.wave
  local om = U.TAU * c.speed / c.wave
  return c.amp * sin(math.pi * w.at / w.total)
    * (sin(k * w.at - om * t) + 0.32 * sin(k * 0.5 * w.at - om * 0.66 * t + 1.7))
end

-- ── Assembly ────────────────────────────────────────────────────────
local function clean(pts)
  local r = {}
  for i, p in ipairs(pts) do r[i] = { p[1], p[2], p[3] or 0 } end
  return r
end

local function clockwise(poly)
  local a, n = 0, #poly
  for i = 1, n do local p, q = poly[i], poly[i % n + 1]; a = a + p[1] * q[2] - q[1] * p[2] end
  if a >= 0 then return poly end
  local r = {}
  for i = 1, n do
    local p = poly[n - i + 1]
    local prev = poly[(n - i - 1) % n + 1]          -- the edge now leaving p used to arrive from prev
    r[i] = { p[1], p[2], prev[3] or 0 }
  end
  return r
end

-- level → { ground, ceiling, islands, cups, tee }
function G.build(lvl, teeX)
  local g = setmetatable({}, G)
  g.raw = clean(lvl.terrain)
  local a, z = g.raw[1], g.raw[#g.raw]                -- more of the same past either end, so nobody sees the edge of the world
  table.insert(g.raw, 1, { a[1] - 2400, a[2], a[3] })
  g.raw[#g.raw + 1] = { z[1] + 2400, z[2], 0 }
  g.ceilingRaw = lvl.ceiling and #lvl.ceiling > 1 and clean(lvl.ceiling) or nil
  if g.ceilingRaw then
    local c = g.ceilingRaw
    table.insert(c, 1, { c[1][1] - 2400, c[1][2], 0 }); c[#c + 1] = { c[#c][1] + 2400, c[#c][2], 0 }
  end
  g.islandsRaw = {}
  for i, p in ipairs(lvl.islands or {}) do g.islandsRaw[i] = clockwise(clean(p)) end
  g.holes = lvl.holes
  g.lvl = lvl
  g:finish(teeX or lvl.teeX or T.teeX)
  return g
end

function G:finish(teeX)
  self.teeX = teeX
  local ground = {}
  for i, p in ipairs(self.raw) do ground[i] = p end
  self.teeY = level(ground, teeX, nil, T.teeHalf, T.teeRamp + 30) or 0
  local islands = {}
  for i, poly in ipairs(self.islandsRaw) do
    islands[i] = {}
    for k, p in ipairs(poly) do islands[i][k] = p end
  end
  self.cups = {}
  for i, h in ipairs(self.holes) do
    local y, where
    if h.y then                                       -- a stated height: whichever floor is nearest
      local bd
      local gi, gy = edgeAt(ground, h.x, h.y)
      if gi then bd, y, where = abs(gy - h.y), gy, ground end
      for _, poly in ipairs(islands) do
        local k, iy = edgeAt(poly, h.x, h.y, true)
        if k and (not bd or abs(iy - h.y) < bd) then bd, y, where = abs(iy - h.y), iy, poly end
      end
      if where == ground then y = level(ground, h.x, h.y, T.greenHalf, 120, true)
      elseif where then y = carvePoly(where, h.x, h.y) end
    else
      y = level(ground, h.x, nil, T.greenHalf, 120, true)
    end
    self.cups[i] = { x = h.x, y = y or 0, i = i }
  end
  self.ground = densify(ground)
  self.ceiling = self.ceilingRaw and densify(self.ceilingRaw, false, true) or nil
  self.islands = {}
  for i, poly in ipairs(islands) do self.islands[i] = densify(poly, true) end
  self:index()
end

local function edge(a, b, s, kind)
  local dx, dy = b[1] - a[1], b[2] - a[2]
  local l = sqrt(dx * dx + dy * dy)
  if l < 0.01 then return nil end
  return { a = a, b = b, s = s, kind = kind, nx = dy / l, ny = -dx / l, len = l, wavy = (a.wave or b.wave) and true or nil }
end

function G:index()
  local segs, cells, cols, wavy, fans, pads = {}, {}, {}, {}, {}, {}
  local function add(a, b, s, kind)
    local e = edge(a, b, s, kind)
    if not e then return end
    segs[#segs + 1] = e
    local pad = e.wavy and 50 or 2
    local x1, x2 = min(a[1], b[1]) - pad, max(a[1], b[1]) + pad
    local y1, y2 = min(a[2], b[2]) - pad, max(a[2], b[2]) + pad
    for cx = floor(x1 / CELL), floor(x2 / CELL) do
      for cy = floor(y1 / CELL), floor(y2 / CELL) do
        local k = cx * 65536 + cy
        local c = cells[k]
        if not c then c = {}; cells[k] = c end
        c[#c + 1] = e
      end
    end
    if a[1] < b[1] and kind ~= "roof" then             -- can be stood on
      for c = floor(a[1] / COL), floor(b[1] / COL) do
        local l = cols[c]
        if not l then l = {}; cols[c] = l end
        l[#l + 1] = e
      end
    end
    if e.wavy then wavy[#wavy + 1] = e end
    if s == 4 or (s == 3 and kind ~= "ground") then fans[#fans + 1] = e end
    if s == 3 and kind == "ground" then pads[#pads + 1] = e end
  end
  local g = self.ground
  for i = 1, #g - 1 do add(g[i], g[i + 1], g[i][3] or 0, "ground") end
  if self.ceiling then
    local c = self.ceiling
    for i = 1, #c - 1 do add(c[i + 1], c[i], c[i][3] or 0, "roof") end
  end
  for _, p in ipairs(self.islands) do
    for i = 1, #p do add(p[i], p[i % #p + 1], p[i][3] or 0, "island") end
  end
  self.segs, self.cells, self.cols, self.wavy, self.fans, self.pads = segs, cells, cols, wavy, fans, pads
  local lo, hi = math.huge, -math.huge
  for _, p in ipairs(g) do lo = min(lo, p[2]); hi = max(hi, p[2]) end
  self.top, self.bottom = lo, hi
end

function G:animate(t)
  if #self.wavy == 0 then return end
  local function move(p)
    local w = p.wave
    if w and w.t ~= t then
      local d = G.waveOffset(w, t)
      w.vy = w.d and (d - w.d) or 0
      w.d, w.t = d, t
      p[1], p[2] = w.x + w.nx * d, w.y + w.ny * d
    end
  end
  for _, e in ipairs(self.wavy) do
    move(e.a); move(e.b)
    local dx, dy = e.b[1] - e.a[1], e.b[2] - e.a[2]
    local l = sqrt(dx * dx + dy * dy)
    e.len = l; e.nx, e.ny = dy / l, -dx / l
  end
end

-- Highest ground at x (ignores islands).
function G:groundY(x)
  local best = math.huge
  local l = self.cols[floor(x / COL)]
  if l then
    for i = 1, #l do
      local e = l[i]
      local a, b = e.a, e.b
      if e.kind == "ground" and x >= a[1] and x <= b[1] then
        local y = a[2] + (b[2] - a[2]) * (x - a[1]) / (b[1] - a[1])
        if y < best then best = y end
      end
    end
  end
  return best
end

-- First floor at or below y: ground or island. Returns y, edge.
function G:floorBelow(x, y)
  local best, be = math.huge, nil
  local l = self.cols[floor(x / COL)]
  if l then
    for i = 1, #l do
      local e = l[i]
      local a, b = e.a, e.b
      if x >= a[1] and x <= b[1] then
        local ey = a[2] + (b[2] - a[2]) * (x - a[1]) / (b[1] - a[1])
        if ey >= y and ey < best then best, be = ey, e end
      end
    end
  end
  return best, be
end

function G:roofAbove(x, y)
  local c = self.ceiling
  if not c or x < c[1][1] or x > c[#c][1] then return -math.huge end
  return U.yAt(c, x)
end

-- Deepest overlap of a disc with the course. Edges are one-sided: a ball behind one
-- is pushed out only if it is barely through. Returns depth, nx, ny, edge.
function G:touch(px, py, r)
  local bp, bx, by, be = 0, 0, -1, nil
  local c1, c2 = floor((px - r) / CELL), floor((px + r) / CELL)
  local r1, r2 = floor((py - r) / CELL), floor((py + r) / CELL)
  for cx = c1, c2 do
    for cy = r1, r2 do
      local list = self.cells[cx * 65536 + cy]
      if list then
        for i = 1, #list do
          local e = list[i]
          local a, b = e.a, e.b
          local ax, ay = a[1], a[2]
          local rx, ry = px - ax, py - ay
          local sd = rx * e.nx + ry * e.ny
          if sd < r and sd > -r * 1.2 then
            local t = (rx * (b[1] - ax) + ry * (b[2] - ay)) / (e.len * e.len)
            if t >= 0 and t <= 1 then
              local pen = r - sd
              if pen > bp then bp, bx, by, be = pen, e.nx, e.ny, e end
            elseif sd > 0 then
              local vx, vy = ax, ay
              if t > 1 then vx, vy = b[1], b[2] end
              local dx, dy = px - vx, py - vy
              local d = sqrt(dx * dx + dy * dy)
              if d < r and d > 1e-5 and r - d > bp then bp, bx, by, be = r - d, dx / d, dy / d, e end
            end
          end
        end
      end
    end
  end
  if be then return bp, bx, by, be end
end

-- Does the segment a→b cross any solid edge? Returns the first crossing.
function G:ray(ax, ay, bx, by, tmin)
  local dx, dy = bx - ax, by - ay
  local best
  local seen = {}
  local n = max(1, math.ceil(max(abs(dx), abs(dy)) / CELL))
  for k = 0, n do
    local cx, cy = floor((ax + dx * k / n) / CELL), floor((ay + dy * k / n) / CELL)
    for ox = -1, 1 do
      for oy = -1, 1 do
        local key = (cx + ox) * 65536 + cy + oy
        if not seen[key] then
          seen[key] = true
          local list = self.cells[key]
          if list then
            for i = 1, #list do
              local e = list[i]
              local ex, ey = e.b[1] - e.a[1], e.b[2] - e.a[2]
              local den = dx * ey - dy * ex
              if abs(den) > 1e-10 then
                local t = ((e.a[1] - ax) * ey - (e.a[2] - ay) * ex) / den
                local u = ((e.a[1] - ax) * dy - (e.a[2] - ay) * dx) / den
                if t > (tmin or 0) and t <= 1 and u >= 0 and u <= 1 and (not best or t < best) then best = t end
              end
            end
          end
        end
      end
    end
  end
  if best then return ax + dx * best, ay + dy * best, best end
end

-- Replaces the ground between x0 and x1 with `strip` (craters). Rebuilds everything.
function G:splice(x0, x1, strip)
  local out, done = {}, false
  for _, p in ipairs(self.raw) do
    if p[1] < x0 or p[1] > x1 then
      if p[1] > x1 and not done then
        for _, q in ipairs(strip) do out[#out + 1] = q end
        done = true
      end
      out[#out + 1] = p
    end
  end
  self.raw = out
  self:finish(self.teeX)
end

return G
