-- GOFL. See README.md for how to run it and where things live.
local App

function love.load(args)
  math.randomseed(os.time())
  love.graphics.setLineStyle("smooth")
  love.keyboard.setKeyRepeat(false)
  App = require("src.app")
  App.load(args)
  -- Development only: `love . --script tests/x.lua` drives the game from a script (see tests/).
  for i, a in ipairs(args) do
    if a == "--script" then require("tests.drive")(App, args[i + 1], args) end
  end
end
