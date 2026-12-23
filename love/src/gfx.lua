-- Drawing kit: a 720-unit-high virtual screen, type, paper, soft shadows and hand-drawn icons.
local U = require("src.util")
local lg = love.graphics
local G = { w = 1280, h = 720, scale = 1 }

-- The clubhouse palette. Course scenes bring their own inks (see courses.lua).
G.c = { green = "#1f3d2b", deep = "#142a1d", moss = "#2f5a3f", cream = "#f4ecd8", paper = "#ece1c6", tan = "#d8c8a2", line = "#b9a679",
  ink = "#26231c", soft = "#6f6550", brass = "#b98d3e", gold = "#d9a441", red = "#7a2c2c", cherry = "#b8352c", ruby = "#b3224a", blue = "#2f5f7a", white = "#fffaf0" }

local files = { title = "Federo_400Regular", script = "Yesteryear_400Regular", body = "LibreCaslonText_400Regular", italic = "LibreCaslonText_400Regular_Italic",
  bold = "LibreCaslonText_700Bold", caps = "JosefinSans_600SemiBold", pencil = "Caveat_700Bold" }
local fonts = {}

function G.resize()
  local w, h = lg.getDimensions()
  G.scale = math.min(h / 720, w / 1100)
  G.w, G.h = w / G.scale, h / G.scale
  G.px = G.scale * lg.getDPIScale()                 -- device pixels per unit
  fonts = {}
end
function G.font(name, size)
  local k = name .. size
  local f = fonts[k]
  if not f then
    f = lg.newFont("assets/fonts/" .. files[name] .. ".ttf", size, "light", math.max(1, G.scale) * lg.getDPIScale())
    fonts[k] = f
  end
  return f
end
function G.mouse() local x, y = love.mouse.getPosition(); return x / G.scale, y / G.scale end

local function rgba(c, a)
  if type(c) == "string" then c = U.hex(c) end
  return c[1], c[2], c[3], (c[4] or 1) * (a or 1)
end
G.rgba = rgba
function G.set(c, a) lg.setColor(rgba(c, a)) end

-- ── Type ────────────────────────────────────────────────────────────
-- opts: align (left, center, right about x) · track (extra px between letters) · wrap (width) · alpha
local utf8 = require("utf8")
function G.width(s, font, size, track)
  local w = G.font(font, size):getWidth(s)
  return track and w + track * (utf8.len(s) - 1) or w
end
function G.text(s, x, y, font, size, color, o)
  o = o or {}
  s = tostring(s)
  local f = G.font(font, size)
  lg.setFont(f)
  G.set(color or G.c.ink, o.alpha)
  if o.wrap then
    local x0 = o.align == "center" and x - o.wrap / 2 or o.align == "right" and x - o.wrap or x
    f:setLineHeight(o.lead or 1.12)
    lg.printf(s, x0, y, o.wrap, o.align or "left")
    local _, lines = f:getWrap(s, o.wrap)
    return #lines * f:getHeight() * (o.lead or 1.12)
  end
  local w = G.width(s, font, size, o.track)
  if o.align == "center" then x = x - w / 2 elseif o.align == "right" then x = x - w end
  if o.track then
    for _, c in utf8.codes(s) do
      local ch = utf8.char(c)
      lg.print(ch, x, y)
      x = x + f:getWidth(ch) + o.track
    end
  else lg.print(s, x, y) end
  return w
end
function G.wrapHeight(s, font, size, width, lead)
  local f = G.font(font, size)
  local _, lines = f:getWrap(s, width)
  return #lines * f:getHeight() * (lead or 1.12)
end

-- ── Paper and shadow ────────────────────────────────────────────────
local shadowShader, grainShader
function G.load()
  shadowShader = lg.newShader([[
    extern vec4 box; extern vec2 soft;     // centre xy, half-size xy · radius, blur
    vec4 effect(vec4 c, Image t, vec2 uv, vec2 sc) {
      vec2 p = abs(uv * 2.0 - 1.0) * (box.zw + soft.y) - box.zw + soft.x;
      float d = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - soft.x;
      float a = 1.0 - smoothstep(-soft.y, soft.y, d);
      return vec4(c.rgb, c.a * a * a);
    }]])
  grainShader = lg.newShader([[
    extern float amount; extern float vignette; extern vec2 size;
    float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    vec4 effect(vec4 c, Image t, vec2 uv, vec2 sc) {
      vec2 p = sc * 720.0 / size.y;
      float g = h(floor(sc)) * 0.45 + n(p * vec2(0.9, 0.35)) * 0.35 + n(p * vec2(0.05, 0.21) + 9.0) * 0.35 + n(p * 0.012) * 0.3;
      float v = 1.0 - amount * (g - 0.35);
      vec2 q = uv - 0.5;
      v *= 1.0 - vignette * smoothstep(0.32, 0.95, length(q * vec2(1.0, 0.86)) * 1.25);
      return vec4(vec3(clamp(v, 0.0, 1.0)), 1.0);
    }]])
  local d = love.image.newImageData(1, 1); d:setPixel(0, 0, 1, 1, 1, 1)
  G.pixel = lg.newImage(d)
  G.resize()
end

function G.shadow(x, y, w, h, r, blur, alpha, dy)
  blur = blur or 18
  shadowShader:send("box", { 0, 0, w / 2, h / 2 })
  shadowShader:send("soft", { r or 6, blur })
  local old = lg.getShader()
  lg.setShader(shadowShader)
  lg.setColor(0.06, 0.05, 0.03, alpha or 0.35)
  lg.draw(G.pixel, x - blur, y - blur + (dy or 6), 0, w + blur * 2, h + blur * 2)
  lg.setShader(old)
end

-- Printed-paper texture over whatever is on screen.
function G.grain(amount, vignette)
  local w, h = lg.getDimensions()
  grainShader:send("amount", amount); grainShader:send("vignette", vignette or 0)
  grainShader:send("size", { w * lg.getDPIScale(), h * lg.getDPIScale() })
  lg.push("all")
  lg.origin()
  lg.setBlendMode("multiply", "premultiplied")
  lg.setShader(grainShader)
  lg.setColor(1, 1, 1)
  lg.draw(G.pixel, 0, 0, 0, w, h)
  lg.pop()
end

-- A card: paper, keyline, soft shadow.
function G.card(x, y, w, h, o)
  o = o or {}
  local r = o.r or 4
  if o.shadow ~= false then G.shadow(x, y, w, h, r, o.blur or 16, o.shadow or 0.35) end
  G.set(o.fill or G.c.cream)
  lg.rectangle("fill", x, y, w, h, r, r)
  if o.line ~= false then
    lg.setLineWidth(o.lineWidth or 1.2)
    G.set(o.line or G.c.line, o.lineAlpha or 0.9)
    local i = o.inset or 6
    lg.rectangle("line", x + i, y + i, w - i * 2, h - i * 2, math.max(0, r - 2), math.max(0, r - 2))
  end
end

function G.rule(x, y, w, color, alpha)                 -- thick-and-thin rule with a lozenge
  G.set(color or G.c.brass, alpha)
  lg.setLineWidth(1.4); lg.line(x, y, x + w, y)
  lg.setLineWidth(0.7); lg.line(x, y + 4, x + w, y + 4)
end
function G.lozenge(x, y, r) lg.polygon("fill", x - r, y, x, y - r * 0.8, x + r, y, x, y + r * 0.8) end

function G.dashed(x1, y1, x2, y2, on, off, shift)
  local l = U.len(x2 - x1, y2 - y1)
  if l < 0.5 then return end
  local dx, dy = (x2 - x1) / l, (y2 - y1) / l
  local p = -((shift or 0) % (on + off))
  while p < l do
    local a, b = math.max(0, p), math.min(l, p + on)
    if b > a then lg.line(x1 + dx * a, y1 + dy * a, x1 + dx * b, y1 + dy * b) end
    p = p + on + off
  end
end

-- ── Icons ───────────────────────────────────────────────────────────
local I = {}
G.icons = I
function I.star(x, y, r)
  local p = {}
  for i = 0, 9 do
    local a, q = -math.pi / 2 + i * math.pi / 5, i % 2 == 0 and r or r * 0.45
    p[#p + 1] = x + math.cos(a) * q; p[#p + 1] = y + math.sin(a) * q
  end
  for i = 1, 20, 4 do                                -- five kites, since a star isn't convex
    local n = #p
    lg.polygon("fill", x, y, p[(i - 3) % n + 1], p[(i - 2) % n + 1], p[i], p[i + 1], p[(i + 1) % n + 1], p[(i + 2) % n + 1])
  end
end
function I.ruby(x, y, r)
  local cr, cg, cb, ca = lg.getColor()
  lg.polygon("fill", x - r, y - r * 0.2, x - r * 0.55, y - r * 0.8, x + r * 0.55, y - r * 0.8, x + r, y - r * 0.2, x, y + r)
  lg.setColor(1, 1, 1, 0.35 * ca)
  lg.polygon("fill", x - r * 0.55, y - r * 0.8, x + r * 0.1, y - r * 0.8, x - r * 0.35, y - r * 0.2, x - r, y - r * 0.2)
  lg.setColor(cr, cg, cb, ca)
end
function I.flag(x, y, r)
  lg.setLineWidth(r * 0.18); lg.line(x - r * 0.5, y - r, x - r * 0.5, y + r)
  lg.polygon("fill", x - r * 0.5, y - r, x + r * 0.8, y - r * 0.5, x - r * 0.5, y)
end
function I.tee(x, y, r)                               -- ball on a peg: one hit
  lg.circle("fill", x, y - r * 0.35, r * 0.62)
  lg.polygon("fill", x - r * 0.45, y + r * 0.38, x + r * 0.45, y + r * 0.38, x + r * 0.1, y + r * 0.6, x, y + r * 1.1, x - r * 0.1, y + r * 0.6)
end
function I.slam(x, y, r)
  for k = 0, 1 do
    local q = y - r * 0.75 + k * r * 0.8
    lg.polygon("fill", x - r * 0.75, q, x, q + r * 0.55, x, q + r * 0.95, x - r * 0.75, q + r * 0.4)
    lg.polygon("fill", x + r * 0.75, q, x, q + r * 0.55, x, q + r * 0.95, x + r * 0.75, q + r * 0.4)
  end
end
function I.flap(x, y, r)                              -- a wing
  lg.polygon("fill", x - r, y - r * 0.7, x + r * 0.2, y - r * 0.55, x + r * 0.9, y + r * 0.15, x + r * 0.2, y + r * 0.05)
  lg.polygon("fill", x - r * 0.75, y - r * 0.15, x + r * 0.15, y - r * 0.02, x + r * 0.85, y + r * 0.35, x + r * 0.1, y + r * 0.4)
  lg.polygon("fill", x - r * 0.45, y + r * 0.35, x + r * 0.1, y + r * 0.45, x + r * 0.7, y + r * 0.55, x + r * 0.05, y + r * 0.8)
end
function I.club(x, y, r)
  lg.setLineWidth(r * 0.2); lg.line(x + r * 0.7, y - r, x - r * 0.25, y + r * 0.55)
  lg.polygon("fill", x - r * 0.1, y + r * 0.35, x + r * 0.05, y + r * 0.85, x - r * 0.75, y + r * 0.95, x - r, y + r * 0.6, x - r * 0.6, y + r * 0.42)
end
function I.superSlam(x, y, r) I.slam(x, y - r * 0.1, r * 0.85); lg.rectangle("fill", x - r * 0.8, y + r * 0.85, r * 1.6, r * 0.2) end
function I.superFlap(x, y, r)
  I.flap(x + r * 0.15, y, r * 0.85)
  lg.setLineWidth(r * 0.14)
  for k = 0, 2 do lg.line(x - r * 1.1, y - r * 0.45 + k * r * 0.42, x - r * 0.7 + k * r * 0.1, y - r * 0.45 + k * r * 0.42) end
end
function I.missile(x, y, r)
  lg.push(); lg.translate(x, y); lg.rotate(math.pi / 4)
  lg.polygon("fill", 0, -r * 1.1, r * 0.32, -r * 0.5, r * 0.32, r * 0.6, -r * 0.32, r * 0.6, -r * 0.32, -r * 0.5)
  lg.polygon("fill", r * 0.32, r * 0.1, r * 0.75, r * 0.85, r * 0.32, r * 0.65)
  lg.polygon("fill", -r * 0.32, r * 0.1, -r * 0.75, r * 0.85, -r * 0.32, r * 0.65)
  lg.pop()
end
function I.glider(x, y, r)
  lg.polygon("fill", x + r * 1.05, y - r * 0.55, x - r, y - r * 0.15, x - r * 0.35, y + r * 0.12)
  lg.polygon("fill", x + r * 1.05, y - r * 0.55, x - r * 0.25, y + r * 0.2, x - r * 0.1, y + r * 0.8)
end
function I.lock(x, y, r)
  lg.setLineWidth(r * 0.22); lg.arc("line", "open", x, y - r * 0.15, r * 0.42, math.pi, math.pi * 2, 16)
  lg.rectangle("fill", x - r * 0.7, y - r * 0.15, r * 1.4, r * 1.05, r * 0.12)
end
function I.ribbon(x, y, r)
  lg.polygon("fill", x - r * 0.45, y, x - r * 0.05, y, x - r * 0.2, y + r * 1.15, x - r * 0.42, y + r * 0.9, x - r * 0.7, y + r)
  lg.polygon("fill", x + r * 0.45, y, x + r * 0.05, y, x + r * 0.2, y + r * 1.15, x + r * 0.42, y + r * 0.9, x + r * 0.7, y + r)
  lg.circle("fill", x, y - r * 0.25, r * 0.7)
end
function I.trophy(x, y, r)
  lg.polygon("fill", x - r * 0.6, y - r * 0.9, x + r * 0.6, y - r * 0.9, x + r * 0.45, y - r * 0.05, x + r * 0.12, y + r * 0.25, x - r * 0.12, y + r * 0.25, x - r * 0.45, y - r * 0.05)
  lg.setLineWidth(r * 0.15)
  lg.arc("line", "open", x - r * 0.6, y - r * 0.5, r * 0.3, math.pi * 0.5, math.pi * 1.5, 12)
  lg.arc("line", "open", x + r * 0.6, y - r * 0.5, r * 0.3, -math.pi * 0.5, math.pi * 0.5, 12)
  lg.rectangle("fill", x - r * 0.1, y + r * 0.2, r * 0.2, r * 0.45)
  lg.rectangle("fill", x - r * 0.45, y + r * 0.6, r * 0.9, r * 0.28)
end
function I.cherry(x, y, r)
  local cr, cg, cb, ca = lg.getColor()
  lg.circle("fill", x - r * 0.45, y + r * 0.5, r * 0.45); lg.circle("fill", x + r * 0.4, y + r * 0.6, r * 0.45)
  lg.setColor(0.25, 0.42, 0.2, ca)
  lg.setLineWidth(r * 0.13); lg.line(x - r * 0.45, y + r * 0.15, x + r * 0.15, y - r * 0.8); lg.line(x + r * 0.4, y + r * 0.2, x + r * 0.15, y - r * 0.8)
  lg.polygon("fill", x + r * 0.15, y - r * 0.8, x + r * 0.55, y - r * 1.05, x + r * 0.95, y - r * 0.8, x + r * 0.55, y - r * 0.6)
  lg.setColor(cr, cg, cb, ca)
end
G.tiers = { { icon = "ribbon", color = "#5f8a4c", name = "Finished" }, { icon = "trophy", color = "#c08f34", name = "Under par" }, { icon = "cherry", color = "#b8352c", name = "Course record form" } }
function I.arrow(x, y, r) lg.polygon("fill", x + r * 0.7, y, x - r * 0.45, y - r * 0.8, x - r * 0.45, y + r * 0.8) end
function I.back(x, y, r) lg.polygon("fill", x - r * 0.7, y, x + r * 0.45, y - r * 0.8, x + r * 0.45, y + r * 0.8) end
function I.tick(x, y, r) lg.setLineWidth(r * 0.35); lg.line(x - r * 0.7, y, x - r * 0.15, y + r * 0.55, x + r * 0.8, y - r * 0.65) end
function I.cross(x, y, r) lg.setLineWidth(r * 0.3); lg.line(x - r * 0.6, y - r * 0.6, x + r * 0.6, y + r * 0.6); lg.line(x + r * 0.6, y - r * 0.6, x - r * 0.6, y + r * 0.6) end
function I.heart(x, y, r)
  lg.circle("fill", x - r * 0.4, y - r * 0.25, r * 0.48); lg.circle("fill", x + r * 0.4, y - r * 0.25, r * 0.48)
  lg.polygon("fill", x - r * 0.83, y - r * 0.05, x + r * 0.83, y - r * 0.05, x, y + r * 0.95)
end
function G.icon(name, x, y, r, color, alpha) if color then G.set(color, alpha) end I[name](x, y, r) end

return G
