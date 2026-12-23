-- The catalogue of everything that can be placed on a course.
-- shape: box (w,h) · circle (r) · poly (named outline × scale) · field (no solid body)
local D = { list = {}, by = {} }
local shapes = require("data.shapes")

local function def(id, name, group, t)
  t.id, t.name, t.group = id, name, group
  if t.poly then t.verts = shapes[t.poly] end
  D.list[#D.list + 1] = t
  D.by[id] = t
end

-- Fairway furniture
def("block", "Topiary",       "Course", { shape = "box", w = 80, h = 80, bounce = 0.55, drag = 0.97 })
def("plank", "Plank",         "Course", { shape = "box", w = 120, h = 20, bounce = 0.55, drag = 0.97 })
def("wall", "Brick wall",     "Course", { shape = "box", w = 20, h = 80, bounce = 0.55, drag = 0.97 })
def("tower", "Stone plinth",  "Course", { shape = "box", w = 60, h = 120, bounce = 0.4, drag = 0.97 })
def("sandbox", "Sandstone",   "Course", { shape = "box", w = 300, h = 80, bounce = 0.3, drag = 0.7 })
def("ice-shelf", "Ice shelf", "Course", { shape = "box", w = 200, h = 10, bounce = 0.5, drag = 0.998, rest = 0.087 })
def("glass", "Glass pane",    "Course", { shape = "box", w = 10, h = 140, bounce = 0.7, drag = 0.99, glass = 7, keep = 0.82 })
def("girder", "Girder",       "Course", { shape = "box", w = 400, h = 20, bounce = 0.45, drag = 0.978 })
def("ruins-big", "Ruin",      "Course", { shape = "poly", poly = "ruins-big", bounce = 0.35, drag = 0.96, rock = "sandstone" })
def("ruins-column", "Column", "Course", { shape = "poly", poly = "ruins-column", bounce = 0.35, drag = 0.96, rock = "sandstone" })

-- Things that move, spin or fling
def("bumper", "Bumper",       "Lively", { shape = "circle", r = 20, bounce = 1.5, drag = 1, bumper = true })
def("bounce-pad", "Springboard", "Lively", { shape = "box", w = 180, h = 20, bounce = 2.2, drag = 0.99 })
def("mover", "Travelling plank", "Lively", { shape = "box", w = 100, h = 10, bounce = 0.7, drag = 0.97, move = { angle = 0, dist = 180, speed = 1.8 } })
def("spinner", "Spinner",     "Lively", { shape = "box", w = 80, h = 10, bounce = 0.6, drag = 0.98, spin = 0.03 })
def("windmill", "Windmill",   "Lively", { shape = "poly", poly = "windmill", bounce = 0.55, drag = 0.97, spin = 0.02 })
def("orbiter", "Orbiter",     "Lively", { shape = "circle", r = 20, bounce = 0.8, drag = 0.97, move = { orbit = true, dist = 90, speed = 0.025 } })
def("fan-cube", "Fan",        "Lively", { shape = "box", w = 60, h = 60, bounce = 0.5, drag = 0.97, fan = 0.7, reach = 250 })
def("tteia", "Ttéia net",     "Lively", { shape = "field", w = 220, h = 40, net = true, threads = 7 })
def("magnet", "Magnet",       "Lively", { shape = "circle", r = 20, bounce = 0.4, drag = 0.98, mag = 0.5, field = 300 / 18 })
def("anti-magnet", "Repeller","Lively", { shape = "circle", r = 20, bounce = 0.4, drag = 0.98, mag = -2, field = 200 / 18 })
def("portal", "Portal",       "Lively", { shape = "field", r = 35, portal = true })
def("compass", "Compass rose","Lively", { shape = "field", r = 25, compass = true })
def("slowzone", "Slow air",   "Lively", { shape = "field", w = 160, h = 120, slow = 0.35 })

-- Trouble
def("killbox", "Hot box",     "Trouble", { shape = "field", w = 70, h = 70, kill = true })
def("turret", "Turret",       "Trouble", { shape = "field", r = 24, turret = true })
def("watcher", "Watcher",     "Trouble", { shape = "field", r = 22, critter = { catch = 17, range = 300, walk = 0.85, chase = 3.1, sightX = 300, sightUp = 280, lead = 11, fix = 100, leash = 850, step = 80, jump = 6.4 }, iris = "#1f9e93" })
def("lurker", "Lurker",       "Trouble", { shape = "field", r = 34, critter = { still = true, catch = 27, range = 0, walk = 0, chase = 2.3, sightX = 380, sightUp = 360, lead = 16, fix = 150, leash = 1150, step = 110, jump = 6.6 }, iris = "#6a45c8" })
def("skitter", "Skitter",     "Trouble", { shape = "field", r = 14, critter = { catch = 11, range = 405, walk = 1.25, chase = 4.4, sightX = 250, sightUp = 230, lead = 8, fix = 70, leash = 700, step = 60, jump = 7.2 }, iris = "#e07a1e" })

-- Rocks
def("mars-1", "Boulder",      "Rocks", { shape = "poly", poly = "mars-1", bounce = 0.55, drag = 0.97, rock = "ground" })
def("mars-2", "Boulder, squat", "Rocks", { shape = "poly", poly = "mars-2", bounce = 0.55, drag = 0.97, rock = "ground" })
def("mars-3", "Boulder, tall", "Rocks", { shape = "poly", poly = "mars-3", bounce = 0.55, drag = 0.97, rock = "ground" })
def("asteroid-1", "Floating rock", "Rocks", { shape = "poly", poly = "asteroid-1", bounce = 0.55, drag = 0.97, spin = -0.002, rock = "ground" })
def("asteroid-2", "Floating rock, long", "Rocks", { shape = "poly", poly = "asteroid-2", bounce = 0.55, drag = 0.97, spin = -0.002, rock = "ground" })
def("asteroid-3", "Floating rock, wide", "Rocks", { shape = "poly", poly = "asteroid-3", bounce = 0.55, drag = 0.97, spin = 0.002, rock = "ground" })
def("meteor", "Meteorite",    "Rocks", { shape = "poly", poly = "meteor", bounce = 0.42, drag = 0.9, rock = "meteor" })
def("stalactite", "Dripping fang", "Rocks", { shape = "poly", poly = "stalactite", bounce = 0.4, drag = 0.97, rock = "ground", drip = true })
def("stalactite-l", "Dripping fang, long", "Rocks", { shape = "poly", poly = "stalactite-l", bounce = 0.4, drag = 0.97, rock = "ground", drip = true })
def("stalactite-dry", "Stalactite", "Rocks", { shape = "poly", poly = "stalactite-dry", bounce = 0.4, drag = 0.97, rock = "ground" })
def("stalactite-dry-l", "Stalactite, long", "Rocks", { shape = "poly", poly = "stalactite-dry-l", bounce = 0.4, drag = 0.97, rock = "ground" })

return D
