-- The clubhouse caretaker: which screen is up, moving between them, input, toasts.
local G = require("src.gfx")
local U = require("src.util")
local UI = require("src.ui")
local Save = require("src.save")
local Sfx = require("src.sfx")
local A = require("src.achievements")
local Scene = require("src.render.scene")
local Ball = require("src.render.ballart")
local lg = love.graphics
local App = { iris = 1, t = 0, toast = nil }
local TICK = 1 / 60

-- The window's icon: a ball on a green, drawn rather than shipped.
local function icon()
  local n = 128
  local cv = lg.newCanvas(n, n, { msaa = 4, dpiscale = 1 })
  lg.push("all"); lg.reset(); lg.setCanvas({ cv, stencil = false })
  G.set("#1f4a36"); lg.rectangle("fill", 2, 2, n - 4, n - 4, 26, 26)
  G.set("#c9a257"); lg.setLineWidth(4); lg.rectangle("line", 8, 8, n - 16, n - 16, 20, 20)
  G.set("#f7efda"); lg.setLineWidth(5); lg.line(80, 98, 80, 24)
  G.set("#c8452f"); lg.polygon("fill", 80, 24, 44, 38, 80, 52)
  G.set("#5ba351"); lg.ellipse("fill", 64, 100, 46, 9)
  G.set("#11261b"); lg.ellipse("fill", 80, 99, 10, 3.4)
  G.set("#0f1d15"); lg.circle("fill", 44, 82, 19); G.set("#fbf6ea"); lg.circle("fill", 44, 82, 16)
  G.set("#d8ceb4"); for _, d in ipairs({ { -6, -5 }, { 2, -7 }, { 8, -1 }, { -2, 1 }, { -8, 4 }, { 5, 7 }, { -2, 9 } }) do lg.circle("fill", 44 + d[1], 82 + d[2], 1.7) end
  lg.pop()
  love.window.setIcon(cv:newImageData())
  return cv
end

function App.load()
  Save.load()
  G.load()
  pcall(icon)
  Scene.load()
  Sfx.load()
  Sfx.apply()
  if Save.data.settings.fullscreen then App.fullscreen(true) end
  App.screen = require("src.screens.club")
  App.screen.enter({ title = true })
  love.update, love.draw = App.update, App.draw
end

function App.fullscreen(on)
  if love.window.getFullscreen() ~= on then love.window.setFullscreen(on, "desktop") end
  Save.data.settings.fullscreen = on
  App.resized()
end
function App.resized() G.resize(); if App.screen and App.screen.resized then App.screen.resized() end end

-- Screens change through the cup: an iris closes, the new screen is there when it opens.
function App.go(name, args)
  if App.next then return end
  App.next = { name = name, args = args }
end

local acc = 0
function App.update(dt)
  dt = math.min(dt, 0.1)
  App.t = App.t + dt
  Sfx.warm()
  if App.next then
    App.iris = math.max(0, App.iris - dt * 3.6)
    if App.iris == 0 then
      local n = App.next
      App.next = nil
      if App.screen.leave then App.screen.leave() end
      Sfx.hush()
      App.screen = require("src.screens." .. n.name)
      UI.focus, UI.typing = nil, nil
      App.screen.enter(n.args or {})
      collectgarbage()
    end
  else App.iris = math.min(1, App.iris + dt * 2.6) end
  acc = math.min(acc + dt, TICK * 6)
  while acc >= TICK - 1e-6 do
    acc = acc - TICK
    if App.screen.tick then App.screen.tick() end
  end
  App.alpha = acc / TICK
  if App.screen.update then App.screen.update(dt) end
  -- one toast at a time, politely
  if not App.toast and #A.toasts > 0 then App.toast = { a = table.remove(A.toasts, 1), t = 0 }; Sfx.play("achievement") end
  if App.toast then App.toast.t = App.toast.t + dt; if App.toast.t > (#A.toasts > 0 and 3 or 4.6) then App.toast = nil end end
end

local function drawToast()
  local q = App.toast
  if not q then return end
  local a, t = q.a, q.t
  local k = U.smooth(math.min(1, t * 3)) * U.smooth(math.min(1, (4.6 - t) * 3))
  local w, h = 384, 90
  local x, y = G.w - (w + 20) * k, G.h - h - 74
  G.card(x, y, w, h, { r = 5 })
  G.set(G.c.red); lg.rectangle("fill", x, y, 62, h, 5, 5); lg.rectangle("fill", x + 40, y, 22, h)
  G.icon("ribbon", x + 31, y + h / 2, 17, G.c.gold)
  G.text("ACHIEVEMENT", x + 76, y + 13, "caps", 12, G.c.brass, { track = 2 })
  G.text(a.name, x + 76, y + 25, "title", 21, G.c.ink)
  G.text(a.desc, x + 76, y + 49, "italic", 13, G.c.soft, { wrap = 292, lead = 1 })
  UI.stars("+" .. a.stars, x + w - 14, y + 12, 17, G.c.ink, "right")
end

function App.draw()
  local dt = love.timer.getDelta()
  if dt > 0.1 then dt = 0.1 end
  lg.push()
  lg.scale(G.scale)
  UI.begin(dt)
  if App.next then UI.muted = true end
  App.screen.draw(dt, App.alpha or 1)
  drawToast()
  lg.pop()
  G.grain(0.05, App.screen.vignette or 0.16)
  if App.iris < 1 then
    local r = U.smooth(App.iris) * U.len(G.w, G.h) * 0.52
    lg.push(); lg.scale(G.scale)
    lg.stencil(function() lg.circle("fill", G.w / 2, G.h / 2, r, 80) end, "replace", 1)
    lg.setStencilTest("equal", 0)
    G.set("#0f2017"); lg.rectangle("fill", 0, 0, G.w, G.h)
    lg.setStencilTest()
    if r > 2 then G.set(G.c.brass); lg.setLineWidth(5); lg.circle("line", G.w / 2, G.h / 2, r, 80) end
    lg.pop()
  end
  UI.finish()
end

-- ── Input ───────────────────────────────────────────────────────────
function love.resize() App.resized() end
function love.mousepressed(x, y, b)
  UI.nav = false
  local mx, my = x / G.scale, y / G.scale
  if App.screen.mousepressed and not App.next and App.screen.mousepressed(mx, my, b) then return end
  if b == 1 then UI.pressed = true elseif b == 2 then UI.right = true end
end
function love.mousereleased(x, y, b)
  local mx, my = x / G.scale, y / G.scale
  if App.screen.mousereleased then App.screen.mousereleased(mx, my, b) end
  if b == 1 then UI.released = true end
end
function love.mousemoved(x, y, dx, dy) if App.screen.mousemoved then App.screen.mousemoved(x / G.scale, y / G.scale, dx / G.scale, dy / G.scale) end end
function love.wheelmoved(_, y) UI.wheel = UI.wheel + y; if App.screen.wheel then App.screen.wheel(y) end end
function love.textinput(t) UI.textinput(t) end
function love.keypressed(k)
  if k == "f11" or (k == "return" and love.keyboard.isDown("lalt", "ralt")) then App.fullscreen(not love.window.getFullscreen()); Save.write(); return end
  if UI.typing then
    if k == "backspace" then UI.textinput("\b") elseif k == "return" or k == "escape" then UI.typing = nil end
    return
  end
  if App.next then return end
  if App.screen.key and App.screen.key(k) then return end
  UI.keypressed(k)
end
function love.keyreleased(k) if App.screen.keyup then App.screen.keyup(k) end end

local pad = { dpup = "up", dpdown = "down", dpleft = "left", dpright = "right", a = "return", b = "escape", start = "escape" }
function love.gamepadpressed(_, b)
  if App.screen.pad and App.screen.pad(b, true) then return end
  if pad[b] then UI.nav = true; love.keypressed(pad[b]) end
end
function love.gamepadreleased(_, b) if App.screen.pad then App.screen.pad(b, false) end end
function App.stick()                                       -- left stick, with its dead zone shaved off
  for _, j in ipairs(love.joystick.getJoysticks()) do
    if j:isGamepad() then
      local x, y = j:getGamepadAxis("leftx"), j:getGamepadAxis("lefty")
      local l = U.len(x, y)
      if l > 0.22 then local k = math.min(1, (l - 0.22) / 0.74) / l; return x * k, y * k end
    end
  end
  return 0, 0
end
function love.quit() Save.write(); require("src.render.backdrop").quit() end

return App
