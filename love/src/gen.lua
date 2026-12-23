-- Generated courses. A seed always lays out the same course. Everything lands on a 10 px grid.
local U = require("src.util")
local D = require("src.defs")
local Gen = {}

local floor, min, max, abs, sin, cos, sqrt = math.floor, math.min, math.max, math.abs, math.sin, math.cos, math.sqrt
local TAU, huge = U.TAU, math.huge
local BASE = 600
local function s10(v) return U.snap(v, 10) end
local function deg15(r) return U.snap(math.deg(r), 15) % 360 end

-- ── Rolling ground and seventeen cups, further apart as you go ──────
function Gen.ground(seed, o)
  local rnd = U.lcg(seed)
  local HOLES = 17
  local spacing = o.spacing or 1100
  local width = math.ceil(1700 + spacing * 42)
  local drift, steep, seg = o.drift or 220, o.steep or 30, o.seg or 220
  local pts, x, y, prev, ice = { { -1000, BASE, 0 } }, -1000, BASE, 0, 0
  while x < width do
    local d, r, dir = y - BASE, rnd(), nil
    if d > drift then dir = 1 elseif d < -drift then dir = -1
    elseif r < 0.06 then dir = 0
    elseif r < 0.53 - d / drift * 0.18 then dir = -1 else dir = 1 end
    if dir ~= prev and prev ~= 0 then x = x + 18 + rnd() * 40; pts[#pts + 1] = { x, y, 0 } end
    local len = seg * 0.25 + rnd() * seg * 0.75
    local a = 6 + rnd() ^ 1.5 * (steep - 6)
    if rnd() < (o.cliffs or 0.07) then a = steep + 2 + rnd() * 10 end
    local surf = 0
    if ice > 0 then surf, ice = 2, ice - 1
    else
      local q = rnd()
      if q < (o.rough or 0.08) then surf = 1
      elseif q < (o.rough or 0.08) + (o.ice or 0) then surf, ice = 2, 1 + floor(rnd() * 3) end
    end
    pts[#pts][3] = surf
    x, y = x + len, y - (dir == 0 and 0 or math.tan(math.rad(a)) * len * dir)
    pts[#pts + 1] = { x, y, 0 }
    prev = dir
  end
  local out = {}
  for _, p in ipairs(pts) do
    local q, last = { s10(p[1]), s10(p[2]), p[3] }, out[#out]
    if last and last[1] >= q[1] then if q[3] > 0 then last[3] = q[3] end else out[#out + 1] = q end
  end
  local holes, hx = {}, 1300 + rnd() * 400
  for i = 1, HOLES do
    holes[i] = { x = s10(hx) }
    hx = hx + spacing * (1 + 3 * max(0, i - 1) / (HOLES - 2))
  end
  return { worldWidth = width, terrain = out, holes = holes, objects = {}, liquids = {}, seed = seed, generated = true }
end

local function groundAt(l) return function(x) return U.yAt(l.terrain, x) end end
local function clearOfCups(l, d)
  return function(x) for _, h in ipairs(l.holes) do if abs(x - h.x) < d then return false end end return true end
end
local function dryAt(l, d)
  return function(x) for _, w in ipairs(l.liquids) do if x >= w.x1 - d and x <= w.x2 + d then return false end end return true end
end
local function put(l, t)
  t.x, t.y = s10(t.x), s10(t.y)
  l.objects[#l.objects + 1] = t
end

-- ── Pools: ponds, sand, lava, chasms and ink are all a dip filled to its lower rim ──
local function pools(l, rnd, o)
  local at, clear = groundAt(l), clearOfCups(l, o.cup or 200)
  local x0, x9 = l.terrain[1][1] + (o.lead or 1600), l.terrain[#l.terrain][1] - 400
  local n = max(1, U.round((x9 - x0) / o.every))
  local w = (x9 - x0) / n
  local reach = min(o.widest and o.widest / 2 or 600, w * 0.46)
  for k = 0, n - 1 do
    if rnd() <= (o.chance or 1) then
      local lo, hi = x0 + k * w, x0 + (k + 1) * w
      local s1, s2 = lo + w * (0.12 + rnd() * 0.1), hi - w * (0.12 + rnd() * 0.1)
      local tx, ty = nil, -huge
      for x = s1, s2, 12 do if clear(x) then local y = at(x); if y > ty then tx, ty = x, y end end end
      if tx then
        local function rim(dir)
          local r, x = ty, tx
          local lim = dir < 0 and max(lo, tx - reach) or min(hi, tx + reach)
          while (dir < 0 and x >= lim) or (dir > 0 and x <= lim) do
            if not clear(x) then break end
            r = min(r, at(x)); x = x + dir * 12
          end
          return r
        end
        local top = max(rim(-1), rim(1))
        top = math.ceil((top + 4 + (1 - U.clamp((o.fill or 0.18) / 0.18, 0.12, 1)) * (ty - top) * 0.5) / 5) * 5
        if ty - top >= (o.deep or 18) then
          local a, b = tx, tx
          while a > lo and clear(a) and at(a) > top do a = a - 10 end
          while b < hi and clear(b) and at(b) > top do b = b + 10 end
          local ok = b - a >= (o.narrowest or 130) and at(a) <= top and at(b) <= top
          if ok and o.headroom and l.ceiling then
            for t = 0, 4 do if top - U.yAt(l.ceiling, a + (b - a) * t / 4) < o.headroom then ok = false end end
          end
          if ok then l.liquids[#l.liquids + 1] = { type = o.type, y = top, x1 = s10(a), x2 = s10(b) } end
        end
      end
    end
  end
end

function Gen.ponds(l, seed, cover) pools(l, U.lcg(seed, 0x6c616b65), { type = "water", every = 2300, fill = cover or 0.18 }) end
function Gen.sand(l, seed) pools(l, U.lcg(seed, 0x73616e64), { type = "sand", every = 3400, fill = 0.14, narrowest = 110, deep = 12 }) end
function Gen.chasms(l, seed) pools(l, U.lcg(seed, 0x766f6964), { type = "void", every = 4000, fill = 0.2, narrowest = 80, widest = 250 }) end
function Gen.inkwells(l, seed) pools(l, U.lcg(seed, 0x696e6b73), { type = "ink", every = 2600, fill = 0.16, narrowest = 90, widest = 260 }) end
function Gen.lava(l, seed) pools(l, U.lcg(seed, 0x6c617661), { type = "lava", every = 2600, chance = 0.55, narrowest = 120, headroom = 320, deep = 20 }) end

-- Walks the fairway between consecutive cups, giving each slot a centre clear of both.
local function slots(l, rnd, width, lo, hi, clear, fn)
  for i = 1, #l.holes - 1 do
    local a, b = l.holes[i].x, l.holes[i + 1].x
    if b - a >= 500 then
      local n = max(1, U.round((b - a) / width))
      for k = 0, n - 1 do
        local s1, s2 = a + (b - a) * k / n, a + (b - a) * (k + 1) / n
        local cx
        for _ = 1, 8 do cx = s1 + (s2 - s1) * (lo + rnd() * (hi - lo)); if clear(cx) then break end end
        if clear(cx) then fn(cx, s1, s2) end
      end
    end
  end
end

-- ── Polarity ────────────────────────────────────────────────────────
function Gen.magnets(l, seed)
  local rnd, at = U.lcg(seed, 0x6e6f7274), groundAt(l)
  local function drifting(id, x, up, scale, speed)
    local dist = s10(100 + rnd() * 150)
    put(l, { id = id, x = x, y = at(x) - up, r = U.snap(20 * scale, 2), move = { angle = 270, dist = dist, speed = speed }, phase = rnd() * dist })
  end
  for i = 1, #l.holes - 1 do
    local a, b = l.holes[i].x + 220, l.holes[i + 1].x - 240
    if b - a >= 400 then
      for _, t in ipairs({ 0.12 + rnd() * 0.13, 0.72 + rnd() * 0.16 }) do
        drifting("anti-magnet", a + (b - a) * t, 70 + rnd() * 150, 0.85 + rnd() * 0.3, 0.18 + rnd() * 0.3)
      end
      if rnd() < 0.75 then
        local high = rnd() < 0.4
        drifting("magnet", a + (b - a) * (0.42 + rnd() * 0.18), high and 200 + rnd() * 120 or 40 + rnd() * 50, 0.8 + rnd() * 0.3, 0.14 + rnd() * 0.22)
      end
    end
  end
end

-- ── Mars: half-buried boulders, and rocks that hang there because nobody told them not to ──
function Gen.boulders(l, seed)
  local rnd, at, dry = U.lcg(seed, 0x6d617273), groundAt(l), dryAt(l, 0)
  for i = 1, #l.holes - 1 do
    local h1, h2 = l.holes[i].x, l.holes[i + 1].x
    local a, b = h1 + 160, h2 - 160
    if b - a >= 300 then
      local dens = 1 + 0.3 * (i - 1) / (#l.holes - 2)
      local n = U.round((1 + floor(rnd() * 3)) * dens)
      for r = 0, n - 1 do
        local x = a + (b - a) * (r + rnd()) / n
        local sc = U.snap(1 + rnd() ^ 1.5 * 2, 0.25)
        local room = 95 * sc + 110
        if x - room > h1 and x + room < h2 and dry(x) then
          put(l, { id = "mars-" .. floor(rnd() * 3 + 1), x = x, y = at(x) - 88 * sc + (0.45 + rnd() * 0.15) * 141 * sc, angle = deg15(rnd() * TAU), scale = sc })
        end
      end
      for _ = 1, U.round((1 + floor(rnd() * 2)) * dens) do
        if rnd() >= 0.2 then
          local x = a + (b - a) * (0.12 + rnd() * 0.76)
          put(l, { id = "asteroid-" .. floor(rnd() * 3 + 1), x = x, y = at(x) - (260 + rnd() * 220), angle = deg15(rnd() * TAU), scale = U.snap(0.8 + rnd() * 0.9, 0.25) })
        end
      end
    end
  end
end

-- ── Underground ─────────────────────────────────────────────────────
function Gen.cave(l, seed)
  local rnd, at = U.lcg(seed, 0x63617665), groundAt(l)
  local GAP = 160
  local p1, p2, p3, p4 = rnd() * TAU, rnd() * TAU, rnd() * TAU, rnd() * TAU
  local function open(x)
    return U.smooth(0.5 + 0.34 * sin(x * 0.00092 + p1) + 0.16 * sin(x * 0.00043 + p2))
  end
  local function gap(x) return max(GAP, 190 + open(x) * 800 + 78 * sin(x * 0.0036 + p3) + 52 * sin(x * 0.0091 + p4)) end
  local t = l.terrain
  local x, x9 = t[1][1], t[#t][1]
  local raw = { { x, at(x) - gap(x) } }
  while x < x9 do
    x = min(x9, x + 70 + open(x) * 300)
    raw[#raw + 1] = { x, at(x) - gap(x) }
  end
  local all = {}
  for i, p in ipairs(raw) do all[i] = p end
  for i = 2, #t - 1 do all[#all + 1] = { t[i][1], min(U.yAt(raw, t[i][1]), t[i][2] - GAP) } end
  table.sort(all, function(a, b) return a[1] < b[1] end)
  local c = {}
  for _, p in ipairs(all) do
    local q, last = { s10(p[1]), floor(p[2] / 10) * 10, 0 }, c[#c]
    if last and q[1] - last[1] < 20 then last[2] = min(last[2], q[2])
    else c[#c + 1] = q end
  end
  l.ceiling = c
end

function Gen.stalactites(l, seed)
  local rnd, floorAt = U.lcg(seed, 0x7374616c), groundAt(l)
  local clear = clearOfCups(l, 120)
  local function roof(x) return U.yAt(l.ceiling, x) end
  local function geo(id)
    local v, tip, half = D.by[id].verts, 0, 0
    for i = 1, #v, 2 do tip, half = max(tip, v[i + 1]), max(half, abs(v[i])) end
    return { id = id, tip = tip, half = half }
  end
  local dryS, dryL, dripS, dripL = geo("stalactite-dry"), geo("stalactite-dry-l"), geo("stalactite"), geo("stalactite-l")
  local x, x9, cluster = l.ceiling[1][1] + 1400, l.ceiling[#l.ceiling][1] - 200, 0
  while x < x9 do
    local env = U.clamp((floorAt(x) - roof(x) - 168) / 600, 0, 1)
    local place, near
    if cluster > 0 then place, near, cluster = rnd() < 0.9, true, cluster - 1
    elseif rnd() < 0.06 + 0.05 * env then place, near, cluster = true, true, 2 + floor(rnd() * 5)
    else place = rnd() < 0.12 end
    local nx = min(x9, x + (near and 34 + rnd() * 46 or 150 + rnd() * 360))
    if place then
      local px = s10(x + (nx - x) * (0.3 + rnd() * 0.4))
      local g = floorAt(px) - roof(px)
      if g >= 168 then
        local want = 38 + rnd() * max(0, min(g * 0.6, 460) - 38)
        local drip = rnd() < 0.16 and clear(px)
        local d = want > 230 and (drip and dripL or dryL) or (drip and dripS or dryS)
        local sc = U.snap(U.clamp(want / d.tip, 0.7, 4.5), 0.1)
        local body, high = d.tip * sc, huge
        for t = -1, 1, 0.5 do high = min(high, roof(px + t * d.half * sc)) end
        local bury = max(body * 0.42, roof(px) - high + 6)
        if body - bury >= 12 and body - bury <= g * 0.5 then
          put(l, { id = d.id, x = px, y = roof(px) - bury, scale = sc })
        end
      end
    end
    x = nx
  end
end

-- ── Windward: hovering crags, gun towers, things with eyes ──────────
function Gen.crags(l, seed)
  local rnd, at = U.lcg(seed, 0x77696e64), groundAt(l)
  local clear, dry = clearOfCups(l, 150), dryAt(l, 50)
  l.islands = l.islands or {}
  local feet = {}
  local function crag(ox)
    local hw, th, up = (180 + rnd() * 140) / 2, 50 + rnd() * 42, 200 + rnd() * 80
    local shape = floor(rnd() * 6)                     -- slab, wedge, boulder, spike, lens, ramp
    local halfT = th / 2 * (({ [2] = 1.8, [3] = 2.2, [4] = 0.55, [5] = 1.35 })[shape] or 1)
    local ym = at(ox) - up - halfT
    local n = ({ [0] = 12, 10, 14, 10, 12, 10 })[shape]
    local wide = hw * (({ [2] = 0.8, [3] = 0.38, [4] = 1.25 })[shape] or 1)
    local gaps, sum = {}, 0
    for k = 1, n do gaps[k] = 0.55 + rnd() * 0.85; sum = sum + gaps[k] end
    local a = rnd() * TAU
    local h1, p1, h2, p2 = rnd() * 0.16, rnd() * TAU, rnd() * 0.07, rnd() * TAU
    local lean = (rnd() < 0.5 and -1 or 1) * (0.15 + rnd() * 0.18)
    local ramp = (rnd() < 0.5 and -1 or 1) * (0.5 + rnd() * 0.35)
    local poly, R = {}, 0
    for k = 1, n do
      local r = 1 + h1 * cos(a + p1) + h2 * cos(2 * a + p2)
      local dx, dy = cos(a) * wide * r, sin(a) * halfT * r
      if shape == 1 then dx = dx + lean * hw * dy / halfT elseif shape == 5 then dy = dy + ramp * halfT * dx / hw end
      local q, last = { s10(ox + dx), s10(ym + dy), 0 }, poly[#poly]
      if not last or last[1] ~= q[1] or last[2] ~= q[2] then poly[#poly + 1] = q end
      R = max(R, U.len(dx, dy))
      a = a + gaps[k] * TAU / sum
    end
    if #poly > 3 and poly[1][1] == poly[#poly][1] and poly[1][2] == poly[#poly][2] then poly[#poly] = nil end
    for _, f in ipairs(feet) do if U.len(ox - f[1], ym - f[2]) <= R + f[3] + 40 then return false end end
    feet[#feet + 1] = { ox, ym, R }
    l.islands[#l.islands + 1] = poly
    return true
  end
  local function tower(x)
    local h = s10(U.lerp(100, 160, rnd()))
    local w = s10(60 * h / 120)
    local top, low = s10(at(x) + 30 - h), 0
    x = s10(x)
    for k = -1, 1, 0.25 do low = max(low, at(x + k * w / 2) - top) end        -- the footings go down to the low side of the slope
    h = floor((low + 31) / 20) * 20
    local y = top + h / 2
    put(l, { id = "tower", x = x, y = y, w = w, h = h })
    l.objects[#l.objects + 1] = { id = "turret", x = s10(x), y = s10(y) - h / 2 - 28 }
  end
  local function creature(x)
    local r = rnd()
    put(l, { id = r < 0.6 and "skitter" or r < 0.9 and "watcher" or "lurker", x = x, y = at(x) })
  end
  slots(l, rnd, 1500, 0.28, 0.72, clear, function(cx)
    if rnd() < 0.6 then crag(cx) end
    if rnd() < 0.5 then
      for _ = 1, 4 do
        local x = cx + (rnd() < 0.5 and -1 or 1) * (200 + rnd() * 160)
        if clear(x) and crag(x) then break end
      end
    end
    local towers = {}
    if rnd() < 0.5 and dry(cx) then
      tower(cx); towers[1] = cx
      if rnd() < 0.3 then
        local x = cx + (rnd() < 0.5 and -210 or 210)
        if clear(x) and dry(x) then tower(x); towers[2] = x end
      end
    end
    local function free(x)
      for _, t in ipairs(towers) do if abs(x - t) < 100 then return false end end
      return clear(x) and dry(x)
    end
    if rnd() < 0.6 then
      local x = cx
      if not free(x) then x = cx + (rnd() < 0.5 and -160 or 160) end
      if free(x) then creature(x) end
      local x2 = x + (rnd() < 0.5 and -160 or 160)
      if rnd() < 0.4 and free(x2) then creature(x2) end
    end
  end)
  -- a windsock on the tallest crag in each eighth of the course
  l.socks = {}
  local x0, x9 = l.terrain[1][1], l.terrain[#l.terrain][1]
  for k = 0, 7 do
    local a, b, best = x0 + (x9 - x0) * k / 8, x0 + (x9 - x0) * (k + 1) / 8, nil
    for _, p in ipairs(l.islands) do
      local top
      for _, v in ipairs(p) do if not top or v[2] < top[2] then top = v end end
      if top[1] >= a and top[1] < b and (not best or top[2] < best[2]) then best = top end
    end
    if best then l.socks[#l.socks + 1] = { x = best[1], y = best[2] } end
  end
end

-- ── Tropicália: after Clark, Oiticica and Pape ──────────────────────
Gen.neoPalette = { "#ffc400", "#ff7a00", "#e8442b", "#e5246e", "#7b3ff2", "#1e6fe8", "#13b18a", "#3fa34d" }
function Gen.tropicalia(l, seed)
  local rnd = U.minstd((seed % 2147483647) * 16807 + 12345)
  local at, clear = groundAt(l), clearOfCups(l, 170)
  local function hue() return U.pick(Gen.neoPalette, rnd) end
  l.bichos, l.capes, l.islands, l.islandStyle = {}, {}, {}, {}
  local feet = {}
  local function free(x, y, r)
    for _, f in ipairs(feet) do if U.len(x - f[1], y - f[2]) <= r + f[3] + 20 then return false end end
    return true
  end
  local function bicho(x)
    local big = rnd() < 0.34
    local sc = big and 1.55 + rnd() * 0.55 or 0.85 + rnd() * 0.4
    local y = at(x) - (190 + rnd() * 320) - (big and 80 or 0)
    local arms = 2 + (rnd() < 0.55 and 1 or 0) + (rnd() < 0.3 and 1 or 0)
    local even = rnd() < 0.5
    local b = { x = s10(x), y = s10(y), phase = rnd() * TAU, omega = (rnd() < 0.5 and -1 or 1) * (0.016 + rnd() * 0.026) / sqrt(sc),
      hub = (9 + rnd() * 5) * (0.8 + sc * 0.4), plates = {}, reach = 0, color = hue() }
    for i = 0, arms - 1 do
      local off = i * TAU / arms + (even and 0 or (rnd() - 0.5) * 0.6)
      local p = { off = off, len = (even and 64 + rnd() * 44 or 48 + rnd() * 72) * sc, r0 = (6 + rnd() * 14) * sc, ht = (12 + rnd() * 5) * (0.85 + sc * 0.32), color = hue() }
      b.plates[#b.plates + 1] = p
      b.reach = max(b.reach, p.r0 + p.len + p.ht)
    end
    l.bichos[#l.bichos + 1] = b
    feet[#feet + 1] = { b.x, b.y, b.reach }
  end
  local function cape(x)
    local y = at(x) - (140 + rnd() * 300)
    local a, half, hw = -math.rad(U.pick({ 20, 30, 40, 50 }, rnd)), 70 + rnd() * 55, 26 + rnd() * 16
    if not free(x, y, half + hw) then return false end
    local fx, fy = cos(a), sin(a)
    local c = { ax = x - fx * half, ay = y - fy * half, bx = x + fx * half, by = y + fy * half, fx = fx, fy = fy, hw = hw, color = hue(), ribbons = {} }
    local n = 3 + (rnd() < 0.5 and 1 or 0)
    for i = 0, n - 1 do
      c.ribbons[#c.ribbons + 1] = { off = (i / (n - 1) - 0.5) * 1.4, color = hue(), width = 6 + rnd() * 6, speed = 2 + rnd() * 2.5, phase = rnd() * TAU }
    end
    l.capes[#l.capes + 1] = c
    feet[#feet + 1] = { x, y, half + hw }
    return true
  end
  local function net(x)
    local y, half = at(x) - (130 + rnd() * 340), 80 + rnd() * 75
    if not free(x, y, half + 10) then return false end
    put(l, { id = "tteia", x = x, y = y, angle = U.pick({ -15, 0, 0, 15 }, rnd), w = s10(2 * half), threads = 5 + floor(rnd() * 4),
      color = U.pick({ "#ffd23f", "#ffd23f", "#ff7a00", "#13b18a", "#e5246e" }, rnd) })
    feet[#feet + 1] = { x, y, half + 10 }
    return true
  end
  local function panel(x, y)
    local roll, rubber, hang = rnd(), rnd() < 0.5, rnd() < 0.22
    local v = {}
    if roll < 0.6 then
      local hw, hh = s10(40 + rnd() * 95), s10(24 + rnd() * 70)
      local a, shear = math.rad(U.pick({ -15, 0, 0, 0, 15 }, rnd)), U.pick({ -0.5, 0, 0, 0.5 }, rnd)
      for i, p in ipairs({ { -hw, -hh }, { hw, -hh }, { hw, hh }, { -hw, hh } }) do
        local px = p[1] + shear * p[2]
        v[i] = { x + px * cos(a) - p[2] * sin(a), y + px * sin(a) + p[2] * cos(a) }
      end
    else
      local n = roll < 0.8 and 3 or rnd() < 0.5 and 6 or 5
      local r, a0 = n == 3 and 52 + rnd() * 95 or 38 + rnd() * 56, U.snap(rnd() * TAU, TAU / 24)
      for k = 0, n - 1 do v[k + 1] = { x + cos(a0 + k * TAU / n) * r, y + sin(a0 + k * TAU / n) * r * 0.9 } end
    end
    local R = 0
    for _, p in ipairs(v) do R = max(R, U.len(p[1] - x, p[2] - y)) end
    if not free(x, y, R) then return false end
    for _, p in ipairs(v) do p[1], p[2], p[3] = s10(p[1]), s10(p[2]), rubber and 9 or 0 end
    l.islands[#l.islands + 1] = v
    l.islandStyle[#l.islandStyle + 1] = { color = hue(), rubber = rubber or nil, hang = hang or nil }
    feet[#feet + 1] = { x, y, R }
    return true
  end
  slots(l, rnd, 1200, 0.3, 0.7, clear, function(cx, a, b)
    local had = rnd() < 0.62
    if had then bicho(cx) end
    if rnd() < 0.52 then
      for t = 1, 5 do
        local x = (had or t > 1) and cx + (rnd() < 0.5 and -1 or 1) * (150 + rnd() * 150) or cx
        if clear(x) and cape(x) then break end
      end
    end
    if rnd() < 0.42 then
      for _ = 1, 6 do local x = cx + (rnd() - 0.5) * (b - a) * 0.7; if clear(x) and net(x) then break end end
    end
    for _ = 1, 2 + (rnd() < 0.7 and 1 or 0) + (rnd() < 0.4 and 1 or 0) do
      for _ = 1, 8 do
        local x = cx + (rnd() - 0.5) * (b - a) * 0.86
        if clear(x) and panel(x, at(x) - (150 + rnd() * 440)) then break end
      end
    end
  end)
end

-- ── Cartographies ───────────────────────────────────────────────────
function Gen.compasses(l, seed)
  local rnd = U.minstd((seed % 2147483647) * 40503 + 2011)
  local at, clear, dry, last = groundAt(l), clearOfCups(l, 160), dryAt(l, 60), -huge
  slots(l, rnd, 1500, 0.25, 0.75, function(x) return clear(x) and dry(x) and x - last >= 420 end, function(cx)
    if rnd() < 0.55 then
      last = cx
      put(l, { id = "compass", x = cx, y = at(cx) - (90 + rnd() * 220), r = rnd() < 0.22 and 40 or rnd() < 0.5 and 30 or 25 })
    end
  end)
end

-- ── The Spire: one wall, one hole, a long way up ────────────────────
Gen.holdPalette = { "#c8453c", "#d98a34", "#dcb13c", "#5f9a4a", "#3a93a8", "#4a6db8", "#7f58b0", "#c4638f", "#3da98d" }
function Gen.spire()
  local FLOOR, WIDE, TOP = 600, 1400, -2600
  local rnd = U.minstd(20260716)
  local function rr(a, b) return a + (b - a) * rnd() end
  local l = { worldWidth = WIDE, terrain = {}, objects = {}, liquids = {}, islands = {}, islandStyle = {},
    holes = { { x = WIDE / 2, y = TOP } }, hits = 5, vertical = true, noCeiling = true, noClouds = true, boundaryDrop = true, spire = true }
  for x = -260, WIDE + 260, 160 do l.terrain[#l.terrain + 1] = { x, FLOOR, 0 } end
  local function hold(x, y, w, h, c)
    local function p(a, b, s) return { s10(x + w * a), s10(y + h * b), s or 0 } end
    -- a jug: the lipped top is there to keep hold of a ball
    l.islands[#l.islands + 1] = { p(-0.5, -0.2), { s10(x - w * 0.42), s10(y - h * 0.4) - 10, 1 }, { s10(x - w * 0.3), s10(y - h * 0.4), 1 },
      { s10(x + w * 0.3), s10(y - h * 0.4), 1 }, { s10(x + w * 0.42), s10(y - h * 0.4) - 10, 0 }, p(0.5, -0.2), p(0.4, 0.3), p(0.12, 0.52), p(-0.16, 0.5), p(-0.44, 0.22) }
    l.islandStyle[#l.islandStyle + 1] = { color = c, hold = true }
  end
  local y, row, prev = FLOOR - 150, 0, 0
  while y > TOP + 240 do
    local n = 3 + (rnd() < 0.5 and 1 or 0)
    local band = (WIDE - 300) / n
    for k = 0, n - 1 do
      local x = U.clamp(150 + band * (k + 0.5) + (row % 2) * band * 0.5 + rr(-0.16, 0.16) * band, 150, WIDE - 150)
      local c = floor(rnd() * #Gen.holdPalette) + 1
      if c == prev then c = c % #Gen.holdPalette + 1 end
      prev = c
      hold(x, y + rr(-22, 22), rr(140, 190), rr(60, 84), Gen.holdPalette[c])
    end
    y, row = y - 190, row + 1
  end
  hold(230, TOP + 190, 170, 80, Gen.holdPalette[2])
  hold(WIDE - 230, TOP + 190, 170, 80, Gen.holdPalette[5])
  local a, b = WIDE / 2 - 220, WIDE / 2 + 220
  l.islands[#l.islands + 1] = { { a, TOP - 10, 1 }, { a + 30, TOP, 1 }, { b - 30, TOP, 1 }, { b, TOP - 10, 0 }, { b, TOP + 50, 0 }, { a, TOP + 50, 0 } }
  l.islandStyle[#l.islandStyle + 1] = { color = "#c9b89a", hold = true, summit = true }
  return l
end

-- ── The course list's recipes ───────────────────────────────────────
local R = {}
function R.hills(s) local l = Gen.ground(s, { drift = 320, steep = 34, cliffs = 0.13, spacing = 1750 }); Gen.sand(l, s); return l end
function R.ponds(s) local l = Gen.ground(s, { drift = 170, steep = 30, cliffs = 0.12, spacing = 1300, seg = 170, rough = 0.12 }); Gen.ponds(l, s); return l end
function R.polarity(s) local l = Gen.ground(s, { drift = 260, steep = 28, cliffs = 0.06, spacing = 1400 }); Gen.magnets(l, s); return l end
function R.mars(s)
  local l = Gen.ground(s, { drift = 300, steep = 34, cliffs = 0.13, spacing = 2000, rough = 0.03 })
  Gen.boulders(l, s); l.gravity = 0.22; l.noClouds = true
  return l
end
function R.underground(s)
  local l = Gen.ground(s, { drift = 150, steep = 26, cliffs = 0.08, spacing = 1500, seg = 190, rough = 0.05 })
  Gen.cave(l, s); Gen.lava(l, s); Gen.stalactites(l, s)
  return l
end
function R.storm(s)
  local l = Gen.ground(s, { drift = 150, steep = 16, cliffs = 0.015, spacing = 1500, seg = 200, rough = 0.05 })
  l.asteroidStorm = true
  return l
end
function R.windward(s)
  local l = Gen.ground(s, { drift = 380, steep = 38, cliffs = 0.14, spacing = 1650, seg = 200, ice = 0.05 })
  Gen.chasms(l, s); Gen.crags(l, s); l.windy = true
  return l
end
function R.tropicalia(s)
  local l = Gen.ground(s, { drift = 260, steep = 32, cliffs = 0.1, spacing = 1500, seg = 210, rough = 0.14 })
  Gen.sand(l, s); Gen.tropicalia(l, s); l.noClouds = true
  return l
end
function R.cartography(s)
  local l = Gen.ground(s, { drift = 190, steep = 26, cliffs = 0.05, spacing = 1400, seg = 210, rough = 0.1 })
  Gen.inkwells(l, s); Gen.compasses(l, s); l.cartography = true; l.noClouds = true
  return l
end
function R.spire() return Gen.spire() end

-- A course to the player's own specification. o: sliders plus a set of ingredients.
function R.custom(s, o)
  local l = Gen.ground(s, { drift = 120 + o.relief * 60, steep = 14 + o.relief * 5, cliffs = o.relief * 0.03, spacing = 700 + o.length * 300,
    rough = o.rough * 0.05, ice = o.ice * 0.05 })
  local i = o.with
  if i.cave then Gen.cave(l, s) end
  if i.ponds then Gen.ponds(l, s) end
  if i.sand then Gen.sand(l, s) end
  if i.lava then Gen.lava(l, s) end
  if i.boulders then Gen.boulders(l, s) end
  if i.cave then Gen.stalactites(l, s) end
  if i.magnets then Gen.magnets(l, s) end
  if i.crags and not i.cave then Gen.crags(l, s) end
  if i.compasses then Gen.compasses(l, s) end
  l.windy, l.cartography = i.wind, i.surveyors
  l.asteroidStorm = i.storm and not i.cave or nil
  if i.lowg then l.gravity = 0.22 end
  return l
end
Gen.recipes = R

return Gen
