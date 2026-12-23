-- Playing a course.
local G = require("src.gfx")
local U = require("src.util")
local T = require("src.tuning")
local UI = require("src.ui")
local H = require("src.hud")
local M = require("src.sheet")
local B = require("src.balls")
local Session = require("src.session")
local Save = require("src.save")
local Sfx = require("src.sfx")
local Scene = require("src.render.scene")
local Ball = require("src.render.ballart")
local lg = love.graphics
local S = { vignette = 0.2 }

local ses, scene, args, aim, pan, sheet, sheetK, wait, money, frac, paused, settings, keyAim, note
local function App() return require("src.app") end

function S.enter(a)
  args = a
  local ok, r = pcall(Session.new, a.course, a.course.seed, a.run)
  if not ok and a.run then print("Couldn't resume: " .. tostring(r)); r = Session.new(a.course, a.course.seed) elseif not ok then error(r) end
  ses = r
  S.session = ses
  scene = Scene.new(ses.world, a.course.palette)
  scene.day = 0.06 + love.math.random() * 0.3
  S.scene = scene
  if a.ball then S.setBall(a.ball) end
  aim, pan, sheet, sheetK, wait, money, frac, paused, settings, keyAim = nil, nil, nil, 0, 0, ses.money, 0, nil, nil, nil
  M.fact = M.newFact()
  local w = ses.world
  scene.cam.x, scene.cam.y = w.ball.x + 200, w.ball.y - 100
  if ses.result then sheet, sheetK = "round", 0 end
  w:on(function(e, x)
    local h = Save.data.hints
    if e == "shot" then h.aim = (h.aim or 0) + 1 elseif e == "slam" or e == "flap" or e == "superSlam" or e == "superFlap" then h[e] = (h[e] or 0) + 1 end
  end)
end
function S.leave()
  Save.write()
  ses, scene, S.session, S.scene = nil, nil, nil, nil
end

function S.setBall(def)
  local b = ses.world.ball
  b.y = b.y + b.r - def.radius
  b.def, b.r = def, def.radius
  S.rangeBall = def
end

local function cycleBall(d)
  local all = B.all()
  local at = 1
  for i, b in ipairs(all) do if b == ses.world.ball.def then at = i end end
  S.setBall(all[(at - 1 + d) % #all + 1])
  Sfx.play("click")
end

local function canAim() local w = ses.world; return w.ball.resting and w.state == "play" and not w.vehicle and not ses.result and not sheet and not paused and (w.kit.shots > 0 or ses.endless) end

-- ── Clock ───────────────────────────────────────────────────────────
local function step()
  scene:before()
  ses:update()
  scene:tick()
end
function S.tick()
  if paused or not ses then return end
  local w = ses.world
  w.slow = U.approach(w.slow, w.slowTarget or 1, 0.12)
  if w.slow > 0.99 then w.slow = 1 end
  frac = frac + w.slow * (S.fast and not w.ball.resting and not w.vehicle and 3 or 1)
  while frac >= 1 do frac = frac - 1; step() end
  -- aiming by stick or keys
  local sx, sy = App().stick()
  if canAim() and (sx ~= 0 or sy ~= 0) then
    local reach = T.maxDrag * (1 + w.kit.drive * T.driveStep * w:stat("driveStr"))
    aim = { dx = -sx * reach, dy = -sy * reach, stick = true }
  elseif aim and aim.stick and (sx == 0 and sy == 0) then aim = nil end
  if keyAim and canAim() then
    local k = love.keyboard.isDown
    local fine = k("lshift", "rshift") and 0.25 or 1
    if k("left") then keyAim.a = keyAim.a - 0.025 * fine end
    if k("right") then keyAim.a = keyAim.a + 0.025 * fine end
    local reach = T.maxDrag * (1 + w.kit.drive * T.driveStep * w:stat("driveStr"))
    if k("up") then keyAim.p = math.min(reach, keyAim.p + reach * 0.015 * fine) end
    if k("down") then keyAim.p = math.max(12, keyAim.p - reach * 0.015 * fine) end
    aim = { dx = math.cos(keyAim.a) * keyAim.p, dy = math.sin(keyAim.a) * keyAim.p, keys = true }
  end
  if aim and not canAim() then aim = nil end
  scene.aim = aim
  if w.vehicle then
    local k = love.keyboard.isDown
    local st = w.steer
    st.left, st.right, st.boost = k("left", "a") or sx < -0.3, k("right", "d") or sx > 0.3, k("up", "w", "space", "z", "x") or love.mouse.isDown(1) or S.padBoost or false
  end
  if ses.result and not sheet then
    wait = wait + 1
    if wait > (ses.result.finished and 90 or 34) then
      sheet, sheetK, wait = ses.result.finished and not ses.unranked and "finish" or ses.result.finished and "finish" or "round", 0, 0
      M.fact = M.newFact()
      Sfx.play(sheet == "finish" and "victory" or ses.result.total > 1 and "reward" or "page", 0.8)
    end
  end
  if S.fast and w.ball.resting then S.fast = false end
end

local function shoot()
  if aim and ses.world:shoot(aim.dx, aim.dy) then aim, keyAim = nil, nil end
  scene.aim = nil
end
local function nextRound()
  if not sheet or sheet ~= "round" then return end
  sheet = nil
  if ses.result.kind == "back" then ses.result = nil else ses:teeOff() end
  scene.trail, wait = {}, 0
  local w = ses.world
  if math.abs(scene.cam.x - w.ball.x) > 2600 then scene.cam.x = w.ball.x + 900 end
end

local function act(what)
  if what == "next" then nextRound()
  elseif what == "resume" then paused = nil
  elseif what == "walk" then paused = nil; ses:giveUp()
  elseif what == "restart" then
    if ses.confirm then Save.data.runs[args.course.id] = nil; App().go("play", { course = args.course, back = args.back, backArgs = args.backArgs }) else ses.confirm = true end
  elseif what == "settings" then settings = true
  elseif what == "home" then App().go(args.back or "club", args.backArgs or {})
  elseif what == "again" then App().go("play", { course = args.course, back = args.back, backArgs = args.backArgs }) end
end

-- ── Hands ───────────────────────────────────────────────────────────
local function overHud(x, y) return not ses.endless and x < 200 and y > G.h - 160 and ses.world.ball.resting and (ses.cargo.missile > 0 or ses.cargo.glider > 0) or ses.endless and (x < 200 and y > G.h - 160 or x < 300 and y < 170) or x > G.w - 70 and y < 150 and y > 90 end
function S.mousepressed(x, y, b)
  if sheet or paused then return false end
  local w = ses.world
  if b == 1 then
    if canAim() then
      if overHud(x, y) then return false end
      aim, keyAim = { sx = x, sy = y, dx = 0, dy = 0, mouse = true }, nil
      Sfx.play("aimStart")
      return true
    elseif not w.ball.resting then w:flapPress(); return true end
  elseif b == 2 or b == 3 then
    if aim then aim, keyAim = nil, nil; scene.aim = nil
    elseif not w.ball.resting then w:slamPress()
    else pan = true end
    return true
  end
end
function S.mousereleased(x, y, b)
  if b == 1 then
    if aim and aim.mouse then if U.len(aim.dx, aim.dy) >= 12 then shoot() else aim, scene.aim = nil, nil end end
    if ses then ses.world:flapRelease() end
  else pan = nil; if ses then ses.world:slamRelease() end end
end
function S.mousemoved(x, y, dx, dy)
  if aim and aim.mouse then aim.dx, aim.dy = aim.sx - x, aim.sy - y; if U.len(aim.dx, aim.dy) > 6 then scene.aim = aim end end
  if pan then scene.cam.panX, scene.cam.panY = scene.cam.panX - dx / scene.cam.z * 1.6, scene.cam.panY - dy / scene.cam.z * 1.2 end
end
function S.wheel(y) if not sheet and not paused and ses.world.ball.resting then scene.cam.panX = scene.cam.panX - y * 160 end end

function S.key(k)
  if settings then if k == "escape" then settings = nil; Save.write(); return true end return false end
  if k == "escape" then
    if aim then aim, keyAim, scene.aim = nil, nil, nil; return true end
    if sheet == "finish" then act("home") else paused = not paused and {} or nil; ses.confirm = nil end
    return true
  end
  if paused then return false end
  if sheet == "round" then
    if k == "space" then nextRound(); return true end
    for _, it in ipairs(Session.stock) do if it.key == k then M.buy(ses, it); return true end end
    return false
  elseif sheet then return false end
  local w = ses.world
  if k == "z" then w:slamPress(); return true
  elseif k == "x" then w:flapPress(); return true
  elseif k == "m" then ses:launch("missile"); return true
  elseif k == "g" then ses:launch("glider"); return true
  elseif k == "f" or k == "lshift" and not w.ball.resting then S.fast = true; return true
  elseif ses.endless and (k == "[" or k == "]") then if w.ball.resting then cycleBall(k == "]" and 1 or -1) end return true
  elseif canAim() and (k == "left" or k == "right" or k == "up" or k == "down") then
    keyAim = keyAim or { a = -0.8, p = T.maxDrag * 0.6 }
    return true
  elseif (k == "space" or k == "return") and aim and not aim.mouse then shoot(); return true end
  return k ~= "return"
end
function S.keyup(k)
  if not ses then return end
  if k == "z" then ses.world:slamRelease() elseif k == "x" then ses.world:flapRelease() elseif k == "f" or k == "lshift" then S.fast = false end
end
function S.pad(b, down)
  if sheet or paused or settings then if b == "x" and down and sheet == "round" then nextRound(); return true end return false end
  local w = ses.world
  if b == "a" then
    if w.vehicle then S.padBoost = down
    elseif down then if aim then shoot() else w:flapPress() end else w:flapRelease() end
    return true
  elseif b == "x" or b == "b" then if down then w:slamPress() else w:slamRelease() end return true
  elseif b == "y" and down then if not ses:launch("glider") then ses:launch("missile") end return true
  elseif b == "rightshoulder" then S.fast = down; return true end
end

-- ── Drawing ─────────────────────────────────────────────────────────
local function hint()
  local h, w = Save.data.hints, ses.world
  local air = not w.ball.resting and w.state == "play" and not w.vehicle
  if w.vehicle then return w.vehicle.dead and "" or "steer with the arrows, hold up to go faster" end
  if canAim() and (h.aim or 0) < 2 then return aim and "further is harder. let go to hit" or "press anywhere, pull back, let go" end
  if air and w.kit.slamsLeft > 0 and (h.slam or 0) < 2 and w.ball.vy > 0 then return "Z (or right-click) slams the ball at the ground" end
  if air and w.kit.flapsLeft > 0 and (h.flap or 0) < 2 and (h.slam or 0) > 0 then return "X (or click) flaps" end
  if air and ses.lv.flaps > 0 and w.kit.flapsLeft > 0 and (h.flap or 0) < 2 then return "X (or click) flaps" end
  if air and ses.lv.superSlam > 0 and (h.superSlam or 0) < 1 then return "hold Z to hang there and wind up" end
  if air and ses.lv.superFlap > 0 and (h.superFlap or 0) < 1 then return "hold X to fly" end
  if canAim() and (ses.cargo.glider > 0 or ses.cargo.missile > 0) and not ses.endless and (h.launch or 0) < 1 and ses.strokes == 0 then return "launch it from the tee, before you hit" end
end

function S.draw(dt, alpha)
  local w = ses.world
  local slow = w.slow < 1 and frac or alpha
  if paused then slow, dt = 1, 0 end
  scene:draw(slow, dt, ses)
  dt = love.timer.getDelta()
  money = math.abs(ses.money - money) < 0.6 and ses.money or U.approach(money, ses.money, 0.12, dt)

  if not sheet then
    UI.muted = UI.muted or paused ~= nil
    H.bag(ses); H.purse(ses, money); H.next(ses); H.strip(ses); H.ladder(ses)
    local k = H.cargo(ses)
    if k then Save.data.hints.launch = 1; ses:launch(k) end
    if ses.endless then
      local b = w.ball.def
      G.card(G.w - 266, 14, 250, 62, { r = 4, inset = 4, blur = 10, shadow = 0.28 })
      Ball.draw(b, G.w - 230, 45, 13, {})
      G.text(b.name, G.w - 206, 27, "title", 17, G.c.ink); G.text("[ and ] to swap", G.w - 206, 48, "italic", 12.5, G.c.soft)
    end
    if UI.iconButton("menu", "cross", G.w - 36, 112, 15, { alpha = 0.85, skip = true }) then paused = {} end
    note = hint()
    if note and note ~= "" then
      G.text(note, G.w / 2 + 1.5, G.h - 92 + 1.5, "pencil", 28, "#14261b", { align = "center", alpha = 0.7 }); G.text(note, G.w / 2, G.h - 92, "pencil", 28, "#fffaf0", { align = "center" })
    end
    if aim and aim.share then
      local mx, my = scene:toScreen(w.ball.x, w.ball.y)
      local s = math.floor(aim.share * 100 + 0.5) .. "%"
      G.text(s, mx + 1.5, my + 27.5, "caps", 16, "#14261b", { align = "center", alpha = 0.7 }); G.text(s, mx, my + 26, "caps", 16, U.mix(U.hex("#fffaf0"), U.hex("#ffb04c"), aim.over or 0), { align = "center" })
    end
    if S.fast and not w.ball.resting then G.icon("arrow", G.w / 2 - 8, 78, 9, "#fffaf0", 0.9); G.icon("arrow", G.w / 2 + 6, 78, 9, "#fffaf0", 0.9) end
    UI.muted = false
  else
    sheetK = math.min(1, sheetK + dt * 3.2)
    G.set("#0f1d15", 0.42 * sheetK); lg.rectangle("fill", 0, 0, G.w, G.h)
    local q = 1 - (1 - sheetK) ^ 3
    UI.muted = UI.muted or paused ~= nil or sheetK < 0.6
    act(sheet == "finish" and M.finish(ses, q, dt) or sheet == "round" and M.round(ses, q, dt) or nil)
    UI.muted = false
  end
  if paused then
    paused.k = math.min(1, (paused.k or 0) + dt * 6)
    G.set("#0f1d15", 0.45 * paused.k); lg.rectangle("fill", 0, 0, G.w, G.h)
    if settings then
      if require("src.screens.settings").panel(dt) then settings = nil; Save.write() end
    else act(M.pause(ses, U.smooth(paused.k), dt, args.back)) end
  end
end

return S
