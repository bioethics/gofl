-- One save file, written as Lua source in LÖVE's save directory.
local U = require("src.util")
local Save = { data = nil, file = "save.lua" }

local function fresh()
  return {
    version = 1,
    settings = { sfx = true, volume = 0.8, ambience = true, dayNight = true, shake = true, zoom = true, fullscreen = false, rules = "on",
                 ball = "classic" },
    stars = 0,
    stats = { holesSunk = 0, coursesCompleted = 0, earned = 0, shots = 0, longest = 0, balls = 0 },
    achievements = {}, perks = {}, balls = {}, scores = {}, stud = {}, facts = 0, hints = {}, runs = {}, custom = {},
  }
end

local function fill(dst, src)
  for k, v in pairs(src) do
    if dst[k] == nil then dst[k] = U.copy(v)
    elseif type(v) == "table" and type(dst[k]) == "table" then fill(dst[k], v)
    elseif type(v) ~= type(dst[k]) then dst[k] = U.copy(v) end
  end
  return dst
end

function Save.load()
  local text = love.filesystem.read(Save.file)
  local t = text and U.deserialize(text)
  if text and not t then                       -- keep a broken save rather than burying it
    love.filesystem.write("save-broken-" .. os.time() .. ".lua", text)
  end
  Save.data = fill(t or {}, fresh())
end

function Save.write()
  if Save.readonly then return end
  love.filesystem.write(Save.file, U.serialize(Save.data))
end

function Save.reset() Save.data = fresh(); Save.write() end

return Save
