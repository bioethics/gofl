# Gofl

An incremental golf-with-upgrades game, remade from the browser version as a desktop game in [LÖVE](https://love2d.org) 11.5.

## Running it

Install LÖVE 11.5, then either:

- double-click `gofl.love`, or drop it onto the LÖVE app; or
- from the repository root:

```bash
love love
```

`sh love/tools/build.sh` packs this folder into `love/dist/gofl.love`. It needs `zip`.

Saves live in LÖVE's own folder: `%APPDATA%\LOVE\gofl` on Windows, `~/Library/Application Support/LOVE/gofl` on macOS, `~/.local/share/love/gofl` on Linux. Courses you draw are in its `courses` folder, one readable Lua file each, and can be passed around.

## Playing

You start each round on the first tee with three hits. Only a sunk hole pays, and sinking one ends the round, so every flag you fly past is a wager on the next. Later holes pay more, and unused hits sweeten it. Spend the money in the pro shop, then go again from the start. A course is finished when you sink the last hole; fewer rounds is better.

The rooms of the Vault are joined by teleporters. The way on is often through one.

The Spire has a single hole, at the top, so there each new height you come to rest at pays a little. It's the one course where anything but a sunk hole does.

| | Mouse and keys | Gamepad |
|---|---|---|
| Hit | press anywhere, pull back, let go | left stick, A |
| Hit, from the keyboard | arrows to aim, Space | |
| Flap (hold for super flap) | left click or X, in the air | A |
| Slam (hold for super slam) | right click or Z, in the air | X or B |
| Fast-forward | F or Shift | RB |
| Look around | right-drag, wheel | |
| Missile, glider | M, G on the tee; steer with the arrows | Y, stick |
| Buy, next round | 1–6, Space | |
| Pause, full screen | Esc, F11 | Start |

## The editor

From the clubhouse, *Drawing Board*. Start from a blank sheet or trace over one of the built-in courses.

| Key | Tool | What it does |
|---|---|---|
| 1 | Shape | Drag corners, bend edges, move islands. Right-click removes a corner |
| 2 | Rake | Lays new ground under the mouse as you drag |
| 3 | Surface | Paints rough, ice, rubber, fans and the rest onto ground, roofs and islands |
| 4 | Fill | Floods a hollow with water, sand, lava, void or ink. The edges find themselves |
| 5 | Holes | Cuts, moves and fills in holes. The green levels itself |
| 6 | Things | Bumpers, windmills, portals, turrets and so on, from a drawer |
| 7 | Island | Drag out a box for a floating island |

Ground snaps to 20 px (two yards), things to 10 px, and rotation to the multiples of 30° and 45°. Things let go near the ground sit down on it. `P` plays from wherever you're looking and Esc brings you back. Ctrl+Z and Ctrl+Y undo and redo, Ctrl+S saves.

## How the code is laid out

- `src/world.lua` runs the physics at a fixed 60 ticks a second and knows nothing about drawing. `geometry`, `hazards`, `critters`, `vehicles` and `weather` are its parts.
- `src/session.lua` is one attempt at a course: rounds, pay, the shop, saved runs.
- `src/gen.lua` grows the expedition courses from a seed.
- `src/courses.lua` lists the courses with their palettes and pars; `src/tuning.lua` holds the numbers worth fiddling with; `src/defs.lua` is the catalogue of placeable things.
- `src/render/` draws the world, `src/screens/` holds the screens, `src/ui.lua` the buttons.
- `data/` was converted from the browser game by `tools/convert_levels.js`, which is also where coordinates and angles were snapped to the grid.
- `tools/paint/` is the paint shop. The country behind each course is painted ahead of time as long wrapping sheets, which `src/render/backdrop.lua` slides past at different speeds and tints for the time of day. `scenes.py` says what each course looks out on; `engine.py` has the ground, light, trees and clouds.

To repaint a scene (needs Python with numpy, scipy, numba and pillow; allow a few minutes each):

```bash
python love/tools/paint/paint.py links
```

## Tests

```bash
sh love/tests/all.sh
```

plays every course with a bot and prints how many rounds it took. The bot has very good aim; put `CLUMSY=1` in front for one that doesn't, and `BUDGET=60` to let each course run for a minute of processor time instead of twenty seconds. Pars are the browser game's. `luajit love/tests/world.lua` (from inside `love/`) is a quicker check that nothing in the physics falls over.
