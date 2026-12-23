-- Thirty-odd things worth a star. Each is either a threshold on one number or a test run when
-- something happens; both read the record this module keeps of the shot in flight.
local Save = require("src.save")
local B = require("src.balls")
local U = require("src.util")
local A = {}

local function clean(c) return c.slams == 0 and c.flaps == 0 end
A.list = {
  { id = "first-sink", name = "Hole in Done", desc = "Sink your very first hole.", on = "sink", stars = 1, check = function() return true end },
  { id = "hole-in-one", name = "Hole in One", desc = "Sink any hole in a single hit.", on = "sink", stars = 3, check = function(c) return c.strokes == 1 end },
  { id = "better-hole-in-one", name = "Better Hole in One", desc = "Sink hole 5 or later in a single hit.", on = "sink", stars = 5, check = function(c) return c.strokes == 1 and c.hole >= 5 end },
  { id = "best-hole-in-one", name = "Best Hole in One", desc = "Sink hole 17 in a single hit.", on = "sink", stars = 10, check = function(c) return c.strokes == 1 and c.hole >= 17 end },
  { id = "first-course", name = "Course Cleared", desc = "Finish a course. The Cube moves into your cabinet.", on = "finish", stars = 5, check = function() return true end },

  { id = "drive-150", name = "Fair Distance", desc = "Hit the ball 300 yards in a single shot.", on = "rest", stars = 1, drive = 3000 },
  { id = "drive-400", name = "Long Drive", desc = "Hit the ball 600 yards in a single shot.", on = "rest", stars = 2, drive = 6000 },
  { id = "drive-800", name = "Mighty Drive", desc = "Hit the ball 1,000 yards in a single shot.", on = "rest", stars = 4, drive = 10000 },
  { id = "drive-1500", name = "Remarkable Drive", desc = "Hit the ball 1,500 yards in a single shot.", on = "rest", stars = 8, drive = 15000 },
  { id = "drive-2500", name = "Legendary Drive", desc = "Hit the ball 2,500 yards in a single shot.", on = "rest", stars = 15, drive = 25000 },
  { id = "drive-40000", name = "To the Moon", desc = "Hit the ball 4,000 yards in a single shot.", on = "rest", stars = 25, drive = 40000 },

  { id = "triple-bumper", name = "Pin Ball", desc = "Bounce off three different bumpers in one shot.", on = "bumper", stars = 5, check = function(c) return c.shot.bumperKinds >= 3 end },
  { id = "pinball-wizard", name = "Pinball Wizard", desc = "Bounce off five different bumpers in one shot.", on = "bumper", stars = 10, check = function(c) return c.shot.bumperKinds >= 5 end },

  { id = "there-and-back", name = "Trick Shot", desc = "Bounce off the back wall, then sink hole 1.", on = "sink", stars = 8, check = function(c) return c.hole == 1 and c.shot.back > 0 end },
  { id = "wall-to-wall", name = "Wall to Wall", desc = "Touch the back wall and the far wall in a single shot.", on = "rest", stars = 6, check = function(c) return c.shot.back > 0 and c.shot.far > 0 end },
  { id = "long-way-round", name = "The Long Way Round", desc = "Sink a hole on a shot that reached the far wall.", on = "sink", stars = 5, check = function(c) return c.shot.far > 0 end },

  { id = "head-in-clouds", name = "Head in the Clouds", desc = "Bonk off a cloud high in the sky.", on = "cloud", stars = 1, check = function() return true end },
  { id = "cloud-surfer", name = "Cloud Surfer", desc = "Bounce off three clouds in a single shot.", on = "cloud", stars = 6, check = function(c) return c.shot.clouds >= 3 end },
  { id = "out-of-the-clouds", name = "Out of the Clouds", desc = "Hit a cloud, then fall straight into water. Earns the Beach Ball.", on = "water", stars = 8, check = function(c) return c.last == "cloud" end },

  { id = "birdie-hunter", name = "Birdie Hunter", desc = "Strike the birdie out of the sky.", on = "birdie", stars = 5, check = function() return true end },
  { id = "eagle-eye", name = "Eagle Eye", desc = "Hit the birdie and sink the hole on the same shot.", on = "sink", stars = 10, check = function(c) return c.shot.birdies > 0 end },

  { id = "slam-dunk", name = "Slam Dunk", desc = "Slam the ball down and sink it on the same shot.", on = "sink", stars = 4, check = function(c) return c.shot.slams > 0 end },
  { id = "spike-serve", name = "Spike Serve", desc = "Super slam directly into a bumper.", on = "bumper", stars = 8, check = function(c) return c.ticks - c.shot.superAt < 90 end },
  { id = "aviator", name = "Aviator", desc = "Flap three or more times in a single shot.", on = "rest", stars = 4, check = function(c) return c.shot.flaps >= 3 end },
  { id = "demolition-man", name = "Demolition Man", desc = "Launch a demolition missile.", on = "launch", stars = 3, check = function(c) return c.arg == "missile" end },

  { id = "hot-stuff", name = "Hot Stuff", desc = "Plunge the ball into lava. Ouch.", on = "lava", stars = 2, check = function() return true end },
  { id = "comeback-kid", name = "Comeback Kid", desc = "Lose the ball, then sink your very next shot.", on = "sink", stars = 8, check = function(c) return c.lostLast end },
  { id = "sky-high", name = "Sky High", desc = "Soar at least 150 yards above where you hit from.", on = "rest", stars = 5, check = function(c) return c.shot.peak >= 1500 end },
  { id = "figure-skater", name = "Figure Skater", desc = "Bounce off ice three times in a single shot.", on = "rest", stars = 4, check = function(c) return c.shot.ice >= 3 end },
  { id = "warp-speed", name = "Warp Speed", desc = "Get the ball past 1,000 miles an hour.", on = "rest", stars = 6, check = function(c) return c.shot.speed >= 50 end },

  { id = "the-purist", name = "The Purist", desc = "Sink hole 8 on the Classic without buying a slam or a flap.", on = "sink", stars = 12, check = function(c) return c.course == "classic" and c.hole == 8 and clean(c.bought) end },
  { id = "featherweight", name = "Featherweight", desc = "Finish a course without buying a slam or a flap.", on = "finish", stars = 15, check = function(c) return clean(c.bought) end },
  { id = "minimalist", name = "Minimalist", desc = "Finish a course having bought ten things or fewer.", on = "finish", stars = 20, check = function(c) return c.bought.total <= 10 end },
  { id = "thinking-outside-box", name = "Thinking Outside the Box", desc = "Finish the Classic with The Cube.", on = "finish", stars = 15, check = function(c) return c.course == "classic" and B.selected().id == "cube" end },
  { id = "stud-book", name = "Pedigree", desc = "Breed a ball and give it a home.", on = "bred", stars = 3, check = function() return true end },
}
A.by, A.total = {}, 0
for _, a in ipairs(A.list) do
  A.by[a.id] = a
  A.total = A.total + a.stars
  if a.drive then a.check = function(c) return c.shot.dist >= a.drive end end
end

function A.earned(id) return Save.data.achievements[id] and true or false end
function A.count() local n = 0; for _, a in ipairs(A.list) do if A.earned(a.id) then n = n + 1 end end return n end

A.toasts = {}
local function award(a)
  Save.data.achievements[a.id] = true
  Save.data.stars = Save.data.stars + a.stars
  A.toasts[#A.toasts + 1] = a
  if a.id == "first-course" then Save.data.balls.cube = true end
  if a.id == "out-of-the-clouds" then Save.data.balls.beach = true end
  Save.write()
end
local function run(on, c)
  for _, a in ipairs(A.list) do
    if a.on == on and not A.earned(a.id) and a.check(c) then award(a) end
  end
end
A.fire = run

local function freshShot(b)
  return { x = b.x, y = b.y, back = 0, far = 0, clouds = 0, birdies = 0, slams = 0, flaps = 0, superAt = -999, bumpers = {}, bumperKinds = 0,
    ice = 0, peak = 0, speed = 0, dist = 0 }
end

-- Listens to a world on behalf of a session (which supplies course id, purchases, stroke count).
function A.watch(session)
  local w = session.world
  local c = { shot = freshShot(w.ball), course = session.course.id, bought = session.bought, lostLast = false, wasLost = false }
  session.record = c
  local on = not session.unranked
  local function go(e) if on then run(e, c) end end
  w:on(function(e, a, b)
    c.ticks, c.arg, c.last = w.ticks, a, w.shotSolid
    local s = c.shot
    if e == "shot" then
      c.shot = freshShot(w.ball)
      c.lostLast, c.wasLost = c.wasLost, false
    elseif e == "edge" then s[a] = s[a] + 1
    elseif e == "cloud" then s.clouds = s.clouds + 1; go("cloud")
    elseif e == "bumper" then
      if not s.bumpers[a] then s.bumpers[a] = true; s.bumperKinds = s.bumperKinds + 1 end
      go("bumper")
    elseif e == "birdie" then s.birdies = s.birdies + 1; go("birdie")
    elseif e == "slam" then s.slams = s.slams + 1
    elseif e == "superSlam" then s.slams = s.slams + 1; s.superAt = w.ticks
    elseif e == "flap" then s.flaps = s.flaps + 1
    elseif e == "bounce" and b == "bounceIce" then s.ice = s.ice + 1
    elseif e == "water" or e == "lava" then go(e); c.wasLost = true
    elseif e == "void" or e == "lost" or e == "vaporise" or e == "explosion" and b == "hotbox" then c.wasLost = true
    elseif e == "launch" then go("launch")
    elseif e == "rest" then go("rest")
    elseif e == "sink" then c.hole, c.strokes = a.i, session.strokes; go("rest"); go("sink")
    end
  end)
end

function A.sample(session)
  local s, b = session.record.shot, session.world.ball
  if b.resting then return end
  s.peak = math.max(s.peak, s.y - b.y)
  s.speed = math.max(s.speed, U.len(b.vx, b.vy))
  s.dist = math.max(s.dist, math.abs(b.x - s.x))
end

return A
