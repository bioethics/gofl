-- Every number that decides how the ball feels. Distances in px, time in 1/60 s ticks.
-- 10 px = 1 yard as far as anyone in the clubhouse is concerned.
local T = {
  yard = 10,

  gravity = 0.35, airDrag = 0.994, stopFloor = 0.5, rollDec = 0.018,
  ceilingY = -200, ceilingPull = 0.0032,          -- gentle lid on the sky

  power = 0.13, maxDrag = 200,                     -- slingshot: launch speed = drag × power
  driveStep = 0.20, driveCone = 2.2,               -- per Drive level: extra reach, extra wobble (deg)

  slam = 25.5, slamKeepX = 1.1, slamMinHeight = 20, slamCooldown = 52, slamBuffer = 9,
  superSlamHold = 15, superSlamFrames = 15,        -- hold to charge; frames per level
  flap = 7.5, flapFwd = 0.15, flapCooldown = 24,
  superFlapHold = 22, superFlapLift = 0.45, superFlapMaxVy = 5, superFlapBoost = 0.08,
  superFlapBase = 90, superFlapPerLevel = 60,

  -- surface code → how it bounces, how it rolls, and the steepest slope (sine) a ball will sit on.
  -- The original parked the ball on anything under 40°, so it froze halfway up hills. Now it rolls
  -- back down anything steeper than ~22°, and long grass is what holds it on a slope.
  surfaces = {
    [0] = { name = "Turf",      bounce = 0.45, drag = 0.978, rest = 0.38, sound = "bounce" },
    [1] = { name = "Rough",     bounce = 0.25, drag = 0.88,  rest = 1.0,  sound = "bounceSoft" },
    [2] = { name = "Ice",       bounce = 0.5,  drag = 0.998, rest = 0.087, sound = "bounceIce" },
    [3] = { name = "Repulsor",  bounce = 0.45, drag = 0.978, rest = 0.38, sound = "bounce" },
    [4] = { name = "Fan",       bounce = 0.45, drag = 0.978, rest = 0.38, sound = "bounce" },
    [5] = { name = "Death",     bounce = 0.45, drag = 0.978, rest = 0.38, sound = "bounce" },
    [6] = { name = "Flux",      bounce = 0.45, drag = 0.978, rest = 0.64, sound = "bounce", amp = 10, wave = 64,  speed = 110 },
    [7] = { name = "Pulse",     bounce = 0.45, drag = 0.978, rest = 0.64, sound = "bounce", amp = 15, wave = 132, speed = 64 },
    [8] = { name = "Surge",     bounce = 0.45, drag = 0.978, rest = 0.64, sound = "bounce", amp = 35, wave = 250, speed = 33 },
    [9] = { name = "Rubber",    bounce = 0.85, drag = 0.965, rest = 0.38, sound = "bumper" },
  },

  repulsorField = 200, repulsorLift = 0.55, repulsorTicks = 180,
  fanRange = 280, fanStrength = 0.65, fanTicks = 150, wind_down = 60,

  greenHalf = 80, sinkTicks = 40,                  -- level green either side of every cup
  teeX = 80, teeHalf = 44, teeRamp = 26,

  skimMin = 3.5, skimWater = 0.73, skimSand = 0.67,
  waterHold = 75, lavaHold = 60, killHold = 48,
  voidSlow = 130, voidDeath = 280, voidDrag = 0.16,

  leftWall = -200,
}
return T
