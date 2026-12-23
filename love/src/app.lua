local App = {}
function App.load() require("src.gfx").load(); require("src.render.backdrop").load(); require("src.render.ballart").load(); love.draw = function() if App.view then App.view() end end; love.update=function() end end
return App
