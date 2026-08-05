// Object type library. Each entry defines a reusable collision + visual shape.
// type 'box'    — rectangle, w × h, centred on placement point
// type 'circle' — filled circle, radius r
// type 'poly'   — custom polygon (convex or concave); verts = [[x,y],...] in order around the shape
// bounce >1 makes an object bouncier than the terrain default.
// drag   <1 adds surface friction; 1.0 = frictionless.
const OBJECT_DEFS = [
  {
    "id": "box-s",
    "type": "box",
    "w": 60,
    "h": 16,
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#7a5530",
    "stroke": "#3a2210"
  },
  {
    "id": "box-l",
    "type": "box",
    "w": 120,
    "h": 16,
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#7a5530",
    "stroke": "#3a2210"
  },
  {
    "id": "wall",
    "type": "box",
    "w": 14,
    "h": 80,
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#7a5530",
    "stroke": "#3a2210"
  },
  {
    "id": "tower",
    "_comment": "grey stone plinth — Windward mounts a rocket turret on its roof",
    "type": "box",
    "w": 54,
    "h": 120,
    "bounce": 0.4,
    "drag": 0.97,
    "color": "#6b7078",
    "stroke": "#2f343b"
  },
  {
    "id": "bumper",
    "type": "circle",
    "r": 18,
    "bounce": 1.5,
    "drag": 1,
    "color": "#c84830",
    "stroke": "#7a1a10"
  },
  {
    "_comment": "A cooled meteor boulder. A `type:'poly'` prop, so it collides + edits as a normal polygon object — but flagged `meteor:true`, so drawObjects hands its art to asteroids.js (drawMeteorObject). Embedded half-buried by big asteroid impacts (asteroids.js), and placeable anywhere in the editor. Base radius ≈32; instances scale to the strike that dropped them.",
    "id": "meteor",
    "type": "poly",
    "meteor": true,
    "bounce": 0.42,
    "drag": 0.9,
    "color": "#2a221c",
    "stroke": "#100b08",
    "verts": [[30,5],[18,24],[-4,32],[-24,20],[-32,-2],[-19,-22],[4,-30],[24,-19]]
  },
  {
    "id": "cube",
    "type": "box",
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#b6b3af",
    "stroke": "#ffffff",
    "w": 80,
    "h": 80
  },
  {
    "id": "sand",
    "type": "box",
    "bounce": 0.3,
    "drag": 0.7,
    "color": "#dad08b",
    "stroke": "#e1ddd0",
    "w": 300,
    "h": 80
  },
  {
    "id": "spinner",
    "type": "box",
    "w": 80,
    "h": 14,
    "bounce": 0.6,
    "drag": 0.98,
    "color": "#7030a0",
    "stroke": "#401870",
    "rotSpeed": 0.03
  },
  {
    "id": "magnet",
    "type": "circle",
    "r": 18,
    "bounce": 0.4,
    "drag": 0.98,
    "color": "#d07820",
    "stroke": "#8a4a08",
    "magStrength": 0.5,
    "magRadius": 300
  },
  {
    "id": "anti-magnet",
    "type": "circle",
    "r": 18,
    "bounce": 0.4,
    "drag": 0.98,
    "color": "#2268c0",
    "stroke": "#0c3878",
    "magStrength": -2,
    "magRadius": 200
  },
  {
    "id": "moving-bar",
    "type": "box",
    "w": 80,
    "h": 10,
    "bounce": 0.7,
    "drag": 0.97,
    "color": "#5e8a3a",
    "stroke": "#2d4a18",
    "moveAngle": 90,
    "moveSpeed": 1.4,
    "moveDist": 140
  },
  {
    "id": "windmill",
    "type": "poly",
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#e08030",
    "stroke": "#a05010",
    "rotSpeed": 0.02,
    "verts": [
      [
        -95,
        -4
      ],
      [
        -12,
        -14
      ],
      [
        -8,
        -95
      ],
      [
        6,
        -95
      ],
      [
        11,
        -13
      ],
      [
        95,
        -9
      ],
      [
        95,
        8
      ],
      [
        12,
        14
      ],
      [
        6,
        95
      ],
      [
        -7,
        95
      ],
      [
        -14,
        15
      ],
      [
        -95,
        11
      ]
    ]
  },
  {
    "id": "bumper-move",
    "type": "circle",
    "bounce": 1.5,
    "drag": 1,
    "color": "#c84830",
    "stroke": "#7a1a10",
    "moveSpeed": 2,
    "moveAngle": 270,
    "moveDist": 150,
    "r": 30
  },
  {
    "id": "bounce-pad",
    "type": "box",
    "w": 180,
    "h": 16,
    "bounce": 2.2,
    "drag": 0.99,
    "color": "#28c850",
    "stroke": "#0a7828"
  },
  {
    "id": "ice-shelf",
    "type": "box",
    "w": 200,
    "h": 12,
    "bounce": 0.5,
    "drag": 0.998,
    "color": "#a8e4f8",
    "stroke": "#60b8d8"
  },
  {
    "id": "tall-wall",
    "type": "box",
    "w": 14,
    "h": 160,
    "bounce": 0.65,
    "drag": 0.97,
    "color": "#8B4513",
    "stroke": "#4a2208"
  },
  {
    "id": "h-mover",
    "type": "box",
    "w": 90,
    "h": 14,
    "bounce": 0.7,
    "drag": 0.97,
    "color": "#3a8a3a",
    "stroke": "#1a5a1a",
    "moveAngle": 0,
    "moveSpeed": 1.8,
    "moveDist": 180
  },
  {
    "id": "spinner-fast",
    "type": "box",
    "w": 100,
    "h": 14,
    "bounce": 0.6,
    "drag": 0.98,
    "color": "#a020c0",
    "stroke": "#601090",
    "rotSpeed": 0.07
  },
  {
    "id": "circle-orbiter",
    "type": "circle",
    "r": 22,
    "bounce": 0.8,
    "drag": 0.97,
    "color": "#2288dd",
    "stroke": "#114488",
    "moveType": "circle",
    "circleRadius": 90,
    "circleSpeed": 0.025
  },
  {
    "id": "circle-orbiter-fast",
    "type": "circle",
    "r": 18,
    "bounce": 0.9,
    "drag": 0.97,
    "color": "#dd4422",
    "stroke": "#881122",
    "moveType": "circle",
    "circleRadius": 70,
    "circleSpeed": 0.055
  },
  {
    "id": "mars-1",
    "type": "poly",
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#e08030",
    "stroke": "#a05010",
    "verts": [
      [
        -27,
        81
      ],
      [
        -69,
        67
      ],
      [
        -66,
        38
      ],
      [
        -72,
        6
      ],
      [
        -53,
        -21
      ],
      [
        -11,
        -53
      ],
      [
        28,
        -29
      ],
      [
        65,
        -37
      ],
      [
        95,
        -2
      ],
      [
        88,
        46
      ],
      [
        23,
        53
      ]
    ]
  },
  {
    "id": "mars-2",
    "type": "poly",
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#e08030",
    "stroke": "#a05010",
    "verts": [
      [
        -69,
        57
      ],
      [
        -87,
        34
      ],
      [
        -83,
        -20
      ],
      [
        -63,
        -41
      ],
      [
        -23,
        -37
      ],
      [
        22,
        -53
      ],
      [
        74,
        -36
      ],
      [
        84,
        4
      ],
      [
        61,
        41
      ],
      [
        -4,
        58
      ],
      [
        -22,
        68
      ]
    ]
  },
  {
    "id": "mars-3",
    "type": "poly",
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#e08030",
    "stroke": "#a05010",
    "verts": [
      [
        -52,
        71
      ],
      [
        -57,
        37
      ],
      [
        -81,
        7
      ],
      [
        -69,
        -20
      ],
      [
        -47,
        -39
      ],
      [
        -9,
        -30
      ],
      [
        21,
        -22
      ],
      [
        48,
        -27
      ],
      [
        73,
        -40
      ],
      [
        93,
        -24
      ],
      [
        90,
        30
      ],
      [
        54,
        68
      ],
      [
        18,
        91
      ],
      [
        -34,
        87
      ]
    ]
  },
  {
    "id": "asteroid-1",
    "type": "poly",
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#e08030",
    "stroke": "#a05010",
    "rotSpeed": -0.002,
    "moveSpeed": 0.04,
    "moveAngle": 90,
    "moveDist": 5,
    "verts": [
      [
        -27,
        81
      ],
      [
        -69,
        67
      ],
      [
        -66,
        38
      ],
      [
        -72,
        6
      ],
      [
        -53,
        -21
      ],
      [
        -11,
        -53
      ],
      [
        28,
        -29
      ],
      [
        65,
        -37
      ],
      [
        95,
        -2
      ],
      [
        88,
        46
      ],
      [
        23,
        53
      ]
    ]
  },
  {
    "id": "asteroid-2",
    "type": "poly",
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#e08030",
    "stroke": "#a05010",
    "rotSpeed": -0.002,
    "moveSpeed": 0.04,
    "moveAngle": 90,
    "moveDist": 5,
    "verts": [
      [
        -69,
        57
      ],
      [
        -87,
        34
      ],
      [
        -83,
        -20
      ],
      [
        -63,
        -41
      ],
      [
        -23,
        -37
      ],
      [
        22,
        -53
      ],
      [
        74,
        -36
      ],
      [
        84,
        4
      ],
      [
        61,
        41
      ],
      [
        -4,
        58
      ],
      [
        -22,
        68
      ]
    ]
  },
  {
    "id": "asteroid-3",
    "type": "poly",
    "bounce": 0.55,
    "drag": 0.97,
    "color": "#e08030",
    "stroke": "#a05010",
    "rotSpeed": 0.002,
    "moveSpeed": 0.02,
    "moveAngle": 90,
    "moveDist": 5,
    "verts": [
      [
        -52,
        71
      ],
      [
        -57,
        37
      ],
      [
        -81,
        7
      ],
      [
        -69,
        -20
      ],
      [
        -47,
        -39
      ],
      [
        -9,
        -30
      ],
      [
        21,
        -22
      ],
      [
        48,
        -27
      ],
      [
        73,
        -40
      ],
      [
        93,
        -24
      ],
      [
        90,
        30
      ],
      [
        54,
        68
      ],
      [
        18,
        91
      ],
      [
        -34,
        87
      ]
    ]
  },
  {
    "id": "stalactite",
    "type": "poly",
    "bounce": 0.4,
    "drag": 0.97,
    "color": "#473a30",
    "stroke": "#c79a52",
    "verts": [
      [
        -12,
        0
      ],
      [
        12,
        0
      ],
      [
        7,
        22
      ],
      [
        2,
        36
      ],
      [
        -2,
        36
      ],
      [
        -7,
        22
      ]
    ],
    "dripsLava": true,
    "dripMinInterval": 60,
    "dripMaxInterval": 210
  },
  {
    "id": "stalactite-l",
    "type": "poly",
    "bounce": 0.4,
    "drag": 0.97,
    "color": "#473a30",
    "stroke": "#c79a52",
    "verts": [
      [
        -15,
        0
      ],
      [
        15,
        0
      ],
      [
        9,
        28
      ],
      [
        4,
        52
      ],
      [
        2,
        72
      ],
      [
        -2,
        72
      ],
      [
        -4,
        52
      ],
      [
        -9,
        28
      ]
    ],
    "dripsLava": true,
    "dripMinInterval": 60,
    "dripMaxInterval": 210
  },
  {
    "id": "stalactite-dry",
    "type": "poly",
    "bounce": 0.4,
    "drag": 0.97,
    "color": "#473a30",
    "stroke": "#c79a52",
    "caveRock": true,
    "verts": [
      [
        -12,
        0
      ],
      [
        12,
        0
      ],
      [
        7,
        22
      ],
      [
        2,
        36
      ],
      [
        -2,
        36
      ],
      [
        -7,
        22
      ]
    ]
  },
  {
    "id": "stalactite-dry-l",
    "type": "poly",
    "bounce": 0.4,
    "drag": 0.97,
    "color": "#473a30",
    "stroke": "#c79a52",
    "caveRock": true,
    "verts": [
      [
        -15,
        0
      ],
      [
        15,
        0
      ],
      [
        9,
        28
      ],
      [
        4,
        52
      ],
      [
        2,
        72
      ],
      [
        -2,
        72
      ],
      [
        -4,
        52
      ],
      [
        -9,
        28
      ]
    ]
  },
  {
    "id": "ruins-big",
    "type": "poly",
    "bounce": 0.35,
    "drag": 0.96,
    "color": "#d8cc80",
    "stroke": "#b09840",
    "verts": [
      [
        -68,
        48
      ],
      [
        -68,
        -40
      ],
      [
        -77,
        -41
      ],
      [
        -78,
        -55
      ],
      [
        74,
        -52
      ],
      [
        72,
        -41
      ],
      [
        55,
        -41
      ],
      [
        56,
        51
      ],
      [
        39,
        50
      ],
      [
        37,
        -40
      ],
      [
        17,
        -41
      ],
      [
        18,
        50
      ],
      [
        1,
        50
      ],
      [
        0,
        -39
      ],
      [
        -19,
        -36
      ],
      [
        -19,
        47
      ],
      [
        -33,
        48
      ],
      [
        -34,
        -38
      ],
      [
        -52,
        -40
      ],
      [
        -52,
        48
      ]
    ]
  },
  {
    "id": "ruins-column",
    "type": "poly",
    "bounce": 0.35,
    "drag": 0.96,
    "color": "#d8cc80",
    "stroke": "#b09840",
    "verts": [
      [
        -14,
        59
      ],
      [
        -16,
        -53
      ],
      [
        -32,
        -53
      ],
      [
        -34,
        -67
      ],
      [
        20,
        -68
      ],
      [
        19,
        -52
      ],
      [
        2,
        -54
      ],
      [
        4,
        59
      ],
      [
        22,
        60
      ],
      [
        23,
        73
      ],
      [
        -37,
        73
      ],
      [
        -36,
        61
      ]
    ]
  },
  {
    "id": "portal",
    "type": "circle",
    "r": 34,
    "bounce": 0,
    "drag": 1,
    "color": "#7a3cff",
    "stroke": "#caa8ff",
    "portal": true
  },
  {
    "id": "grid-wall",
    "type": "box",
    "w": 16,
    "h": 310,
    "color": "#3a3f4c",
    "stroke": "#1c1f28",
    "_comment": "no bounce/drag → inherits params.bounce + params.groundDrag = same feel as terrain"
  },
  {
    "id": "grid-deck",
    "type": "box",
    "w": 400,
    "h": 16,
    "color": "#3a3f4c",
    "stroke": "#1c1f28",
    "_comment": "terrain-feel: bounce/drag fall through to the global terrain params"
  },

  // ── FLICKER BLOCKS ───────────────────────────────────────────────
  // Non-lethal cousins of the flicker kill box: ordinary grid-styled `type: box`
  // platforms that phase in and out on the SAME 2 s clock (handled generically in
  // game-objects.js via flickerOn → _killboxOn). While solid they collide exactly
  // like grid-wall / grid-deck (terrain feel); while phased out the ball passes
  // clean through. A dashed footprint shows where each will return. Phase 'a' and
  // 'b' are inverse, so an a-deck and a b-deck form an alternating stepping path.
  {
    "id": "grid-wall-flicker-a",
    "type": "box",
    "w": 16, "h": 310,
    "flicker": true, "flickerPhase": "a",
    "color": "#3a3f4c", "stroke": "#1c1f28",
    "_comment": "phasing wall — solid first; no bounce/drag → terrain feel"
  },
  {
    "id": "grid-wall-flicker-b",
    "type": "box",
    "w": 16, "h": 310,
    "flicker": true, "flickerPhase": "b",
    "color": "#3a3f4c", "stroke": "#1c1f28",
    "_comment": "the inverse blinker — solid exactly when -a is gone"
  },
  {
    "id": "grid-deck-flicker-a",
    "type": "box",
    "w": 400, "h": 16,
    "flicker": true, "flickerPhase": "a",
    "color": "#3a3f4c", "stroke": "#1c1f28",
    "_comment": "phasing platform — solid first; pairs with -b for stepping puzzles"
  },
  {
    "id": "grid-deck-flicker-b",
    "type": "box",
    "w": 400, "h": 16,
    "flicker": true, "flickerPhase": "b",
    "color": "#3a3f4c", "stroke": "#1c1f28",
    "_comment": "the inverse blinker — solid exactly when -a is gone"
  },

  // ── ENEMIES ──────────────────────────────────────────────────────
  // A brand-new object *type*: `type: 'enemy'`. These aren't passive props —
  // they're little living creatures. The prop systems (stepObjects / drawObjects
  // / collision) only branch on box/circle/poly, so an enemy-typed def falls
  // straight through every one of them, untouched. All their behaviour and art
  // live in enemies.js, which scans placedObjects for `def.type === 'enemy'`,
  // wakes each one up, walks it around, lets its eye follow the ball, and SPITS
  // the ball gently down-and-left when it touches it (it no longer kills — for a
  // lethal hazard, see the `killbox` below).
  //
  // In their calm state they read as little golf balls (white, dimpled, with a
  // single tracking eye); when roused they flush to their `alert` palette.
  //
  // A "species" is just a bag of tuning + a palette over the same brain & body:
  //   bodyR/catchR  — visual radius / (smaller) contact radius, so it stays fair
  //   patrolRange   — half-width of the idle patrol band (0 + stationary = sentry)
  //   patrolSpeed   — px/tick while ambling; chaseSpeed — px/tick while bolting
  //   sightX/sightUp— horizontal / vertical sight; kept SHORT so it only notices
  //                   a flying ball that strays close
  //   lead          — frames of ball velocity it leads when it gives chase
  //   fixation      — ticks it keeps charging after the ball leaves its sight
  //   leash         — max distance from spawn it will chase before giving up
  //   maxStep       — steepest terrain step it will climb (else it's a wall)
  //   jumpV         — hop launch speed (px/tick); higher = jumps higher to swat a
  //                   ball passing overhead. 0 disables jumping.
  //   stationary    — true ⇒ never wanders; sits and scans until it gives chase
  //   body          — calm (golf-ball) colour; accent — iris/identity colour;
  //   alertBody/alertAccent — the agitated palette it lerps to
  {
    "id": "watcher",
    "type": "enemy",
    "species": "watcher",
    "bodyR": 22, "catchR": 17,
    "patrolRange": 300, "patrolSpeed": 0.85, "chaseSpeed": 3.1,
    "sightX": 300, "sightUp": 280, "lead": 11, "fixation": 100, "leash": 850,
    "maxStep": 80, "jumpV": 6.4,
    "body": "#eef1ec", "accent": "#1f9e93",
    "alertBody": "#e24a6b", "alertAccent": "#ffef9c"
  },
  {
    "id": "lurker",
    "type": "enemy",
    "species": "lurker",
    "_comment": "big sentry — sits motionless until a ball strays close, then commits hard",
    "stationary": true,
    "bodyR": 34, "catchR": 27,
    "patrolRange": 0, "patrolSpeed": 0, "chaseSpeed": 2.3,
    "sightX": 380, "sightUp": 360, "lead": 16, "fixation": 150, "leash": 1150,
    "maxStep": 110, "jumpV": 6.6,
    "body": "#edeef2", "accent": "#6a45c8",
    "alertBody": "#ff5ca0", "alertAccent": "#ffe1b0"
  },
  {
    "id": "skitter",
    "type": "enemy",
    "species": "skitter",
    "_comment": "tiny, fast, twitchy — short sight but it pounces in a blink",
    "bodyR": 14, "catchR": 11,
    "patrolRange": 405, "patrolSpeed": 1.25, "chaseSpeed": 4.4,
    "sightX": 250, "sightUp": 230, "lead": 8, "fixation": 70, "leash": 700,
    "maxStep": 60, "jumpV": 7.2,
    "body": "#f2efe9", "accent": "#e07a1e",
    "alertBody": "#ff3b3b", "alertAccent": "#fff2b0"
  },

  // ── KILL BOXES ───────────────────────────────────────────────────
  // Standard red, glowing kill blocks. `type: 'killbox'` — like the enemies they
  // slip through the prop pipelines (no bounce); enemies.js handles them: any
  // contact with a moving ball whisks it back to your last tee (exactly what the
  // monsters did until they were switched to spitting). Optional fields:
  //   flicker / flickerPhase('a'|'b') — blinks in & out every 2 s (only lethal
  //       while solid; a dotted outline shows where it'll return). 'a' and 'b'
  //       are on at inverse times.
  //   moveAngle / moveSpeed / moveDist — ping-pongs along a path (handled by the
  //       shared stepMovement); angle 0 = horizontal, 90 = vertical.
  {
    "id": "killbox",
    "type": "killbox",
    "w": 70, "h": 70,
    "color": "#e23b3b", "stroke": "#7a1410", "glow": "#ff5a4a"
  },
  {
    "id": "killbox-flicker-a",
    "type": "killbox",
    "_comment": "blinks in/out on a 2 s cycle — phase A (solid first)",
    "w": 70, "h": 70, "flicker": true, "flickerPhase": "a",
    "color": "#e23b3b", "stroke": "#7a1410", "glow": "#ff5a4a"
  },
  {
    "id": "killbox-flicker-b",
    "type": "killbox",
    "_comment": "the inverse blinker — solid exactly when -a is gone",
    "w": 70, "h": 70, "flicker": true, "flickerPhase": "b",
    "color": "#e23b3b", "stroke": "#7a1410", "glow": "#ff5a4a"
  },
  {
    "id": "killbox-h",
    "type": "killbox",
    "_comment": "slides left↔right",
    "w": 70, "h": 70, "moveAngle": 0, "moveSpeed": 1.6, "moveDist": 240,
    "color": "#e23b3b", "stroke": "#7a1410", "glow": "#ff5a4a"
  },
  {
    "id": "killbox-v",
    "type": "killbox",
    "_comment": "rises ↕ falls",
    "w": 70, "h": 70, "moveAngle": 90, "moveSpeed": 1.4, "moveDist": 180,
    "color": "#e23b3b", "stroke": "#7a1410", "glow": "#ff5a4a"
  },

  // ── SLOW-MOTION FIELD ─────────────────────────────────────────────
  // A `type: 'slowzone'` rectangle the ball passes straight through (no bounce —
  // like the killboxes it slips the box/circle/poly pipelines). While the ball is
  // inside, the whole simulation runs in slow motion (same physics, fewer ticks
  // per second). All behaviour + art live in slowzone.js. Rotate with Q/E; resize
  // with the scale handle. Optional moveAngle/moveSpeed/moveDist make it drift.
  {
    "id": "slowzone",
    "type": "slowzone",
    "w": 160, "h": 120,
    "color": "#60cdff"
  },
  {
    "id": "slowzone-tall",
    "type": "slowzone",
    "_comment": "a narrow vertical gate of slow time",
    "w": 110, "h": 240,
    "color": "#60cdff"
  },

  // ── COMPASS ROSE ──────────────────────────────────────────────────
  // A `type: 'compass'` disc (all behaviour + art in cartography.js — like the
  // slowzone it slips the box/circle/poly pipelines). Strike it and the ball's
  // travel SNAPS to the map grid: it relaunches along the nearest cardinal
  // direction (N/E/S/W) at a clean pace. The needle quivers toward the ball.
  {
    "id": "compass",
    "type": "compass",
    "r": 26,
    "color": "#1c1a16", "gold": "#c9a24b"
  },
  {
    "id": "compass-large",
    "type": "compass",
    "_comment": "a big master rose — wide catch, same snap",
    "r": 42,
    "color": "#1c1a16", "gold": "#c9a24b"
  },

  // ── TTÉIA THREAD-NET ──────────────────────────────────────────────
  // A `type: 'tteia'` elastic thread-plane (Lygia Pape's taut gold threads, made
  // springy à la Lygia Clark's "Obra mole"). Like the slowzone it slips the
  // box/circle/poly pipelines — all behaviour + art live in neoconcrete.js. A
  // ball that pushes into it from EITHER side sinks in, stretches it like a
  // bowstring, and is slung back the way it came. `w` is the rest span; rotate
  // with Q/E to tilt the catch face; scale to resize. `threads`/`thick` shape the
  // weave; `glow` is the additive bloom colour.
  {
    "id": "tteia",
    "type": "tteia",
    "w": 220, "h": 44,
    "color": "#ffd23f", "glow": "255,210,90",
    "threads": 7, "thick": 24
  },
  {
    "id": "tteia-wide",
    "type": "tteia",
    "_comment": "a long, low slingshot net",
    "w": 340, "h": 44,
    "color": "#ffd23f", "glow": "255,210,90",
    "threads": 9, "thick": 28
  },

  // ── GLASS PANE ───────────────────────────────────────────────────
  // A `type: 'box'` carrying `glass: true`, handled in glass.js: a slow ball
  // bounces off it like a normal wall, but a ball arriving FAST enough (approach
  // speed ≥ shatterSpeed) shatters it into flying shards and punches through,
  // keeping `passKeep` of its velocity. Drawn translucent with a sheen.
  //   shatterSpeed — normal-approach speed (px/tick) at/above which it breaks
  //   passKeep     — fraction of velocity the ball keeps when it smashes through
  {
    "id": "glass",
    "type": "box",
    "glass": true,
    "w": 12, "h": 140,
    "shatterSpeed": 7, "passKeep": 0.82,
    "bounce": 0.7, "drag": 0.99,
    "color": "#bfe9f5", "stroke": "#8fd0e6"
  },
  {
    "id": "glass-tall",
    "type": "box",
    "glass": true,
    "w": 12, "h": 240,
    "shatterSpeed": 7, "passKeep": 0.82,
    "bounce": 0.7, "drag": 0.99,
    "color": "#bfe9f5", "stroke": "#8fd0e6"
  },

  // ── FAN CUBE ─────────────────────────────────────────────────────
  // A solid `type:'box'` carrying `fan: true`. It blows a column of air out of its
  // top face (rotate the whole cube with Q/E to aim it elsewhere), reusing the
  // same linear-falloff, weight-scaled push as the terrain fan surface. Handled in
  // game-objects.js (applyObjectFan + a fan-face visual). Tunables:
  //   fanStrength — push (px/tick) added right at the grille
  //   fanReach    — how far the airflow carries (px)
  {
    "id": "fan-cube",
    "type": "box",
    "fan": true,
    "w": 64, "h": 64,
    "fanStrength": 0.7, "fanReach": 250,
    "bounce": 0.5, "drag": 0.97,
    "color": "#5a6470", "stroke": "#2b3038"
  },

  // ── ROCKET TURRET ────────────────────────────────────────────────
  // A brand-new object *type*: `type: 'turret'`. Like the enemies/kill boxes it
  // slips straight through the prop pipelines (no passive collision) — all its
  // life (swivel, fire, homing rockets, fireball) lives in turret.js, which scans
  // placedObjects for `def.type === 'turret'`. It tracks the ball and lobs gently
  // homing, moderate-speed rockets that detonate and shove the ball on impact.
  // ALL the firing/flight/blast tuning lives in the constants at the top of
  // turret.js; the def carries only its size + palette.
  //   bodyR  — base/housing radius (visual + editor footprint)
  //   color  — dome colour; stroke — outline; barrel — gun-barrel colour
  {
    "id": "turret",
    "type": "turret",
    "bodyR": 24,
    "color": "#4a5568", "stroke": "#1c2530", "barrel": "#2d3748"
  }
];