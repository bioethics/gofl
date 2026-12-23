-- The course list, and the inks each one is printed in.
local U = require("src.util")
local Gen = require("src.gen")
local C = { list = {}, by = {} }

-- sky: top, middle, horizon · far: three ranges of hills, furthest first · turf: the two mown stripes
C.palettes = {
  links = { sky = { "#5f9ea6", "#b4cfb0", "#f7e6b8" }, sun = "#fff4d0", far = { "#9dbba0", "#6f9c7a", "#447a58" }, turf = { "#5ba351", "#478843" },
    edge = "#b4d67c", rough = "#2f7040", soil = { "#86603b", "#4b3423" }, ink = "#1d3326", accent = "#b8352c", scene = "links" },
  desert = { sky = { "#2f8792", "#e8cf98", "#f8b872" }, sun = "#fff2c8", far = { "#e2a06c", "#c87850", "#a05a3e" }, turf = { "#e3b66e", "#d8a85f" },
    edge = "#fae0a6", rough = "#7f8a42", soil = { "#c07f48", "#74412a" }, ink = "#4a2418", accent = "#1f7f86", scene = "mesas" },
  vault = { sky = { "#141b2b", "#24324a", "#4c627e" }, sun = "#e8d9a8", far = { "#2f3f59", "#263349", "#1c273a" }, turf = { "#4f8468", "#46785e" },
    edge = "#c9b26a", rough = "#2f5d4c", soil = { "#5a6681", "#29314a" }, ink = "#0d121d", accent = "#d1a94a", scene = "vault", dark = true, still = true },
  spire = { sky = { "#6f84c8", "#c3b4dc", "#f6d2ba" }, sun = "#fff0dc", far = { "#a9a2cc", "#8480b4", "#5f5c94" }, turf = { "#6a9478", "#5e876c" },
    edge = "#e4d3a0", rough = "#456a58", soil = { "#54507c", "#2c2a48" }, ink = "#231f3f", accent = "#c8553d", scene = "wall" },
  hills = { sky = { "#6fa9d0", "#c5dccd", "#faeec6" }, sun = "#fffbe6", far = { "#a9c4a8", "#86ad78", "#5f9150" }, turf = { "#8abd59", "#70a048" },
    edge = "#d4e68a", rough = "#4f8a3c", soil = { "#96683e", "#553823" }, ink = "#2a3d20", accent = "#c4472f", scene = "downs" },
  ponds = { sky = { "#4b8fa0", "#a3cfc0", "#eef0cc" }, sun = "#fffce8", far = { "#93bba8", "#659c85", "#3c7864" }, turf = { "#50a26c", "#3e8658" },
    edge = "#a8d98a", rough = "#2a6b4f", soil = { "#6c6340", "#37382b" }, ink = "#14342f", accent = "#d8703a", scene = "willows" },
  polarity = { sky = { "#080f22", "#162a50", "#3f6890" }, sun = "#d8ecff", far = { "#1f3a5e", "#182d4b", "#101f36" }, turf = { "#3f6e94", "#376387" },
    edge = "#8fd0ee", rough = "#27506e", soil = { "#2c3650", "#131826" }, ink = "#060b16", accent = "#e0508a", scene = "coils", dark = true, still = true, stars = true },
  mars = { sky = { "#43201f", "#a84e30", "#f2b076" }, sun = "#fff0d8", far = { "#c8704a", "#9f4c33", "#733223" }, turf = { "#cc6d47", "#bd6140" },
    edge = "#f6b482", rough = "#8a4a34", soil = { "#93422a", "#481c13" }, ink = "#2e100b", accent = "#3f8f9a", scene = "domes", still = true, stars = true },
  underground = { sky = { "#130f1a", "#231a28", "#3a2a33" }, sun = "#e8c070", far = { "#33262f", "#291f29", "#1e1720" }, turf = { "#7ba35c", "#6f9552" },
    edge = "#dcb768", rough = "#4f7a45", soil = { "#5f4c3c", "#2c211c" }, ink = "#0e0a10", accent = "#e0a040", scene = "cavern", dark = true, still = true },
  storm = { sky = { "#170d2b", "#5e2140", "#e2623a" }, sun = "#ffd9a0", far = { "#7a2f3c", "#552235", "#36182b" }, turf = { "#8f7440", "#82683a" },
    edge = "#ffa356", rough = "#5c4a2a", soil = { "#46342e", "#1a1212" }, ink = "#12080f", accent = "#ff7a3a", scene = "ruin", dark = true, still = true, stars = true },
  windward = { sky = { "#5d7f96", "#a5bcc5", "#ece8da" }, sun = "#ffffff", far = { "#a3b4ba", "#7d929b", "#5b707a" }, turf = { "#7c8f6c", "#70835f" },
    edge = "#e6eeea", rough = "#8a7347", soil = { "#6c7675", "#363f43" }, ink = "#1c262b", accent = "#c25a34", scene = "alps" },
  tropicalia = { sky = { "#ffb52e", "#ff9350", "#ff7a62" }, sun = "#fff1c0", far = { "#ffc84a", "#f2673f", "#d8406a" }, turf = { "#38b457", "#269044" },
    edge = "#c8e86a", rough = "#1c7a44", soil = { "#f3e6c2", "#dcc791" }, ink = "#231318", accent = "#2456c8", scene = "concrete", still = true },
  cartography = { sky = { "#efe6d0", "#f3ecda", "#f7f1e2" }, sun = "#d9b65a", far = { "#e3d7ba", "#d9cba8", "#cdbc94" }, turf = { "#cdbb8c", "#c3b080" },
    edge = "#2a241c", rough = "#4a4032", soil = { "#e9dfc6", "#d3c4a0" }, ink = "#2a241c", accent = "#b0402c", scene = "charts", still = true },
}

local function add(t) C.list[#C.list + 1] = t; C.by[t.id] = t end
local authored = {}
local function drawn(id) return function() authored[id] = authored[id] or require("data." .. id); return U.copy(authored[id]) end end
local function grown(id) return function(seed) return Gen.recipes[id](seed) end end

add { id = "classic", name = "Classic", group = "links", palette = "links", par = 22, super = 16, purse = 2, make = drawn("classic"), motto = "Gofl like they played it back in your parents' day" }
add { id = "desert", name = "Desert", group = "links", palette = "desert", par = 22, super = 16, purse = 2, make = drawn("desert"), motto = "Home of the famous Nodhen's Sandtrap" }
add { id = "vault", name = "The Vault", group = "links", palette = "vault", par = 14, super = 9, camps = true, make = drawn("vault"), motto = "Seventeen locked rooms. Sink a cup and start from it next time" }
add { id = "spire", name = "The Spire", group = "links", palette = "spire", par = 12, super = 6, make = grown("spire"), motto = "One wall, one hole, a long way up" }
add { id = "hills", name = "The Hills", group = "expedition", palette = "hills", par = 20, super = 15, make = grown("hills"), motto = "Seventeen holes on ground nobody has walked before" }
add { id = "ponds", name = "The Ponds", group = "expedition", palette = "ponds", par = 22, super = 16, make = grown("ponds"), motto = "Who knows what creatures lurk in the shallows?" }
add { id = "polarity", name = "Polarity", group = "expedition", palette = "polarity", par = 24, super = 18, make = grown("polarity"), motto = "Magnets and anti-magnets: what could be better?" }
add { id = "mars", name = "Mars", group = "expedition", palette = "mars", par = 24, super = 18, make = grown("mars"), motto = "Low-g gofl on the red planet" }
add { id = "underground", name = "Underground", group = "expedition", palette = "underground", par = 24, super = 18, make = grown("underground"), motto = "Gofl in the deep. Mind the ceiling" }
add { id = "storm", name = "Asteroid Storm", group = "expedition", palette = "storm", par = 24, super = 18, make = grown("storm"), motto = "Gentle hills, apocalyptic sky. Keep moving" }
add { id = "windward", name = "Windward", group = "expedition", palette = "windward", par = 26, super = 20, make = grown("windward"), motto = "Frozen crags and a shifting gale" }
add { id = "tropicalia", name = "Tropicália", group = "expedition", palette = "tropicalia", par = 24, super = 18, make = grown("tropicalia"), motto = "Swinging critters and danced capes" }
add { id = "cartography", name = "Cartographies", group = "expedition", palette = "cartography", par = 24, super = 18, make = grown("cartography"), motto = "Surveyors draft lines you can land on" }

C.range = { id = "range", name = "Driving Range", group = "range", palette = "hills", par = 1, super = 1, endless = true, unranked = true, make = drawn("range"), motto = "All the clubs, all the balls, no scorecard" }
C.by.range = C.range

function C.custom(o, seed)
  return { id = "custom", name = "Your Own Course", group = "custom", palette = o.palette, par = 24, super = 18, unranked = true, options = o,
    make = function(s) return Gen.recipes.custom(s, o) end, motto = "Laid out to your specification", seed = seed }
end
function C.fromFile(name, level, endless)
  return { id = "user:" .. name, name = level.name or name, group = "custom", palette = level.palette or "links", par = level.par or 20, super = math.max(1, (level.par or 20) - 6),
    unranked = true, endless = endless, make = function() return U.copy(level) end, motto = "From your own drawing board" }
end

return C
