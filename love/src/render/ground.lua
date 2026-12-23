-- The course itself: soil in printed strata, mown turf, grass, water, sand and worse.
local G = require("src.gfx")
local U = require("src.util")
local T = require("src.tuning")
local lg = love.graphics
local floor, max, min, abs, sin, cos, sqrt = math.floor, math.max, math.min, math.abs, math.sin, math.cos, math.sqrt
local hash = U.hash

local R = {}
R.__index = R
local soilShader, turfShader, bladeShader, liquidShader
local CHUNK = 1600

function R.load()
  soilShader = lg.newShader([[
    extern vec3 a; extern vec3 b; extern vec3 tint; extern float top; extern float flatness; extern float built;
    varying vec2 wp;
    #ifdef VERTEX
    vec4 position(mat4 m, vec4 p) { wp = p.xy; return m * p; }
    #endif
    #ifdef PIXEL
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float n(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(vec2(i, 1.0)), h(vec2(i + 1.0, 1.0)), f); }
    vec4 panels(float alpha) {                              // plain enamel panels, 200 px square
      vec2 q = wp / 200.0;
      vec2 e = (0.5 - abs(fract(q) - 0.5)) * 200.0;
      vec3 col = mix(a, b, smoothstep(-280.0, 600.0, wp.y - top)) * (1.0 + (h(floor(q) + 0.5) - 0.5) * 0.05);
      col *= 1.0 - 0.16 * (1.0 - smoothstep(0.7, 1.7, min(e.x, e.y)));
      return vec4(col * tint, alpha);
    }
    vec4 effect(vec4 c, Image t, vec2 uv, vec2 sc) {
      if (built > 0.5) return panels(c.a);
      float y = wp.y - top + (n(wp.x * 0.004) - 0.5) * 120.0 + (n(wp.x * 0.017 + 7.0) - 0.5) * 26.0;
      float d = clamp(y / 640.0, 0.0, 1.0);
      float band = floor(d * 7.0) / 6.0;
      vec3 col = mix(a, b, clamp(band, 0.0, 1.0));
      float edge = fract(d * 7.0);
      col *= 1.0 + 0.10 * (1.0 - smoothstep(0.0, 0.035, edge)) * step(0.001, d);
      vec2 cell = vec2(floor(wp.x / 26.0 + floor(y / 9.0) * 0.5), floor(y / 9.0));      // lino-cut flecks
      float r = h(cell);
      vec2 f = vec2(fract(wp.x / 26.0 + cell.y * 0.5), fract(y / 9.0));
      float fleck = step(0.86, r) * step(abs(f.x - 0.5), 0.12 + 0.3 * h(cell + 3.0)) * step(abs(f.y - 0.5), 0.12);
      col *= 1.0 + fleck * (r > 0.93 ? 0.13 : -0.12) * flatness;
      return vec4(col * tint, c.a);
    }
    #endif]])
  turfShader = lg.newShader([[
    #define TURF 46.0
    #define PITCH 7.0
    extern vec3 tint; extern vec3 edge; extern float time; extern vec3 stripe; extern float lush; extern float built;
    varying float kind;
    #ifdef VERTEX
    attribute float Kind;
    vec4 position(mat4 m, vec4 p) { kind = Kind; return m * p; }
    #endif
    #ifdef PIXEL
    float h(float x) { return fract(sin(x * 127.1) * 43758.5453); }
    float n(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
    float tooth(float s, float w, float k) {               // a row of blades hanging down, no two the same length
      float i = floor(s / w), f = fract(s / w), m = 0.5 + 0.35 * (h(i + k) - 0.5);
      return (0.35 + 0.65 * h(i * 1.7 + k)) * (f < m ? f / m : (1.0 - f) / (1.0 - m));
    }
    vec4 effect(vec4 c, Image t, vec2 uv, vec2 sc) {
      float s = uv.x, v = uv.y;
      vec3 col = c.rgb; float al = 1.0;
      if (kind < 1.5 && built > 0.5) {                    // synthetic: identical bristles, glued to a mat
        float d = v * TURF;
        float pile = kind < 0.8 ? 19.0 : 21.0, mat = pile + 7.0;
        float q = fract(s / PITCH) - 0.5;
        if (kind < 0.5 || kind > 0.8) col = mix(col, kind < 0.5 ? stripe : col * 0.84, step(1.0, mod(s / PITCH, 2.0)));
        else col = mix(col, stripe, 0.25 * step(1.0, mod(s / PITCH, 2.0)));
        float r = 0.5 * PITCH;                            // each one round at the root
        float root = pile - r + sqrt(max(0.0, r * r - q * q * PITCH * PITCH));
        vec3 back = stripe * vec3(0.36, 0.38, 0.46);
        col = mix(col, back, smoothstep(-0.5, 0.5, d - root));
        float out2 = smoothstep(-0.5, 0.5, d - mat);
        col = mix(col, vec3(0.03, 0.04, 0.06), out2);
        al = mix(1.0, 0.22 * (1.0 - smoothstep(0.0, 4.0, d - mat)), out2);
      } else if (kind < 1.5) {                            // turf, green, rough: a lit layer hanging over a dark one
        float d = v * TURF;
        float wide = kind < 0.8 ? 1.0 : 1.25;
        float teeth1 = tooth(s, 9.0, 3.0), teeth2 = tooth(s, 7.0, 11.0);
        float hem = (19.0 + 5.0 * n(s * 0.031) + mix(5.0 * n(s * 0.16), 9.0 * teeth1, lush)) * wide;
        float lap = (9.5 + 3.0 * n(s * 0.043 + 5.0) + mix(3.0 * n(s * 0.2 + 3.0), 7.0 * teeth2, lush)) * wide;
        float m = step(0.5, fract(s / 128.0));
        if (kind < 0.5) col = mix(col, stripe, m);
        vec3 under = kind < 0.8 ? mix(stripe, stripe * 0.62, 0.55) : col * 0.72;
        col *= 1.0 - 0.10 * smoothstep(3.0, 14.0, d);
        col = mix(col, under, smoothstep(-0.5, 0.5, d - lap));
        if (kind < 0.8) col = mix(col, edge, 1.0 - smoothstep(2.2, 3.4, d));
        else col = mix(col, edge, 0.35 * (1.0 - smoothstep(2.0, 3.2, d)));
        float out1 = smoothstep(-0.5, 0.5, d - hem);
        col = mix(col, vec3(0.03, 0.02, 0.03), out1);
        al = mix(1.0, 0.26 * (1.0 - smoothstep(0.0, 5.0, d - hem)), out1);     // the shade it throws on the soil
      } else if (kind < 2.5) {                            // ice
        float g = step(0.62, fract((s + v * 26.0) / 74.0)) * step(fract((s + v * 26.0) / 74.0), 0.72);
        col = mix(vec3(0.80, 0.93, 0.97), vec3(0.50, 0.75, 0.86), smoothstep(0.0, 1.0, v));
        col = mix(col, vec3(1.0), max(g * 0.8, 1.0 - smoothstep(0.12, 0.2, v)));
        if (v > 0.8 + 0.2 * n(s * 0.1)) al = 0.0;
      } else if (kind < 3.5) {                            // repulsor: brass plate, rising chevrons
        float q = fract(s / 28.0) - 0.5;
        float ch = step(0.5, fract(v * 1.6 - abs(q) * 1.6 + time * 1.4));
        col = mix(vec3(0.23, 0.28, 0.36), vec3(0.45, 0.86, 0.92), ch * (1.0 - v) * 0.9);
        col = mix(col, vec3(0.86, 0.70, 0.36), step(v, 0.14) + step(0.9, v));
      } else if (kind < 4.5) {                            // fan grille
        float q = fract(s / 11.0);
        col = mix(vec3(0.16, 0.19, 0.24), vec3(0.72, 0.76, 0.76), step(q, 0.42));
        col = mix(col, vec3(0.86, 0.70, 0.36), step(v, 0.16) + step(0.86, v));
      } else if (kind < 5.5) {                            // death: hazard paint, live
        float q = step(0.5, fract((s + v * 18.0) / 26.0));
        col = mix(vec3(0.10, 0.07, 0.09), vec3(0.86, 0.17, 0.19), q);
        col += vec3(0.35, 0.10, 0.08) * (0.5 + 0.5 * sin(time * 7.0)) * (1.0 - v);
      } else if (kind < 8.5) {                            // rippling cloth
        float w = kind < 6.5 ? 64.0 : kind < 7.5 ? 132.0 : 250.0;
        float sp = kind < 6.5 ? 110.0 : kind < 7.5 ? 64.0 : 33.0;
        float q = fract((s - time * sp) / w * 2.0);
        vec3 k = kind < 6.5 ? vec3(0.16, 0.55, 0.60) : kind < 7.5 ? vec3(0.54, 0.30, 0.62) : vec3(0.76, 0.40, 0.28);
        col = mix(k, k * 1.35 + 0.08, step(0.5, q));
        col = mix(col, vec3(0.98, 0.93, 0.80), 1.0 - smoothstep(0.10, 0.17, v));
        if (v > 0.86) col *= 0.7;
      } else if (kind < 9.5) {                            // rubber
        float q = abs(fract(s / 24.0) - 0.5) * 2.0;
        col = mix(vec3(0.72, 0.24, 0.30), vec3(0.86, 0.36, 0.40), step(abs(v - 0.55) * 2.0 + q, 0.72));
        col = mix(col, vec3(1.0, 0.86, 0.80), 1.0 - smoothstep(0.10, 0.18, v));
        if (v > 0.88) col *= 0.65;
      } else if (built > 0.5) {                           // a pressed steel edging
        float d = v * 14.0;
        col = mix(col * 1.18, col * 0.62, smoothstep(5.0, 6.0, d));
        col = mix(col, vec3(1.0), 0.35 * (1.0 - smoothstep(1.0, 2.0, d)));
        al = 1.0 - smoothstep(7.0, 8.0, d);
      } else {                                            // bare rock lip
        if (v > 0.4 + 0.5 * n(s * 0.12)) al = 0.0;
        col *= 1.0 + 0.25 * (1.0 - smoothstep(0.1, 0.2, v));
      }
      return vec4(col * tint, al * c.a);
    }
    #endif]])
  bladeShader = lg.newShader([[
    extern float time; extern float wind; extern vec3 tint;
    #ifdef VERTEX
    vec4 position(mat4 m, vec4 p) {
      p.x += VertexTexCoord.y * (sin(time * 1.7 + p.x * 0.021) * 1.6 + sin(time * 4.3 + p.x * 0.11) * 0.7 + wind * (5.0 + 2.0 * sin(time * 7.0 + p.x * 0.05)));
      return m * p;
    }
    #endif
    #ifdef PIXEL
    vec4 effect(vec4 c, Image t, vec2 uv, vec2 sc) { return vec4(c.rgb * tint, c.a); }
    #endif]])
  liquidShader = lg.newShader([[
    extern float kind; extern float time; extern vec3 a; extern vec3 b; extern vec3 lit; extern vec3 tint; extern vec4 box;
    varying vec2 wp;
    #ifdef VERTEX
    vec4 position(mat4 m, vec4 p) { vec4 r = m * p; wp = box.xy + VertexTexCoord.xy * box.zw; return r; }
    #endif
    #ifdef PIXEL
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    vec4 effect(vec4 c, Image t, vec2 uv, vec2 sc) {
      float y = wp.y - box.y - 10.0;                       // depth under the resting surface
      vec3 col; float al = 1.0;
      if (kind < 0.5) {                                    // water: seigaiha, faintly
        float s = sin(wp.x * 0.045 + time * 1.3) * 2.2 + sin(wp.x * 0.11 - time * 1.9) * 1.1;
        if (y < s) discard;
        float d = y - s;
        col = mix(a, b, floor(clamp(d / 150.0, 0.0, 1.0) * 5.0) / 5.0);
        vec2 g = vec2(wp.x + sin(time * 0.35) * 8.0, d) / vec2(34.0, 12.0);
        float row = floor(g.y); vec2 f = vec2(fract(g.x + mod(row, 2.0) * 0.5) - 0.5, fract(g.y) - 1.0);
        float r = length(f * vec2(1.0, 0.7));
        col += 0.05 * step(abs(r - 0.42), 0.035) + 0.035 * step(abs(r - 0.26), 0.03);
        if (d < 3.0) col = lit;
        else if (d < 7.0) col = mix(col, lit, 0.35);
        al = 0.93;
      } else if (kind < 1.5) {                             // sand, raked
        float s = (n(vec2(wp.x * 0.05, 1.0)) - 0.5) * 3.0;
        if (y < s) discard;
        float d = y - s;
        col = mix(a, b, clamp(d / 110.0, 0.0, 1.0));
        float rake = abs(fract((d + sin(wp.x * 0.02) * 5.0) / 9.0) - 0.5);
        col *= 1.0 - 0.09 * step(rake, 0.09) * step(d, 60.0);
        col *= 1.0 - 0.10 * step(0.965, h(floor(wp / 2.0)));
        if (d < 2.5) col = lit;
      } else if (kind < 2.5) {                             // lava
        float s = sin(wp.x * 0.03 + time * 0.8) * 2.0;
        if (y < s) discard;
        float d = y - s;
        float q = n(vec2(wp.x * 0.022 - time * 0.12, d * 0.05 + time * 0.10)) * 0.65 + n(vec2(wp.x * 0.06, d * 0.12 - time * 0.2)) * 0.35;
        col = mix(vec3(0.93, 0.30, 0.10), vec3(1.0, 0.72, 0.22), step(0.52, q));
        col = mix(col, vec3(0.45, 0.10, 0.07), step(q, 0.36));
        if (d < 4.0) col = vec3(1.0, 0.92, 0.55);
        col *= 1.0 - 0.45 * clamp(d / 220.0, 0.0, 1.0);
        return vec4(col, 1.0);
      } else if (kind < 3.5) {                             // void
        if (y < 0.0) discard;
        float d = clamp(y / 260.0, 0.0, 1.0);
        float q = n(vec2(wp.x * 0.02 + sin(y * 0.02 + time * 0.5), y * 0.02 - time * 0.4));
        col = mix(vec3(0.25, 0.13, 0.42), vec3(0.03, 0.02, 0.06), smoothstep(0.0, 1.0, d + (q - 0.5) * 0.3));
        float st = step(0.992, h(floor(wp / 5.0) + floor(time * 0.7))); col += st * 0.5 * (1.0 - d);
        al = 0.55 + 0.45 * smoothstep(0.0, 0.25, d);
        if (y < 2.5) { col = vec3(0.68, 0.45, 0.96); al = 0.9; }
        return vec4(col, al);
      } else {                                             // sumi ink
        float s = sin(wp.x * 0.035 + time * 0.9) * 1.4;
        if (y < s) discard;
        float d = y - s;
        col = mix(vec3(0.15, 0.13, 0.12), vec3(0.05, 0.045, 0.05), clamp(d / 60.0, 0.0, 1.0));
        float sw = n(vec2(wp.x * 0.02 + time * 0.1, d * 0.06)); col += 0.06 * step(abs(sw - 0.5), 0.02);
        if (d < 2.5) col = vec3(0.42, 0.38, 0.34);
      }
      return vec4(col * tint, al * c.a);
    }
    #endif]])
end

local vfmt = { { "VertexPosition", "float", 2 }, { "VertexTexCoord", "float", 2 }, { "VertexColor", "byte", 4 }, { "Kind", "float", 1 } }

function R.new(world, pal)
  return setmetatable({ w = world, pal = pal, version = nil }, R)
end

-- Depth of each surface's band. Turf's is the most its hem and the shade under it can need; the shader decides where it stops.
local TURF = 46
local THICK = { [0] = TURF, [1] = TURF, [2] = 20, [3] = 17, [4] = 17, [5] = 17, [6] = 20, [7] = 22, [8] = 26, [9] = 18, [10] = 14 }

local function kindOf(a, ny, inverse)
  local s = a[3] or 0
  if a.cup then return nil end
  if s == 0 and (inverse or ny > -0.2) or s == 1 and ny > -0.1 then return 10 end   -- grass doesn't grow on walls or ceilings
  return s
end

-- Runs of surface as quads. Edges of one kind share mitred corners; where the kind changes, a shallow bend is mitred
-- and a sharp one is cut square, so a lawn stops dead at the foot of a wall and caps the top of one.
local function stripVerts(out, pts, closed, pal, only, inverse, hidden)
  local n = #pts
  local last = closed and n or n - 1
  local function at(i) return pts[(i - 1) % n + 1] end
  local function normal(i)
    if not closed and (i < 1 or i > n - 1) then return nil end
    local a, b = at(i), at(i + 1)
    local dx, dy = b[1] - a[1], b[2] - a[2]
    local l = sqrt(dx * dx + dy * dy)
    if l < 0.01 then return 0, -1, 0 end
    if inverse then return -dy / l, dx / l, l end
    return dy / l, -dx / l, l
  end
  local s = 0
  local base = { [0] = U.hex(pal.turf[1]), [1] = U.hex(pal.rough), [10] = U.shade(U.hex(pal.soil[1]), 0.12) }
  local green = U.shade(U.hex(pal.turf[1]), 0.1)
  local lawn = {}                                          -- laid after the bare lips, so grass laps over rock
  for i = 1, last do
    local a, b = at(i), at(i + 1)
    local nx, ny, l = normal(i)
    local wavy = a.wave or b.wave
    local kind = kindOf(a, ny, inverse)
    if kind and l > 0.01 and (not only or only(a, b, wavy)) then
      local th = THICK[kind]
      local function corner(p, k)                          -- which way, and how far, the inside corner lies from p
        local mx, my = normal(k)
        if not mx then return -nx * th, -ny * th end
        local dot = nx * mx + ny * my
        local other = kindOf(at(k), my, inverse)
        if other ~= kind and dot < 0.8 or dot < -0.6 then return -nx * th, -ny * th end
        local bx, by = nx + mx, ny + my
        local bl = sqrt(bx * bx + by * by)
        bx, by = bx / bl, by / bl
        local f = th / max(0.45, bx * nx + by * ny)
        return -bx * f, -by * f
      end
      local ax, ay = corner(a, i - 1)
      local bx, by = corner(b, i + 1)
      local c = a.green and green or base[kind] or base[0]
      local r, g, bl = c[1], c[2], c[3]
      local k = a.green and kind == 0 and 0.7 or kind
      local to = kind == 10 and out or lawn
      local function quad(u1, u2, x1, y1, x2, y2)
        local px, py = a[1] + (b[1] - a[1]) * u1, a[2] + (b[2] - a[2]) * u1
        local qx, qy = a[1] + (b[1] - a[1]) * u2, a[2] + (b[2] - a[2]) * u2
        local v1, v2 = { px, py, s + l * u1, 0, r, g, bl, 1, k }, { qx, qy, s + l * u2, 0, r, g, bl, 1, k }
        local v3, v4 = { qx + x2, qy + y2, s + l * u2, 1, r, g, bl, 1, k }, { px + x1, py + y1, s + l * u1, 1, r, g, bl, 1, k }
        local m = #to
        to[m + 1], to[m + 2], to[m + 3], to[m + 4], to[m + 5], to[m + 6] = v1, v2, v3, v1, v3, v4
      end
      if hidden and not wavy then                          -- leave out whatever another solid is sitting on
        local m = max(1, floor(l / 12 + 0.5))
        local from
        for q = 0, m do
          local u = (q + 0.5) / m
          local open = q < m and not hidden(a[1] + (b[1] - a[1]) * u + nx * 3, a[2] + (b[2] - a[2]) * u + ny * 3)
          if open and not from then from = q
          elseif not open and from then
            quad(from / m, q / m, from == 0 and ax or -nx * th, from == 0 and ay or -ny * th, q == m and bx or -nx * th, q == m and by or -ny * th)
            from = nil
          end
        end
      else quad(0, 1, ax, ay, bx, by) end
    end
    s = s + l
  end
  for _, v in ipairs(lawn) do out[#out + 1] = v end
end

-- Blades: deep tussocks on the rough, a soft nap on mown turf with longer tufts here and there, nothing on the greens.
local function grow(out, pts, closed, pal, hidden, lush)
  local n = #pts
  local rough, edge, turf, light = U.hex(pal.rough), U.hex(pal.edge), U.hex(pal.turf[2]), U.hex(pal.turf[1])
  local function blade(x, y, h, w, lean, c)
    local m = #out
    local dk = U.shade(c, -0.22)
    out[m + 1] = { x - w, y + 3, 0, 0, dk[1], dk[2], dk[3], 1 }
    out[m + 2] = { x + w, y + 3, 0, 0, dk[1], dk[2], dk[3], 1 }
    out[m + 3] = { x + lean, y - h, 0, 1, c[1], c[2], c[3], 1 }
  end
  for i = 1, closed and n or n - 1 do
    local a, b = pts[i], pts[i % n + 1]
    local s = a[3] or 0
    local dx, dy = b[1] - a[1], b[2] - a[2]
    local l = sqrt(dx * dx + dy * dy)
    if dx > 0 and l > 1 and -dx / l < -0.45 and (s == 1 or s == 0) and not a.cup and not (s == 0 and a.green) then
      local step = s == 1 and 2.6 or lush and 3.4 or 9
      for k = 0, floor(l / step) do
        local x, y = a[1] + dx * k * step / l, a[2] + dy * k * step / l
        local q = hash(floor(x * 3.1), 5)
        if hidden and hidden(x, y - 4) then                -- under something
        elseif s == 1 then
          local back = k % 2 == 0
          local tuft = 0.7 + 0.5 * hash(floor(x / 34), 13)
          if back then blade(x, y, (17 + q * 17) * tuft, 1.9, (hash(x, 6) - 0.5) * 13, U.shade(rough, -0.12 + hash(x, 8) * 0.1))
          else blade(x, y, (9 + q * 13) * tuft, 1.8, (hash(x, 6) - 0.5) * 9, U.mix(rough, edge, 0.12 + hash(x, 7) * 0.5)) end
        elseif lush then
          local tuft = hash(floor(x / 46), 9) < 0.36
          local h = tuft and 6 + q * 9 or 3 + q * 3.5
          blade(x, y, h, tuft and 1.6 or 1.5, (hash(x, 6) - 0.5) * (tuft and 7 or 4), U.mix(hash(x, 4) < 0.35 and turf or light, edge, hash(x, 7) * 0.8))
        elseif hash(floor(x / 46), 9) < 0.42 and q < 0.8 then
          blade(x, y, 3 + q * 5, 1.1, (hash(x, 6) - 0.5) * 5, U.mix(turf, edge, hash(x, 7) * 0.8))
        end
      end
    end
  end
end

-- The Institute's own: every bristle the same, square to the mat, in two alternating tones that run on into the strip.
local PITCH = 7
local function comb(out, pts, closed, pal, hidden)
  local n, s0 = #pts, 0
  local tones = { [0] = { U.hex(pal.turf[1]), U.hex(pal.turf[2]) }, [1] = { U.hex(pal.rough), U.shade(U.hex(pal.rough), -0.16) } }
  for i = 1, closed and n or n - 1 do
    local a, b = pts[i], pts[i % n + 1]
    local s = a[3] or 0
    local dx, dy = b[1] - a[1], b[2] - a[2]
    local l = sqrt(dx * dx + dy * dy)
    if l > 0.01 and (s == 0 or s == 1) and not a.cup and kindOf(a, -dx / l) == s and not (s == 0 and a.green) then
      local ux, uy = dx / l, dy / l
      local r = PITCH / 2
      for k = floor(s0 / PITCH), floor((s0 + l) / PITCH) do
        local u = (k + 0.5) * PITCH - s0
        if u >= 0 and u < l then
          local x, y = a[1] + ux * u, a[2] + uy * u
          if not (hidden and hidden(x + uy * 4, y - ux * 4)) then
            local c = tones[s][k % 2 + 1]
            local h = s == 0 and 6 or k % 2 == 0 and 25 or 16
            local function at(p, q) out[#out + 1] = { x + ux * p + uy * q, y + uy * p - ux * q, 0, 0, c[1], c[2], c[3], 1 } end
            at(-r, -1); at(r, -1); at(r, h); at(-r, -1); at(r, h); at(-r, h)
            for m = 0, 5 do                                -- a round tip
              local a1, a2 = m / 6 * math.pi, (m + 1) / 6 * math.pi
              at(0, h); at(cos(a1) * r, h + sin(a1) * r); at(cos(a2) * r, h + sin(a2) * r)
            end
          end
        end
      end
    end
    s0 = s0 + l
  end
end

-- Is there soil at a point? Even-odd, as the fill is. `but` names the outline not to ask about.
local function buriedBy(geo)
  local function under(pts, x, y, up)
    local odd = false
    for i = 1, #pts - 1 do
      local a, b = pts[i], pts[i + 1]
      if (a[1] <= x) ~= (b[1] <= x) then
        local ey = a[2] + (b[2] - a[2]) * (x - a[1]) / (b[1] - a[1])
        if up and ey > y or not up and ey < y then odd = not odd end
      end
    end
    return odd
  end
  local boxes = {}
  for i, p in ipairs(geo.islands) do
    local q = { 1e9, -1e9, 1e9, -1e9 }
    for _, v in ipairs(p) do q[1], q[2], q[3], q[4] = min(q[1], v[1]), max(q[2], v[1]), min(q[3], v[2]), max(q[4], v[2]) end
    boxes[i] = q
  end
  return function(but, styles)
    return function(x, y)
      if but ~= geo.ground and under(geo.ground, x, y) then return true end
      if geo.ceiling and but ~= geo.ceiling and under(geo.ceiling, x, y, true) then return true end
      for i, p in ipairs(geo.islands) do
        local q = boxes[i]
        if p ~= but and not styles[i] and x > q[1] and x < q[2] and y > q[3] and y < q[4] then
          local a = p[#p]
          local first = (a[1] <= x) ~= (p[1][1] <= x) and a[2] + (p[1][2] - a[2]) * (x - a[1]) / (p[1][1] - a[1]) < y
          if under(p, x, y) ~= first then return true end
        end
      end
      return false
    end
  end
end

local function chunked(verts, stride, fmt, mode)            -- bucket triangles by x so only nearby ones are drawn
  local buckets = {}
  for i = 1, #verts, stride do
    local k = floor(verts[i][1] / CHUNK)
    local b = buckets[k]
    if not b then b = {}; buckets[k] = b end
    for j = 0, stride - 1 do b[#b + 1] = verts[i + j] end
  end
  local r = {}
  for k, v in pairs(buckets) do r[k] = fmt and lg.newMesh(fmt, v, mode, "static") or lg.newMesh(v, mode, "static") end
  return r
end

function R:rebuild()
  local geo = self.w.geo
  self.version = geo.segs
  local still = function(a, b, wavy) return not wavy end
  local styles = self.w.level.islandStyle or {}
  local hidden = buriedBy(geo)
  local g = U.hex(self.pal.turf[1])
  self.lush = g[2] > g[1] * 1.04 and g[2] > g[3]           -- some courses' "turf" is sand, or a painted line
  local grow = self.pal.built and comb or grow
  local strips, blades, roof = {}, {}, {}
  stripVerts(strips, geo.ground, false, self.pal, still, false, hidden(geo.ground, styles))
  grow(blades, geo.ground, false, self.pal, hidden(geo.ground, styles), self.lush)
  if geo.ceiling then stripVerts(roof, geo.ceiling, false, self.pal, still, true, hidden(geo.ceiling, styles)) end
  self.strips, self.blades, self.roof = chunked(strips, 6, vfmt, "triangles"), chunked(blades, 3, nil, "triangles"), chunked(roof, 6, vfmt, "triangles")
  -- islands keep their own strips, so coloured ones can skip them
  self.isle = {}
  for i, p in ipairs(geo.islands) do
    local q = { poly = p, style = styles[i] }
    local x1, x2, y1, y2 = math.huge, -math.huge, math.huge, -math.huge
    for _, v in ipairs(p) do x1, x2, y1, y2 = min(x1, v[1]), max(x2, v[1]), min(y1, v[2]), max(y2, v[2]) end
    q.x1, q.x2, q.y1, q.y2 = x1, x2, y1, y2
    if not q.style then
      local s, b = {}, {}
      stripVerts(s, p, true, self.pal, still, false, hidden(p, styles))
      grow(b, p, true, self.pal, hidden(p, styles), self.lush)
      if #s > 0 then q.strip = lg.newMesh(vfmt, s, "triangles", "static") end
      if #b > 0 then q.blades = lg.newMesh(b, "triangles", "static") end
    end
    self.isle[i] = q
  end
  self.depths = {}
  for _, l in ipairs(self.w.liquids) do self:depth(l) end
end

function R:depth(l)                                         -- how far down a pool's bed goes
  local d = l.y + 40
  for x = l.x1, l.x2, 20 do
    local y = self.w.geo:groundY(x)
    if y < math.huge then d = max(d, y) end
  end
  if l.type == "void" then d = max(d, l.y + 700) end
  self.depths[l] = d + 14
  return d + 14
end

local kinds = { water = 0, sand = 1, lava = 2, void = 3, ink = 4 }
function R:liquids(view, t, tint, env)
  if self.version ~= self.w.geo.segs then self:rebuild() end
  lg.setShader(liquidShader)
  liquidShader:send("time", t); liquidShader:send("tint", tint)
  for _, l in ipairs(self.w.liquids) do
    if l.x2 > view.x1 - 40 and l.x1 < view.x2 + 40 and l.y - 20 < view.y2 then
      local d = self.depths[l] or self:depth(l)
      local a, b, lit
      if l.type == "sand" then a, b, lit = U.hex("#ecd6a0"), U.hex("#c9a869"), U.hex("#fbeecb")
      else
        a = U.mix(U.hex("#4f9fae"), env.sky[2], 0.35); b = U.mix(U.hex("#1c5366"), U.hex(self.pal.soil[2]), 0.2); lit = U.mix(U.hex("#ffffff"), env.sky[3], 0.5)
      end
      liquidShader:send("kind", kinds[l.type]); liquidShader:send("a", { a[1], a[2], a[3] }); liquidShader:send("b", { b[1], b[2], b[3] }); liquidShader:send("lit", { lit[1], lit[2], lit[3] })
      local x, y, w, h = l.x1 - 30, l.y - 10, l.x2 - l.x1 + 60, d - l.y + 10
      liquidShader:send("box", { x, y, w, h })
      lg.setColor(1, 1, 1)
      lg.draw(G.pixel, x, y, 0, w, h)
    end
  end
  lg.setShader()
end

-- Even-odd fill: every edge drops a curtain to the bottom of the view, and overlaps cancel.
local function curtains(pts, view, to)
  for i = 1, #pts - 1 do
    local a, b = pts[i], pts[i + 1]
    local x1, x2 = a[1], b[1]
    if x1 ~= x2 and max(x1, x2) > view.x1 and min(x1, x2) < view.x2 then lg.polygon("fill", x1, a[2], x2, b[2], x2, to, x1, to) end
  end
end

function R:soil(view, tint, alpha)
  local pal = self.pal
  local a, b = U.hex(pal.soil[1]), U.hex(pal.soil[2])
  soilShader:send("a", { a[1], a[2], a[3] }); soilShader:send("b", { b[1], b[2], b[3] })
  soilShader:send("tint", tint); soilShader:send("flatness", 1); soilShader:send("built", pal.built and 1 or 0)
end

-- What the greenkeepers never found.
local buried = {
  function() for k = 0, 22 do local a, r = k * 0.42, 3 + k * 0.62; lg.circle("line", cos(a) * r, sin(a) * r, 1.5 + k * 0.13) end end,          -- ammonite
  function() lg.circle("fill", 0, 0, 8); end,                                                                                               -- somebody's ball
  function() lg.rectangle("fill", -14, -2.5, 28, 5); for _, x in ipairs({ -14, 14 }) do lg.circle("fill", x, -3.5, 4.5); lg.circle("fill", x, 3.5, 4.5) end end, -- bone
  function() lg.polygon("fill", -10, -16, 1, -16, 2, 2, 15, 6, 17, 12, -10, 12); lg.rectangle("fill", -10, 13.5, 27, 3) end,                  -- one boot
  function() lg.circle("line", 0, 0, 12); lg.circle("line", 0, 0, 9.5); lg.line(0, 0, 0, -7); lg.line(0, 0, 5, 2); lg.rectangle("fill", -2, -17, 4, 5) end, -- pocket watch, stopped
  function() lg.ellipse("fill", 0, 2, 15, 11); lg.polygon("fill", 12, 2, 25, -7, 26, -3, 13, 10); lg.setLineWidth(3); lg.arc("line", "open", -14, 1, 8, 1.4, 4.9, 12); lg.rectangle("fill", -7, -11, 14, 3); lg.circle("fill", 0, -13, 2.6) end, -- teapot
  function() lg.rectangle("fill", -17, -9, 34, 19, 2); lg.arc("fill", 0, -9, 17, math.pi, math.pi * 2, 16) end,                              -- chest
  function() lg.setLineWidth(3.4); lg.line(-30, -14, 16, 9); lg.polygon("fill", 13, 4, 25, 11, 20, 19, 10, 13) end,                          -- a five iron, thrown
  function() lg.ellipse("fill", 0, 0, 15, 11); lg.polygon("fill", 10, -7, 25, -3, 25, 4, 10, 8) end,                                         -- skull of something with a beak
  function() lg.polygon("fill", -4, -16, 4, -16, 5, -6, 8, -2, 8, 16, -8, 16, -8, -2, -5, -6) end,                                          -- ginger beer, empty
}
-- Inside the Institute there is nothing in the walls but the number of the chamber, large.
function R:stencils(view, tint)
  local geo = self.w.geo
  local c = U.shade(U.hex(self.pal.soil[1]), -0.3)
  for i, k in ipairs(self.w.cups) do
    if k.x > view.x1 - 200 and k.x < view.x2 + 200 then
      local top = k.y                                       -- low enough to clear any drop beside the green
      for d = -90, 90, 30 do top = max(top, geo:groundY(k.x + d)) end
      if top < k.y + 260 then G.text(("%02d"):format(i), k.x, top + 60, "caps", 104, { c[1] * tint[1], c[2] * tint[2], c[3] * tint[3] }, { align = "center", track = 6, alpha = 0.55 }) end
    end
  end
end

function R:hoard(view, tint)
  if self.pal.built then return self:stencils(view, tint) end
  local c = U.hex(self.pal.soil[2])
  local lum = U.luma(U.hex(self.pal.soil[1]))
  for i = floor(view.x1 / 430) - 1, floor(view.x2 / 430) + 1 do
    if hash(i, 71) < 0.7 then
      local x = i * 430 + hash(i, 72) * 380
      local g = self.w.geo:groundY(x)
      local y = g + 74 + hash(i, 73) * 190
      local clear = g < math.huge
      for _, k in ipairs({ -40, 40 }) do if self.w.geo:groundY(x + k) > y - 40 then clear = false end end
      if clear then
        lg.push(); lg.translate(x, y); lg.rotate((hash(i, 74) - 0.5) * 2); lg.scale(1.15)
        local k = U.mix(U.hex(self.pal.soil[1]), c, lum > 0.62 and 0.55 or 0.5)
        lg.setColor(k[1] * tint[1], k[2] * tint[2], k[3] * tint[3]); lg.setLineWidth(1.6)
        buried[floor(hash(i, 75) * #buried) + 1]()
        lg.pop()
      end
    end
  end
end

function R:draw(view, t, tint, wind)
  local geo = self.w.geo
  if self.version ~= geo.segs then self:rebuild() end
  local far = view.y2 + 60
  -- the cups' insides
  for _, c in ipairs(self.w.cups) do
    if c.x > view.x1 - 80 and c.x < view.x2 + 80 then
      G.set(U.shade(U.hex(self.pal.soil[2]), -0.55))
      lg.rectangle("fill", c.x - T.cup.mouth, c.y + T.cup.lip - 1, T.cup.mouth * 2, T.cup.depth - T.cup.lip + 6)
    end
  end
  self:ready(t, tint)
  local k1, k2 = floor(view.x1 / CHUNK) - 1, floor(view.x2 / CHUNK)
  local function fill(x, y, w, h, top)                      -- soil wherever the stencil has it; the stencil stays on for the turf
    lg.setStencilTest("greater", 0)
    lg.setShader(soilShader)
    self:soil(view, tint)
    soilShader:send("top", top)
    lg.setColor(1, 1, 1); lg.rectangle("fill", x, y, w, h)
  end
  local vx, vy, vw, vh = view.x1 - 10, view.y1 - 10, view.x2 - view.x1 + 20, view.y2 - view.y1 + 20
  lg.stencil(function() curtains(geo.ground, view, max(far, geo.bottom + 40)) end, "invert", 0)
  fill(vx, vy, vw, vh, 640)
  lg.setShader()
  if not self.w.level.vertical then self:hoard(view, tint) end
  lg.setShader(turfShader); lg.setColor(1, 1, 1)
  for k = k1, k2 do if self.strips[k] then lg.draw(self.strips[k]) end end
  if #geo.wavy > 0 then self:wavy(geo.ground, false, view) end
  lg.setStencilTest()
  if geo.ceiling then
    lg.stencil(function() curtains(geo.ceiling, view, min(view.y1 - 60, geo.top - 2000)) end, "invert", 0)
    fill(vx, vy, vw, vh, 640)
    lg.setShader(turfShader)
    for k = k1, k2 do if self.roof[k] then lg.draw(self.roof[k]) end end
    if #geo.wavy > 0 then self:wavy(geo.ceiling, false, view, true) end
    lg.setStencilTest()
  end
  for _, q in ipairs(self.isle) do
    if q.x2 > view.x1 and q.x1 < view.x2 and q.y2 > view.y1 - 40 and q.y1 < view.y2 + 40 then
      if q.style then self:panel(q, t, tint)
      else
        lg.stencil(function()
          local p = q.poly
          for i = 2, #p - 1 do lg.polygon("fill", p[1][1], p[1][2], p[i][1], p[i][2], p[i + 1][1], p[i + 1][2]) end
        end, "invert", 0)
        fill(q.x1 - 40, q.y1 - 40, q.x2 - q.x1 + 80, q.y2 - q.y1 + 80, q.y1 - 90)
        lg.setShader(turfShader)
        if q.strip then lg.draw(q.strip) end
        if #geo.wavy > 0 then self:wavy(q.poly, true, view) end
        lg.setStencilTest()
      end
    end
  end
  lg.setShader(bladeShader); lg.setColor(1, 1, 1)
  bladeShader:send("tint", tint); bladeShader:send("time", t); bladeShader:send("wind", wind or 0)
  for k = k1, k2 do if self.blades[k] then lg.draw(self.blades[k]) end end
  for _, q in ipairs(self.isle) do if q.blades and q.x2 > view.x1 and q.x1 < view.x2 then lg.draw(q.blades) end end
  lg.setShader()
end

function R:ready(t, tint)
  local e, s = U.hex(self.pal.edge), U.hex(self.pal.turf[2])
  turfShader:send("tint", tint); turfShader:send("edge", { e[1], e[2], e[3] }); turfShader:send("stripe", { s[1], s[2], s[3] })
  turfShader:send("time", t); turfShader:send("lush", self.lush and 1 or 0); turfShader:send("built", self.pal.built and 1 or 0)
end

function R:wavy(pts, closed, view, inverse)                          -- rippling cloth moves, so its strip is cut afresh every frame
  local live = {}
  stripVerts(live, pts, closed, self.pal, function(a, b, wavy) return wavy and max(a[1], b[1]) > view.x1 - 30 and min(a[1], b[1]) < view.x2 + 30 end, inverse)
  if #live == 0 then return end
  local m = self.wavyMesh
  if not m or m:getVertexCount() < #live then m = lg.newMesh(vfmt, max(1200, #live * 2), "triangles", "stream"); self.wavyMesh = m end
  m:setVertices(live); m:setDrawRange(1, #live)
  lg.draw(m)
end

-- Tropicália's painted boards and the Spire's bolted-on holds.
function R:panel(q, t, tint)
  local s, p = q.style, q.poly
  local c = U.hex(s.color)
  local function set(col, a) lg.setColor(col[1] * tint[1], col[2] * tint[2], col[3] * tint[3], a or 1) end
  local flat = {}
  for _, v in ipairs(p) do flat[#flat + 1] = v[1]; flat[#flat + 1] = v[2] end
  lg.setShader()
  local function body(ox, oy)
    lg.push(); lg.translate(ox, oy)
    if love.math.isConvex(flat) then lg.polygon("fill", flat) else for _, tri in ipairs(q.tris or {}) do lg.polygon("fill", tri) end end
    lg.pop()
  end
  if not q.tris and not love.math.isConvex(flat) then local ok, r = pcall(love.math.triangulate, flat); q.tris = ok and r or {} end
  local cx = (q.x1 + q.x2) / 2
  if s.hang then
    set(U.hex("#3a2a20"), 0.5); lg.setLineWidth(1)
    lg.line(q.x1 + 14, (q.y1 + q.y2) / 2, cx, q.y1 - 260); lg.line(q.x2 - 14, (q.y1 + q.y2) / 2, cx, q.y1 - 260); lg.line(cx, q.y1 - 260, cx, q.y1 - 900)
  end
  set({ 0.1, 0.06, 0.05 }, 0.2); body(6, 8)
  set(U.shade(c, -0.3)); body(0, 3)
  set(c); body(0, 0)
  for i = 1, #p do
    local a, b = p[i], p[i % #p + 1]
    local dx, dy = b[1] - a[1], b[2] - a[2]
    local l = sqrt(dx * dx + dy * dy)
    if l > 1 then
      local light = -(dy / l * -0.35 + -dx / l * -0.94) * -1
      if s.rubber and dx > 0 then
        set(U.hex("#fff4e0")); lg.setLineWidth(3)
        for k = 0, floor(l / 14) - 1 do local u = (k + 0.5) * 14 / l; lg.circle("fill", a[1] + dx * u, a[2] + dy * u + 6, 2.2) end
      end
      set(U.shade(c, light > 0 and light * 0.45 or light * 0.35)); lg.setLineWidth(3.4)
      lg.line(a[1], a[2], b[1], b[2])
    end
  end
  if s.hold then
    set(U.shade(c, 0.28), 0.8); lg.ellipse("fill", cx - (q.x2 - q.x1) * 0.16, q.y1 + (q.y2 - q.y1) * 0.4, (q.x2 - q.x1) * 0.14, 5)
    if not s.summit then
      set(U.shade(c, -0.45)); lg.circle("fill", cx, (q.y1 + q.y2) / 2 + 5, 7); set(U.hex("#d8cfb8")); lg.circle("fill", cx, (q.y1 + q.y2) / 2 + 5, 4.4)
      set(U.shade(c, -0.6)); lg.setLineWidth(1.6); lg.line(cx - 2.6, (q.y1 + q.y2) / 2 + 5, cx + 2.6, (q.y1 + q.y2) / 2 + 5)
    end
  end
end

return R
