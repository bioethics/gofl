// --- DRAW ---
// Flight-ring opacity, eased each frame: snaps in fast while super-flap flight is
// firing, fades out fast once it stops (and back in if you re-engage mid-shot).
let sfRingFade = 0;

// GOFL title + key hints floating in the sky above spawn. Pulled out of draw()
// so it can be drawn either behind the sky traffic (default) or, on Tropicália,
// in front of the opaque colour-field backdrop.
function drawIntroText() {
  // Hidden while the start menu is up — the menu card carries its own GOFL
  // wordmark, and a giant in-world one poking past the card behind the attract
  // backdrop just looks like a bug. Returns once play begins (menuOpen false).
  if (typeof game !== 'undefined' && game.menuOpen) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.font = 'bold 64px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillText('GOFL', 80, TERRAIN_BASE_Y - 308);
  ctx.font = '16px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.fillText('(a very good golf game)', 80, TERRAIN_BASE_Y - 271);

  // Key hints — m always shown; z/x appear once slams/flaps are unlocked, and
  // the hold-variants appear once their upgrade has been bought.
  ctx.font = '14px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  let hintY = TERRAIN_BASE_Y - 247;
  const hint = txt => { ctx.fillText(txt, 80, hintY); hintY += 19; };
  hint('m  to  menu');
  if (game.slamsTotal > 0 || game.infinite) hint('z  to  slam');
  if (game.superSlamLevel > 0)              hint('hold z  super-slam');
  if (game.flapsTotal > 0 || game.infinite) hint('x  to  flap');
  if (game.superFlapLevel > 0)              hint('hold x  super-flap');

  ctx.textAlign = 'left';
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  // Screen shake — asteroid impacts jolt the camera (no-op when nothing's shaking).
  const _shk = (typeof fxShakeOffset === 'function') ? fxShakeOffset() : null;
  ctx.translate(-camera.x + (_shk ? _shk[0] : 0), -camera.y + (_shk ? _shk[1] : 0));

  // GOFL title + key hints float above spawn. Normally drawn here (behind the
  // sky traffic); on Tropicália and the Spire the opaque backdrop would bury them,
  // so there we defer the draw to AFTER the backdrop to keep the text readable.
  const _introOnTop = (typeof currentLevel !== 'undefined') && currentLevel &&
                      (currentLevel.neoConcrete || currentLevel.spire);
  if (!_introOnTop) drawIntroText();

  // The Spire's climbing-wall face — an opaque stone backdrop that replaces the
  // sky, with a scrolling bolt grid. No-op on every other course.
  if (typeof drawSpireBackdrop === 'function') drawSpireBackdrop();

  // Parallax mountain range — furthest back of all (behind even the clouds), so
  // distant peaks set the alpine stage. No-op on every non-Windward course.
  if (typeof drawWindBackdrop === 'function') drawWindBackdrop();
  // Parallax sand dunes — distant dune silhouettes behind the desert terrain.
  drawDesertDunes();
  // Neo-Concrete Metaesquema field — vibrating colour-block backdrop (Tropicália).
  if (typeof drawNeoBackdrop === 'function') drawNeoBackdrop();
  // Gold-leaf panels with fine vertical slits — sparse, quiet backdrop (Cartographies).
  if (typeof drawCartographyBackdrop === 'function') drawCartographyBackdrop();
  // Distant starfield + shooting stars behind the doomsday sky (Asteroid Storm).
  if (typeof drawAsteroidBackdrop === 'function') drawAsteroidBackdrop();
  if (_introOnTop) drawIntroText();   // … then the title, foregrounded over it

  // Sky traffic — drawn first so it sits BEHIND terrain and objects (anything that
  // reaches up that high occludes them). Clouds are furthest back; the birdie sits
  // in front of the clouds (and they fly at different altitudes so they don't mix).
  drawClouds();
  drawBirdie();

  // Magnetic field rings drawn underneath objects and terrain
  drawMagneticFields();

  // objects — drawn before terrain so ground appears in front of them
  drawObjects();

  // leftEdge/rightEdge are used by grass-chunk range and hole culling below.
  const leftEdge  = camera.x - 100;
  const rightEdge = camera.x + W + 100;

  // Overhang-aware terrain slice: a simple findIndex-by-x misses backward-going
  // segments in non-monotone terrain (caves, overhangs) whose key vertices sit
  // just outside the viewport. We include every segment whose x-bounding-box
  // overlaps a generously-padded viewport, then let canvas clip the rest.
  const SLICE_PAD = 600; // px beyond each viewport edge — covers any sane overhang
  const sliceLx = camera.x - SLICE_PAD, sliceRx = camera.x + W + SLICE_PAD;
  let fi = terrain.length, li = -1;
  for (let i = 0; i < terrain.length - 1; i++) {
    const sx1 = terrain[i][0], sx2 = terrain[i + 1][0];
    if (Math.max(sx1, sx2) >= sliceLx && Math.min(sx1, sx2) <= sliceRx) {
      if (i     < fi) fi = i;
      if (i + 1 > li) li = i + 1;
    }
  }
  if (fi > li) { fi = 0; li = Math.max(0, terrain.length - 1); } // nothing in range
  const firstIdx = fi;
  const lastIdx  = li;
  let slice = terrain.slice(firstIdx, lastIdx + 1);
  // Extend terrain drawing past the viewport edges so the out-zone always has
  // visible ground rather than an abrupt cliff where the polyline ends.
  if (slice.length > 0) {
    const drawLeft = leftEdge - 600, drawRight = rightEdge + 600;
    const [x0, y0] = slice[0];
    if (x0 > drawLeft) slice = [[drawLeft, y0], ...slice];
    const [xN, yN] = slice[slice.length - 1];
    if (xN < drawRight) slice = [...slice, [drawRight, yN]];
  }

  if (slice.length > 1) {
    // Build the terrain shape once — used for both filling and clipping.
    function traceTerrainShape() {
      ctx.beginPath();
      ctx.moveTo(slice[0][0], camera.y + H + 200);
      for (const [x, y] of slice) ctx.lineTo(x, y);
      ctx.lineTo(slice[slice.length - 1][0], camera.y + H + 200);
      ctx.closePath();
    }

    // Base ground fill
    traceTerrainShape();
    ctx.fillStyle = COLORS.ground;
    ctx.fill();

    // Darker band just below the surface — clipped to the terrain so it
    // can never bleed outward past the top stroke at slope changes.
    ctx.save();
    traceTerrainShape();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(slice[0][0], slice[0][1] + 14);
    for (const [x, y] of slice) ctx.lineTo(x, y + 14);
    for (let i = slice.length - 1; i >= 0; i--) {
      ctx.lineTo(slice[i][0], slice[i][1]);
    }
    ctx.closePath();
    ctx.fillStyle = COLORS.groundMid;
    ctx.fill();
    ctx.restore();

    // Frost film for ice segments — thin pale wash just inside the surface.
    for (let i = firstIdx; i < Math.min(lastIdx, terrain.length - 1); i++) {
      if (terrain[i][2] !== 2) continue;
      const [x1, y1] = terrain[i], [x2, y2] = terrain[i + 1];
      ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.lineTo(x2, y2 + 4); ctx.lineTo(x1, y1 + 4);
      ctx.closePath();
      ctx.fillStyle = 'rgba(190, 228, 255, 0.55)';
      ctx.fill();
    }

    // Repulsor pads — state-aware rendering.
    // IDLE:     slow cyan pulse and sweep.
    // ACTIVE:   hover beam column (ball→pad), pulse speeds up as 3 s charge fills.
    // SHUTDOWN: orange flash fades, expanding burst ring, then dark silence.
    // The stroke is drawn here; the top-stroke loop skips surface type 3.
    {
      const rTime      = performance.now() / 1000;
      const rIsActive  = repulsorHover.inField;
      const rIsShut    = repulsorHover.shuttingDown;
      // chargeFrac: 0 → 1 as timer fills toward REPULSOR_ACTIVE_TICKS
      const chargeFrac = rIsActive ? repulsorHover.timer / REPULSOR_ACTIVE_TICKS : 0;
      // shutFrac: 1 at the moment of shutoff, 0 when fully recharged
      const shutFrac   = rIsShut   ? repulsorHover.shutdownTimer / REPULSOR_SHUTOFF_TICKS : 0;

      // Hover beam — tall gradient column from pad surface to ball while in field.
      if (rIsActive && repulsorHover.floorY < Infinity) {
        const beamX   = ball.x;
        const beamTop = ball.y;
        const beamBot = repulsorHover.floorY;
        const beamW   = 14;
        const beamA   = 0.15 + chargeFrac * 0.28;
        const bg = ctx.createLinearGradient(0, beamTop, 0, beamBot);
        bg.addColorStop(0,   'rgba(0, 240, 210, 0)');
        bg.addColorStop(0.4, `rgba(0, 240, 210, ${beamA})`);
        bg.addColorStop(1,   `rgba(0, 240, 210, ${(beamA * 1.6).toFixed(3)})`);
        ctx.beginPath();
        ctx.rect(beamX - beamW / 2, beamTop, beamW, beamBot - beamTop);
        ctx.fillStyle = bg;
        ctx.fill();
      }

      // Burst ring — brief expanding flash right when the pad shuts off.
      // shutFrac runs 1 → 0; the ring is visible only while shutFrac > 0.65.
      if (rIsShut && shutFrac > 0.65) {
        const midX   = (repulsorHover.padXMin + repulsorHover.padXMax) / 2;
        const midY   = repulsorHover.floorY < Infinity
                     ? repulsorHover.floorY : terrainYAt(midX);
        const expand = (1 - shutFrac) / 0.35;       // 0 at onset, 1 at fade-out
        const burstR = 15 + expand * 70;
        const burstA = (shutFrac - 0.65) / 0.35 * 0.85;
        ctx.beginPath();
        ctx.arc(midX, midY, burstR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 220, 0, ${burstA})`;
        ctx.lineWidth   = Math.max(0.5, 3.5 - expand * 2);
        ctx.stroke();
      }

      for (let i = firstIdx; i < Math.min(lastIdx, terrain.length - 1); i++) {
        if (terrain[i][2] !== 3) continue;
        const [x1, y1] = terrain[i], [x2, y2] = terrain[i + 1];
        const dx = x2 - x1, dy = y2 - y1;
        const segLen = Math.hypot(dx, dy);
        if (segLen < 2) continue;
        const ux = dx / segLen, uy = dy / segLen;
        const nx = -uy, ny = ux; // inward normal (into the ground)

        // Does this segment belong to the currently-active/shutdown pad?
        const isActiveSeg = (rIsActive || rIsShut) &&
          x1 >= repulsorHover.padXMin - 5 && x2 <= repulsorHover.padXMax + 5;

        // Pulse: idle ~3 Hz → active ramps to ~11 Hz → shutdown flickers fast then dims
        const pulseRate = isActiveSeg && rIsShut ? 4
                        : 2.5 + (isActiveSeg ? chargeFrac * 8.5 : 0);
        const pulse = 0.5 + 0.5 * Math.sin(rTime * pulseRate + x1 * 0.0035);

        // Colour: cyan idle/active, orange on the shutdown pad
        const isOrange = isActiveSeg && rIsShut;
        const eR = isOrange ? 255 : 0;
        const eG = isOrange ? Math.round(120 + 80 * shutFrac) : 232;
        const eB = isOrange ? 0 : 200;

        // Dim factor — fades to near-zero as recharge completes
        const dim = isActiveSeg && rIsShut ? Math.max(0.05, shutFrac) : 1;

        // Dark metallic backing slab
        ctx.beginPath();
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.lineTo(x2 + nx * 9, y2 + ny * 9); ctx.lineTo(x1 + nx * 9, y1 + ny * 9);
        ctx.closePath();
        ctx.fillStyle = 'rgba(0, 3, 12, 0.90)';
        ctx.fill();

        // Energy fill just under surface — brightens as charge fills
        const fillBaseA = isActiveSeg && rIsActive ? 0.28 + chargeFrac * 0.32 : 0.20;
        ctx.beginPath();
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.lineTo(x2 + nx * 5, y2 + ny * 5); ctx.lineTo(x1 + nx * 5, y1 + ny * 5);
        ctx.closePath();
        ctx.fillStyle = `rgba(${eR}, ${isOrange ? eG : 226}, ${isOrange ? 0 : 196}, ${(dim * fillBaseA * pulse).toFixed(3)})`;
        ctx.fill();

        // Tick marks
        ctx.strokeStyle = `rgba(${eR}, ${eG}, ${eB}, ${(dim * 0.55 * pulse).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let d = 30; d < segLen - 5; d += 30) {
          const tx = x1 + ux * d, ty = y1 + uy * d;
          ctx.moveTo(tx, ty); ctx.lineTo(tx + nx * 5, ty + ny * 5);
        }
        ctx.stroke();

        // Animated energy sweep (suppressed during shutdown)
        if (!isOrange) {
          const sweepRate  = 0.55 + (isActiveSeg ? chargeFrac * 0.45 : 0);
          const sweepPhase = ((rTime * sweepRate + x1 * 0.00022) % 1.0);
          const sx = x1 + ux * segLen * sweepPhase;
          const sy = y1 + uy * segLen * sweepPhase;
          const sweepA = 0.34 * pulse * (isActiveSeg ? (0.5 + chargeFrac * 0.5) : 1);
          const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 30);
          sg.addColorStop(0, `rgba(80, 255, 228, ${sweepA.toFixed(3)})`);
          sg.addColorStop(1, 'rgba(0, 220, 190, 0)');
          ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2);
          ctx.fillStyle = sg; ctx.fill();
        }

        // Glowing surface edge — wider as charge fills, orange when shutting down
        const edgeA = isOrange ? dim * 0.85 : (0.70 + 0.30 * pulse);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.strokeStyle = `rgba(${eR}, ${eG}, ${eB}, ${edgeA.toFixed(3)})`;
        ctx.lineWidth   = isActiveSeg ? (2.5 + chargeFrac * 1.0) : 2.5;
        ctx.stroke();
      }
    }

    // FAN SURFACES — violet louvered grille + a visible wind field. The field
    // is drawn two ways at once so strength reads at a glance: a translucent
    // gradient wash over the whole reach (opacity ∝ push strength, fading to
    // nothing at FAN_RANGE), and streaming dashes that ride outward along the
    // push direction, brighter and longer near the grille where the force
    // peaks. Both honour the segment's normal, so a wall-fan visibly blows
    // sideways and a slope-fan diagonally.
    {
      const fTime = performance.now() / 1000;
      // Exhaustion state (mirrors the repulsor): while shutting down the field
      // fades out over the shutdown timer, the wind dies, and the grille dims
      // to embers until the next swing re-arms it. While blowing, the strain
      // fraction speeds the pulse so you can feel it tiring.
      // "Held" (off after a respawn onto a fan, until the next shot) reads the
      // same as a tired-out fan: wind gone, grille dimmed to embers.
      const fHeld   = fanHover.respawnHold;
      const fShut   = fanHover.shuttingDown || fHeld;
      const fFade   = fHeld ? 0.08
                    : fanHover.shuttingDown ? Math.max(0.08, fanHover.shutdownTimer / FAN_SHUTOFF_TICKS)
                    : 1;
      const fStrain = fShut ? 0 : fanHover.timer / FAN_ACTIVE_TICKS;
      for (let i = firstIdx; i < Math.min(lastIdx, terrain.length - 1); i++) {
        if (terrain[i][2] !== 4) continue;
        const [x1, y1] = terrain[i], [x2, y2] = terrain[i + 1];
        const dx = x2 - x1, dy = y2 - y1;
        const segLen = Math.hypot(dx, dy);
        if (segLen < 2) continue;
        const ux = dx / segLen, uy = dy / segLen;
        const nx = uy, ny = -ux;        // outward normal — matches applyFanFields
        const inx = -nx, iny = -ny;     // into the ground (housing side)

        // Field wash — linear gradient out to FAN_RANGE, alpha = strength map.
        // Fades with the shutdown timer so the wind visibly dies.
        if (fFade > 0.09) {
          const grad = ctx.createLinearGradient(x1, y1, x1 + nx * FAN_RANGE, y1 + ny * FAN_RANGE);
          grad.addColorStop(0,    `rgba(178, 140, 255, ${(0.13 * fFade).toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(178, 140, 255, ${(0.06 * fFade).toFixed(3)})`);
          grad.addColorStop(1,    'rgba(178, 140, 255, 0)');
          ctx.beginPath();
          ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
          ctx.lineTo(x2 + nx * FAN_RANGE, y2 + ny * FAN_RANGE);
          ctx.lineTo(x1 + nx * FAN_RANGE, y1 + ny * FAN_RANGE);
          ctx.closePath();
          ctx.fillStyle = grad;
          ctx.fill();
        }

        // Streaming dashes — lanes along the grille, dashes flowing outward.
        // Alpha and dash length shrink with distance = the falloff curve.
        // Suppressed entirely once the fan has shut down.
        if (!fShut) {
          ctx.lineWidth = 1.6;
          for (let L = 13; L < segLen; L += 26) {
            const lx = x1 + ux * L, ly = y1 + uy * L;
            const stagger = (Math.sin(L * 12.9898) * 0.5 + 0.5);
            for (let k = 0; k < 4; k++) {
              const off = (fTime * 130 + (k / 4 + stagger) * FAN_RANGE) % FAN_RANGE;
              const fall = 1 - off / FAN_RANGE;
              if (fall <= 0.04) continue;
              const wob = Math.sin(fTime * 3 + L) * 3;   // light turbulence
              const px = lx + nx * off + ux * wob;
              const py = ly + ny * off + uy * wob;
              const dashLen = 7 + 9 * fall;
              ctx.strokeStyle = `rgba(205, 175, 255, ${(0.55 * fall).toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(px, py);
              ctx.lineTo(px + nx * dashLen, py + ny * dashLen);
              ctx.stroke();
            }
          }
        }

        // Housing slab + louver ticks + bright grille edge. Pulse races as the
        // fan strains toward exhaustion; embers-dim while shut down.
        ctx.beginPath();
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.lineTo(x2 + inx * 9, y2 + iny * 9); ctx.lineTo(x1 + inx * 9, y1 + iny * 9);
        ctx.closePath();
        ctx.fillStyle = 'rgba(10, 4, 22, 0.9)';
        ctx.fill();
        ctx.strokeStyle = `rgba(190, 150, 255, ${(0.55 * Math.max(fFade, 0.25)).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let d = 8; d < segLen - 4; d += 14) {
          const tx = x1 + ux * d, ty = y1 + uy * d;
          ctx.moveTo(tx, ty); ctx.lineTo(tx + inx * 6, ty + iny * 6);
        }
        ctx.stroke();
        const fPulse = 0.5 + 0.5 * Math.sin(fTime * (6 + fStrain * 10) + x1 * 0.01);
        const edgeA  = fShut ? 0.25 * fFade + 0.12 : 0.7 + 0.3 * fPulse;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.strokeStyle = `rgba(196, 156, 255, ${edgeA.toFixed(3)})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    // Top stroke — grass, repulsor and fan handled separately above; ice in
    // pale blue, normal segments in the level's groundLine colour.
    ctx.lineJoin = 'miter';
    let inStroke = false, strokeSurf = 0;
    for (let i = 0; i < slice.length - 1; i++) {
      const p = slice[i];
      const pSurf = p[2] || 0;
      if (pSurf === 1 || pSurf === 3 || pSurf === 4 || pSurf === 5) { // drawn separately
        if (inStroke) { ctx.stroke(); inStroke = false; }
        continue;
      }
      const isIce    = pSurf === 2;
      const isRubber = pSurf === 9;
      if (!inStroke || pSurf !== strokeSurf) {
        if (inStroke) ctx.stroke();
        ctx.lineWidth   = isIce ? 2.5 : isRubber ? 5 : 2;
        ctx.strokeStyle = isIce ? '#b8dcf0' : isRubber ? 'rgba(60,210,80,0.95)' : COLORS.groundLine;
        ctx.beginPath(); ctx.moveTo(p[0], p[1]);
        inStroke = true; strokeSurf = pSurf;
      }
      ctx.lineTo(slice[i + 1][0], slice[i + 1][1]);
    }
    if (inStroke) ctx.stroke();

    // Death surfaces (type 5) — a pulsing lethal red glow over the segment.
    {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
      for (let i = 0; i < slice.length - 1; i++) {
        if ((slice[i][2] || 0) !== 5) continue;
        const a = slice[i], b = slice[i + 1];
        ctx.strokeStyle = `rgba(255,40,40,${(0.16 + 0.14 * pulse).toFixed(3)})`;
        ctx.lineWidth = 13;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.strokeStyle = `rgba(255,${(90 + 70 * pulse) | 0},70,0.95)`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
    }

    // Rubber surfaces (type 9) — highlight sheen + grip bumps above the green stroke.
    ctx.lineCap = 'round';
    for (let i = 0; i < slice.length - 1; i++) {
      if ((slice[i][2] || 0) !== 9) continue;
      const a = slice[i], b = slice[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const L = Math.hypot(dx, dy); if (L < 1) continue;
      let nx = dy / L, ny = -dx / L;               // upward (into air above floor)
      if (ny > 0) { nx = -nx; ny = -ny; }           // safety flip
      ctx.strokeStyle = 'rgba(160,255,140,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(a[0] + nx, a[1] + ny); ctx.lineTo(b[0] + nx, b[1] + ny); ctx.stroke();
      ctx.fillStyle = 'rgba(40,180,60,0.9)';
      const bumpCount = Math.floor(L / 10);
      for (let j = 1; j < bumpCount; j++) {
        const t = j / bumpCount;
        ctx.beginPath(); ctx.arc(a[0] + t * dx + nx * 2.5, a[1] + t * dy + ny * 2.5, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.lineCap = 'butt';

    // Wavy energy ribbons — the floor itself is deformed (see densify/animate); glow
    // along the real rippling surface.
    drawWavySurfaces(terrain, false, -1, 0, 0, 'surface');

    // Grass blades — blit from chunk cache (pre-rendered, static per level)
    if (grassCache.chunkH > 0) {
      const fc = Math.floor(leftEdge / GRASS_CHUNK_W);
      const lc = Math.floor(rightEdge / GRASS_CHUNK_W);
      for (let ci = fc; ci <= lc; ci++) {
        const chunk = grassCacheGetChunk(ci);
        if (chunk) ctx.drawImage(chunk, ci * GRASS_CHUNK_W, grassCache.offsetY);
      }
    }
  }

  // Underground rock ceiling — fills upward from its polyline. No-op otherwise.
  drawCeiling(leftEdge, rightEdge);

  // Floating-island terrain — standalone landmasses hovering above the ground.
  drawIslands();

  // --- DRAW HOLES & FLAGS ---
  for (const h of holes) {
    if (h.x < leftEdge - 100 || h.x > rightEdge + 100) continue;

    const hx  = h.x;
    // Ditch cups: h.y is the carved bottom, lip sits DITCH_DEPTH above it. Free
    // cups (islands / under overhangs): h.y is the surface lip, cup drops below it.
    const lipY = h.free ? h.y : (h.y - DITCH_DEPTH);
    const botY = h.free ? (h.y + DITCH_DEPTH) : h.y;

    // Rectangular cup interior: dark fill matching the shape geometry
    ctx.beginPath();
    ctx.moveTo(hx - DITCH_HALF, lipY);
    ctx.lineTo(hx - FLAT_HALF,  botY);
    ctx.lineTo(hx + FLAT_HALF,  botY);
    ctx.lineTo(hx + DITCH_HALF, lipY);
    ctx.closePath();
    ctx.fillStyle = '#171e13';
    ctx.fill();

    // Left wall highlight — faint lighter strip to suggest depth
    ctx.beginPath();
    ctx.moveTo(hx - DITCH_HALF, lipY);
    ctx.lineTo(hx - FLAT_HALF,  botY);
    ctx.lineTo(hx - FLAT_HALF + 6, botY);
    ctx.lineTo(hx - DITCH_HALF + 6, lipY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(60,80,50,0.5)';
    ctx.fill();

    {
      // Flag pole rises from the right lip
      const poleX    = hx + DITCH_HALF - 1;
      const poleTopY = lipY - 55;
      ctx.beginPath();
      ctx.moveTo(poleX, lipY);
      ctx.lineTo(poleX, poleTopY);
      ctx.strokeStyle = '#c8b89a';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Pennant: red until sunk, then muted green
      ctx.beginPath();
      ctx.moveTo(poleX,      poleTopY);
      ctx.lineTo(poleX - 23, poleTopY + 9);
      ctx.lineTo(poleX,      poleTopY + 18);
      ctx.closePath();
      ctx.fillStyle = (h.sunk || h.sunkSession) ? '#5a8a4a' : '#c84830';
      ctx.fill();

      // Hole number
      ctx.font = 'bold 9px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(h.label, poleX - 11, poleTopY + 9);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
  }

  // --- TEE LAUNCH MAT --- a level deck under the spawn point, so every tee-off
  // spot (the level's first or a Glider-planted one) reads as a deliberate pad.
  drawTeePad(leftEdge, rightEdge);

  // --- WATER --- drawn after terrain/holes so submerged ground shows through
  // the translucent fill, but before the ball so the ball reads as on top.
  drawWater();
  if (typeof drawVoid === 'function') drawVoid();   // sheer-walled void pits
  drawSplashes();

  // Enemies — drawn on the terrain (after water, before the ball) so they stand
  // on the ground and the ball reads on top of them. No-op when none are placed.
  drawEnemies();

  // Turret bodies — same terrain layer as the enemies (their rockets + fireballs
  // are a separate foreground pass below). No-op when none are placed.
  if (typeof drawTurrets === 'function') drawTurrets();

  // Windward windsock poles — world-space decoration, drawn on top of terrain.
  if (typeof drawWindsocksTerrain === 'function') drawWindsocksTerrain();

  // Slow-motion fields — translucent time-bubbles the ball passes through. Drawn
  // before the ball so it reads as travelling inside. No-op when none are placed.
  if (typeof drawSlowZones === 'function') drawSlowZones();

  // Neo-Concrete obstacles — thread-nets, colour-capes, then swinging critters,
  // on the terrain layer (before the ball, so the ball reads on top). No-op off
  // Tropicália.
  if (typeof drawTteia === 'function') drawTteia();
  if (typeof drawCapes === 'function') drawCapes();
  if (typeof drawBichos === 'function') drawBichos();

  // Cartographies — stamped ink splotches, the ball's inked flight path, the
  // surveyors' drawn lines, and the compass roses. No-op off that course.
  if (typeof drawCartographyWorld === 'function') drawCartographyWorld();

  // Sand nestle: a ball resting on the sand surface is drawn with its base
  // dipped just below the surface line — sand then laps over the submerged
  // sliver so it looks perched. Detected by proximity to the surface, not by
  // ball-centre-below-surface (which is no longer how sand physics work).
  const sandNestleBody = (ball.resting && holeAnim.state === null && !waterRespawn.pending)
    ? ballOnSandSurface() : null;

  // ball shadow — omitted when an object sits between the ball and the ground.
  // Use terrainFloorInfo so the shadow falls on the floor the ball is above,
  // not on an overhang ceiling above the ball.
  //
  // No shadow anywhere over a VOID span: the pit is bottomless (terrainFloorInfo
  // reports no floor there), so the terrainYAt fallback would anchor the shadow
  // to the erased basin surface — hovering mid-abyss when flying over the mouth,
  // or sitting ABOVE a ball that has already fallen past it. The final guard
  // (anchor genuinely beneath the ball) also catches any similar future case.
  const shadowFloor = terrainFloorInfo(ball.x, ball.y + ball.radius + H);
  const groundY = shadowFloor.y < Infinity ? shadowFloor.y : terrainYAt(ball.x);
  const _shadowOverVoid = typeof waterBodies !== 'undefined' &&
    waterBodies.some(v => (v.type || 'water') === 'void' && ball.x >= v.xMin && ball.x <= v.xMax);
  if (!_shadowOverVoid && isFinite(groundY) && groundY > ball.y &&
      !waterRespawn.pending && !(typeof enemyHoldingBall === 'function' && enemyHoldingBall()) && !ballOverSand() && !objectBlocksShadow()) {
    const shadowAlpha = Math.max(0, Math.min(1, 1 - (groundY - ball.y) / 200));
    ctx.beginPath();
    ctx.ellipse(ball.x, groundY - 1, ball.radius * 1.3, ball.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(42, 24, 16, ${0.35 * shadowAlpha})`;
    ctx.fill();
  }

  // ball — either normal or sinking animation
  let drawR = ball.radius;
  let drawX = ball.x;
  let drawY = ball.y;
  let ballAlpha = 1;

  if (holeAnim.state === 'sinking') {
    const t = holeAnim.timer / holeAnim.duration;
    const ease = t * t; // accelerate into hole
    const h = holes[holeAnim.holeIdx];
    // Interpolate toward hole centre + shrink to zero
    drawX = holeAnim.startX + (h.x - holeAnim.startX) * ease;
    drawY = holeAnim.startY + (h.y - holeAnim.startY) * ease;
    drawR = holeAnim.startR * (1 - ease);
    ballAlpha = 1 - ease * 0.8;
  } else if (waterRespawn.pending) {
    if (waterRespawn.explode) {
      // Lava blast: the ball is consumed by the fireball — just hide it until it
      // respawns. The expanding missileFlash supplies the explosion visual.
      ballAlpha = 0;
    } else {
      // Sinking-into-water animation: ease the ball down from where it splashed
      // and fade it out before it returns at the dry rest point.
      const p = 1 - waterRespawn.timer / WATER_RESPAWN_DELAY; // 0 → 1
      drawX = waterRespawn.x;
      drawY = waterRespawn.y + p * 26;
      ballAlpha = Math.max(0, 1 - p * 1.25);
    }
  } else if (sandNestleBody) {
    // Animate the ball sinking into sand: starts flush on the surface, eases
    // down to SAND_BALL_SINK px below it over SAND_SINK_DURATION ticks.
    const _t = sandSinkAnim.active ? sandSinkAnim.timer / SAND_SINK_DURATION : 1;
    const _ease = _t * _t * (3 - 2 * _t); // smoothstep 0 → 1
    drawY = sandNestleBody.y + SAND_BALL_SINK * _ease - drawR;
  }

  // Hidden while an enemy has it in its mouth.
  if (typeof enemyHoldingBall === 'function' && enemyHoldingBall()) ballAlpha = 0;

  if (holeAnim.state !== 'done' && drawR > 0.5) {
    ctx.globalAlpha = ballAlpha;
    // The cube uses its real tumbling angle; round balls fake a roll from x.
    const _roll = isCubeBall() ? ball.angle : drawX / Math.max(2, drawR);
    drawBallVisual(ctx, drawX, drawY, drawR, selectedBall, _roll);
    // Sumi ink coat / submerged locator ring (Cartographies only, no-op elsewhere).
    if (typeof drawInkBallCoat === 'function') drawInkBallCoat(drawX, drawY, drawR);
    ctx.globalAlpha = 1;
    // Sand laps over the submerged base of the ball (drawn after so it occludes).
    if (sandNestleBody) drawSandNestle(drawX, drawY, drawR, sandNestleBody.y);
  }

  // flap / super-flap flash ring — brief burst to make the action feel registered.
  // (Slams get their own cooldown-aware treatment below.)
  if (flapTimer > 0 && (flashType === 'flap' || flashType === 'superflap')) {
    const duration = flashType === 'superflap' ? 12 : params.flapCooldown;
    const alpha = flapTimer / duration;
    const radius = ball.radius + 4 + (duration - flapTimer) * 0.8;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = flashType === 'superflap'
      ? `rgba(80, 220, 160, ${alpha})`
      : `rgba(120, 200, 240, ${alpha})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Slam cooldown ring — the heart of the "did my press register?" fix. While the
  // slam recharges, a ring hugs the ball: a dim full-circle track with a bright arc
  // that sweeps clockwise from the top, filling as the cooldown elapses. When it
  // completes the slam is ready (see the green pop below). A brief outward burst in
  // the first few frames keeps the satisfying "it fired" kick. Driven purely off
  // slamTimer (not flashType) so a flap mid-cooldown can't blank the indicator.
  if (slamTimer > 0) {
    const dur     = params.slamCooldown;
    const elapsed = dur - slamTimer;       // 0 at slam → dur at ready
    const recharge = dur > 0 ? elapsed / dur : 1;
    const col = slamSuper ? '255, 160, 0' : '220, 100, 60';

    // Outward "it fired" burst — quick pop right after the slam.
    if (elapsed < SLAM_BURST_FRAMES) {
      const bt = 1 - elapsed / SLAM_BURST_FRAMES; // 1 → 0
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius + 4 + (1 - bt) * 14, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${col}, ${bt * 0.9})`;
      ctx.lineWidth = slamSuper ? 3 : 2;
      ctx.stroke();
    }

    // Recharge ring hugging the ball.
    const rr = ball.radius + 5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, rr, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${col}, 0.16)`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, rr, -Math.PI / 2, -Math.PI / 2 + recharge * Math.PI * 2);
    ctx.strokeStyle = `rgba(${col}, ${0.5 + recharge * 0.45})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Slam "ready again" pop — a soft green ring the instant the cooldown clears, so the
  // moment the slam comes back online is unmistakable.
  if (slamReadyFlash > 0) {
    const rt = slamReadyFlash / SLAM_READY_FRAMES; // 1 → 0
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius + 5 + (1 - rt) * 6, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(120, 230, 150, ${rt * 0.8})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Slam "not yet" blink — a dashed red ring when a press is rejected mid-cooldown,
  // so the press visibly registers even though it didn't fire.
  if (slamDeniedFlash > 0) {
    const dt = slamDeniedFlash / SLAM_DENIED_FRAMES;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius + 7, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(210, 60, 50, ${dt * 0.75})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Super-flap pool ring — depletes as the sustained lift drains the time pool.
  // Only shown while the flight is actively firing, and it fades: in fast when you
  // engage the flight, out fast the moment you stop (so a release leaves a quick
  // fade-out, and re-holding fades it straight back in).
  {
    const sfMax = superFlapMaxFrames();
    const active = superFlapActive && superFlapPool > 0;
    // Ease toward the target opacity: ~4 frames in, ~9 frames out.
    const target = active ? 1 : 0;
    if (sfRingFade < target)      sfRingFade = Math.min(target, sfRingFade + 0.28);
    else if (sfRingFade > target) sfRingFade = Math.max(target, sfRingFade - 0.11);
    if (sfRingFade > 0.01 && superFlapPool > 0 && !ball.resting && game.superFlapLevel > 0) {
      const ratio = Math.min(1, superFlapPool / sfMax);
      const r     = ball.radius + 8;
      const f     = sfRingFade;
      // Dim full-circle track
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(80, 220, 160, ${(0.18 * f).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      // Remaining-time arc — shrinks clockwise from top as the pool drains
      const alpha = (0.4 + ratio * 0.55) * f;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, r, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2);
      ctx.strokeStyle = `rgba(80, 220, 160, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  // Super-slam charge ring — fills as the player holds Z.
  // Visual ratio uses the Lv-5 max as the denominator so the ring caps at level/5
  // of the full circle (Lv 1 → 20%, Lv 5 → 100%). Fill rate is constant across levels.
  if (superSlamHeld && game.superSlamLevel > 0 && !ball.resting && !superSlamFiredThisShot) {
    const max   = superSlamMaxCharge();
    const ratio = Math.min(superSlamCharge, max) / (SUPER_SLAM_FRAMES_PER_LEVEL * SUPER_SLAM_MAX_LEVEL);
    const r     = ball.radius + 7 + ratio * 3;
    // Dim track
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 140, 0, 0.22)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Filling arc — grows clockwise from top
    if (ratio > 0) {
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, r, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2);
      ctx.strokeStyle = `rgba(255, ${Math.round(160 - ratio * 60)}, 0, ${0.55 + ratio * 0.45})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  // aim line
  if (aiming && aimCurrent) {
    const dx = aimStart[0] - aimCurrent[0];
    const dy = aimStart[1] - aimCurrent[1];
    const driveBoost = 1 + game.driveLevel * 0.20;
    const extendedMax = params.maxDragDist * driveBoost;
    const dist = Math.min(Math.hypot(dx, dy), extendedMax);
    const angle = Math.atan2(dy, dx);

    // Inaccuracy cone opens up only past the un-upgraded max, scaling with how
    // far you've pushed into the drive zone (0 at threshold → full at extended max)
    const excess = Math.max(0, dist - params.maxDragDist);
    const excessSpan = params.maxDragDist * (driveBoost - 1);
    const excessRatio = excessSpan > 0 ? excess / excessSpan : 0;
    const halfCone = (Math.PI / 180) * 3.5 * game.driveLevel * excessRatio;

    ctx.strokeStyle = COLORS.aim;
    ctx.fillStyle = COLORS.aim;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);

    if (halfCone > 0) {
      // Drive zone — single line has become two diverging lines
      const x1 = ball.x + Math.cos(angle - halfCone) * dist;
      const y1 = ball.y + Math.sin(angle - halfCone) * dist;
      const x2 = ball.x + Math.cos(angle + halfCone) * dist;
      const y2 = ball.y + Math.sin(angle + halfCone) * dist;
      ctx.beginPath();
      ctx.moveTo(ball.x, ball.y); ctx.lineTo(x1, y1);
      ctx.moveTo(ball.x, ball.y); ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x1, y1, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x2, y2, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const ux = Math.cos(angle), uy = Math.sin(angle);
      // Portal continuation: if the aim ray enters a live portal's throat, the
      // remaining length continues out of its twin along the mapped direction
      // (same angle-relative rule as the real warp), tinted to the pair colour
      // so you can see exactly which gate you're threading.
      const warp = (typeof portalAimTrace === 'function')
        ? portalAimTrace(ball.x, ball.y, ux, uy, dist) : null;
      if (warp) {
        const duo = PORTAL_PAIR_COLORS[warp.pair % PORTAL_PAIR_COLORS.length];
        ctx.beginPath();
        ctx.moveTo(ball.x, ball.y);
        ctx.lineTo(warp.hitX, warp.hitY);
        ctx.stroke();
        const rem = dist - warp.t;
        const ex = warp.exitX + warp.dirX * rem;
        const ey = warp.exitY + warp.dirY * rem;
        ctx.strokeStyle = duo[0];
        ctx.beginPath();
        ctx.moveTo(warp.exitX, warp.exitY);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);
        // Entry ring + end dot, both in the pair colour.
        ctx.beginPath();
        ctx.arc(warp.hitX, warp.hitY, 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = duo[0];
        ctx.beginPath();
        ctx.arc(ex, ey, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const ex = ball.x + ux * dist;
        const ey = ball.y + uy * dist;
        ctx.beginPath();
        ctx.moveTo(ball.x, ball.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(ex, ey, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // BIRDIE! text — drawn near the ball after the slam/flap rings so it sits on top.
  drawBirdieFlash();

  // Glass shards — flying debris in the foreground (over terrain & ball).
  if (typeof drawGlassShards === 'function') drawGlassShards();

  // Demolition missile + its explosion flash — foreground, world space.
  drawMissile();
  // Tee glider + its "tee planted" celebration — same layer as the missile.
  drawPlane();
  drawPlaneEffects();
  // Compulsory-launch prompt floating above the resting ball, when an exotic is armed.
  if (typeof drawArmedExoticPrompt === 'function') drawArmedExoticPrompt();
  // Lava spit bubbles — above the ball so they read as airborne; the explosion
  // flash below is drawn last so a detonation covers them.
  drawLavaSpits();
  drawMissileFlash();
  // Per-object debris particles from the missile blast — drawn after the main flash
  // so individual object explosions pop on top of the fireball.
  if (typeof drawMissileDebris === 'function') drawMissileDebris();
  // Falling asteroids + their craters/impacts (Asteroid Storm only): telegraphs,
  // fiery trails, rock bodies, then impact flashes & debris on top.
  if (typeof drawAsteroids === 'function') drawAsteroids();
  // Turret rockets + their fireballs — foreground, world space (same layer as the
  // missile flash so explosions read over the ball/terrain).
  if (typeof drawTurretProjectiles === 'function') drawTurretProjectiles();

  // Out-of-bounds boundary markers. Standard courses get the hazard-red dashes;
  // Cartographies swaps them for a black ruled map-edge with a gold margin tick;
  // the Spire's edges are CHARGED RAILS — a pulsing electric line that flings the
  // ball down (see game-physics), so they can't be climbed.
  const OOB_LEFT = -200, OOB_RIGHT = WORLD_WIDTH;
  const top = camera.y - 200, bot = camera.y + H + 200;
  const _cartoOOB = currentLevel && currentLevel.cartography;
  const _spireOOB = currentLevel && currentLevel.spire;
  const _oobPulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.008);
  const _oobLine  = _spireOOB ? `rgba(150,205,255,${0.4 + 0.4 * _oobPulse})`
                  : _cartoOOB ? 'rgba(28,26,22,0.55)'  : 'rgba(200,72,40,0.45)';
  const _oobFill  = _spireOOB ? 'rgba(120,180,255,0.06)'
                  : _cartoOOB ? 'rgba(28,26,22,0.05)'  : 'rgba(200,72,40,0.04)';
  const _oobText  = _spireOOB ? 'rgba(190,225,255,0.8)'
                  : _cartoOOB ? 'rgba(201,162,75,0.75)' : 'rgba(200,72,40,0.6)';
  [[OOB_LEFT, _spireOOB ? '⚡' : '← out'], [OOB_RIGHT, _spireOOB ? '⚡' : 'out →']].forEach(([bx, label]) => {
    ctx.save();
    if (_spireOOB) {
      // Charged rail — a soft outer glow under a bright inner line.
      ctx.strokeStyle = 'rgba(120,180,255,0.18)';
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(bx, top); ctx.lineTo(bx, bot); ctx.stroke();
    }
    ctx.strokeStyle = _oobLine;
    ctx.lineWidth = _spireOOB ? 2.5 : 2;
    ctx.setLineDash(_spireOOB ? [3, 7] : _cartoOOB ? [14, 5, 3, 5] : [7, 6]);   // map-margin / rail dash
    ctx.beginPath(); ctx.moveTo(bx, top); ctx.lineTo(bx, bot); ctx.stroke();
    ctx.setLineDash([]);
    if (_cartoOOB) {
      // A second hairline just outside — the double-ruled border of an old plate.
      const off = bx === OOB_LEFT ? -7 : 7;
      ctx.strokeStyle = 'rgba(201,162,75,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(bx + off, top); ctx.lineTo(bx + off, bot); ctx.stroke();
    }
    // Hazard fill on the far side
    const fillW = bx === OOB_LEFT ? -3000 : 3000;
    ctx.fillStyle = _oobFill;
    ctx.fillRect(bx, top, fillW, bot - top);
    // Label
    ctx.font = _spireOOB ? '13px ui-monospace, monospace' : '9px ui-monospace, monospace';
    ctx.fillStyle = _oobText;
    const lx = bx === OOB_LEFT ? bx + 6 : bx - (_spireOOB ? 18 : 36);
    ctx.fillText(label, lx, camera.y + H * 0.18);
    ctx.restore();
  });

  // The Spire's edge-fling flash (world space, on top of the rail). No-op elsewhere.
  if (typeof drawSpireForeground === 'function') drawSpireForeground();

  // Terrain editor overlay — dots on draggable points
  teDrawOverlay();

  ctx.restore();

  // Wind (Windward only) — drawn in SCREEN space, outside the camera transform:
  // blowing spindrift across the whole scene, then the windsock/strength gauge.
  if (typeof drawWindStreaks === 'function') drawWindStreaks();
  if (typeof drawWindHud === 'function') drawWindHud();
}

// Draw the floating-island terrain (game-setup.js `islands`): each closed
// world-space polygon painted as a chunk of ground — body fill, a darker
// underside for depth, a grassy cap stroked along its upward-facing edges, and
// the ground outline. All in the live COLORS palette so islands match the level
// theme (green meadow, desert sand, cave rock…). No-op when there are none.
// Draw a painted surface's VISUAL along one edge, growing/blowing along the
// outward normal (nx,ny) into the open air (so grass on an island top sticks UP,
// a ceiling fan blows DOWN, etc.). 1 grass · 2 ice · 3 repulsor · 4 fan · 5 death.
function _drawSurfaceEdge(ax, ay, bx, by, surf, pulse, nx, ny) {
  if (isWavySurf(surf)) return;   // wavy ribbons are drawn run-at-a-time elsewhere
  const dx = bx - ax, dy = by - ay;
  const segLen = Math.hypot(dx, dy);
  if (segLen < 1) return;
  const ux = dx / segLen, uy = dy / segLen;          // along the edge
  if (nx === undefined) { nx = -uy; ny = ux; }        // fallback normal

  if (surf === 5) {                                    // DEATH — pulsing red glow
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255,40,40,${(0.16 + 0.14 * pulse).toFixed(3)})`; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = `rgba(255,${(90 + 70 * pulse) | 0},70,0.95)`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.lineCap = 'butt';
    return;
  }

  if (surf === 1) {                                    // GRASS — matches the floor's
    // two-layer curved blades (count = len/6), grown along the normal (nx,ny)
    // with the lean carried along the tangent (ux,uy) so it works any orientation.
    const g1 = (typeof COLORS !== 'undefined' && COLORS.grass1) || '#4a8228';
    const g2 = (typeof COLORS !== 'undefined' && COLORS.grass2) || '#3d6e20';
    ctx.lineCap = 'round';
    const count = Math.max(1, Math.floor(segLen / 6));
    for (let layer = 0; layer < 2; layer++) {
      ctx.lineWidth = layer === 0 ? 1.5 : 1;
      ctx.strokeStyle = layer === 0 ? g1 : g2;
      for (let j = 0; j <= count; j++) {
        const t = (j + (layer === 1 ? 0.5 : 0)) / count;
        if (t > 1) continue;
        const px = ax + t * dx, py = ay + t * dy;
        const phase = (px * 0.41 + py * 0.17) % (Math.PI * 2);
        const h    = layer === 0 ? 13 + Math.sin(phase) * 4 : 8 + Math.sin(phase * 1.3 + 1) * 2;
        const tilt = Math.sin(phase * 1.9) * 0.45;
        const tipX = px + nx * h + ux * tilt * h,        tipY = py + ny * h + uy * tilt * h;
        const cpX  = px + nx * h * 0.55 + ux * tilt * h * 0.3, cpY = py + ny * h * 0.55 + uy * tilt * h * 0.3;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(cpX, cpY, tipX, tipY); ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';
    return;
  }

  if (surf === 9) {                                    // RUBBER — green mat + grip bumps
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(60,210,80,0.95)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,255,140,0.5)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ax + nx, ay + ny); ctx.lineTo(bx + nx, by + ny); ctx.stroke();
    ctx.fillStyle = 'rgba(40,180,60,0.9)';
    const bumpStep = 10;
    const bumpCount = Math.floor(segLen / bumpStep);
    for (let j = 1; j < bumpCount; j++) {
      const t = j / bumpCount;
      const px = ax + t * dx + nx * 2.5, py = ay + t * dy + ny * 2.5;
      ctx.beginPath(); ctx.arc(px, py, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineCap = 'butt';
    return;
  }

  if (surf === 2) {                                    // ICE — frosted band + sheen
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(184,220,240,0.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ax + nx, ay + ny); ctx.lineTo(bx + nx, by + ny); ctx.stroke();
    ctx.lineCap = 'butt';
    return;
  }

  // FAN (4) and REPULSOR (3) — mirror the FLOOR fan visual: a translucent field
  // wash all the way out to FAN_RANGE + dashes streaming outward (brighter/longer
  // near the grille), so the field reads at its true size in any direction. (On
  // ceilings/islands a repulsor pushes like a fan, so it shares this look, cyan.)
  const isRep = surf === 3;
  const RANGE = (typeof FAN_RANGE !== 'undefined') ? FAN_RANGE : 280;
  const fShut = (typeof fanHover !== 'undefined') && fanHover.shuttingDown;
  const fFade = fShut ? Math.max(0.08, fanHover.shutdownTimer / ((typeof FAN_SHUTOFF_TICKS !== 'undefined') ? FAN_SHUTOFF_TICKS : 60)) : 1;
  const fTime = performance.now() / 1000;
  const wash  = isRep ? '40, 230, 205' : '178, 140, 255';
  const dashC = isRep ? '150, 255, 240' : '205, 175, 255';
  const edgeC = isRep ? '0, 232, 200'   : '196, 156, 255';
  const inx = -nx, iny = -ny;

  // Field wash.
  if (fFade > 0.09) {
    const grad = ctx.createLinearGradient(ax, ay, ax + nx * RANGE, ay + ny * RANGE);
    grad.addColorStop(0,    `rgba(${wash}, ${(0.13 * fFade).toFixed(3)})`);
    grad.addColorStop(0.45, `rgba(${wash}, ${(0.06 * fFade).toFixed(3)})`);
    grad.addColorStop(1,    `rgba(${wash}, 0)`);
    ctx.beginPath();
    ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    ctx.lineTo(bx + nx * RANGE, by + ny * RANGE);
    ctx.lineTo(ax + nx * RANGE, ay + ny * RANGE);
    ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();
  }
  // Streaming dashes.
  if (!fShut) {
    ctx.lineWidth = 1.6;
    for (let L = 13; L < segLen; L += 26) {
      const lx = ax + ux * L, ly = ay + uy * L;
      const stagger = Math.sin(L * 12.9898) * 0.5 + 0.5;
      for (let k = 0; k < 4; k++) {
        const off  = (fTime * 130 + (k / 4 + stagger) * RANGE) % RANGE;
        const fall = 1 - off / RANGE;
        if (fall <= 0.04) continue;
        const wob  = Math.sin(fTime * 3 + L) * 3;
        const px = lx + nx * off + ux * wob, py = ly + ny * off + uy * wob;
        const dashLen = 7 + 9 * fall;
        ctx.strokeStyle = `rgba(${dashC}, ${(0.55 * fall).toFixed(3)})`;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + nx * dashLen, py + ny * dashLen); ctx.stroke();
      }
    }
  }
  // Housing strip (into the surface) + louver ticks + bright grille edge.
  ctx.beginPath();
  ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
  ctx.lineTo(bx + inx * 9, by + iny * 9); ctx.lineTo(ax + inx * 9, ay + iny * 9);
  ctx.closePath();
  ctx.fillStyle = isRep ? 'rgba(0,8,14,0.9)' : 'rgba(10,4,22,0.9)';
  ctx.fill();
  ctx.strokeStyle = `rgba(${edgeC}, ${(0.5 * Math.max(fFade, 0.25)).toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let d = 8; d < segLen - 4; d += 14) {
    const tx = ax + ux * d, ty = ay + uy * d;
    ctx.moveTo(tx, ty); ctx.lineTo(tx + inx * 6, ty + iny * 6);
  }
  ctx.stroke();
  const fp = 0.5 + 0.5 * Math.sin(fTime * 6 + ax * 0.01);
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
  ctx.strokeStyle = `rgba(${edgeC}, ${(fShut ? 0.25 * fFade + 0.12 : 0.7 + 0.3 * fp).toFixed(3)})`;
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

// Neon glow traced along an already-deformed surface run (floor/ceiling). No
// displacement here — the vertices ARE the wave.
function _drawWavyGlow(verts, code) {
  const cfg = WAVY_SURF[code];
  if (!cfg || verts.length < 2) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const trace = () => {
    ctx.beginPath(); ctx.moveTo(verts[0][0], verts[0][1]);
    for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i][0], verts[i][1]);
  };
  trace(); ctx.strokeStyle = `rgba(${cfg.glow},0.14)`; ctx.lineWidth = 10; ctx.stroke();
  trace(); ctx.strokeStyle = `rgba(${cfg.glow},0.26)`; ctx.lineWidth = 4;  ctx.stroke();
  trace(); ctx.strokeStyle = `rgba(${cfg.core},0.85)`; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
}

// Cosmetic displaced overlay for island edges (which can't deform). Rides the
// outward normal; same glow as the real surface, no beads.
function _drawWavyOverlay(verts, vN, code, t) {
  const cfg = WAVY_SURF[code];
  const n = verts.length;
  if (!cfg || n < 2) return;
  const S = new Array(n); S[0] = 0;
  for (let i = 1; i < n; i++)
    S[i] = S[i - 1] + Math.hypot(verts[i][0] - verts[i - 1][0], verts[i][1] - verts[i - 1][1]);
  const total = S[n - 1];
  if (total < 8) return;
  const step = Math.max(3, Math.min(11, cfg.wavelength / 16));
  const pts = []; let seg = 0;
  for (let s = 0; s <= total + 0.001; s += step) {
    const sc = Math.min(s, total);
    while (seg < n - 2 && S[seg + 1] < sc) seg++;
    const segLen = (S[seg + 1] - S[seg]) || 1;
    const f = Math.min(1, Math.max(0, (sc - S[seg]) / segLen));
    const x = verts[seg][0] + (verts[seg + 1][0] - verts[seg][0]) * f;
    const y = verts[seg][1] + (verts[seg + 1][1] - verts[seg][1]) * f;
    let nx = vN[seg][0] + (vN[seg + 1][0] - vN[seg][0]) * f;
    let ny = vN[seg][1] + (vN[seg + 1][1] - vN[seg][1]) * f;
    const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
    const d = _wavyDisp(code, sc, total, t);
    pts.push([x + nx * d, y + ny * d]);
  }
  if (pts.length < 2) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const trace = () => {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  };
  trace(); ctx.strokeStyle = `rgba(${cfg.glow},0.14)`; ctx.lineWidth = 10; ctx.stroke();
  trace(); ctx.strokeStyle = `rgba(${cfg.glow},0.26)`; ctx.lineWidth = 4;  ctx.stroke();
  trace(); ctx.strokeStyle = `rgba(${cfg.core},0.85)`; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
}

// Walk a polyline and draw each maximal run of consecutive same-code wavy edges.
// mode 'surface' (floor/ceiling): the run vertices are already deformed → glow
// along them. mode 'overlay' (islands): displace along the outward normal. `side`
// -1 floor · +1 ceiling; for islands pass closed=true and the centroid (cx,cy).
function drawWavySurfaces(points, closed, side, cx, cy, mode) {
  const n = points.length;
  if (n < 2) return;
  const overlay = (mode === 'overlay');
  const t = overlay ? performance.now() / 1000 : 0;
  const edgeCount = closed ? n : n - 1;
  const vL = camera.x - 80,  vR = camera.x + W + 80;
  const vT = camera.y - 200, vB = camera.y + H + 200;

  let i = 0;
  while (i < edgeCount) {
    const code = points[i][2] || 0;
    if (!isWavySurf(code)) { i++; continue; }
    let j = i;
    while (j < edgeCount && (points[j][2] || 0) === code) j++;

    const eN = []; let any = false;
    for (let e = i; e < j; e++) {
      const a = points[e % n], b = points[(e + 1) % n];
      if (Math.max(a[0], b[0]) >= vL && Math.min(a[0], b[0]) <= vR &&
          Math.max(a[1], b[1]) >= vT && Math.min(a[1], b[1]) <= vB) any = true;
      if (overlay) {
        let nx = -(b[1] - a[1]), ny = (b[0] - a[0]);
        const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
        if (closed) {
          const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
        } else if (side < 0) { if (ny > 0) { nx = -nx; ny = -ny; } }
        else                 { if (ny < 0) { nx = -nx; ny = -ny; } }
        eN.push([nx, ny]);
      }
    }
    if (!any) { i = j; continue; }

    const verts = [];
    for (let v = 0; v <= j - i; v++) { const p = points[(i + v) % n]; verts.push([p[0], p[1]]); }

    if (overlay) {
      const vNorm = [];
      for (let v = 0; v <= j - i; v++) {
        let nx = 0, ny = 0;
        if (v - 1 >= 0)    { nx += eN[v - 1][0]; ny += eN[v - 1][1]; }
        if (v < eN.length) { nx += eN[v][0];     ny += eN[v][1]; }
        const L = Math.hypot(nx, ny) || 1; vNorm.push([nx / L, ny / L]);
      }
      _drawWavyOverlay(verts, vNorm, code, t);
    } else {
      _drawWavyGlow(verts, code);
    }
    i = j;
  }
}

function drawIslands() {
  // Draw the PHYSICS runtime copy (runtimeIslands): it carries the densified,
  // wave-deformed geometry that collideIslands() bounces off, so the drawn body
  // and the collidable surface are one and the same. Fall back to the raw editor
  // array only if the runtime hasn't been built yet.
  const _isles = (typeof runtimeIslands !== 'undefined' && runtimeIslands.length) ? runtimeIslands
               : (typeof islands !== 'undefined' ? islands : []);
  if (_isles.length === 0) return;
  const _islPulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
  const viewL = camera.x - 60, viewR = camera.x + W + 60;
  const viewT = camera.y - 60, viewB = camera.y + H + 60;
  for (let _ii = 0; _ii < _isles.length; _ii++) {
    const poly = _isles[_ii];
    if (poly.length < 3) continue;
    // Bounding box (for viewport cull) + centroid (for outward-normal test).
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, cx = 0, cy = 0;
    for (const [x, y] of poly) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      cx += x; cy += y;
    }
    if (maxX < viewL || minX > viewR || maxY < viewT || minY > viewB) continue;
    cx /= poly.length; cy /= poly.length;

    // Tropicália panels + Spire climbing holds paint themselves as bold colour
    // slabs; fall through to the default terrain look on every other course (and
    // any untagged island).
    if (typeof drawNeoIslandBody === 'function' && drawNeoIslandBody(poly, _ii)) continue;
    if (typeof drawSpireIslandBody === 'function' && drawSpireIslandBody(poly, _ii)) continue;

    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
      ctx.closePath();
    };

    // Per-island colour override from the editor's recolour tool (currentLevel
    // .islandColors[idx].col). Falls back to the theme ground colour when unset.
    const _ovr = (typeof currentLevel !== 'undefined' && currentLevel &&
                  Array.isArray(currentLevel.islandColors) && currentLevel.islandColors[_ii] &&
                  currentLevel.islandColors[_ii].col) || null;

    // Body fill.
    trace();
    ctx.fillStyle = _ovr || COLORS.ground;
    ctx.fill();

    // Darker underside — clip to the island and shade its lower half for depth.
    ctx.save();
    trace();
    ctx.clip();
    const midY = minY + (maxY - minY) * 0.5;
    ctx.fillStyle = _ovr ? ((typeof _spireShade === 'function') ? _spireShade(_ovr, -0.24) : COLORS.groundMid)
                         : COLORS.groundMid;
    ctx.fillRect(minX - 2, midY, (maxX - minX) + 4, (maxY - midY) + 4);
    ctx.restore();

    // Grassy cap — stroke the upward-facing edges (outward normal points up).
    ctx.strokeStyle = COLORS.grass1;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      let nx = -(b[1] - a[1]), ny = (b[0] - a[0]);
      const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; } // make it the OUTWARD normal
      if (ny < -0.35) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); } // faces up → grass
    }
    ctx.stroke();
    ctx.lineCap = 'butt';

    // Ground outline.
    trace();
    ctx.strokeStyle = COLORS.groundLine;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Painted surface overlays on individual island edges — grown along the
    // OUTWARD normal (away from the island centroid) so visuals face open air.
    for (let i = 0; i < poly.length; i++) {
      const s = poly[i][2] || 0;
      if (!s) continue;
      const a = poly[i], b = poly[(i + 1) % poly.length];
      let nx = -(b[1] - a[1]), ny = (b[0] - a[0]);
      const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; } // outward
      _drawSurfaceEdge(a[0], a[1], b[0], b[1], s, _islPulse, nx, ny);
    }

    // Wavy surfaces on island edges — drawn in 'surface' mode along the already
    // wave-deformed runtime vertices, so the glow rides the same crests the ball
    // collides with (matches terrain/ceiling).
    drawWavySurfaces(poly, true, 0, cx, cy, 'surface');
  }
}

// Draw the Underground rock ceiling — the mirror of the inline floor block in
// draw(). Fills UPWARD from the ceiling polyline to above the viewport, paints a
// darker band just inside the rock at the cave face, and strokes the face line.
// No-op (and cheap early return) on every level that ships no ceiling.
function drawCeiling(leftEdge, rightEdge) {
  if (!ceiling || ceiling.length < 2) return;

  // Same overhang-tolerant slice as the floor: include every segment whose
  // x-bounding-box overlaps a padded viewport, then let canvas clip the rest.
  const SLICE_PAD = 600;
  const sliceLx = camera.x - SLICE_PAD, sliceRx = camera.x + W + SLICE_PAD;
  let fi = ceiling.length, li = -1;
  for (let i = 0; i < ceiling.length - 1; i++) {
    const sx1 = ceiling[i][0], sx2 = ceiling[i + 1][0];
    if (Math.max(sx1, sx2) >= sliceLx && Math.min(sx1, sx2) <= sliceRx) {
      if (i     < fi) fi = i;
      if (i + 1 > li) li = i + 1;
    }
  }
  if (fi > li) { fi = 0; li = Math.max(0, ceiling.length - 1); }
  let slice = ceiling.slice(fi, li + 1);
  if (slice.length < 2) return;

  // Extend past the viewport edges so the rock never ends in mid-air.
  const drawLeft = leftEdge - 600, drawRight = rightEdge + 600;
  if (slice[0][0] > drawLeft) slice = [[drawLeft, slice[0][1]], ...slice];
  const last = slice[slice.length - 1];
  if (last[0] < drawRight) slice = [...slice, [drawRight, last[1]]];

  // The rock fills everything ABOVE the ceiling line, up past the top of view.
  const topY = camera.y - 200;
  const traceCeilingShape = () => {
    ctx.beginPath();
    ctx.moveTo(slice[0][0], topY);
    for (const [x, y] of slice) ctx.lineTo(x, y);
    ctx.lineTo(slice[slice.length - 1][0], topY);
    ctx.closePath();
  };

  // Base rock fill.
  traceCeilingShape();
  ctx.fillStyle = COLORS.ground;
  ctx.fill();

  // Darker band just inside the rock at the cave face (above the line), clipped
  // to the rock so it can't bleed past the face stroke at slope changes.
  ctx.save();
  traceCeilingShape();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(slice[0][0], slice[0][1] - 14);
  for (const [x, y] of slice) ctx.lineTo(x, y - 14);
  for (let i = slice.length - 1; i >= 0; i--) ctx.lineTo(slice[i][0], slice[i][1]);
  ctx.closePath();
  ctx.fillStyle = COLORS.groundMid;
  ctx.fill();
  ctx.restore();

  // Cave-face stroke.
  ctx.lineJoin = 'miter';
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.groundLine;
  ctx.beginPath();
  ctx.moveTo(slice[0][0], slice[0][1]);
  for (let i = 1; i < slice.length; i++) ctx.lineTo(slice[i][0], slice[i][1]);
  ctx.stroke();

  // Painted surface overlays on the cave face (iterate the real ceiling array so
  // the synthetic slice end-caps don't get treated as surfaced).
  const cPulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
  const cL = camera.x - 80, cR = camera.x + W + 80;
  for (let i = 0; i < ceiling.length - 1; i++) {
    const s = ceiling[i][2] || 0;
    if (!s) continue;
    const a = ceiling[i], b = ceiling[i + 1];
    if (Math.max(a[0], b[0]) < cL || Math.min(a[0], b[0]) > cR) continue;
    // Outward normal points DOWN into the cave (grass hangs, fan blows down).
    let nx = -(b[1] - a[1]), ny = (b[0] - a[0]);
    const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
    if (ny < 0) { nx = -nx; ny = -ny; }
    _drawSurfaceEdge(a[0], a[1], b[0], b[1], s, cPulse, nx, ny);
  }

  // Wavy ribbons on the cave face — the ceiling is deformed too; glow along it.
  drawWavySurfaces(ceiling, false, 1, 0, 0, 'surface');
}

// Draw every visible water body. Each is a filled region between the rippling
// surface line and the terrain beneath it, with a depth gradient, a bright
// surface stroke, and a faint sheen band just under the surface so it reads as
// genuinely wet. Performance notes:
//   • wave() is only called for the on-screen strip — off-screen sections are
//     straight lines (canvas clips them, the curve is never visible anyway).
//   • rimPoint() is skipped for off-screen rims; waterY is close enough and
//     saves 3-4 terrainYAt() calls per invisible edge.
//   • The sheen is drawn without ctx.clip() — it's 7px at 14% alpha, and any
//     rim bleed is imperceptible, saving one expensive GPU statechange per body.
function drawWater() {
  if (!waterBodies || waterBodies.length === 0) return;
  const time = performance.now() / 1000;
  const STEP = 12;
  const viewL = camera.x, viewR = camera.x + W;

  for (const w of waterBodies) {
    if (liquidType(w) === 'void') continue;   // voids are sheer pits — drawn by drawVoid()
    // Cull bodies that are entirely off-screen.
    if (w.xMax < viewL - 200 || w.xMin > viewR + 200) continue;
    if (w.xMax - w.xMin < 1) continue;
    const waterY = w.y;
    const type = liquidType(w);
    // Lava brightens in daylight (it already pops at night); water/sand are static.
    const pal = type === 'lava' ? lavaPalette(dayNightDaylight())
              : (LIQUID_PALETTE[type] || LIQUID_PALETTE.water);

    // Sand and ink sit flat (no ripple); water and lava share the same wave motion.
    const wave = (type === 'sand' || type === 'ink')
      ? () => 0
      : (x) => Math.sin(x * 0.018 + time * 1.4) * 2.2
             + Math.sin(x * 0.049 - time * 0.95) * 0.9;

    // Animated shore vertex — only computed when the rim is actually on-screen.
    const rimPoint = (edgeX) => {
      const baseY = terrainYAt(edgeX);
      if (!isFinite(baseY)) return [edgeX, waterY];
      const m = (terrainYAt(edgeX + 6) - terrainYAt(edgeX - 6)) / 12;
      if (Math.abs(m) < 0.05) return [edgeX, baseY];
      let dx = (waterY + wave(edgeX) - baseY) / m;
      dx = Math.max(-26, Math.min(26, dx));
      const x = edgeX + dx;
      const ty = terrainYAt(x);
      return [x, isFinite(ty) ? ty : baseY];
    };

    // Skip the expensive rimPoint() for rims that are off-screen — waterY is a
    // good-enough y for the polygon anchor when the rim isn't visible.
    const leftPt  = w.xMin >= viewL - 80 ? rimPoint(w.xMin) : [w.xMin, waterY];
    const rightPt = w.xMax <= viewR + 80 ? rimPoint(w.xMax) : [w.xMax, waterY];
    const Lx = leftPt[0], Rx = rightPt[0];

    // Tessellate wave only over the visible strip; straight-line the rest.
    const visLx = Math.max(Lx, viewL - STEP);
    const visRx = Math.min(Rx, viewR + STEP);
    const surf = [leftPt];
    for (let x = visLx + STEP; x < visRx; x += STEP) surf.push([x, waterY + wave(x)]);
    surf.push(rightPt);

    // Filled body: surface left→right, then terrain right→left to left rim.
    // Walking actual terrain vertices (not fixed-step resampling) is pixel-perfect
    // for piecewise-linear terrain and avoids gaps at concave basin troughs.
    // Traced via a closure so the sheen can reuse the exact shape as a clip.
    const traceBody = () => {
      ctx.beginPath();
      ctx.moveTo(surf[0][0], surf[0][1]);
      for (let i = 1; i < surf.length; i++) ctx.lineTo(surf[i][0], surf[i][1]);
      const tyRx = terrainYAt(Rx);
      ctx.lineTo(Rx, isFinite(tyRx) ? tyRx : waterY + 300);
      for (let i = terrain.length - 1; i >= 0; i--) {
        const xi = terrain[i][0];
        if (xi <= Lx || xi >= Rx) continue;
        ctx.lineTo(xi, terrain[i][1]);
      }
      ctx.lineTo(Lx, leftPt[1]);
      ctx.closePath();
    };
    traceBody();

    const grad = ctx.createLinearGradient(0, waterY - 4, 0, waterY + 130);
    grad.addColorStop(0,   pal.grad[0]);
    grad.addColorStop(0.5, pal.grad[1]);
    grad.addColorStop(1,   pal.grad[2]);
    ctx.fillStyle = grad;
    ctx.fill();

    // Sheen — thin lighter stripe just under the surface. Clipped to the body so
    // the band can't spill over the shore terrain at the sloped rims (the band
    // is opaque enough now — esp. sand/lava — that any bleed reads as a seam).
    ctx.save();
    traceBody();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(surf[0][0], surf[0][1]);
    for (let i = 1; i < surf.length; i++) ctx.lineTo(surf[i][0], surf[i][1]);
    for (let i = surf.length - 1; i >= 0; i--) ctx.lineTo(surf[i][0], surf[i][1] + 7);
    ctx.closePath();
    ctx.fillStyle = pal.sheen;
    ctx.fill();
    ctx.restore();

    // Bright surface line.
    ctx.beginPath();
    ctx.moveTo(surf[0][0], surf[0][1]);
    for (let i = 1; i < surf.length; i++) ctx.lineTo(surf[i][0], surf[i][1]);
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

// Atmosphere for the void abyss — a "starry deep" inside each pit: faint glimmers
// that recede into the dark, slow motes drifting up out of it, a cold mist breathing
// at the lip, and the organic rock cliff faces that wall it in. Pure decoration
// (drawVoid only); tweak freely.
const VOID_FX = {
  starDensity:  0.00016,  // glimmers per px² of pit area (capped below)
  starCap:      200,      // hard ceiling on glimmer count per pit
  twinkleSpeed: 1.6,      // glimmer shimmer rate
  motePer600:   6,        // drifting motes per 600 px of pit width
  moteSpeed:    11,       // px/sec upward drift
  mistAlpha:    0.10,     // lip-mist opacity
  wallMax:      15,       // px: half of this = the carved cliff edge's max jag amplitude
                          //     (kept small so a ball pressed to the physics wall at the
                          //      stored bound still reads as touching rock, not floating)
  wallStep:     7,        // px: vertical spacing of cliff-edge vertices (finer ⇒ rougher)
  wallContrast: 1.6,      // pushes the edge noise toward its extremes (more visible jags)
};

// Deterministic 1-D value noise over WORLD y, so the carved cliff edge is fixed in
// the world and doesn't crawl as the camera pans. Layered octaves: a slow swell plus
// finer jitter. Returns ~[0,1].
function _voidNoise(y, seed) {
  const hash = n => {
    let x = (n ^ seed) >>> 0;
    x = Math.imul(x ^ (x >>> 15), 2246822519);
    x = Math.imul(x ^ (x >>> 13), 3266489917);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
  };
  const oct = (scale, off) => {
    const p = y / scale + off, i = Math.floor(p), f = p - i;
    const u = f * f * (3 - 2 * f);                 // smoothstep interpolation
    return hash(i) * (1 - u) + hash(i + 1) * u;
  };
  return 0.62 * oct(46, 0) + 0.27 * oct(17, 1013) + 0.11 * oct(6.5, 7919);
}

// VOID liquid — a flooded cavity rendered as a crevice plunging "ever downwards":
// two terrain-styled rock cliff faces (near-vertical, with organic edge variation)
// descend from the rim, and the dark starry abyss fills the gap between them. Pairs
// with the void hazard + camera-clamp logic in game-physics.js — collision keeps
// clean vertical walls at xMin/xMax; this is pure decoration over the cleared column.
function drawVoid() {
  if (!waterBodies || waterBodies.length === 0) return;
  const viewL = camera.x, viewR = camera.x + W;
  const botY  = camera.y + H + 80;          // a touch past the screen bottom
  const t = performance.now() / 1000;
  for (const w of waterBodies) {
    if (liquidType(w) !== 'void') continue;
    if (w.xMax < viewL - 200 || w.xMin > viewR + 200) continue;
    if (w.xMax - w.xMin < 1) continue;
    const x0 = w.xMin, x1 = w.xMax, sY = w.y;
    const depth = Math.max(420, botY - sY);
    const pitW = x1 - x0;
    const yBot = sY + depth;
    const FADE = 220;                                  // px: soft sky→abyss transition at the lip
                                                       // (long, so the rock edges carry the read and
                                                       //  the dark only arrives a good way down)
    const STEP = VOID_FX.wallStep;

    // ── Carve the mouth along the REAL terrain ─────────────────────────
    // The stored span (xMin/xMax) comes from a coarse 12px shoreline walk, so it
    // overshoots the true crossings by up to a step. Anchoring the hole to a
    // rectangle at those bounds guillotined the sloped shore mid-face and needed
    // fabricated vertical wall rims to patch over — the source of the janky
    // seam. Instead: bisect the live terrain for the exact x where the surface
    // crosses the void line, follow the REAL slope inward for a short shoulder
    // (so the ground's own silhouette and surface stroke carry over the lip),
    // then hand off to a jagged, world-fixed cliff edge that tucks back outward
    // into a slight overhang as it descends. The hole is clipped to that
    // composite path, so the surrounding terrain survives untouched right up to
    // the carved edge — nothing to hide, no corner shadows needed.
    const surfAt = x => { const y = terrainYAt(x); return isFinite(y) ? y : sY; };
    const findCross = (dryX0, wetX0) => {
      const dryStep = dryX0 < wetX0 ? -12 : 12;
      let dryX = dryX0, wetX = wetX0, g = 0;
      while (surfAt(dryX) >= sY && g++ < 5) dryX += dryStep;   // ensure truly dry (surface above line)
      g = 0;
      while (surfAt(wetX) <= sY && g++ < 5) wetX -= dryStep;   // ensure truly wet (surface below line)
      if (surfAt(dryX) >= sY || surfAt(wetX) <= sY) return null;
      for (let i = 0; i < 22; i++) {
        const m = (dryX + wetX) / 2;
        if (surfAt(m) < sY) dryX = m; else wetX = m;
      }
      return (dryX + wetX) / 2;
    };
    const xLc = findCross(x0, x0 + 18);          // left shore (dry side outward-left)
    const xRc = findCross(x1, x1 - 18);          // right shore (dry side outward-right)
    const xL = xLc !== null ? xLc : x0;
    const xR = xRc !== null ? xRc : x1;

    // One side of the mouth: shoulder of real terrain, then the jagged cliff.
    const MOUTH_RUN  = Math.min(12, pitW * 0.14); // px of real slope followed inward…
    const MOUTH_DROP = 30;                        // …or until it has descended this far
    const JAG = Math.min(VOID_FX.wallMax * 0.5, pitW * 0.08); // cliff-edge wobble amplitude
    const buildSide = (xc, dir) => {              // dir +1 = left side (inward is +x)
      const pts = [[xc, sY]];
      let sx = xc, sy2 = sY;
      for (let d = 3.5; d <= MOUTH_RUN; d += 3.5) {
        const px2 = xc + dir * d;
        const py2 = Math.max(sY, surfAt(px2));    // clamp to the line (never above the mouth)
        if (py2 - sY > MOUTH_DROP) break;
        pts.push([px2, py2]);
        sx = px2; sy2 = py2;
      }
      // Jagged near-vertical face. It eases from the shoulder's end back OUTWARD
      // toward the crossing over ~120px of depth (a slight rocky overhang lip),
      // keeping the deep face close to the physics wall at the stored bound.
      const seed = (Math.floor(xc * 0.7) ^ (dir > 0 ? 0x9e37 : 0x85eb)) >>> 0;
      for (let y = sy2 + STEP; y <= yBot + STEP; y += STEP) {
        const yy = Math.min(y, yBot);
        const n  = Math.max(0, Math.min(1, (_voidNoise(yy, seed) - 0.5) * VOID_FX.wallContrast + 0.5));
        const tuck = Math.min(1, (yy - sy2) / 120);           // shoulder → back out toward the rim
        const ease = Math.min(1, (yy - sy2) / 24);            // jag fades in (no kink at hand-off)
        const anchor = sx + ((xc + dir * 4) - sx) * tuck;
        pts.push([anchor + dir * JAG * n * ease, yy]);
      }
      return pts;
    };
    const leftSide  = buildSide(xL, +1);
    const rightSide = buildSide(xR, -1);
    const traceMouth = () => {
      ctx.beginPath();
      ctx.moveTo(leftSide[0][0], leftSide[0][1]);
      for (let i = 1; i < leftSide.length; i++) ctx.lineTo(leftSide[i][0], leftSide[i][1]);
      for (let i = rightSide.length - 1; i >= 0; i--) ctx.lineTo(rightSide[i][0], rightSide[i][1]);
      ctx.closePath();   // straight top edge along sY between the two crossings
    };

    // Punch the hole (clearRect respects the clip), re-paint the PARALLAX
    // BACKDROP into it so the distant layers keep showing through the
    // transparent upper mouth (each backdrop fn self-gates by level), then lay
    // the abyss over that. All strictly inside the carved path.
    ctx.save();
    traceMouth();
    ctx.clip();
    ctx.clearRect(x0 - 24, sY, pitW + 48, depth);
    if (typeof drawWindBackdrop === 'function') drawWindBackdrop();
    if (typeof drawDesertDunes === 'function') drawDesertDunes();
    if (typeof drawNeoBackdrop === 'function') drawNeoBackdrop();
    if (typeof drawCartographyBackdrop === 'function') drawCartographyBackdrop();
    if (typeof drawAsteroidBackdrop === 'function') drawAsteroidBackdrop();

    // One smooth fade: clear at the lip (so the shore reads) → near-black deep.
    // The dark is held back, only fully arriving ~FADE px down, so the mouth
    // blends out of the real terrain instead of slapping a slab under the rim.
    const fg = ctx.createLinearGradient(0, sY, 0, yBot);
    const fAt = px => Math.min(0.985, px / depth);
    fg.addColorStop(0,                'rgba(12,10,20,0)');    // lip — fully transparent
    fg.addColorStop(fAt(FADE * 0.30), 'rgba(11,9,18,0.10)');  // barely there a little down
    fg.addColorStop(fAt(FADE * 0.65), 'rgba(9,7,15,0.46)');   // ramping into the dark
    fg.addColorStop(fAt(FADE),        'rgba(5,4,11,0.92)');   // the dark only fully arrives here
    fg.addColorStop(1,                'rgba(2,2,6,1)');
    ctx.fillStyle = fg;
    ctx.fillRect(x0 - 24, sY, pitW + 48, depth);

    // Starry deep — glimmers receding into the dark + slow rising motes. World-fixed
    // (stable per pit) so they twinkle/drift rather than slide as the camera pans.
    const pitH = depth;
    const nStars = Math.min(VOID_FX.starCap, Math.max(10, Math.floor(pitW * pitH * VOID_FX.starDensity)));
    let seed = (Math.floor(x0 * 0.7) ^ Math.floor(sY * 1.3)) >>> 0;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const starStart = Math.min(pitH * 0.45, FADE * 0.85);     // glimmers only begin a little way down
    const starSpan  = Math.max(1, pitH - starStart);
    for (let k = 0; k < nStars; k++) {
      const gx = x0 + rnd() * pitW;
      const gy = sY + starStart + rnd() * starSpan;
      const df = (gy - sY - starStart) / starSpan;            // 0 at the field's top … 1 deep
      const tw = 0.5 + 0.5 * Math.sin(t * VOID_FX.twinkleSpeed + k * 1.7);
      const fadeIn = Math.min(1, df * 5);                     // ease the field in (no hard top edge)
      const a = (0.55 - 0.40 * df) * fadeIn * tw;
      if (a <= 0.02) continue;
      ctx.fillStyle = `rgba(150,180,230,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(gx, gy, 0.6 + rnd() * 1.1, 0, Math.PI * 2); ctx.fill();
    }
    const motes = Math.max(3, Math.round(pitW / 600 * VOID_FX.motePer600));
    const span = pitH - 28;
    for (let k = 0; k < motes; k++) {
      const mx = x0 + ((k * 97.13) % pitW);
      const phase = (t * VOID_FX.moteSpeed + k * 53.7) % span;
      const my = (sY + pitH - 14) - phase;                      // rise bottom → top
      const a = 0.5 * Math.sin((phase / span) * Math.PI);       // fade in/out at the ends
      ctx.fillStyle = `rgba(176,206,240,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(mx, my, 1.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // --- CARVED EDGE --- the terrain body outside the path is untouched real
    // ground, so there are no wall bodies to fabricate — just dress the fresh
    // cut. A groundMid band straddles the edge (its inner half shades the rock
    // face, its outer half is the same sub-surface band the terrain already
    // wears), then the crisp groundLine rock edge rides on top, continuous with
    // the surface stroke arriving along the shoulder. Day/night aware.
    const gMid  = (typeof COLORS !== 'undefined') ? COLORS.groundMid  : '#4a6347';
    const gLine = (typeof COLORS !== 'undefined') ? COLORS.groundLine : '#2a3a26';
    const strokeSide = pts => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = gMid;  ctx.lineWidth = 7; ctx.stroke();
      ctx.strokeStyle = gLine; ctx.lineWidth = 2; ctx.stroke();
    };
    strokeSide(leftSide);
    strokeSide(rightSide);

    // Cold exhalation hugging the lip, spanning the true mouth.
    const mg = ctx.createLinearGradient(0, sY - 14, 0, sY + 24);
    mg.addColorStop(0,   'rgba(150,170,200,0)');
    mg.addColorStop(0.5, `rgba(150,170,200,${VOID_FX.mistAlpha})`);
    mg.addColorStop(1,   'rgba(150,170,200,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(xL, sY - 14, xR - xL, 38);
  }
}

// Per-liquid-type colour palette for drawWater(): [top, mid, bottom] body
// gradient stops, the under-surface sheen, and the bright surface line.
const LIQUID_PALETTE = {
  water: {
    grad: ['rgba(96, 168, 196, 0.40)', 'rgba(44, 110, 150, 0.58)', 'rgba(16, 54, 84, 0.74)'],
    sheen: 'rgba(190, 230, 248, 0.14)',
    line:  'rgba(206, 240, 255, 0.55)',
  },
  sand: {
    grad: ['rgba(222, 210, 142, 0.94)', 'rgba(198, 184, 120, 0.96)', 'rgba(168, 150, 96, 0.98)'],
    sheen: 'rgba(240, 236, 210, 0.20)',
    line:  'rgba(225, 221, 208, 0.80)',
  },
  // Sumi ink (Cartographies) — matte black ink with a hairline of gold leaf at
  // the surface, echoing Zarina Hashmi's ink-and-gold-leaf palette. A STAIN, not
  // a hazard — see inkTick()/cartography.js — so it renders like sand (flat,
  // no ripple) but reads much darker.
  ink: {
    grad: ['rgba(30, 26, 22, 0.92)', 'rgba(18, 15, 13, 0.95)', 'rgba(8, 7, 6, 0.98)'],
    sheen: 'rgba(201, 162, 75, 0.16)',
    line:  'rgba(201, 162, 75, 0.55)',
  },
};

// How far a resting ball's base dips below the sand surface line (px) — a smidge,
// just for visual interest. Tweak freely.
const SAND_BALL_SINK = 4;

// Lap sand over the portion of a perched ball that sits below the sand surface
// (surfaceY), clipped to the ball circle so it reads as nestled into the sand.
function drawSandNestle(cx, cy, r, surfaceY) {
  const pal = LIQUID_PALETTE.sand;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  // Sand body gradient over the submerged slice.
  const grad = ctx.createLinearGradient(0, surfaceY - 4, 0, surfaceY + 130);
  grad.addColorStop(0,   pal.grad[0]);
  grad.addColorStop(0.5, pal.grad[1]);
  grad.addColorStop(1,   pal.grad[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(cx - r, surfaceY, r * 2, r * 2);
  // Under-surface sheen + bright surface line, matching the body's edge.
  ctx.fillStyle = pal.sheen;
  ctx.fillRect(cx - r, surfaceY, r * 2, 7);
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - r, surfaceY);
  ctx.lineTo(cx + r, surfaceY);
  ctx.stroke();
  ctx.restore();
}

// Lava is colour-graded by time of day: the night look (left, [r,g,b,a] tuples)
// already pops against a dark sky; the day look is brighter and more opaque so
// it stays vivid over sunlit terrain. lavaPalette(day) lerps between them.
const LAVA_NIGHT = {
  grad: [[255, 170, 60, 0.62], [224, 76, 22, 0.78], [120, 24, 10, 0.88]],
  sheen: [255, 224, 130, 0.20],
  line:  [255, 212, 120, 0.85],
};
const LAVA_DAY = {
  grad: [[255, 142, 28, 0.94], [240, 64, 14, 0.97], [146, 22, 8, 0.99]],
  sheen: [255, 214, 120, 0.34],
  line:  [255, 200, 92, 0.95],
};
function _rgbaLerp(a, b, t) {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  const al = (a[3] + (b[3] - a[3]) * t).toFixed(3);
  return `rgba(${r}, ${g}, ${bl}, ${al})`;
}
function lavaPalette(day) {
  return {
    grad: [0, 1, 2].map(i => _rgbaLerp(LAVA_NIGHT.grad[i], LAVA_DAY.grad[i], day)),
    sheen: _rgbaLerp(LAVA_NIGHT.sheen, LAVA_DAY.sheen, day),
    line:  _rgbaLerp(LAVA_NIGHT.line,  LAVA_DAY.line,  day),
  };
}

// Draw the live lava spit bubbles: small glowing fireballs that arc up off the
// lava surface and fall back in. A soft radial glow plus a bright core, with a
// faint trailing wisp so they read as molten rather than as solid dots.
function drawLavaSpits() {
  if (lavaSpits.length === 0) return;
  for (const b of lavaSpits) {
    if (b.x < camera.x - 40 || b.x > camera.x + W + 40) continue;
    const r = b.r;
    // Outer glow.
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r * 2.4);
    g.addColorStop(0,   'rgba(255, 232, 150, 0.95)');
    g.addColorStop(0.4, 'rgba(255, 140, 40, 0.75)');
    g.addColorStop(1,   'rgba(200, 40, 10, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
    // Molten core.
    ctx.fillStyle = 'rgba(255, 244, 200, 0.95)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Draw the short-lived entry splashes: an expanding flat ring on the surface
// plus a spray of droplets that arc up and fall back under gravity.
function drawSplashes() {
  for (const s of splashes) {
    const p     = s.t / s.life;
    const alpha = 1 - p;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 6 + p * 24, 2 + p * 7, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(206, 240, 255, ${0.5 * alpha})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = `rgba(196, 236, 255, ${0.85 * alpha})`;
    for (const d of s.drops) {
      const dx = s.x + d.ox + d.vx * s.t;
      const dy = s.y + d.vy * s.t + 0.06 * s.t * s.t;
      ctx.beginPath();
      ctx.arc(dx, dy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// --- LOOP ---
// A slam PRESS (keyboard Z release / gamepad B release, when it wasn't a super-slam
// hold). The single cooldown gate for slams: if the cooldown is still running, only a
// press in its final SLAM_BUFFER_WINDOW ticks is queued to fire as it clears — anything
// earlier is rejected with the slamDenied cue + a red blink, so a slam never fires long
// after the button was pressed. Both input paths route through here so the gate (and the
// feedback) stay consistent.
function requestSlam() {
  if (slamTimer > 0) {
    if (slamTimer <= SLAM_BUFFER_WINDOW) {
      slamBuffered = true;
    } else {
      slamDeniedFlash = SLAM_DENIED_FRAMES;
      SFX.play('slamDenied');
    }
    return;
  }
  trySlam();
}

function trySlam() {
  // Re-check budget — buffered fire may run a frame or two after the press.
  if (game.slams <= 0 && !game.infinite) return;
  const groundY = terrainYAt(ball.x);
  const height = groundY - (ball.y + ball.radius);
  if (!ball.resting && height > params.slamMinHeight) {
    ball.vy += params.slamStrength * ballStat(selectedBall, 'slam');
    ball.vx *= 1.1;
    if (!game.infinite) game.slams--;
    renderHUD();
    flash('slam');
    SFX.play('slam');
    if (typeof Ach !== 'undefined') Ach.fire('slam'); // slam-dunk
  }
}

function fireSuprSlam(charge) {
  if (game.slams <= 0 && !game.infinite) return;
  if (ball.resting) return;
  const max   = superSlamMaxCharge();
  const ratio = Math.min(charge, max) / max;
  // Halved from prior tuning. Lv 1 full charge: 1.5× slam; Lv 5 full: 3.5× slam.
  const mult = 1 + (ratio * game.superSlamLevel) * 0.5;
  // Restore ALL pre-freeze momentum (the freeze zeroed it), then add slam force.
  // Slam is purely a downward boost — it stacks on top of whatever the ball was doing.
  // Scaled by both the general `slam` stat and the dedicated `superSlam` modifier.
  ball.vx = preFreezeVx;
  ball.vy = preFreezeVy + params.slamStrength * mult * ballStat(selectedBall, 'slam') * ballStat(selectedBall, 'superSlam');
  superSlamFiredThisShot = true;
  if (!game.infinite) game.slams--;
  renderHUD();
  flash('superslam');
  SFX.play('superSlam');
  if (typeof Ach !== 'undefined') Ach.fire('superSlam'); // arms spike-serve, feeds slam-dunk
}
// A regular flap: the upward impulse, pip spend, and flash. No super-flap logic —
// that's a hold, handled separately. Called by beginFlap (the press) and by the
// cooldown buffer flush.
function tryFlap() {
  const groundY = terrainYAt(ball.x);
  const height = groundY - (ball.y + ball.radius);
  // Inside a void the "ground" is the (deep) basin floor, so height goes negative
  // as you fall past it — but you're in an open shaft and SHOULD be able to flap
  // out. Treat being in a void as airborne.
  const inVoid = (typeof ballInVoidBelowSurface === 'function') && ballInVoidBelowSurface();
  if (ball.resting || (height <= 0 && !inVoid)) return;
  if (game.flaps <= 0 && !game.infinite) return;
  ball.vy -= params.flapStrength * ballStat(selectedBall, 'flapUp');
  const dir = ball.vx >= 0 ? 1 : -1;
  ball.vx += dir * params.flapStrength * 0.15 * ballStat(selectedBall, 'flapFwd');
  if (!game.infinite) game.flaps--;
  renderHUD();
  flash('flap');
  SFX.play('flap');
  if (typeof Ach !== 'undefined') Ach.fire('flap'); // aviator
}

// A flap PRESS (keyboard X down or gamepad X). Arms the super-flap hold — if the
// button stays held past the threshold, step() promotes it into a super flap —
// then fires the regular flap on the press itself. The hold is decoupled from the
// flap budget so it still arms on a shot with no flap pips left. Buffered behind
// the flap cooldown exactly like a bare regular flap.
function beginFlap() {
  const groundY = terrainYAt(ball.x);
  const inVoid = (typeof ballInVoidBelowSurface === 'function') && ballInVoidBelowSurface();
  if (ball.resting || (groundY - (ball.y + ball.radius) <= 0 && !inVoid)) return; // grounded → nothing
  if (game.superFlapLevel > 0 && (superFlapPool > 0 || game.infinite)) {
    superFlapHeld       = true;
    superFlapHoldFrames = 0;
  }
  if (flapTimer > 0) { flapBuffered = true; return; } // fire once cooldown clears
  tryFlap();
}

// --- GAMEPAD ---
// Standard mapping (most generic USB controllers):
//   buttons[0] = A/South  — shoot (once stick/trigger has been touched)
//   buttons[1] = B/East   — slam
//   buttons[2] = X/West   — flap
//   buttons[6] = LT       — decrease shot power (gradual)
//   buttons[7] = RT       — increase shot power (gradual)
//   buttons[9] = Start    — reset / restart
//   buttons[12/13]        — d-pad up/down (menu navigation)
//   axes[0/1]             — left stick X/Y (aim direction, no button hold needed)
const GP_DEADZONE = 0.15;
let gpPrev       = {};
let gpAngle      = 0;    // persists when stick re-centres
let gpPower      = 0.5;  // 0–1, mapped to maxDragDist
let gpHasAimed   = false; // true once stick or trigger has been touched since last shot
let gpMenuGrace  = 0;    // frames remaining where A is ignored after menu closes
let gpMenuFocus  = -1;
let gpMenuBtnKey = null; // detects menu content changes so focus can reset
let gpPrevAxes   = {};

// Returns the navigable buttons for whichever overlay is currently visible.
// The start menu is dynamic (main list → ball picker → proc config), so we
// query live DOM rather than caching a fixed list.
const GP_MENU_BTNS = () => {
  if (DOM.startMenu.classList.contains('visible')) {
    return [...DOM.startMenuButtons.querySelectorAll('button:not([disabled])')];
  }
  if (DOM.holeMenu.classList.contains('visible')) {
    return [
      DOM.shop.shots.buy,
      DOM.shop.slams.buy,
      DOM.shop.flaps.buy,
      DOM.shop.drive.buy,
      DOM.shop.gem.buy,
      DOM.btnRestart,
    ];
  }
  return [];
};

function gpClearMenuFocus() {
  document.querySelectorAll('.gp-focus').forEach(b => b.classList.remove('gp-focus'));
  gpMenuFocus = -1;
  gpMenuBtnKey = null;
}

// Snapshot this frame's button/axis state for next-frame edge detection (press/was).
function gpSaveState(gp) {
  gpPrev = {};
  for (let i = 0; i < gp.buttons.length; i++) gpPrev[i] = gp.buttons[i]?.pressed ?? false;
  gpPrevAxes = {};
  for (let i = 0; i < gp.axes.length; i++) gpPrevAxes[i] = gp.axes[i];
}

function pollGamepad() {
  const gp = (navigator.getGamepads?.() ?? [])[0];
  if (!gp) return;

  const btn   = i => gp.buttons[i]?.pressed ?? false;
  const was   = i => gpPrev[i] ?? false;
  const press = i => btn(i) && !was(i);

  if (gpMenuGrace > 0) gpMenuGrace--;

  // --- MENU mode (start menu or hole/shop overlay) ---
  const anyMenuOpen = game.menuOpen || DOM.startMenu.classList.contains('visible');
  if (anyMenuOpen) {
    const btns = GP_MENU_BTNS();

    // Reset focus whenever the displayed button set changes (e.g. switching sub-screens)
    const btnKey = btns.length + '|' + (btns[0]?.textContent ?? '');
    if (btnKey !== gpMenuBtnKey) {
      gpMenuFocus = 0;
      gpMenuBtnKey = btnKey;
    }
    if (gpMenuFocus >= btns.length) gpMenuFocus = Math.max(0, btns.length - 1);

    // D-pad up/down or left stick Y for navigation
    const axY    = gp.axes[1] ?? 0;
    const axYWas = gpPrevAxes[1] ?? 0;
    const axUp   = axY < -0.5 && axYWas >= -0.5;
    const axDown = axY > 0.5  && axYWas <= 0.5;
    if (press(12) || axUp)   gpMenuFocus = (gpMenuFocus - 1 + btns.length) % btns.length;
    if (press(13) || axDown) gpMenuFocus = (gpMenuFocus + 1) % btns.length;
    // Keep the focused entry visible in the scrollable course list, and give the
    // move the same soft hover tick a mouse gets (parity with pointer nav).
    if (press(12) || axUp || press(13) || axDown) {
      btns[gpMenuFocus]?.scrollIntoView({ block: 'nearest' });
      if (typeof SFX !== 'undefined') SFX.play('uiClick', { gain: 0.5, rate: 1.15 });
    }
    btns.forEach((b, i) => b?.classList.toggle('gp-focus', i === gpMenuFocus));

    // A button: confirm
    if (press(0)) {
      const focused = btns[gpMenuFocus];
      if (focused && !focused.disabled) focused.click();
    }
    // B button: go back within start-menu sub-screens, or dismiss if in-game
    if (press(1)) {
      const backBtn = document.querySelector('#start-menu-buttons .menu-back') || document.getElementById('pc-back');
      if (backBtn) backBtn.click();
      else if (DOM.startMenu.classList.contains('visible') && currentLevel && !game.attractMode) dismissStartMenu();
    }
    // Start/Options button: restart hole (only on the shop/hole overlay)
    if (press(9) && DOM.holeMenu.classList.contains('visible')) DOM.btnRestart.click();

    gpSaveState(gp);
    return;
  }

  // Menu just closed — start grace period and reset aim state
  if (gpMenuFocus >= 0) {
    gpClearMenuFocus();
    gpMenuGrace  = 30; // ~0.5 s at 60 fps
    gpHasAimed   = false;
    gpPower      = 0.5;
  }

  // Gameplay input is only relevant when a level is loaded.
  if (!currentLevel) {
    gpSaveState(gp);
    return;
  }

  // --- GAMEPLAY mode ---
  const ax = Math.abs(gp.axes[0]) > GP_DEADZONE ? gp.axes[0] : 0;
  const ay = Math.abs(gp.axes[1]) > GP_DEADZONE ? gp.axes[1] : 0;
  const lt = gp.buttons[6]?.value ?? 0;
  const rt = gp.buttons[7]?.value ?? 0;

  if (press(9)) resetBall();
  // Compulsory exotic: while one is armed at the tee, A fires it (mirrors keyboard
  // Z) and the normal aim / shoot / slam below is suppressed until it's spent.
  if (game.armedExotic && ball.resting && !missile && !plane) {
    if (press(0) && typeof fireArmedExotic === 'function') fireArmedExotic();
    gpSaveState(gp);
    return;
  }
  if (press(2)) beginFlap();
  // X button release: end an in-progress hold-charge and PAUSE an active super
  // flap — leftover pool time stays banked (mirrors releasing keyboard X).
  if (!btn(2) && was(2)) {
    superFlapHeld = false;
    superFlapHoldFrames = 0;
    superFlapActive = false;
  }
  // B button: tap = normal slam, hold = super slam (same as keyboard Z).
  const b1Now = btn(1), b1Was = was(1);
  if (b1Now && !b1Was) {
    if (!ball.resting && (game.slams > 0 || game.infinite)) {
      superSlamHeld  = true;
      superSlamCharge = 0;
      superSlamSnapped = false;
    }
  }
  if (!b1Now && b1Was && superSlamHeld) {
    superSlamHeld = false;
    const charge = superSlamCharge;
    superSlamCharge = 0;
    if (charge >= SUPER_SLAM_HOLD_THRESHOLD && game.superSlamLevel > 0 && !ball.resting && !superSlamFiredThisShot) {
      fireSuprSlam(charge);
    } else {
      requestSlam();
    }
  }

  // Always-on aim when ball is resting — stick sets direction, triggers drift power
  if (ball.resting && !game.menuOpen && (game.shots > 0 || game.infinite)) {
    if (ax !== 0 || ay !== 0) { gpAngle = Math.atan2(ay, ax); gpHasAimed = true; }
    if (lt > 0.05 || rt > 0.05) {
      gpPower = Math.max(0.05, Math.min(1, gpPower + (rt - lt) * 0.012));
      gpHasAimed = true;
    }
    // Show aim indicator once the player has touched anything
    if (gpHasAimed) {
      const dist = gpPower * params.maxDragDist * (1 + game.driveLevel * 0.20);
      aiming     = true;
      aimStart   = [ball.x, ball.y];
      aimCurrent = [ball.x - Math.cos(gpAngle) * dist, ball.y - Math.sin(gpAngle) * dist];
    }
  } else if (!ball.resting) {
    aiming = false;
  }

  // A → shoot (only if player has aimed, and grace period has expired)
  if (press(0) && gpHasAimed && gpMenuGrace === 0 &&
      ball.resting && !game.menuOpen && (game.shots > 0 || game.infinite)) {
    aiming = false;
    const dx   = aimStart[0] - aimCurrent[0];
    const dy   = aimStart[1] - aimCurrent[1];
    const driveBoost = 1 + game.driveLevel * 0.20;
    const extendedMax = params.maxDragDist * driveBoost;
    const dist = Math.min(Math.hypot(dx, dy), extendedMax);
    if (dist >= 2) {
      const baseAngle = Math.atan2(dy, dx);
      const excess = Math.max(0, dist - params.maxDragDist);
      const excessSpan = params.maxDragDist * (driveBoost - 1);
      const excessRatio = excessSpan > 0 ? excess / excessSpan : 0;
      const halfCone = (Math.PI / 180) * 5 * game.driveLevel * excessRatio;
      const angle = baseAngle + (Math.random() - 0.5) * 2 * halfCone;
      ball.vx = Math.cos(angle) * dist * params.power;
      ball.vy = Math.sin(angle) * dist * params.power;
      ball.resting = false;
      strokes++;
      _onShotStart();
      gpHasAimed = false;
      gpPower    = 0.5;
      if (!game.infinite) {
        game.shots--;
        game.slams = game.slamsTotal;
        game.flaps = game.flapsTotal;
      }
      superSlamFiredThisShot = false;
      superFlapActive        = false;
      superFlapHeld          = false;
      superFlapHoldFrames    = 0;
      superFlapPool          = superFlapMaxFrames(); // each shot refills a full flight
      renderHUD();
    }
  }

  gpSaveState(gp);
}

// Tracks consecutive ticks the ball has been resting with no detected support
// (terrain or object). After MIDAIR_REST_DELAY ticks, physics is re-enabled so
// the ball falls rather than floating where a moving platform left it.
let _midairRestTicks = 0;
const MIDAIR_REST_DELAY = 70; // ~1.17 s at 60 Hz

// Fixed-timestep accumulator. Physics runs at a constant 60Hz regardless of
// the display's refresh rate. Without this, browsers that can't sustain 60fps
// effectively slow-mo the simulation — gravity is applied 30×/sec on a 30fps
// display, so the ball falls at half speed and feels "floaty". With this,
// physics catches up by running multiple ticks per render frame as needed.
const FIXED_DT_MS  = 1000 / 60;  // 16.667ms per physics tick
const MAX_SUBSTEPS = 5;          // spiral-of-death cap: never run more than
                                  // this many ticks per render. If we fall
                                  // further behind (background tab, GC pause,
                                  // debugger break), drop the excess rather
                                  // than chasing it forever.
let _accumulator   = 0;
let _lastFrameTime = 0;          // 0 = "not started yet" sentinel
// Previous-tick ball state for render interpolation (see loop()).
let _prevBallX = 0, _prevBallY = 0, _prevBallAngle = 0;
// Previous-tick camera state — interpolated alongside the ball so the whole
// world stays smooth when ticks fire slower than frames (i.e. in a slow zone).
let _prevCameraX = 0, _prevCameraY = 0;

// Reset the time sentinel when returning from a hidden tab so we don't see a
// (capped) burst of physics on the first frame back.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) _lastFrameTime = 0;
});

// One physics tick — everything that previously ran once per RAF.
function physicsTick() {
  // Advance the frame counter so boxVertices/polyVertices know when to
  // recompute cached vertices for rotating objects (angle changes once per
  // tick via stepRotations, so all substeps within a tick share the same verts).
  _physicsFrameId++;

  // Age out entry splashes (kept above the respawn-hold early-return so a splash
  // keeps animating while the ball is held underwater).
  for (let i = splashes.length - 1; i >= 0; i--) {
    if (++splashes[i].t > splashes[i].life) splashes.splice(i, 1);
  }

  // Water respawn hold: the ball is frozen underwater after a splash. Count down,
  // then drop it back at the last dry rest. Nothing else runs this tick — input,
  // hole detection and out-of-shots are all suspended while pending.
  if (waterRespawn.pending) {
    ball.vx = 0;
    ball.vy = 0;
    if (--waterRespawn.timer <= 0) {
      waterRespawn.pending = false;
      ball.x = _lastRestX;
      ball.y = _lastRestY;
      ball.resting = true;
      _ballWasResting = true;
      // Clear any enemy loitering on the landing spot and open the grace window,
      // so the ball never rematerialises straight into a creature's mouth.
      if (typeof enemiesOnRespawn === 'function') enemiesOnRespawn(ball.x);
      // Wipe any in-flight turret rockets + re-arm the turret grace, so the ball
      // doesn't rematerialise into a homing rocket.
      if (typeof turretsOnRespawn === 'function') turretsOnRespawn();
      // If the ball respawned onto/within a fan field, hold the fans off until the
      // player's next shot — otherwise the fan would instantly blow it off the
      // landing spot before they can aim. Cleared in _onShotStart.
      if (typeof _ballInFanField === 'function') fanHover.respawnHold = _ballInFanField();
      camera.x = ball.x - W * 0.4;
      camera.y = terrainYAt(ball.x) - H * 0.7;
    } else {
      updateCamera();
    }
    return;
  }

  if (holeAnim.state !== 'sinking' && holeAnim.state !== 'done') {
    step();
  }
  stepRotations();
  stepMovement();
  // Post-movement pass: moving platforms may have shifted into the ball this tick.
  // Resolve immediately so the ball isn't left overlapping terrain until next step().
  // For a resting ball, resolveObjectCollision is position-only (vn=0 → no impulse).
  if (stepObjects()) {
    for (let _r = 0; _r < 3; _r++) { if (!collideTerrain()) break; }
  }

  // Cube rotation — integrate spin into angle (the torque itself comes from
  // collideCubeTerrain's corner impulses). No-op for round balls.
  cubeTick();

  // Sand (liquid): bog the ball down with heavy friction while it's submerged.
  // Applied before the hazard check so a ball settling in sand still slows.
  applySandDrag();

  // Fan surfaces: blow the ball perpendicularly away from any fan segment whose
  // field it's inside. Runs every tick (it can wake a resting ball).
  applyFanFields();

  // Liquid hazards: splash a ball out of water (return to last rest), or detonate
  // it in lava. Runs every tick (not just in step()) so a ball that settles on a
  // submerged floor is still ejected rather than left in the hazard.
  checkLiquidHazards();

  // Death surfaces (terrain type 5): back to the last tee on contact.
  checkDeathSurface();

  // Void pits: destroy + respawn a ball that has fallen too deep into a void.
  if (typeof checkVoidHazard === 'function') checkVoidHazard();

  // Track peak horizontal distance from shot start, and fire achievement checks
  // the tick the ball transitions from in-flight to resting (or sinking).
  _shotMaxDist = Math.max(_shotMaxDist, Math.abs(ball.x - _shotStartX));
  if (typeof Ach !== 'undefined') Ach.sampleTick();   // peak height/speed + ability windows
  if (!_ballWasResting && ball.resting) {
    _checkShotAchievements();
    // Record this rest as the water-respawn anchor. checkLiquidHazards() above
    // has already relocated any in-water ball back to the (dry) anchor, so the
    // position recorded here is guaranteed to be on safe ground.
    _lastRestX = ball.x;
    _lastRestY = ball.y;
    // If the ball just settled on sand, kick off the nestle-sink animation.
    if (ballOnSandSurface()) { sandSinkAnim.active = true; sandSinkAnim.timer = 0; }
  }
  // Advance sand sink animation while ball rests on sand; cancel if it lifts off.
  if (sandSinkAnim.active) {
    if (!ball.resting || !ballOnSandSurface()) {
      sandSinkAnim.active = false;
      sandSinkAnim.timer  = 0;
    } else {
      sandSinkAnim.timer = Math.min(sandSinkAnim.timer + 1, SAND_SINK_DURATION);
    }
  }
  _ballWasResting = ball.resting;

  stepHoleAnim();
  missileTick();   // advance an in-flight demolition missile (no-op when none)
  if (typeof asteroidsTick === 'function') asteroidsTick(); // rain asteroids (Asteroid Storm only)
  if (typeof windTick === 'function') windTick();           // gust the ball (Windward only)
  if (typeof bichosTick === 'function') bichosTick();      // swinging critters (Tropicália only)
  if (typeof capesTick === 'function') capesTick();        // colour-cape boosts (Tropicália only)
  if (typeof tteiaTick === 'function') tteiaTick();        // elastic thread-net catapults (Tropicália only)
  if (typeof cartographyTick === 'function') cartographyTick(); // surveyors, ink load, compasses (Cartographies only)
  planeTick();     // advance an in-flight tee glider (no-op when none)
  updateCamera();

  // Ambient birdie — fly across the sky, handle ball/bird collision and the
  // "BIRDIE!" flash countdown. Wall-clock now() is used for spawn scheduling
  // so the cadence stays consistent across tab focus changes.
  birdieTick(performance.now());

  // Ambient clouds — drift slowly leftward, recycle off-screen. Collision with the
  // ball is handled inside step()'s sub-step loop (collideClouds).
  cloudsTick();

  // Lava — arc its spit bubbles, detonate the ball on contact, spawn new spits.
  lavaTick();

  // Enemies — walk them, let their eyes follow the ball, and send the player
  // back to the last tee on contact (no-op when none are placed).
  enemiesTick();

  // Turrets — swivel toward the ball, fire homing rockets, advance them, and
  // detonate on impact (no-op when none are placed).
  if (typeof turretsTick === 'function') turretsTick();

  // Glass shards — advance any flying debris from a shattered pane.
  if (typeof glassShardsTick === 'function') glassShardsTick();

  // Magnet hum — swell the in-key drone as the ball nears a magnetic field.
  updateMagnetHum();
  // Fan hum — mechanical proximity drone for fan surfaces (type-4 terrain).
  if (typeof updateFanHum === 'function') updateFanHum();
  // Fan-object hum — motor drone for placed fan-cube objects.
  if (typeof updateFanObjectHum === 'function') updateFanObjectHum();

  // Tick cooldown timers; fire buffered inputs the moment they clear.
  // Now measured in physics ticks (constant 60Hz) instead of render frames,
  // so slam/flap cooldowns feel identical on slow and fast hardware.
  if (slamTimer > 0) {
    slamTimer--;
    if (slamTimer === 0) {
      // A queued press fires immediately (and re-arms the cooldown); otherwise the
      // slam is simply ready again — flag the green "ready" pop so that's visible.
      if (slamBuffered) { slamBuffered = false; trySlam(); }
      else slamReadyFlash = SLAM_READY_FRAMES;
    }
  }
  if (flapTimer > 0) {
    flapTimer--;
    if (flapTimer === 0 && flapBuffered) { flapBuffered = false; tryFlap(); }
  }
  if (slamReadyFlash  > 0) slamReadyFlash--;
  if (slamDeniedFlash > 0) slamDeniedFlash--;

  // Mid-air rest recovery: if the ball is resting but nothing is supporting it
  // (a moving platform has since shifted away), wait MIDAIR_REST_DELAY ticks then
  // re-enable gravity. Reset the counter whenever the ball is genuinely supported
  // or is in motion. Don't interfere while the player is aiming or hole-animating.
  if (ball.resting && !aiming && holeAnim.state === null) {
    if (isBallSupported()) {
      _midairRestTicks = 0;
    } else if (++_midairRestTicks >= MIDAIR_REST_DELAY) {
      ball.resting = false;
      _midairRestTicks = 0;
    }
  } else if (!ball.resting) {
    _midairRestTicks = 0;
  }

  // Out-of-shots check: ball at rest, no shots remaining, no hole-anim or shop already up.
  // Deferred to ball-at-rest (rather than mouseup) so that a slam/flap mid-flight still
  // gets to play out — only when the ball actually stops do we declare the run over.
  if (
    !game.menuOpen &&
    !game.infinite &&
    holeAnim.state === null &&
    ball.resting &&
    game.shots <= 0 &&
    !teState.active &&
    !missile &&        // don't pop the shop mid-missile-flight (ball is resting but you're piloting)
    !plane &&          // …or mid-glider-flight, for the same reason
    !game.armedExotic  // …or while a bought exotic is still waiting to be fired
  ) {
    showShop('outshot');
  }
}

function loop(now) {
  // Poll gamepad every frame — the start menu needs it before any level loads.
  pollGamepad();

  // Before any level is loaded, just keep the RAF alive — the canvas's CSS
  // gradient shows through clearRect, and the start-menu HTML overlay sits on
  // top. Physics/draw would touch empty terrain and divide by zero. Also
  // reset the time sentinel so "menu time" doesn't bank as physics backlog
  // when a level finally loads.
  if (!currentLevel) {
    _lastFrameTime = 0;
    requestAnimationFrame(loop);
    return;
  }

  // Drain accumulated real time in fixed-size ticks.
  const t = now ?? performance.now();
  if (_lastFrameTime === 0) {
    _lastFrameTime = t;   // first frame after load
    // Snap interpolation state to the ball's actual spawn position so the first
    // draw doesn't flash it at (0, 0) before the first tick fires.
    _prevBallX = ball.x; _prevBallY = ball.y; _prevBallAngle = ball.angle;
    _prevCameraX = camera.x; _prevCameraY = camera.y;
  }
  const frameMs = t - _lastFrameTime;
  _lastFrameTime = t;
  // Slow-motion fields scale how much real time banks as physics work: inside a
  // field, time is multiplied by < 1, so fewer (identical) ticks run per second.
  const timeScale = (typeof slowzonesUpdate === 'function') ? slowzonesUpdate(frameMs) : 1;
  _accumulator += frameMs * timeScale;
  if (_accumulator > FIXED_DT_MS * MAX_SUBSTEPS) {
    _accumulator = FIXED_DT_MS * MAX_SUBSTEPS;
  }
  // Roll the wavy surfaces forward BEFORE physics so collision sees this frame's
  // deformed floor/ceiling (and draw() then renders the same shape).
  animateWavySurfaces(t);
  while (_accumulator >= FIXED_DT_MS) {
    // Snapshot ball + camera state just before each tick — used by render
    // interpolation below. The camera is moved inside physicsTick (updateCamera),
    // so it advances at the tick rate; snapshotting it here lets us glide it
    // smoothly between ticks exactly like the ball.
    _prevBallX = ball.x; _prevBallY = ball.y; _prevBallAngle = ball.angle;
    _prevCameraX = camera.x; _prevCameraY = camera.y;
    physicsTick();
    _accumulator -= FIXED_DT_MS;
  }

  dayNightTick(t);
  if (typeof renderPlaneTuneHUD === 'function') renderPlaneTuneHUD(); // live glider speed readout

  // Render-interpolate the ball AND camera between the last two physics positions.
  // alpha = how far through the current (not-yet-fired) tick we are.
  // At 60Hz normal play alpha ≈ 0 (imperceptible, one-frame lag).
  // Inside a slow zone at ~21 ticks/sec, alpha rises 0→1 over ~3 render frames
  // between each tick, producing silky smooth 60fps motion from the slow physics.
  // The camera MUST be interpolated alongside the ball: it's moved once per tick
  // (updateCamera, inside physicsTick), so without this it — and the whole world
  // drawn relative to it — would lurch at the tick rate while the ball glides,
  // which is exactly the jank a slow zone used to cause.
  const _alpha = Math.min(_accumulator / FIXED_DT_MS, 1);
  const _svX = ball.x, _svY = ball.y, _svAng = ball.angle;
  const _svCamX = camera.x, _svCamY = camera.y;
  ball.x = _prevBallX + (_svX - _prevBallX) * _alpha;
  ball.y = _prevBallY + (_svY - _prevBallY) * _alpha;
  // Angle interpolation normalised to [-π, π] so cube rotations wrap cleanly.
  const _dAng = Math.atan2(Math.sin(_svAng - _prevBallAngle), Math.cos(_svAng - _prevBallAngle));
  ball.angle = _prevBallAngle + _dAng * _alpha;
  camera.x = _prevCameraX + (_svCamX - _prevCameraX) * _alpha;
  camera.y = _prevCameraY + (_svCamY - _prevCameraY) * _alpha;
  draw();
  ball.x = _svX; ball.y = _svY; ball.angle = _svAng;
  camera.x = _svCamX; camera.y = _svCamY;

  requestAnimationFrame(loop);
}

// --- TEE LAUNCH MAT ---
// The flat deck under the current tee point (level start, or wherever a Tee
// Glider landed). The terrain itself is already flattened by injectTeeShelf —
// this is the visual that sells it: a wooden deck flush with the shelf, a pale
// top edge, and two classic tee markers either side of the spawn spot.
function drawTeePad(leftEdge, rightEdge) {
  if (!currentLevel) return;
  const tx = teePoint.x, ty = teePoint.y;
  if (!isFinite(ty) || tx < leftEdge - 100 || tx > rightEdge + 100) return;
  const halfW = TEE_SHELF_HALF - 4;
  ctx.save();
  // Deck body — sunk into the shelf so it reads as built-in, not floating.
  ctx.fillStyle = '#6e4d2c';
  ctx.fillRect(tx - halfW, ty - 1, halfW * 2, 7);
  ctx.strokeStyle = '#3a2210';
  ctx.lineWidth = 1;
  ctx.strokeRect(tx - halfW + 0.5, ty - 0.5, halfW * 2 - 1, 6);
  // Pale top edge — the planking highlight.
  ctx.fillStyle = '#a87c48';
  ctx.fillRect(tx - halfW, ty - 1, halfW * 2, 2);
  // Tee markers: two pegs with pale caps flanking the spawn spot.
  for (const mx of [tx - halfW + 8, tx + halfW - 8]) {
    ctx.fillStyle = '#3a2210';
    ctx.fillRect(mx - 1, ty - 6, 2, 5);
    ctx.beginPath();
    ctx.arc(mx, ty - 7, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#f4ecd8';
    ctx.fill();
    ctx.strokeStyle = '#3a2210';
    ctx.stroke();
  }
  ctx.restore();
}

// --- BIRDIE DRAWING ---
// Classic two-arc bird silhouette: a continuous M-shape (tip → body → tip)
// where the wingtips themselves are the highest points on the upstroke and
// lowest on the downstroke. At glide (flap=0) the wings are flat. Drawn in
// two passes — pale halo first, then dark silhouette — so it reads cleanly on
// both day and night skies.
function drawBirdie() {
  if (!birdie) return;
  const bx = birdie.x, by = birdie.y;
  if (bx < camera.x - 100 || bx > camera.x + W + 100) return;

  const span = 30;                          // half-wingspan
  const raw  = Math.sin(birdie.wingPhase); // -1 (down) → +1 (up)
  // Asymmetric flap: upstroke uses full amplitude, downstroke only half.
  // Real birds don't show wings vertically below the body — that pose reads
  // as a stick-figure cross. Clipping the downstroke keeps the silhouette
  // recognisably bird-shaped through the whole cycle.
  const flap = raw > 0 ? raw : raw * 0.5;
  // Baseline gull curve: even at flap=0 (glide) the wings rise gently from
  // the body to the tips, so the bird looks like a soaring gull rather than
  // a flat horizontal stick when caught between flaps.
  const tipY  = -5  - 10 * flap;
  const ctrlY = -11 - 14 * flap;

  ctx.save();
  ctx.translate(bx, by);
  ctx.lineCap  = 'round';
  ctx.lineJoin = 'round';

  const wingPath = () => {
    ctx.beginPath();
    ctx.moveTo(-span, tipY);
    ctx.quadraticCurveTo(-span * 0.5, ctrlY, 0, 0);
    ctx.quadraticCurveTo( span * 0.5, ctrlY,  span, tipY);
  };

  // Pass 1 — pale halo for night legibility.
  wingPath();
  ctx.strokeStyle = 'rgba(220, 226, 234, 0.45)';
  ctx.lineWidth   = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 4, 0, 0, Math.PI * 2);
  ctx.lineWidth   = 3.5;
  ctx.stroke();

  // Pass 2 — dark silhouette on top.
  wingPath();
  ctx.strokeStyle = 'rgba(28, 32, 40, 0.96)';
  ctx.lineWidth   = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(28, 32, 40, 0.96)';
  ctx.fill();

  // Beak — small triangle off the front (direction of travel).
  ctx.beginPath();
  ctx.moveTo(-10, -0.5);
  ctx.lineTo(-14,  0.3);
  ctx.lineTo(-10,  1.8);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

// ── DESERT PARALLAX DUNES ────────────────────────────────────────────────────
// Two sine-profile dune silhouette layers drawn behind the terrain.
// The sine profile ensures perfectly smooth crests AND smooth valleys
// (valley height = 0 at every period boundary, so per-dune height variation
// never creates a discontinuity). Adapts to the day/night palette.

function _drawDuneLayer(p, duneH, period, rgb, alpha, screenFrac, seed) {
  const daylight = (typeof dayNightDaylight === 'function') ? dayNightDaylight() : 1;
  const dk  = 0.45 + 0.55 * daylight;
  const col = `rgb(${Math.round(rgb[0]*dk)},${Math.round(rgb[1]*dk)},${Math.round(rgb[2]*dk)})`;
  const baseY  = camera.y + H * screenFrac;  // world-space horizon for this layer
  const scroll = camera.x * p;              // how far this layer has parallaxed
  const TAU    = Math.PI * 2;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle   = col;
  ctx.beginPath();

  const STEP = 8;
  const startX = camera.x - STEP;
  const endX   = camera.x + W + STEP;
  ctx.moveTo(startX, baseY + 500);

  for (let wx = startX; wx <= endX; wx += STEP) {
    const sx    = wx - camera.x;                      // screen x of this point
    const phase = (scroll + sx) * (TAU / period);
    const k     = Math.floor((scroll + sx) / period); // which dune period
    const hx    = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453;
    const hh    = duneH * (0.62 + 0.38 * (hx - Math.floor(hx))); // per-dune height
    const s     = (1 + Math.sin(phase - Math.PI * 0.5)) * 0.5;   // 0 at valley, 1 at crest
    ctx.lineTo(wx, baseY - s * hh);
  }

  ctx.lineTo(endX, baseY + 500);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDesertDunes() {
  if (!currentLevel || currentLevel.variant !== 'desert') return;
  if (typeof game !== 'undefined' && game.menuOpen) return;
  // Far layer: pale warm tan, slow parallax, tall wide dunes
  _drawDuneLayer(0.16,  92, 740, [205, 168, 108], 0.36, 0.66, 4219);
  // Near layer: richer sandy brown, faster parallax, lower tighter dunes
  _drawDuneLayer(0.30,  68, 510, [178, 122,  56], 0.50, 0.63, 8731);
}

// --- BIRDIE! TEXT OVERLAY ---
// Drawn after the slam/flap rings so it sits on top of everything. Rises and
// fades over BIRDIE_FLASH_TICKS — a brief celebratory pop, then gone.
function drawBirdieFlash() {
  if (birdieFlash.timer <= 0) return;
  const t     = birdieFlash.timer / BIRDIE_FLASH_TICKS;   // 1 at strike → 0 at end
  const rise  = (1 - t) * 18;                              // text floats upward
  const alpha = Math.min(1, t * 2.2);                      // fade out in the final ~half
  const x     = birdieFlash.x;
  const y     = birdieFlash.y - rise;

  ctx.save();
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.font         = 'bold 22px ui-monospace, "SF Mono", Menlo, monospace';
  // Dark outline for legibility against any sky / ground.
  ctx.lineWidth   = 4;
  ctx.strokeStyle = `rgba(20, 16, 10, ${(alpha * 0.85).toFixed(3)})`;
  ctx.strokeText('BIRDIE!', x, y);
  // Warm gold fill — celebratory, distinct from the slam/flap palette.
  ctx.fillStyle = `rgba(255, 214, 102, ${alpha.toFixed(3)})`;
  ctx.fillText('BIRDIE!', x, y);
  // "+1 shot" subtitle — smaller, same palette, same fade.
  ctx.font = '14px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.lineWidth = 3;
  ctx.strokeStyle = `rgba(20, 16, 10, ${(alpha * 0.85).toFixed(3)})`;
  ctx.strokeText('+2 shots', x, y + 20);
  ctx.fillStyle = `rgba(255, 214, 102, ${alpha.toFixed(3)})`;
  ctx.fillText('+2 shots', x, y + 20);
  ctx.restore();
}

