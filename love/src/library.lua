-- Courses you've drawn: one Lua file each, in the save folder's "courses" directory.
local U = require("src.util")
local C = require("src.courses")
local D = require("src.defs")
local L = { dir = "courses" }
local wet = { water = true, sand = true, lava = true, void = true, ink = true }

local function slug(s)
  s = s:lower():gsub("[^%w]+", "-"):gsub("^%-+", ""):gsub("%-+$", "")
  return s == "" and "untitled" or s:sub(1, 40)
end

-- Anything hand-edited or passed around gets checked before the game leans on it.
function L.check(l)
  if type(l) ~= "table" or type(l.terrain) ~= "table" or #l.terrain < 2 then return false, "no terrain" end
  for _, p in ipairs(l.terrain) do if type(p) ~= "table" or type(p[1]) ~= "number" or type(p[2]) ~= "number" then return false, "bad terrain" end end
  if type(l.holes) ~= "table" or #l.holes < 1 then return false, "no holes" end
  for _, h in ipairs(l.holes) do if type(h) ~= "table" or type(h.x) ~= "number" then return false, "bad hole" end end
  l.worldWidth = tonumber(l.worldWidth) or l.terrain[#l.terrain][1] - 300
  local function sift(t, ok) local r = {}; for _, v in ipairs(type(t) == "table" and t or {}) do if type(v) == "table" and ok(v) then r[#r + 1] = v end end return r end
  local num = function(v) return type(v) == "number" end
  l.objects = sift(l.objects, function(o) return D.by[o.id] and num(o.x) and num(o.y) end)
  l.liquids = sift(l.liquids, function(q) return wet[q.type] and num(q.y) and num(q.x1) and num(q.x2) end)
  l.islands = sift(l.islands, function(p) for _, v in ipairs(p) do if type(v) ~= "table" or not (num(v[1]) and num(v[2])) then return false end end return #p >= 3 end)
  l.palette = C.palettes[l.palette or ""] and l.palette or "links"
  l.name = tostring(l.name or "Untitled")
  return l
end

function L.list()
  love.filesystem.createDirectory(L.dir)
  local r = {}
  for _, f in ipairs(love.filesystem.getDirectoryItems(L.dir)) do
    if f:match("%.lua$") then
      local text = love.filesystem.read(L.dir .. "/" .. f)
      local t, err = U.deserialize(text or "")
      if t then t, err = L.check(t) end
      local info = love.filesystem.getInfo(L.dir .. "/" .. f)
      r[#r + 1] = { file = f, level = t or nil, name = t and t.name or f, broken = not t and tostring(err) or nil, at = info and info.modtime or 0 }
    end
  end
  table.sort(r, function(a, b) return a.at == b.at and a.name < b.name or a.at > b.at end)
  return r
end

-- Saves under its own file name if it has one; a new course never lands on top of an old one.
function L.save(level, file)
  love.filesystem.createDirectory(L.dir)
  if not file then
    local base, n = slug(level.name), 1
    file = base .. ".lua"
    while love.filesystem.getInfo(L.dir .. "/" .. file) do n = n + 1; file = base .. "-" .. n .. ".lua" end
  end
  local ok, err = love.filesystem.write(L.dir .. "/" .. file, "-- A Gofl course. Distances in px, 10 to the yard; y grows downwards.\n" .. U.serialize(level))
  return ok and file or nil, err
end
function L.remove(file) return love.filesystem.remove(L.dir .. "/" .. file) end

function L.blank()
  return { name = "Untitled", palette = "links", worldWidth = 8000, par = 12, terrain = { { -400, 600 }, { 600, 600 }, { 1000, 520 }, { 1400, 600 }, { 8400, 600 } },
    holes = { { x = 2200 } }, objects = {}, liquids = {}, islands = {} }
end

return L
