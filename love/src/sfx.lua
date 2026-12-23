-- Every sound is synthesised at start-up from data/sounds.lua, then pitched on playback so that
-- each bounce lands on a note of C pentatonic: a long roll turns into a little tune.
local U = require("src.util")
local Save = require("src.save")
local recipes = require("data.sounds")

local S = { ready = false }
local RATE = 32000
local min, max, sin, floor, exp, log, abs = math.min, math.max, math.sin, math.floor, math.exp, math.log, math.abs
local TAU = U.TAU

-- a few extras the browser version never had
recipes.click = { gain = 0.2, noTune = true, voices = {
  { type = "noise", dur = 0.012, attack = 0.0005, gain = 0.5, filter = { type = "bandpass", freq = 2600, q = 1.4 } },
  { type = "sine", f0 = 420, f1 = 300, dur = 0.04, attack = 0.001, gain = 0.7 } } }
recipes.hover = { gain = 0.07, noTune = true, minInterval = 0.03, voices = { { type = "sine", f0 = 520, f1 = 480, dur = 0.03, attack = 0.002, gain = 0.7 } } }
recipes.page = { gain = 0.25, noTune = true, voices = {
  { type = "noise", dur = 0.18, attack = 0.03, gain = 0.6, filter = { type = "bandpass", freq = 1500, freqEnd = 3800, q = 0.7 } },
  { type = "noise", dur = 0.07, delay = 0.15, attack = 0.002, gain = 0.35, filter = { type = "lowpass", freq = 1400 } } } }
recipes.sand = { gain = 0.4, minInterval = 0.05, voices = {
  { type = "noise", dur = 0.16, attack = 0.002, gain = 0.8, filter = { type = "bandpass", freq = 1900, freqEnd = 700, q = 0.6 } },
  { type = "sine", f0 = 130, f1 = 70, dur = 0.08, gain = 0.5 } } }
recipes.twang = { gain = 0.34, minInterval = 0.1, voices = {
  { type = "triangle", f0 = 392, dur = 0.6, attack = 0.002, gain = 0.7 }, { type = "triangle", f0 = 395, dur = 0.55, attack = 0.002, gain = 0.5 },
  { type = "sine", f0 = 784, dur = 0.35, attack = 0.002, gain = 0.3 } } }
recipes.portal = { gain = 0.3, voices = {
  { type = "sine", f0 = 300, f1 = 900, dur = 0.16, attack = 0.01, gain = 0.7 }, { type = "sine", f0 = 900, f1 = 450, dur = 0.22, delay = 0.1, attack = 0.01, gain = 0.5 },
  { type = "noise", dur = 0.25, attack = 0.05, gain = 0.2, filter = { type = "bandpass", freq = 1200, freqEnd = 3000, q = 1 } } } }
recipes.quill = { gain = 0.3, minInterval = 0.05, voices = {
  { type = "noise", dur = 0.09, attack = 0.004, gain = 0.6, filter = { type = "bandpass", freq = 3200, freqEnd = 2200, q = 2 } }, { type = "sine", f0 = 880, dur = 0.18, attack = 0.003, gain = 0.25 } } }

local function osc(kind, ph)                      -- ph in cycles
  local f = ph - floor(ph)
  if kind == "sine" then return sin(ph * TAU)
  elseif kind == "triangle" then return f < 0.25 and f * 4 or f < 0.75 and 2 - f * 4 or f * 4 - 4
  elseif kind == "square" then return f < 0.5 and 0.8 or -0.8
  else return 2 * f - 1 end
end

-- One voice, mixed into buf from sample `at`.
local function render(v, buf, n)
  local dur, at = v.dur or 0.2, floor((v.delay or 0) * RATE)
  local m = min(n - at, floor(dur * RATE))
  local f0, f1 = v.f0 or 200, v.f1 or v.f0 or 200
  local atk, peak = max(1, (v.attack or 0.005) * RATE), v.gain or 1
  local flt = v.filter
  local x1, x2, y1, y2, ph = 0, 0, 0, 0, 0
  local b0, b1, b2, a1, a2
  for i = 0, m - 1 do
    local u = i / m
    local s
    if v.type == "noise" then s = math.random() * 2 - 1
    else ph = ph + f0 * (f1 / f0) ^ u / RATE; s = osc(v.type, ph) end
    if flt then
      if i % 64 == 0 then
        local fc = min(RATE * 0.45, (flt.freq or 800) * ((flt.freqEnd or flt.freq or 800) / (flt.freq or 800)) ^ u)
        local w = TAU * fc / RATE
        local c, al = math.cos(w), sin(w) / (2 * (flt.q or 0.8))
        local a0 = 1 + al
        if flt.type == "highpass" then b0, b1, b2 = (1 + c) / 2, -(1 + c), (1 + c) / 2
        elseif flt.type == "bandpass" then b0, b1, b2 = al, 0, -al
        else b0, b1, b2 = (1 - c) / 2, 1 - c, (1 - c) / 2 end
        b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, -2 * c / a0, (1 - al) / a0
      end
      local y = b0 * s + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
      x2, x1, y2, y1 = x1, s, y1, y
      s = y
    end
    local env = i < atk and i / atk or exp(-6.5 * (i - atk) / max(1, m - atk))
    buf[at + i] = buf[at + i] + s * env * peak
  end
end

local function build(def)
  local len = 0
  for _, v in ipairs(def.voices) do len = max(len, (v.delay or 0) + (v.dur or 0.2)) end
  local n = floor((len + 0.02) * RATE)
  local buf = {}
  for i = 0, n - 1 do buf[i] = 0 end
  for _, v in ipairs(def.voices) do render(v, buf, n) end
  local d = love.sound.newSoundData(n, RATE, 16, 1)
  for i = 0, n - 1 do
    local s = buf[i] * 0.6
    d:setSample(i, s / (1 + abs(s) * 0.35))        -- soft knee, no clipping
  end
  return d
end

-- Seamless loops: whole numbers of cycles in the buffer.
local function hum(freq, kind, trem, depth, detune)
  local secs = 4
  local n = secs * RATE
  local d = love.sound.newSoundData(n, RATE, 16, 1)
  local fa, fb, tr = U.round(freq * secs) / secs, U.round(freq * detune * secs) / secs, U.round(trem * secs) / secs
  local lp = 0
  for i = 0, n - 1 do
    local t = i / RATE
    local s = (osc(kind, fa * t) + osc(kind, fb * t)) * 0.25 * (1 - depth + depth * sin(tr * t * TAU))
    lp = lp + (s - lp) * 0.25
    d:setSample(i, lp)
  end
  return d
end
local function air(freq, q)                        -- noise loop with its ends cross-faded
  local n, over = 5 * RATE, RATE
  local raw, x1, x2, y1, y2 = {}, 0, 0, 0, 0
  local w = TAU * freq / RATE
  local c, al = math.cos(w), sin(w) / (2 * q)
  for i = 0, n + over - 1 do
    local s = math.random() * 2 - 1
    local y = (al * s - al * x2 + 2 * c * y1 - (1 - al) * y2) / (1 + al)
    x2, x1, y2, y1 = x1, s, y1, y
    raw[i] = y
  end
  local d = love.sound.newSoundData(n, RATE, 16, 1)
  for i = 0, n - 1 do
    local s = raw[i]
    if i < over then local k = i / over; s = s * math.sqrt(k) + raw[n + i] * math.sqrt(1 - k) end
    d:setSample(i, U.clamp(s * 1.6, -1, 1))
  end
  return d
end

local scale = {}
for o = -3, 3 do for _, st in ipairs({ 0, 2, 4, 7, 9 }) do scale[#scale + 1] = 261.63 * 2 ^ (o + st / 12) end end
local function note(freq, step)
  local best, bd = 1, math.huge
  for i, f in ipairs(scale) do local d = abs(log(f / freq)); if d < bd then best, bd = i, d end end
  return scale[U.clamp(best + step, 1, #scale)]
end
S.note = note

local bank, last, queue, loops = {}, {}, nil, {}

function S.load()
  if not love.audio then return end
  queue = {}
  for k in pairs(recipes) do queue[#queue + 1] = k end
  table.sort(queue)
  S.apply()
end

local function get(name)
  if not bank[name] and recipes[name] then
    local ok, src = pcall(function() return love.audio.newSource(build(recipes[name])) end)
    bank[name] = ok and { src, turn = 1 } or { turn = 1 }
  end
  return bank[name]
end

-- Builds one sound per frame until the cupboard is full.
function S.warm()
  if queue and #queue > 0 then get(table.remove(queue)) elseif queue then queue = nil; S.ready = true end
end

function S.apply()
  local s = Save.data.settings
  if love.audio then love.audio.setVolume(s.sfx and s.volume or 0) end
end

function S.play(name, gain, rate)
  if S.mute or not Save.data.settings.sfx then return end
  local def, b = recipes[name], get(name)
  if not b or not b[1] then return end
  local now = love.timer.getTime()
  if def.minInterval and last[name] and now - last[name] < def.minInterval then return end
  last[name] = now
  local src
  for _, q in ipairs(b) do if not q:isPlaying() then src = q; break end end
  if not src then
    if #b < 5 then src = b[1]:clone(); b[#b + 1] = src
    else src = b[b.turn]; b.turn = b.turn % #b + 1; src:stop() end
  end
  rate = rate or 1
  if not def.noTune then
    for _, v in ipairs(def.voices) do
      if v.type ~= "noise" and v.f0 then rate = note(v.f0 * rate, math.random(-2, 2)) / v.f0; break end
    end
  end
  src:setVolume(min(1, (gain or 1) * def.gain))
  src:setPitch(U.clamp(rate, 0.3, 3))
  src:play()
end

-- Continuous sounds, by name, faded towards whatever level the frame asks for.
local kinds = {
  magnet = function() return hum(note(130.8, 0), "sine", 0.9, 0.12, 1.003), 0.16 end,
  repel = function() return hum(note(196, 0), "sine", 1.7, 0.18, 1.0064), 0.16 end,
  fan = function() return hum(note(523, 1), "triangle", 14, 0.3, 1.004), 0.16 end,
  fanbox = function() return hum(note(392, 0), "sawtooth", 18, 0.25, 1.006), 0.14 end,
  wind = function() return air(420, 0.5), 0.5 end,
  engine = function() return air(300, 0.8), 0.6 end,
  roll = function() return air(900, 0.6), 0.3 end,
  birds = nil,
}
function S.loop(name, level, pitch)
  if not love.audio or S.mute then return end
  local l = loops[name]
  if not l then
    if level <= 0.01 or not Save.data.settings.sfx then return end
    local ok, d, peak = pcall(kinds[name])
    if not ok then return end
    local src = love.audio.newSource(d)
    src:setLooping(true)
    l = { src = src, v = 0, peak = peak }
    loops[name] = l
  end
  l.v = l.v + (U.clamp(level, 0, 1) - l.v) * 0.12
  if pitch then l.src:setPitch(U.clamp(pitch, 0.3, 3)) end
  if l.v < 0.005 and level <= 0 then if l.src:isPlaying() then l.src:pause() end return end
  l.src:setVolume(l.v * l.peak)
  if not l.src:isPlaying() then l.src:play() end
end
function S.hush() for name in pairs(loops) do S.loop(name, 0) end end

return S
