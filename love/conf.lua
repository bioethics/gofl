function love.conf(t)
  t.identity = "gofl"
  t.version = "11.5"
  t.window.title = "Gofl"
  t.window.width = 1280
  t.window.height = 720
  t.window.minwidth = 960
  t.window.minheight = 540
  t.window.resizable = true
  t.window.highdpi = true
  t.window.msaa = 4
  t.window.stencil = 8
  t.window.vsync = 1
  t.modules.physics = false
  t.modules.video = false
  t.modules.touch = false
end
