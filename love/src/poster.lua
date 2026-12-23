-- Railway posters: each course photographed once by the real renderer, printed on card.
local G = require("src.gfx")
local U = require("src.util")
local World = require("src.world")
local Scene = require("src.render.scene")
local Backdrop = require("src.render.backdrop")
local lg = love.graphics
local P = { cache = {}, w = 188, h = 238 }

-- seed, and where to stand: a hole number, or px up the wall for the Spire. dx/dy nudge the camera.
local views = {
  classic = { hole = 2, dx = 90, dy = -30 }, desert = { hole = 10, dx = 60, dy = 20 }, vault = { hole = 7, dx = 40, dy = 40 }, spire = { up = 900 }, hills = { hole = 5, seed = 3, dx = -60 },
  ponds = { hole = 2, seed = 3, dx = -120 }, polarity = { hole = 9, seed = 3 }, mars = { hole = 9, seed = 3, dx = 60 }, underground = { hole = 5, seed = 3, dx = 90 },
  storm = { hole = 5, seed = 3, dx = 120 }, windward = { hole = 2, seed = 3, dx = -40 }, tropicalia = { hole = 9, seed = 3, dx = 60 }, cartography = { hole = 1, seed = 3, dx = -150, dy = -20 },
  range = { hole = 5, dx = 60 },
}

function P.make(course)
  local v = views[course.id] or { hole = 1 }
  local level = course.make(v.seed or 3)
  local w = World.new(level)
  local sc = Scene.new(w, course.palette)
  local pxw, pxh = math.ceil(P.w * G.px), math.ceil(P.h * G.px)
  local cv = lg.newCanvas(pxw, pxh, { msaa = 4 })
  local vw = 600
  local vh = vw * P.h / P.w
  local oldw, oldh, oldpx = G.w, G.h, G.px
  if v.up then w.ball.x, w.ball.y = w.width / 2, w.geo.teeY - v.up end
  for _ = 1, 150 do w:tick(); sc:tick() end
  sc.frozenCam = true
  local cup = w.cups[math.min(v.hole or 1, #w.cups)]
  local x, y = cup.x + (v.dx or 0), cup.y - vh * 0.2 + (v.dy or 0)
  if v.up then x, y = w.width / 2, w.geo.teeY - v.up end
  sc.cam.x, sc.cam.y, sc.cam.z = x, y, 1
  lg.push("all")
  lg.origin()
  lg.setCanvas({ cv, stencil = true })
  lg.clear(0, 0, 0, 1, 0, 0)
  G.w, G.h = vw, vh
  lg.scale(pxw / vw)
  local ok, err = pcall(sc.draw, sc, 1, 0, nil)
  G.w, G.h = oldw, oldh
  lg.pop()
  if not ok then error(err) end
  return cv
end

function P.get(course)
  local c = P.cache[course.id]
  if c and c.px == G.px then return c.cv end
  return c and c.cv
end
-- Prints at most one poster per call, and only once its scenery has arrived, so nobody waits.
function P.press(list)
  for _, c in ipairs(list) do
    local q = P.cache[c.id]
    if not q or q.px ~= G.px then
      Backdrop.update(1)
      local sheets = Backdrop.sheets(c.palette)
      if Backdrop.ready(sheets) then Backdrop.finish(sheets); P.cache[c.id] = { cv = P.make(c), px = G.px } end
      return false
    end
  end
  return true
end

-- Draws the card with its top-left at x, y. Total size: P.w + 16 by P.h + 74.
function P.draw(course, x, y, lift)
  local C = require("src.courses")
  local pal = C.palettes[course.palette]
  local w, h = P.w + 16, P.h + 74
  G.shadow(x, y, w, h, 2, 12 + lift * 8, 0.42, 6 + lift * 7)
  G.set("#f6eeda"); lg.rectangle("fill", x, y - lift * 5, w, h, 2)
  local cv = P.get(course)
  y = y - lift * 5
  if cv then lg.setColor(1, 1, 1); lg.draw(cv, x + 8, y + 8, 0, P.w / cv:getWidth(), P.h / cv:getHeight())
  else G.set(pal.sky[2]); lg.rectangle("fill", x + 8, y + 8, P.w, P.h) end
  G.set(pal.ink, 0.85); lg.setLineWidth(1); lg.rectangle("line", x + 8, y + 8, P.w, P.h)
  local name = course.name:upper()
  name = name:gsub("á", "Á")
  local size, track = 25, 2.5
  while G.width(name, "title", size, track) > P.w - 4 do size = size - 1; track = math.max(0.5, track - 0.15) end
  local ink = U.hex(pal.accent)
  if U.luma(ink) > 0.5 then ink = U.shade(ink, -0.4) end
  G.text(name, x + w / 2, y + P.h + 13 + (25 - size) * 0.5, "title", size, ink, { align = "center", track = track })
  G.text(course.motto, x + w / 2, y + P.h + 43, "italic", 11.5, "#5c5340", { align = "center", wrap = P.w - 2, lead = 1.02 })
  return w, h
end

return P
