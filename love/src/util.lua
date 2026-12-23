-- Small helpers used everywhere: maths, colour, seeded randomness, tables.
local U = {}

local floor, sqrt, min, max, abs = math.floor, math.sqrt, math.min, math.max, math.abs
local band = bit.band

U.TAU = math.pi * 2

function U.clamp(v, a, b) if v < a then return a elseif v > b then return b end return v end
function U.lerp(a, b, t) return a + (b - a) * t end
function U.sign(v) return v > 0 and 1 or v < 0 and -1 or 0 end
function U.round(v) return floor(v + 0.5) end
function U.snap(v, g) return floor(v / g + 0.5) * g end
function U.smooth(t) t = U.clamp(t, 0, 1); return t * t * (3 - 2 * t) end
function U.len(x, y) return sqrt(x * x + y * y) end
-- Exponential approach that behaves the same at any frame rate. k = share closed per 1/60 s.
function U.approach(a, b, k, dt) return a + (b - a) * (1 - (1 - k) ^ ((dt or 1 / 60) * 60)) end
-- Signed shortest turn from angle a to angle b.
function U.turn(a, b) local d = (b - a) % (math.pi * 2); if d > math.pi then d = d - math.pi * 2 end return d end

-- Closest point on a segment. Returns x, y, t.
function U.closest(px, py, ax, ay, bx, by)
  local dx, dy = bx - ax, by - ay
  local l2 = dx * dx + dy * dy
  if l2 < 1e-10 then return ax, ay, 0 end
  local t = ((px - ax) * dx + (py - ay) * dy) / l2
  if t < 0 then t = 0 elseif t > 1 then t = 1 end
  return ax + dx * t, ay + dy * t, t
end

function U.pointInPoly(px, py, poly)          -- poly: flat {x,y,...}
  local inside, n = false, #poly
  local jx, jy = poly[n - 1], poly[n]
  for i = 1, n, 2 do
    local ix, iy = poly[i], poly[i + 1]
    if (iy > py) ~= (jy > py) and px < (jx - ix) * (py - iy) / (jy - iy) + ix then inside = not inside end
    jx, jy = ix, iy
  end
  return inside
end

-- Linear interpolation along an x-sorted polyline of {x, y} points.
function U.yAt(pts, x)
  local n = #pts
  if x <= pts[1][1] then return pts[1][2] end
  if x >= pts[n][1] then return pts[n][2] end
  local lo, hi = 1, n
  while hi - lo > 1 do
    local m = floor((lo + hi) / 2)
    if pts[m][1] <= x then lo = m else hi = m end
  end
  local a, b = pts[lo], pts[hi]
  local d = b[1] - a[1]
  if d < 1e-9 then return a[2] end
  return a[2] + (b[2] - a[2]) * (x - a[1]) / d
end

-- ── Seeded randomness ───────────────────────────────────────────────
-- The browser version's generator, kept so a course number still names one course.
function U.lcg(seed, tag)
  local s = tag and bit.bxor(seed, tag) or seed
  if s == 0 then s = 7 end
  return function() s = (s * 9301 + 49297) % 233280; return s / 233280 end
end
function U.minstd(seed)
  local s = floor(abs(seed)) % 2147483647
  if s <= 0 then s = 1 end
  return function() s = (s * 48271) % 2147483647; return (s - 1) / 2147483646 end
end
-- Stateless hash noise in 0..1, for decoration that must not shimmer.
function U.hash(k, seed)
  local x = math.sin(k * 127.1 + (seed or 0) * 311.7) * 43758.5453
  return x - floor(x)
end
function U.noise(x, seed)                      -- smooth 1-D value noise, 0..1
  local i = floor(x)
  return U.lerp(U.hash(i, seed), U.hash(i + 1, seed), U.smooth(x - i))
end

-- ── Colour ──────────────────────────────────────────────────────────
local hexCache = {}
function U.hex(s, a)
  local c = hexCache[s]
  if not c then
    local n = tonumber(s:sub(2), 16)
    c = { floor(n / 65536) % 256 / 255, floor(n / 256) % 256 / 255, n % 256 / 255 }
    hexCache[s] = c
  end
  return { c[1], c[2], c[3], a or 1 }
end
function U.mix(a, b, t, alpha)
  return { a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t, alpha or 1 }
end
function U.shade(c, f, alpha)                  -- f > 0 lightens, f < 0 darkens
  if f >= 0 then return { c[1] + (1 - c[1]) * f, c[2] + (1 - c[2]) * f, c[3] + (1 - c[3]) * f, alpha or c[4] or 1 } end
  return { c[1] * (1 + f), c[2] * (1 + f), c[3] * (1 + f), alpha or c[4] or 1 }
end
function U.luma(c) return c[1] * 0.3 + c[2] * 0.59 + c[3] * 0.11 end
function U.tohex(c)
  return ("#%02x%02x%02x"):format(U.round(c[1] * 255), U.round(c[2] * 255), U.round(c[3] * 255))
end

-- ── Tables ──────────────────────────────────────────────────────────
function U.copy(t)
  if type(t) ~= "table" then return t end
  local r = {}
  for k, v in pairs(t) do r[k] = U.copy(v) end
  return r
end
function U.pick(t, rnd) return t[floor((rnd or math.random)() * #t) + 1] end
function U.find(t, fn) for i, v in ipairs(t) do if fn(v) then return v, i end end end

-- Tables out as Lua source, for save files and courses (readable, diffable, no parser needed).
local function ser(v, ind, out)
  local tv = type(v)
  if tv == "number" then
    if v ~= v or v == math.huge or v == -math.huge then out[#out + 1] = "0"
    elseif v == floor(v) and abs(v) < 1e15 then out[#out + 1] = ("%d"):format(v)
    else out[#out + 1] = ("%.6g"):format(v) end
  elseif tv == "string" then out[#out + 1] = ("%q"):format(v):gsub("\\\n", "\\n")
  elseif tv == "boolean" then out[#out + 1] = tostring(v)
  elseif tv == "table" then
    local n, flat = #v, true
    for k, x in pairs(v) do if type(x) == "table" then flat = false end end
    local pad = flat and "" or ("\n" .. ("  "):rep(ind + 1))
    out[#out + 1] = "{"
    for i = 1, n do out[#out + 1] = pad; ser(v[i], ind + 1, out); out[#out + 1] = "," end
    local keys = {}
    for k in pairs(v) do
      if not (type(k) == "number" and k >= 1 and k <= n and k == floor(k)) then keys[#keys + 1] = k end
    end
    table.sort(keys, function(a, b) return tostring(a) < tostring(b) end)
    for _, k in ipairs(keys) do
      out[#out + 1] = pad
      if type(k) == "string" and k:match("^[%a_][%w_]*$") and k ~= "end" then out[#out + 1] = k .. "="
      else out[#out + 1] = "["; ser(k, 0, out); out[#out + 1] = "]=" end
      ser(v[k], ind + 1, out); out[#out + 1] = ","
    end
    out[#out + 1] = (flat and "" or ("\n" .. ("  "):rep(ind))) .. "}"
  else out[#out + 1] = "nil" end
end
function U.serialize(t)
  local out = { "return " }
  ser(t, 0, out)
  out[#out + 1] = "\n"
  return table.concat(out)
end
-- Reads such a file back in an empty environment: data only, no access to anything.
function U.deserialize(s)
  if s:byte(1) == 27 then return nil, "bytecode refused" end
  -- these files are plain tables; anything that could run (or run for ever) is turned away
  local bare = (" " .. s .. " "):gsub("\\.", ""):gsub('"[^"\n]*"', '""'):gsub("'[^'\n]*'", "''"):gsub("%-%-[^\n]*", "")
  for _, k in ipairs({ "function", "while", "repeat", "for", "goto" }) do
    if bare:find("[^%w_]" .. k .. "[^%w_]") then return nil, "that's a program, not a course" end
  end
  local f, err = loadstring(s)
  if not f then return nil, err end
  setfenv(f, {})
  local ok, t = pcall(f)
  if not ok or type(t) ~= "table" then return nil, tostring(t) end
  return t
end

function U.commas(n)
  local s = tostring(floor(n + 0.5))
  local sgn, d = s:match("^(-?)(%d+)$")
  if not d then return s end
  d = d:reverse():gsub("(%d%d%d)", "%1,"):reverse():gsub("^,", "")
  return sgn .. d
end

return U
