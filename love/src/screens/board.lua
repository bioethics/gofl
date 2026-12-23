-- The drawing board: your own courses, and paper to start more.
local G = require("src.gfx")
local U = require("src.util")
local UI = require("src.ui")
local C = require("src.courses")
local L = require("src.library")
local Sfx = require("src.sfx")
local Paper = require("src.paper")
local Poster = require("src.poster")
local lg = love.graphics
local S = { vignette = 0.3 }
local list, sure

local function go(...) return require("src.app").go(...) end
local function load()
  list = L.list()
  for _, e in ipairs(list) do if e.level then e.course = C.fromFile(e.file, e.level); Poster.cache[e.course.id] = nil end end
end
function S.enter() load(); sure = nil end
function S.leave() list = nil end
function S.key(k) if k == "escape" then go("club"); return true end end

function S.draw(dt)
  if Paper.header("The Drawing Board", "your own courses, and paper to start more") then go("club"); end
  local ready = {}
  for _, e in ipairs(list) do if e.course then ready[#ready + 1] = e.course end end
  Poster.press(ready)
  local W = math.min(1200, G.w - 70)
  local x0, y0 = G.w / 2 - W / 2, 116
  -- fresh paper
  local fw = 250
  G.card(x0, y0, fw, G.h - 140, { r = 4, inset = 7, blur = 20, shadow = 0.45 })
  local cx = x0 + fw / 2
  G.text("Start from", cx, y0 + 20, "script", 34, G.c.red, { align = "center" })
  if UI.button("blank", "A BLANK SHEET", x0 + 26, y0 + 78, fw - 52, 46, { size = 16, kind = "red", main = true, sound = "page" }) then go("editor", { level = L.blank() }) end
  G.text("or trace over one of ours", cx, y0 + 144, "italic", 14.5, G.c.soft, { align = "center" })
  local y = y0 + 172
  for i, id in ipairs({ "classic", "desert", "vault", "hills", "ponds", "windward" }) do
    local c = C.by[id]
    if UI.button("from-" .. id, c.name:upper(), x0 + 26, y, fw - 52, 36, { size = 14, kind = "paper", sound = "page" }) then
      local l = c.make(love.math.random(99999))
      l.palette, l.par, l.id = c.palette, c.par, nil
      l.name = c.name .. ", revised"
      go("editor", { level = l })
    end
    y = y + 43
  end
  if UI.button("folder", "open the courses folder", x0 + 26, G.h - 66, fw - 52, 24, { kind = "bare", font = "italic", size = 13.5, track = 0, color = G.c.soft }) then love.system.openURL("file://" .. love.filesystem.getSaveDirectory() .. "/" .. L.dir) end

  -- what's pinned up
  local gx, gw = x0 + fw + 26, W - fw - 46
  local pw, ph = Poster.w + 16, Poster.h + 74
  local cols = math.max(1, math.floor((gw + 20) / (pw + 20)))
  if #list == 0 then
    G.text("Nothing pinned up yet.", gx + gw / 2, G.h / 2 - 30, "script", 40, "#f3d9a0", { align = "center" })
    G.text("Draw a course and it will hang here.", gx + gw / 2, G.h / 2 + 24, "italic", 17, "#d9cba0", { align = "center" })
    return
  end
  local rows = math.ceil(#list / cols)
  UI.scroll("board", gx, y0, gw, G.h - y0 - 14, rows * (ph + 66) + 10)
  for i, e in ipairs(list) do
    local x, y = ((i - 1) % cols) * (pw + 20), 8 + math.floor((i - 1) / cols) * (ph + 66)
    if e.course then
      local on, v = UI.hit("own" .. i, x, y, pw, ph)
      Poster.draw(e.course, x, y, v)
      if on then Sfx.play("page"); go("play", { course = e.course, back = "board" }) end
      local bw = (pw - 12) / 3
      if UI.button("edit" .. i, "EDIT", x, y + ph + 12, bw, 30, { size = 13, sound = "page" }) then go("editor", { level = U.copy(e.level), file = e.file }) end
      if UI.button("copy" .. i, "COPY", x + bw + 6, y + ph + 12, bw, 30, { size = 13, kind = "paper" }) then local l = U.copy(e.level); l.name = l.name .. " II"; L.save(l); load(); break end
      if UI.button("bin" .. i, sure == e.file and "SURE?" or "BIN", x + bw * 2 + 12, y + ph + 12, bw, 30, { size = 13, kind = sure == e.file and "red" or "paper" }) then
        if sure == e.file then L.remove(e.file); load(); sure = nil; break else sure = e.file end
      end
    else
      G.card(x, y, pw, 120, {}); G.text(e.file, x + 18, y + 18, "body", 15, G.c.ink); G.text("Can't be read: " .. e.broken, x + 18, y + 44, "italic", 13, G.c.cherry, { wrap = pw - 36 })
    end
  end
  UI.endScroll()
end
return S
