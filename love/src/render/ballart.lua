-- Balls, drawn by one shader: a pattern that turns with the ball under light that doesn't.
local G = require("src.gfx")
local U = require("src.util")
local lg = love.graphics
local Ball = {}

local ids = { solid = 0, stripe = 1, spots = 2, swirl = 3, ring = 4, split = 5, star = 6, grid = 7, speckle = 8 }
local shader

function Ball.load()
  shader = lg.newShader([[
    extern vec4 base; extern vec4 trim; extern vec4 rim; extern vec3 tint;
    extern float turn; extern float aa; extern float pattern; extern float cube; extern float ink;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float blob(vec2 q, vec2 c, float r) { return 1.0 - smoothstep(r - aa, r + aa, length(q - c)); }
    vec4 effect(vec4 c, Image t, vec2 uv, vec2 sc) {
      vec2 p = (uv * 2.0 - 1.0) * 1.12;
      float cs = cos(turn), sn = sin(turn);
      vec2 q = vec2(p.x * cs + p.y * sn, -p.x * sn + p.y * cs);
      float d;
      if (cube > 0.5) { vec2 k = abs(q) - vec2(0.72); d = length(max(k, 0.0)) + min(max(k.x, k.y), 0.0) - 0.14; }
      else d = length(p) - 1.0;
      float m = 0.0;
      if (pattern < 0.5) {                                  // dimples
        vec2 g = q * 4.2; g.x += mod(floor(g.y), 2.0) * 0.5;
        m = (1.0 - smoothstep(0.16, 0.16 + aa * 6.0, length(fract(g) - 0.5))) * 0.55 * step(aa, 0.12);
      } else if (pattern < 1.5) m = 1.0 - smoothstep(0.3 - aa, 0.3 + aa, abs(q.y));
      else if (pattern < 2.5) m = max(max(blob(q, vec2(0.0, -0.45), 0.24), blob(q, vec2(0.5, 0.1), 0.22)), max(blob(q, vec2(-0.45, 0.05), 0.2), max(blob(q, vec2(0.05, 0.52), 0.24), blob(q, vec2(0.02, 0.04), 0.13))));
      else if (pattern < 3.5) { float a = atan(q.y, q.x) + length(q) * 3.4; m = smoothstep(-aa * 3.0, aa * 3.0, sin(a * 3.0)); }
      else if (pattern < 4.5) m = 1.0 - smoothstep(0.13 - aa, 0.13 + aa, abs(length(q) - 0.52));
      else if (pattern < 5.5) { float a = atan(q.y, q.x) / 6.2831853 * 6.0; m = smoothstep(-aa * 2.0, aa * 2.0, abs(fract(a * 0.5) - 0.5) - 0.25); }
      else if (pattern < 6.5) { float a = atan(q.x, -q.y); float s = cos(floor(0.5 + a / 1.2566) * 1.2566 - a) * length(q);
        float w = abs(sin(floor(0.5 + a / 1.2566) * 1.2566 - a)) * length(q); m = 1.0 - smoothstep(-aa, aa, w * 1.05 + s * 0.42 - 0.3); }
      else if (pattern < 7.5) { vec2 g = abs(fract(q * 1.6 + 0.5) - 0.5); m = 1.0 - smoothstep(0.07 - aa, 0.07 + aa * 2.0, min(g.x, g.y)); }
      else { vec2 g = q * 5.0; vec2 i = floor(g); float r = h(i); m = step(0.45, r) * (1.0 - smoothstep(0.12 + r * 0.16, 0.14 + r * 0.16 + aa * 5.0, length(fract(g) - 0.5))); }
      vec3 col = mix(base.rgb, trim.rgb, clamp(m, 0.0, 1.0));
      float shade = smoothstep(0.93, 0.93 + aa * 3.0, length(p - vec2(-0.26, -0.30)));
      col *= 1.0 - 0.24 * shade;
      vec2 hl = p - vec2(-0.36, -0.44);
      col = mix(col, vec3(1.0), 0.8 * (1.0 - smoothstep(0.13, 0.13 + aa * 3.0, length(hl * vec2(1.0, 1.5)))));
      float w = max(0.13, aa * 1.2);
      col = mix(col, rim.rgb, smoothstep(-w - aa, -w + aa, d));
      col = mix(col * tint, vec3(0.05, 0.05, 0.07), ink);
      return vec4(col, c.a * (1.0 - smoothstep(-aa, aa, d)));
    }]])
end

-- o: turn, alpha, tint, ink (0..1), sx, sy
function Ball.draw(def, x, y, r, o)
  o = o or {}
  local b, a, s = U.hex(def.color), U.hex(def.accent or "#ffffff"), U.hex(def.stroke or "#222222")
  shader:send("base", b); shader:send("trim", a); shader:send("rim", s)
  shader:send("tint", o.tint or { 1, 1, 1 })
  shader:send("turn", (o.turn or 0) % (math.pi * 200))
  shader:send("aa", math.min(0.5, 1.3 / (r * G.px * (o.zoom or 1))))
  shader:send("pattern", ids[def.pattern] or 0)
  shader:send("cube", def.specials and def.specials.cube and 1 or 0)
  shader:send("ink", o.ink or 0)
  local old = lg.getShader()
  lg.setShader(shader)
  lg.setColor(1, 1, 1, o.alpha or 1)
  local k = r * 1.12
  lg.draw(G.pixel, x, y, 0, k * 2 * (o.sx or 1), k * 2 * (o.sy or 1), 0.5, 0.5)
  lg.setShader(old)
end

return Ball
