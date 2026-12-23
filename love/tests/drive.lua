-- Runs a script as a coroutine alongside the real game: wait(frames), shot(name), key(k), click(x, y)…
-- Time is stepped by hand, so results don't depend on how fast the machine draws.
return function(App, file, args)
  local env = setmetatable({ App = App, args = args }, { __index = _G })
  local dir = os.getenv("SHOTS") or "/tmp"
  local G = require("src.gfx")
  require("src.render.backdrop").hurry = true               -- pictures should not catch the scenery arriving
  love.errorhandler = function(m) io.stderr:write("CRASH " .. debug.traceback(tostring(m), 2) .. "\n"); os.exit(1) end
  love.timer.getDelta = function() return 1 / 60 end
  local mx, my = 0, 0
  love.mouse.getPosition = function() return mx, my end
  local held = {}
  love.mouse.isDown = function(b) return held[b] or false end
  local keys = {}
  love.keyboard.isDown = function(...) for _, k in ipairs({ ... }) do if keys[k] then return true end end return false end
  local pending = 0
  local skip = false
  function env.wait(n) for _ = 1, n or 1 do coroutine.yield() end end
  function env.shot(name)
    love.graphics.captureScreenshot(function(d) local f = io.open(dir .. "/" .. name .. ".png", "wb"); f:write(d:encode("png"):getString()); f:close() end)
    coroutine.yield("draw")
  end
  function env.move(x, y) local ox, oy = mx, my; mx, my = x * G.scale, y * G.scale; love.mousemoved(mx, my, mx - ox, my - oy, false) end
  function env.press(x, y, b) env.move(x, y); held[b or 1] = true; love.mousepressed(mx, my, b or 1, false, 1) end
  function env.release(x, y, b) env.move(x or mx / G.scale, y or my / G.scale); held[b or 1] = false; love.mousereleased(mx, my, b or 1, false, 1) end
  function env.click(x, y, b) env.press(x, y, b); env.frame(); env.release(x, y, b); env.frame() end
  function env.frame(n) for _ = 1, n or 1 do coroutine.yield("draw") end end
  function env.down(k) keys[k] = true; love.keypressed(k, k, false) end
  function env.up(k) keys[k] = nil; love.keyreleased(k, k) end
  function env.key(k) env.down(k); env.wait(1); env.up(k); env.frame(1) end
  function env.wheel(y) love.wheelmoved(0, y) end
  function env.type(s) for c in s:gmatch(".") do love.textinput(c) end end
  local f = assert(loadfile(file)); setfenv(f, env)
  local co = coroutine.create(f)
  love.run = nil
  local update, draw = love.update, love.draw
  love.handlers = love.handlers
  love.update = function()
    -- fast-forward: many updates per drawn frame unless the script asks for a picture
    local t0 = love.timer.getTime()
    while love.timer.getTime() - t0 < 0.2 do
      update(1 / 60)
      local ok, what = coroutine.resume(co)
      if not ok then io.stderr:write("SCRIPT ERROR " .. tostring(what) .. "\n" .. debug.traceback(co) .. "\n"); love.event.quit(1); return end
      if coroutine.status(co) == "dead" then love.event.quit(0); return end
      if what == "draw" then return end
    end
  end
end
