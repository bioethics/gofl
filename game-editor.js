// ── Editor helpers ──

function pointInObject(sx, sy, obj, def) {
  const [wx, wy] = teScreenToWorld(sx, sy);
  const dx = wx - obj.x, dy = wy - obj.y;
  const a = -(obj.angle || 0);
  const cos = Math.cos(a), sin = Math.sin(a);
  const lx = dx*cos - dy*sin, ly = dx*sin + dy*cos;
  const s = obj.scale ?? 1;
  const pad = 10;
  if (def.type === 'box')    return Math.abs(lx) <= def.w*s/2 + pad && Math.abs(ly) <= def.h*s/2 + pad;
  if (def.type === 'circle') return Math.hypot(lx, ly) <= def.r*s + pad;
  // Enemy: the authored point is the foot; the body sits one bodyR above it.
  if (def.type === 'enemy')  return Math.hypot(lx, ly + def.bodyR*s) <= def.bodyR*s + pad;
  if (def.type === 'killbox') return Math.abs(lx) <= def.w*s/2 + pad && Math.abs(ly) <= def.h*s/2 + pad;
  if (def.type === 'slowzone') return Math.abs(lx) <= def.w*s/2 + pad && Math.abs(ly) <= def.h*s/2 + pad;
  if (def.type === 'tteia')    return Math.abs(lx) <= def.w*s/2 + pad && Math.abs(ly) <= def.h*s/2 + pad;
  if (def.type === 'compass')  return Math.hypot(lx, ly) <= def.r*s + pad;
  // Turret: a generous circle around the dome/mount (it's free-placed at obj.x/y).
  if (def.type === 'turret') return Math.hypot(lx, ly) <= (def.bodyR || 24)*s*1.25 + pad;
  if (def.type === 'poly' && def.verts) {
    const ulx = lx/s, uly = ly/s;
    let maxR = 0;
    for (const [vx,vy] of def.verts) maxR = Math.max(maxR, Math.hypot(vx,vy));
    if (Math.hypot(ulx, uly) > maxR + pad/s) return false;
    return pointInPoly(ulx, uly, def.verts);
  }
  return false;
}

function teNearestObject(sx, sy) {
  // Iterate backwards so topmost-placed object is hit first
  for (let i = placedObjects.length - 1; i >= 0; i--) {
    const obj = placedObjects[i];
    const def = objDef(obj);
    if (def && pointInObject(sx, sy, obj, def)) return i;
  }
  return -1;
}

function teDrawObjectsOverlay() {
  // Dashed outline on hovered / dragged object
  const idx = teState.dragObjIdx >= 0 ? teState.dragObjIdx : teState.hoverObjIdx;
  if (idx >= 0 && idx < placedObjects.length) {
    const obj = placedObjects[idx];
    const def = objDef(obj);
    if (def) {
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate(obj.angle || 0);
      ctx.strokeStyle = teState.dragObjIdx >= 0 ? '#f7f3e8' : '#c8e0c0';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      if (def.type === 'box') {
        ctx.strokeRect(-def.w/2, -def.h/2, def.w, def.h);
      } else if (def.type === 'poly' && def.verts && def.verts.length >= 3) {
        const s = obj.scale ?? 1;
        ctx.beginPath();
        ctx.moveTo(def.verts[0][0]*s, def.verts[0][1]*s);
        for (let i = 1; i < def.verts.length; i++) ctx.lineTo(def.verts[i][0]*s, def.verts[i][1]*s);
        ctx.closePath(); ctx.stroke();
      } else if (def.type === 'enemy') {
        const s = obj.scale ?? 1;
        ctx.beginPath(); ctx.arc(0, -def.bodyR*s, def.bodyR*s, 0, Math.PI*2); ctx.stroke();
      } else if (def.type === 'killbox' || def.type === 'slowzone' || def.type === 'tteia') {
        const s = obj.scale ?? 1;
        ctx.strokeRect(-def.w*s/2, -def.h*s/2, def.w*s, def.h*s);
      } else if (def.type === 'turret') {
        const s = obj.scale ?? 1;
        ctx.beginPath(); ctx.arc(0, 0, (def.bodyR || 24)*s*1.25, 0, Math.PI*2); ctx.stroke();
      } else if (def.type === 'compass') {
        const s = obj.scale ?? 1;
        ctx.beginPath(); ctx.arc(0, 0, def.r*s, 0, Math.PI*2); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(0, 0, def.r, 0, Math.PI*2); ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      // Movement path overlay — drawn in world space (no transform)
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = '#ffe080';
      if (def.moveType === 'circle') {
        // Orbit circle centred on the home (placement) point
        const cx = obj._homeX ?? obj.x;
        const cy = obj._homeY ?? obj.y;
        const r  = obj.circleRadius ?? def.circleRadius ?? 80;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        // Cross-hair at centre
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy);
        ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6);
        ctx.stroke();
      } else if (def.moveSpeed && def.moveDist) {
        // Linear path between the two endpoints
        const rad  = (def.moveAngle ?? 0) * Math.PI / 180;
        const half = def.moveDist / 2;
        const hx   = obj._homeX ?? (obj.x - Math.cos(rad) * half);
        const hy   = obj._homeY ?? (obj.y - Math.sin(rad) * half);
        const ex   = hx + Math.cos(rad) * def.moveDist;
        const ey   = hy + Math.sin(rad) * def.moveDist;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        // Endpoint dots
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        ctx.fillStyle = '#ffe080';
        ctx.beginPath(); ctx.arc(hx, hy, 3, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex, ey, 3, 0, Math.PI*2); ctx.fill();
        // Centre dot
        ctx.beginPath(); ctx.arc(hx + Math.cos(rad)*half, hy + Math.sin(rad)*half, 3, 0, Math.PI*2); ctx.fill();
      } else if (def.type === 'enemy') {
        // Patrol band: the strip of ground it ambles back and forth across.
        const s  = obj.scale ?? 1;
        const gy = (typeof terrainYAt === 'function' ? terrainYAt(obj.x) : obj.y);
        const y  = (isFinite(gy) ? gy : obj.y) + 8;
        ctx.beginPath();
        ctx.moveTo(obj.x - def.patrolRange, y); ctx.lineTo(obj.x + def.patrolRange, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = 1; ctx.fillStyle = '#ffe080';
        for (const ex2 of [obj.x - def.patrolRange, obj.x + def.patrolRange]) {
          ctx.beginPath(); ctx.arc(ex2, y, 3, 0, Math.PI*2); ctx.fill();
        }
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  // Ghost preview for hole placement — snaps to the surface that'll catch it.
  if (teState.placingHole) {
    const [mwx, mwy] = teScreenToWorld(teState.mouseScreenX, teState.mouseScreenY);
    const surf = holeSurfaceAt(mwx, mwy);
    const wx = surf ? surf.x : mwx;
    const wy = surf ? surf.y : terrainYAt(mwx);
    ctx.save();
    ctx.globalAlpha = 0.6;
    // Cup (cyan rim when it'll land as a free cup on an island / under an overhang)
    ctx.beginPath(); ctx.arc(wx, wy, 8, 0, Math.PI*2);
    ctx.fillStyle = '#c87820'; ctx.fill();
    if (surf && surf.free) { ctx.strokeStyle = '#7ad0ff'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.strokeStyle = '#2a3a26'; ctx.lineWidth = 1.5; ctx.stroke();
    // Pole
    ctx.beginPath(); ctx.moveTo(wx + 8, wy); ctx.lineTo(wx + 8, wy - 28);
    ctx.strokeStyle = '#c8b89a'; ctx.lineWidth = 1.5; ctx.stroke();
    // Flag
    ctx.beginPath();
    ctx.moveTo(wx + 8, wy - 28); ctx.lineTo(wx - 4, wy - 21); ctx.lineTo(wx + 8, wy - 14);
    ctx.closePath(); ctx.fillStyle = '#c84830'; ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // Ghost preview while a palette button is active
  if (teState.placingDef) {
    const def = OBJECT_DEF_BY_ID[teState.placingDef];
    if (def) {
      const [wx, wy] = teScreenToWorld(teState.mouseScreenX, teState.mouseScreenY);
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.translate(wx, wy);
      if (def.type === 'box') {
        ctx.fillStyle = def.color || '#7a5530';
        ctx.fillRect(-def.w/2, -def.h/2, def.w, def.h);
        ctx.strokeStyle = '#f7f3e8';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(-def.w/2, -def.h/2, def.w, def.h);
        ctx.setLineDash([]);
      } else if (def.type === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, def.r, 0, Math.PI * 2);
        ctx.fillStyle = def.color || '#c84830';
        ctx.fill();
        ctx.strokeStyle = '#f7f3e8';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        // Orbit preview ring for circle-orbiter objects
        if (def.moveType === 'circle') {
          const r = def.circleRadius ?? 80;
          ctx.strokeStyle = '#ffe080';
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.35;
          ctx.setLineDash([4, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.5;
        }
      } else if (def.type === 'poly' && def.verts && def.verts.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(def.verts[0][0], def.verts[0][1]);
        for (let i = 1; i < def.verts.length; i++) ctx.lineTo(def.verts[i][0], def.verts[i][1]);
        ctx.closePath();
        ctx.fillStyle = def.color || '#7a5530';
        ctx.fill();
        ctx.strokeStyle = '#f7f3e8';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (def.type === 'enemy') {
        // A quick blobby stand-in (the real creature is drawn by drawEnemies once
        // placed). Body one bodyR above the cursor + a tracking-looking eye.
        ctx.beginPath();
        ctx.arc(0, -def.bodyR, def.bodyR, 0, Math.PI * 2);
        ctx.fillStyle = def.body || '#27b3a6';
        ctx.fill();
        ctx.strokeStyle = '#f7f3e8';
        ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(0, -def.bodyR, def.bodyR * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fbfdfb'; ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -def.bodyR, def.bodyR * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = '#0a0a0c'; ctx.fill();
      } else if (def.type === 'killbox') {
        ctx.fillStyle = def.color || '#e23b3b';
        ctx.fillRect(-def.w/2, -def.h/2, def.w, def.h);
        ctx.strokeStyle = '#f7f3e8';
        ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.strokeRect(-def.w/2, -def.h/2, def.w, def.h);
        ctx.setLineDash([]);
      } else if (def.type === 'slowzone') {
        ctx.fillStyle = `rgba(96, 205, 255, 0.18)`;
        ctx.fillRect(-def.w/2, -def.h/2, def.w, def.h);
        ctx.strokeStyle = '#9be0ff';
        ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.strokeRect(-def.w/2, -def.h/2, def.w, def.h);
        ctx.setLineDash([]);
      } else if (def.type === 'turret') {
        // A quick stand-in (the real emplacement is drawn by drawTurrets once
        // placed): a dome over the cursor with a short barrel aimed up-left.
        const tr = def.bodyR || 24;
        ctx.strokeStyle = '#f7f3e8'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
        ctx.save();
        ctx.rotate(-Math.PI / 2.4);
        ctx.fillStyle = def.barrel || '#2d3748';
        ctx.fillRect(0, -tr * 0.2, tr * 1.25, tr * 0.4);
        ctx.strokeRect(0, -tr * 0.2, tr * 1.25, tr * 0.4);
        ctx.restore();
        ctx.beginPath(); ctx.arc(0, 0, tr * 0.85, 0, Math.PI * 2);
        ctx.fillStyle = def.color || '#4a5568'; ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }
}

function teRotateHoveredObject(dir, isRepeat) {
  const idx = teState.dragObjIdx >= 0
    ? teState.dragObjIdx
    : teState.hoverObjIdx;

  if (idx < 0 || idx >= placedObjects.length) {
    teStatus('hover an object, then press Q/E', 900);
    return;
  }

  // Only snapshot once when key is first pressed, not every repeat frame.
  if (!isRepeat) teSnapshot();

  const obj = placedObjects[idx];
  const step = Math.PI / 36; // 5 degrees

  obj.angle = (obj.angle || 0) + dir * step;
  obj._verts = null; // angle changed — invalidate vertex cache

  // Keep angle readable-ish.
  if (obj.angle > Math.PI * 2) obj.angle -= Math.PI * 2;
  if (obj.angle < -Math.PI * 2) obj.angle += Math.PI * 2;

  const deg = Math.round(obj.angle * 180 / Math.PI);
  teStatus(`angle: ${deg}° · Q/E rotate`, 800);
}

// ─────────────────────────────────────────────────────────────────
//  TERRAIN EDITOR
//  Press T to toggle. Drag terrain points in world space.
//  Only points currently visible on screen are shown (+ a buffer),
//  so you can pan with the camera naturally.
// ─────────────────────────────────────────────────────────────────
const teState = {
  active:        false,
  dragIdx:       -1,
  dragCeilIdx:   -1,   // dragging a cave-ceiling vertex
  dragHoleIdx:   -1,
  dragObjIdx:    -1,
  placingDef:    null,
  placingHole:   false,
  placingVertex: false,
  paintingGrass:     false,
  paintingIce:       false,
  paintingRepulsor:  false,
  paintingFan:       false,
  paintingDeath:     false,
  paintingRubber:    false,
  paintingWavy:      0,   // 0 = off, else the armed wavy code (6 flux · 7 pulse · 8 surge)
  placingLiquid: null,   // null | 'water' | 'sand' | 'lava' | 'void'
  recoloring:    false,  // recolour tool — click an island/box/circle to paint it
  recolorHex:    '#e6394a',
  // Floating-island editing.
  placingIsland: false,  // drawing a new island polygon (click to drop vertices)
  islandDraft:   [],     // [x,y] world points of the island being drawn
  dragIsland:    -1,     // index into `islands` of the polygon whose vertex is dragged
  dragIslandVtx: -1,     // index of the dragged vertex within that polygon
  hoverIsland:   -1,
  hoverIslandVtx:-1,
  mouseScreenX:  0,
  mouseScreenY:  0,
  history:       [],
  hoverIdx:      -1,
  hoverCeilIdx:  -1,   // hovered cave-ceiling vertex
  hoverHoleIdx:  -1,
  hoverObjIdx:   -1,
};

const VERT_SCREEN_R = 7;  // hit radius in screen px

// ── RECOLOUR TOOL HELPERS ────────────────────────────────────────────
// Per-island colour overrides live on the level object: holdColors on the Spire,
// islandColors everywhere else (both are {col,…} entries the island painters
// read). Return the active array, creating a generic islandColors if none exists.
function teIslandColorArray() {
  if (!currentLevel) return null;
  if (Array.isArray(currentLevel.holdColors)) return currentLevel.holdColors;
  if (!Array.isArray(currentLevel.islandColors)) currentLevel.islandColors = [];
  return currentLevel.islandColors;
}
function teRecolorIsland(idx, hex) {
  const arr = teIslandColorArray();
  if (!arr) return;
  if (!arr[idx]) arr[idx] = {};
  arr[idx].col = hex;
}
// The topmost island whose polygon contains the world point (later islands draw
// on top), or -1. Uses pointInPoly from game-objects.js.
function teIslandAtPoint(wx, wy) {
  let hit = -1;
  if (typeof islands !== 'undefined' && typeof pointInPoly === 'function') {
    for (let i = 0; i < islands.length; i++) {
      if (islands[i].length >= 3 && pointInPoly(wx, wy, islands[i])) hit = i;
    }
  }
  return hit;
}
// Only plain box/circle obstacles take an instance colour override; special-render
// types (glass, fan, portal, enemy, meteor, terrain-like islands) are left alone.
function teObjRecolorable(obj) {
  const def = objDef(obj);
  return !!def && ((def.type === 'box' && !def.glass && !def.fan) || def.type === 'circle');
}

// Clear all placement modes and return to default drag mode.
function teClearModes() {
  teState.placingDef    = null;
  teState.placingHole   = false;
  teState.placingVertex = false;
  teState.paintingGrass    = false;
  teState.paintingIce      = false;
  teState.paintingRepulsor = false;
  teState.paintingFan      = false;
  teState.paintingDeath    = false;
  teState.paintingRubber   = false;
  teState.paintingWavy     = 0;
  teState.placingLiquid    = null;
  teState.recoloring       = false;
  teState.placingIsland    = false;
  teState.islandDraft      = [];
  if (DOM.teRecolor) DOM.teRecolor.classList.remove('active');
  document.querySelectorAll('.te-obj-btn').forEach(b => b.classList.remove('active'));
  DOM.teAddHole.classList.remove('active');
  DOM.teAddVtx.classList.remove('active');
  DOM.tePaintGrass.classList.remove('active');
  DOM.tePaintIce.classList.remove('active');
  DOM.tePaintRepulsor.classList.remove('active');
  if (DOM.tePaintFan) DOM.tePaintFan.classList.remove('active');
  if (DOM.tePaintDeath) DOM.tePaintDeath.classList.remove('active');
  if (DOM.tePaintRubber) DOM.tePaintRubber.classList.remove('active');
  if (DOM.teAddIsland) DOM.teAddIsland.classList.remove('active');
  teResetLiquidToggle();
  teResetSurfaceToggle();
  DOM.teObjMenu.classList.remove('visible');
  DOM.teModeDefault.classList.add('active');
  teStatus(TE_DEFAULT_STATUS);
}

// Reset the liquids dropdown toggle back to its idle "≈ liquids ▾" state and
// hide its menu. Centralised so teClearModes/teExit and the handlers agree.
function teResetLiquidToggle() {
  DOM.teLiquidToggle.classList.remove('active');
  DOM.teLiquidToggle.removeAttribute('data-liquid');
  DOM.teLiquidToggle.textContent = '≈ liquids ▾';
  DOM.teLiquidMenu.classList.remove('visible');
  DOM.teLiquidMenu.querySelectorAll('.te-liquid-btn').forEach(b => b.classList.remove('active'));
}

// Reset the surfaces dropdown toggle back to idle "▒ surfaces ▾" state.
function teResetSurfaceToggle() {
  if (!DOM.teSurfaceToggle) return;
  DOM.teSurfaceToggle.classList.remove('active');
  DOM.teSurfaceToggle.removeAttribute('data-surface');
  DOM.teSurfaceToggle.textContent = '▒ surfaces ▾';
  if (DOM.teSurfaceMenu) {
    DOM.teSurfaceMenu.classList.remove('visible');
    DOM.teSurfaceMenu.querySelectorAll('.te-surface-btn').forEach(b => b.classList.remove('active'));
  }
}

function teEnter() {
  teState.active = true;
  teState.history = [];
  document.body.classList.add('editing');
  DOM.terrainEditorBar.classList.add('visible');
  DOM.tweaks.style.display = 'block';
  // Close any open shop — terrain editing should be unobstructed.
  DOM.holeMenu.classList.remove('visible');
  game.menuOpen = false;
  // Cancel any in-flight hole-sink animation along with its menu. Without this,
  // entering the editor mid-sink (or with the hole-complete menu up) left
  // holeAnim.state stuck at 'sinking'/'done' — and physicsTick skips step()
  // entirely in those states, so after exiting the editor the ball ignored
  // every swing until R reset it.
  holeAnim.state = null;
  holeAnim.timer = 0;
  // Disarm a half-drawn aim so the next mouseup can't fire a stray swing.
  aiming = false;
  ball.resting = true;
  ball.vx = 0; ball.vy = 0;
  // Start in default drag mode.
  DOM.teModeDefault.classList.add('active');
}

function teExit() {
  teState.active = false;
  teState.dragIdx = -1;
  teState.dragCeilIdx = -1;
  teState.dragHoleIdx = -1;
  teState.dragObjIdx = -1;
  teState.dragIsland = -1;
  teState.dragIslandVtx = -1;
  teState.hoverIdx = -1;
  teState.hoverCeilIdx = -1;
  teState.hoverHoleIdx = -1;
  teState.hoverObjIdx = -1;
  teState.hoverIsland = -1;
  teState.hoverIslandVtx = -1;
  teState.placingIsland = false;
  teState.islandDraft = [];
  teState.placingDef = null;
  teState.placingHole = false;
  teState.placingVertex = false;
  teState.paintingGrass    = false;
  teState.paintingIce      = false;
  teState.paintingRepulsor = false;
  teState.paintingFan      = false;
  teState.paintingDeath    = false;
  teState.paintingRubber   = false;
  teState.paintingWavy     = 0;
  teState.placingLiquid    = null;
  teState.recoloring       = false;
  document.body.classList.remove('editing');
  if (DOM.teRecolor) DOM.teRecolor.classList.remove('active');
  document.querySelectorAll('.te-obj-btn').forEach(b => b.classList.remove('active'));
  DOM.teAddHole.classList.remove('active');
  DOM.teAddVtx.classList.remove('active');
  DOM.tePaintGrass.classList.remove('active');
  DOM.tePaintIce.classList.remove('active');
  DOM.tePaintRepulsor.classList.remove('active');
  if (DOM.tePaintFan) DOM.tePaintFan.classList.remove('active');
  if (DOM.tePaintDeath) DOM.tePaintDeath.classList.remove('active');
  if (DOM.tePaintRubber) DOM.tePaintRubber.classList.remove('active');
  if (DOM.teAddIsland) DOM.teAddIsland.classList.remove('active');
  teResetLiquidToggle();
  teResetSurfaceToggle();
  DOM.teObjMenu.classList.remove('visible');
  DOM.terrainEditorBar.classList.remove('visible');
  DOM.tweaks.style.display = 'none';
}

function teScreenToWorld(ex, ey) {
  return [ex + camera.x, ey + camera.y];
}

function teWorldToScreen(wx, wy) {
  return [wx - camera.x, wy - camera.y];
}

function teNearestPoint(sx, sy) {
  const buf = 120;
  let best = -1, bestD = VERT_SCREEN_R * 2;
  for (let i = 0; i < baseTerrain.length; i++) {
    const [wx, wy] = baseTerrain[i];
    const [sx2, sy2] = teWorldToScreen(wx, wy);
    if (sx2 < -buf || sx2 > W + buf || sy2 < -buf || sy2 > H + buf) continue;
    const d = Math.hypot(sx - sx2, sy - sy2);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// The cave-ceiling working copy. Exactly mirrors baseTerrain — it's a photocopy
// of currentLevel.ceiling that the editor and missile mutate freely, with the
// master left untouched for resets and future reference.
function ceilingPts() {
  return (typeof baseCeiling !== 'undefined' && baseCeiling.length >= 2) ? baseCeiling : null;
}

// Nearest ceiling vertex to screen point, or -1. Mirrors teNearestPoint.
function teNearestCeilVertex(sx, sy) {
  const pts = ceilingPts();
  if (!pts) return -1;
  const buf = 120;
  let best = -1, bestD = VERT_SCREEN_R * 2;
  for (let i = 0; i < pts.length; i++) {
    const [wx, wy] = pts[i];
    const [sx2, sy2] = teWorldToScreen(wx, wy);
    if (sx2 < -buf || sx2 > W + buf || sy2 < -buf || sy2 > H + buf) continue;
    const d = Math.hypot(sx - sx2, sy - sy2);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// Nearest ceiling segment to screen point (for inserting a vertex), or null.
// Mirrors teNearestSegment but walks the ceiling polyline.
function teNearestCeilSegment(sx, sy, threshold = 14) {
  const pts = ceilingPts();
  if (!pts) return null;
  let best = null, bestD = threshold;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = teWorldToScreen(...pts[i]);
    const [bx, by] = teWorldToScreen(...pts[i + 1]);
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1) continue;
    let t = ((sx - ax) * dx + (sy - ay) * dy) / lenSq;
    t = Math.max(0.05, Math.min(0.95, t));
    const px = ax + t * dx, py = ay + t * dy;
    const d = Math.hypot(sx - px, sy - py);
    if (d < bestD) {
      bestD = d;
      const [wx, wy] = teScreenToWorld(px, py);
      best = { segIdx: i, wx, wy };
    }
  }
  return best;
}

// Nearest floating-island vertex to a screen point, or null. Searches every
// island polygon. Returns { isl, vtx } (polygon index + vertex index).
function teNearestIslandVertex(sx, sy) {
  if (typeof islands === 'undefined') return null;
  const buf = 120;
  let best = null, bestD = VERT_SCREEN_R * 2;
  for (let p = 0; p < islands.length; p++) {
    const poly = islands[p];
    for (let i = 0; i < poly.length; i++) {
      const [sx2, sy2] = teWorldToScreen(poly[i][0], poly[i][1]);
      if (sx2 < -buf || sx2 > W + buf || sy2 < -buf || sy2 > H + buf) continue;
      const d = Math.hypot(sx - sx2, sy - sy2);
      if (d < bestD) { bestD = d; best = { isl: p, vtx: i }; }
    }
  }
  return best;
}

// Nearest island EDGE to a screen point (for inserting a vertex), or null.
// Walks each polygon's edges including the closing edge (last→first).
function teNearestIslandSegment(sx, sy, threshold = 14) {
  if (typeof islands === 'undefined') return null;
  let best = null, bestD = threshold;
  for (let p = 0; p < islands.length; p++) {
    const poly = islands[p];
    if (poly.length < 3) continue;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const [ax, ay] = teWorldToScreen(a[0], a[1]);
      const [bx, by] = teWorldToScreen(b[0], b[1]);
      const dx = bx - ax, dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1) continue;
      let t = ((sx - ax) * dx + (sy - ay) * dy) / lenSq;
      t = Math.max(0.05, Math.min(0.95, t));
      const px = ax + t * dx, py = ay + t * dy;
      const d = Math.hypot(sx - px, sy - py);
      if (d < bestD) {
        bestD = d;
        const [wx, wy] = teScreenToWorld(px, py);
        best = { isl: p, segIdx: i, wx, wy };
      }
    }
  }
  return best;
}

// Nearest paintable segment across ALL surfaces — floor, then cave ceiling, then
// island edges. Returns { arr, idx, kind } where arr[idx][2] is the surface code
// (vertex idx carries the segment idx→idx+1, or idx→(idx+1)%n for islands), or
// null. Floor/ceiling are working copies that need a rebuildTerrain after edit;
// islands are mutated live.
function teNearestPaintSeg(sx, sy) {
  const seg = teNearestSegment(sx, sy, 22);
  if (seg) return { arr: baseTerrain, idx: seg.segIdx, kind: 'terrain' };
  const cp = ceilingPts();
  if (cp) { const cs = teNearestCeilSegment(sx, sy, 22); if (cs) return { arr: cp, idx: cs.segIdx, kind: 'ceiling' }; }
  const isr = teNearestIslandSegment(sx, sy, 22);
  if (isr) return { arr: islands[isr.isl], idx: isr.segIdx, kind: 'island' };
  return null;
}

// The surface code for whichever paint mode is armed (0 = none).
function teArmedSurfaceCode() {
  return teState.paintingGrass ? 1 : teState.paintingIce ? 2 : teState.paintingRepulsor ? 3
       : teState.paintingFan ? 4 : teState.paintingDeath ? 5 : teState.paintingRubber ? 9 : (teState.paintingWavy || 0);
}

function teNearestHole(sx, sy) {
  const HIT_R = VERT_SCREEN_R * 2.5;
  let best = -1, bestD = HIT_R;
  for (let i = 0; i < holes.length; i++) {
    const [sx2, sy2] = teWorldToScreen(holes[i].x, holes[i].y);
    if (sx2 < -100 || sx2 > W + 100) continue;
    const d = Math.hypot(sx - sx2, sy - sy2);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// True if segment AB crosses segment CD (strict interior crossing only).
function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1x = bx - ax, d1y = by - ay;
  const d2x = dx - cx, d2y = dy - cy;
  const denom = d1x * d2y - d1y * d2x;
  if (Math.abs(denom) < 1e-10) return false;
  const t = ((cx - ax) * d2y - (cy - ay) * d2x) / denom;
  const u = ((cx - ax) * d1y - (cy - ay) * d1x) / denom;
  return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6;
}

// True if polyline pts has any pair of non-adjacent edges that cross each other.
function polylineSelfIntersects(pts) {
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 2; j < n - 1; j++) {
      if (segmentsIntersect(...pts[i], ...pts[i + 1], ...pts[j], ...pts[j + 1])) return true;
    }
  }
  return false;
}

// Returns {segIdx, wx, wy} for the terrain segment closest to screen point (sx,sy),
// or null if no segment is within threshold screen pixels.
function teNearestSegment(sx, sy, threshold = 14) {
  let best = null, bestD = threshold;
  for (let i = 0; i < baseTerrain.length - 1; i++) {
    const [ax, ay] = teWorldToScreen(...baseTerrain[i]);
    const [bx, by] = teWorldToScreen(...baseTerrain[i + 1]);
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1) continue;
    let t = ((sx - ax) * dx + (sy - ay) * dy) / lenSq;
    t = Math.max(0.05, Math.min(0.95, t)); // avoid snapping exactly to endpoints
    const px = ax + t * dx, py = ay + t * dy;
    const d = Math.hypot(sx - px, sy - py);
    if (d < bestD) {
      bestD = d;
      const [wx, wy] = teScreenToWorld(px, py);
      best = { segIdx: i, wx, wy };
    }
  }
  return best;
}

function teSnapshot() {
  teState.history.push({
    base:    baseTerrain.map(p => [...p]),
    holes:   holes.map(h => ({ ...h })),
    objects: placedObjects.map(o => ({ ...o })),
    water:   waterBodies.map(w => ({ ...w })),
    ceiling: baseCeiling.map(p => [...p]),   // always snapshotted; empty array on non-cave levels
    islands: islands.map(poly => poly.map(p => [...p])), // floating islands
  });
  if (teState.history.length > 40) teState.history.shift();
}

function teUndo() {
  if (teState.history.length === 0) return;
  const snap = teState.history.pop();
  baseTerrain    = snap.base;
  holes          = snap.holes;
  placedObjects  = snap.objects;
  waterBodies    = (snap.water || []).map(w => ({ ...w }));
  baseCeiling    = snap.ceiling ? snap.ceiling.map(p => [...p]) : [];
  islands        = snap.islands ? snap.islands.map(poly => poly.map(p => [...p])) : [];
  cacheObjectData();
  rebuildTerrain();
  if (typeof rebuildIslands === 'function') rebuildIslands();
}

// Draw terrain editor overlay. Called from draw() with camera transform applied.
function teDrawOverlay() {
  if (!teState.active) return;

  // Highlight surface-typed segments — floor, cave ceiling AND island edges.
  ctx.save();
  ctx.lineWidth = 4;
  const _surfColor = (surf) =>
      surf === 1 ? (teState.paintingGrass    ? 'rgba(100,220,50,0.55)'  : 'rgba(100,220,50,0.30)')
    : surf === 2 ? (teState.paintingIce      ? 'rgba(100,200,255,0.55)' : 'rgba(100,200,255,0.30)')
    : surf === 4 ? (teState.paintingFan      ? 'rgba(190,150,255,0.60)' : 'rgba(190,150,255,0.32)')
    : surf === 5 ? (teState.paintingDeath    ? 'rgba(255,60,60,0.70)'   : 'rgba(255,60,60,0.42)')
    : surf === 6 ? (teState.paintingWavy === 6 ? 'rgba(90,220,255,0.62)'  : 'rgba(90,220,255,0.34)')
    : surf === 7 ? (teState.paintingWavy === 7 ? 'rgba(200,150,255,0.62)' : 'rgba(200,150,255,0.34)')
    : surf === 8 ? (teState.paintingWavy === 8 ? 'rgba(110,240,190,0.62)' : 'rgba(110,240,190,0.34)')
    : surf === 9 ? (teState.paintingRubber     ? 'rgba(60,210,80,0.70)'   : 'rgba(60,210,80,0.38)')
    :              (teState.paintingRepulsor ? 'rgba(0,230,200,0.55)'   : 'rgba(0,230,200,0.30)');
  const _hiSegs = (pts, closed) => {
    const lim = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < lim; i++) {
      const surf = pts[i][2] || 0; if (!surf) continue;
      const a = pts[i], b = pts[(i + 1) % pts.length];
      ctx.strokeStyle = _surfColor(surf);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  };
  _hiSegs(baseTerrain, false);
  const _cp = ceilingPts(); if (_cp) _hiSegs(_cp, false);
  if (typeof islands !== 'undefined') for (const poly of islands) if (poly.length >= 3) _hiSegs(poly, true);

  // Hover highlight when actively painting (whichever segment is nearest).
  const _armed = teArmedSurfaceCode();
  if (_armed) {
    const t = teNearestPaintSeg(teState.mouseScreenX, teState.mouseScreenY);
    if (t) {
      const a = t.arr[t.idx];
      const b = t.arr[t.kind === 'island' ? (t.idx + 1) % t.arr.length : t.idx + 1];
      const curSurf = a[2] || 0;
      ctx.strokeStyle = curSurf === _armed ? 'rgba(255,80,80,0.7)'
                      : _armed === 1 ? 'rgba(140,255,70,0.8)'
                      : _armed === 2 ? 'rgba(80,200,255,0.8)'
                      : _armed === 4 ? 'rgba(200,160,255,0.85)'
                      : _armed === 5 ? 'rgba(255,70,70,0.9)'
                      : _armed === 6 ? 'rgba(90,220,255,0.85)'
                      : _armed === 7 ? 'rgba(200,150,255,0.85)'
                      : _armed === 8 ? 'rgba(110,240,190,0.85)'
                      : 'rgba(0,230,200,0.8)';
      if (b) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    }
  }
  ctx.restore();

  // Liquid tool: preview the basin that a click would flood at the cursor,
  // tinted to match the selected liquid (water / sand / lava).
  if (teState.placingLiquid) {
    const [wx, wy] = teScreenToWorld(teState.mouseScreenX, teState.mouseScreenY);
    const here = terrainYAt(wx);
    if (isFinite(here) && here > wy) {
      const STEP = 6, MAX = 14000;
      let xMin = wx, xMax = wx;
      while (xMin > wx - MAX) { const s = terrainYAt(xMin - STEP); if (!isFinite(s) || s <= wy) break; xMin -= STEP; }
      while (xMax < wx + MAX) { const s = terrainYAt(xMax + STEP); if (!isFinite(s) || s <= wy) break; xMax += STEP; }
      const tint = teState.placingLiquid === 'sand' ? ['rgba(218, 208, 139, 0.32)', 'rgba(240, 232, 200, 0.8)']
                 : teState.placingLiquid === 'lava' ? ['rgba(232, 96, 24, 0.32)',  'rgba(255, 196, 90, 0.85)']
                 : teState.placingLiquid === 'void' ? ['rgba(10, 8, 20, 0.55)',     'rgba(168, 186, 214, 0.7)']
                 :                                     ['rgba(90, 190, 230, 0.28)', 'rgba(206, 240, 255, 0.8)'];
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(xMin, wy);
      ctx.lineTo(xMax, wy);
      for (let x = xMax; x >= xMin; x -= STEP) {
        let ty = terrainYAt(x);
        if (!isFinite(ty)) ty = wy + 200;
        if (ty < wy) ty = wy;
        ctx.lineTo(x, ty);
      }
      ctx.closePath();
      ctx.fillStyle = tint[0];
      ctx.fill();
      ctx.strokeStyle = tint[1];
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(xMin, wy); ctx.lineTo(xMax, wy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // Terrain vertices — a small dot for every visible vertex, ring on the active one.
  const vtxIdx = teState.dragIdx >= 0 ? teState.dragIdx : teState.hoverIdx;
  ctx.fillStyle = 'rgba(200, 224, 192, 0.7)';
  for (let i = 0; i < baseTerrain.length; i++) {
    if (i === vtxIdx) continue; // active vertex gets a ring below instead
    const [wx, wy] = baseTerrain[i];
    const [sx2, sy2] = teWorldToScreen(wx, wy);
    if (sx2 < -40 || sx2 > W + 40 || sy2 < -40 || sy2 > H + 40) continue;
    ctx.beginPath();
    ctx.arc(wx, wy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (vtxIdx >= 0 && vtxIdx < baseTerrain.length) {
    const [wx, wy] = baseTerrain[vtxIdx];
    const isDragged = teState.dragIdx >= 0;
    ctx.beginPath();
    ctx.arc(wx, wy, isDragged ? 9 : 7, 0, Math.PI * 2);
    ctx.strokeStyle = isDragged ? '#f7f3e8' : '#c8e0c0';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (isDragged) {
      ctx.strokeStyle = 'rgba(247,243,232,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(wx - 14, wy); ctx.lineTo(wx - 9, wy);
      ctx.moveTo(wx + 9,  wy); ctx.lineTo(wx + 14, wy);
      ctx.moveTo(wx, wy - 14); ctx.lineTo(wx, wy - 9);
      ctx.moveTo(wx, wy + 9);  ctx.lineTo(wx, wy + 14);
      ctx.stroke();
    }
  }

  // Cave-ceiling vertices — small draggable dots on the rock underside, with a
  // larger ring on the hovered/dragged one. Only present on Underground courses.
  const _ceil = ceilingPts();
  if (_ceil) {
    const ceilDragIdx = teState.dragCeilIdx >= 0 ? teState.dragCeilIdx : teState.hoverCeilIdx;
    ctx.fillStyle = 'rgba(231,196,122,0.7)';
    for (let i = 0; i < _ceil.length; i++) {
      if (i === ceilDragIdx) continue;       // the active one gets a ring instead
      const [wx, wy] = _ceil[i];
      const [sx2] = teWorldToScreen(wx, wy);
      if (sx2 < -40 || sx2 > W + 40) continue;
      ctx.beginPath();
      ctx.arc(wx, wy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (ceilDragIdx >= 0 && ceilDragIdx < _ceil.length) {
      const [wx, wy] = _ceil[ceilDragIdx];
      const isDragged = teState.dragCeilIdx >= 0;
      ctx.beginPath();
      ctx.arc(wx, wy, isDragged ? 9 : 7, 0, Math.PI * 2);
      ctx.strokeStyle = isDragged ? '#f7f3e8' : '#e7c47a';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (isDragged) {
        ctx.strokeStyle = 'rgba(247,243,232,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(wx - 14, wy); ctx.lineTo(wx - 9, wy);
        ctx.moveTo(wx + 9,  wy); ctx.lineTo(wx + 14, wy);
        ctx.moveTo(wx, wy - 14); ctx.lineTo(wx, wy - 9);
        ctx.moveTo(wx, wy + 9);  ctx.lineTo(wx, wy + 14);
        ctx.stroke();
      }
    }
  }

  // Floating-island vertices — draggable dots on every island, with a ring on
  // the hovered/dragged one, plus the live draft polyline while drawing a new
  // island (rubber-banding to the cursor, with the closing edge hinted).
  if (typeof islands !== 'undefined') {
    const islActive = teState.dragIsland >= 0 ? { isl: teState.dragIsland, vtx: teState.dragIslandVtx }
                    : teState.hoverIsland >= 0 ? { isl: teState.hoverIsland, vtx: teState.hoverIslandVtx } : null;
    ctx.fillStyle = 'rgba(150,220,160,0.75)';
    for (let p = 0; p < islands.length; p++) {
      const poly = islands[p];
      for (let i = 0; i < poly.length; i++) {
        if (islActive && islActive.isl === p && islActive.vtx === i) continue;
        const [sx2, sy2] = teWorldToScreen(poly[i][0], poly[i][1]);
        if (sx2 < -40 || sx2 > W + 40 || sy2 < -40 || sy2 > H + 40) continue;
        ctx.beginPath(); ctx.arc(poly[i][0], poly[i][1], 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (islActive && islands[islActive.isl] && islands[islActive.isl][islActive.vtx]) {
      const [wx, wy] = islands[islActive.isl][islActive.vtx];
      const isDragged = teState.dragIsland >= 0;
      ctx.beginPath();
      ctx.arc(wx, wy, isDragged ? 9 : 7, 0, Math.PI * 2);
      ctx.strokeStyle = isDragged ? '#f7f3e8' : '#9ad8a0';
      ctx.lineWidth = 2; ctx.stroke();
    }

    if (teState.placingIsland && teState.islandDraft.length > 0) {
      const d = teState.islandDraft;
      ctx.strokeStyle = 'rgba(150,220,160,0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(d[0][0], d[0][1]);
      for (let i = 1; i < d.length; i++) ctx.lineTo(d[i][0], d[i][1]);
      const [mwx, mwy] = teScreenToWorld(teState.mouseScreenX, teState.mouseScreenY);
      ctx.lineTo(mwx, mwy);
      if (d.length >= 3) ctx.lineTo(d[0][0], d[0][1]); // hint the closing edge
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(150,220,160,0.95)';
      for (const [px, py] of d) { ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill(); }
      if (d.length >= 3) { // highlight the start point as the close target
        ctx.beginPath(); ctx.arc(d[0][0], d[0][1], 8, 0, Math.PI * 2);
        ctx.strokeStyle = '#f7f3e8'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
  }

  // Object overlays
  teDrawObjectsOverlay();

  // Hole markers — all visible holes shown as draggable pins
  for (let i = 0; i < holes.length; i++) {
    const h = holes[i];
    const [sx] = teWorldToScreen(h.x, h.y);
    if (sx < -60 || sx > W + 60) continue;
    const isDragged = teState.dragHoleIdx === i;
    const isHovered = teState.hoverHoleIdx === i;
    const r = isDragged ? 11 : isHovered ? 9 : 7;
    ctx.beginPath();
    ctx.arc(h.x, h.y, r, 0, Math.PI * 2);
    ctx.fillStyle = isDragged ? '#f0a030' : isHovered ? '#e8c060' : '#c87820';
    ctx.fill();
    ctx.strokeStyle = '#2a3a26';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = 'bold 8px ui-monospace, monospace';
    ctx.fillStyle = '#1c2418';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(h.label, h.x, h.y);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
}

// Editor canvas listeners share an "only fire while editor is active" guard.
// teCanvasEvent wraps that so the four handlers below stay focused on mode logic.
function teCanvasEvent(name, fn) {
  canvas.addEventListener(name, e => { if (teState.active) fn(e); }, true);
}

// Standard snap angles for shift-dragging a vertex: every 30° and every 45°
// (so 0/30/45/60/90/120/135/150/… — pure horizontal & vertical, 45s, and the
// 30/60 thirds). Sorted radians in [0, 2π).
const _TE_SNAP_ANGLES = (() => {
  const set = new Set();
  for (let a = 0; a < 360; a += 45) set.add(a);
  for (let a = 0; a < 360; a += 30) set.add(a);
  return [...set].map(d => d * Math.PI / 180).sort((x, y) => x - y);
})();

// Nearest standard snap angle (radians) to the direction (dx, dy).
function _teNearestSnapAngle(dx, dy) {
  let ang = Math.atan2(dy, dx);
  if (ang < 0) ang += Math.PI * 2;
  let best = _TE_SNAP_ANGLES[0], bd = Infinity;
  for (const a of _TE_SNAP_ANGLES) {
    let d = Math.abs(a - ang); d = Math.min(d, Math.PI * 2 - d);
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

// Snap a dragged world point to the nearest standard angle measured from an
// anchor (a neighbouring vertex), keeping the drag distance. Returns [x, y].
function _teSnapAngle(wx, wy, ax, ay) {
  const dx = wx - ax, dy = wy - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return [wx, wy];
  const best = _teNearestSnapAngle(dx, dy);
  return [ax + Math.cos(best) * dist, ay + Math.sin(best) * dist];
}

// How far (world px) the dual-corner snap may pull a vertex from the cursor before
// we fall back to single-side snapping — stops "clean on both sides" from yanking
// the point across the screen when the two snap rays barely meet.
const TE_DUAL_SNAP_MAX = 60;

// Snap a dragged vertex considering BOTH neighbouring segments (the one to its
// left and the one to its right). With a single neighbour it behaves exactly like
// _teSnapAngle. With two, it also offers the "corner" point where the incoming AND
// outgoing segments both sit on standard angles (the intersection of the two snap
// rays) and picks whichever candidate lands nearest the cursor — so a vertex can
// snap to a clean angle on either side, or to a clean right-angled corner on both.
function _teSnapAngleBoth(wx, wy, left, right) {
  if (!left && !right) return [wx, wy];
  if (!left)  return _teSnapAngle(wx, wy, right[0], right[1]);
  if (!right) return _teSnapAngle(wx, wy, left[0],  left[1]);

  const cands = [
    _teSnapAngle(wx, wy, left[0],  left[1]),   // clean LEFT segment
    _teSnapAngle(wx, wy, right[0], right[1]),  // clean RIGHT segment
  ];

  // Dual corner: intersect the left snap ray with the right snap ray. When they
  // meet near the cursor, that point makes both segments clean at once.
  const aL = _teNearestSnapAngle(wx - left[0],  wy - left[1]);
  const aR = _teNearestSnapAngle(wx - right[0], wy - right[1]);
  const dx1 = Math.cos(aL), dy1 = Math.sin(aL);
  const dx2 = Math.cos(aR), dy2 = Math.sin(aR);
  const denom = dx1 * dy2 - dy1 * dx2;            // 0 ⇒ rays parallel, no corner
  if (Math.abs(denom) > 1e-6) {
    const t  = ((right[0] - left[0]) * dy2 - (right[1] - left[1]) * dx2) / denom;
    const ix = left[0] + dx1 * t, iy = left[1] + dy1 * t;
    if (Math.hypot(ix - wx, iy - wy) <= TE_DUAL_SNAP_MAX) cands.push([ix, iy]);
  }

  // Pick the candidate closest to the raw cursor.
  let best = cands[0], bd = Infinity;
  for (const c of cands) {
    const d = (c[0] - wx) ** 2 + (c[1] - wy) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

teCanvasEvent('mousemove', (e) => {
  const sx = e.clientX, sy = e.clientY;
  teState.mouseScreenX = sx;
  teState.mouseScreenY = sy;

  if (teState.dragObjIdx >= 0) {
    const [wx, wy] = teScreenToWorld(sx, sy);
    const _dobj = placedObjects[teState.dragObjIdx];
    _dobj.x = wx;
    _dobj.y = wy;
    _dobj._verts = null; // position changed — invalidate vertex cache
    // If the object has movement, snap its home to the new drop position so
    // it resumes oscillating from the correct centre when the drag ends.
    if (_dobj._homeX !== undefined) {
      const _mdef = objDef(_dobj);
      if (_mdef?.moveType === 'circle') {
        _dobj._homeX       = wx;
        _dobj._homeY       = wy;
        _dobj._circleAngle = 0;
      } else if (_mdef?.moveSpeed && _mdef?.moveDist) {
        const rad  = (_mdef.moveAngle ?? 0) * Math.PI / 180;
        const half = _mdef.moveDist / 2;
        _dobj._homeX      = wx - Math.cos(rad) * half;
        _dobj._homeY      = wy - Math.sin(rad) * half;
        _dobj._moveOffset = half;
        _dobj._moveDir    = 1;
      }
    }
  } else if (teState.dragHoleIdx >= 0) {
    const [wx, wy] = teScreenToWorld(sx, sy);
    const idx = teState.dragHoleIdx;
    const h = holes[idx];
    // Snap onto whatever upward-facing surface is under the cursor — main terrain,
    // an island top, or a floor under an overhang.
    const surf = holeSurfaceAt(wx, wy);
    const tx = surf ? surf.x : wx;
    h.x = tx;
    h.free = !!(surf && surf.free);
    if (h.free) h.y = surf.y;
    rebuildTerrain();   // recarves ditches + main-terrain free cups; syncHoles skips free
    if (typeof rebuildIslands === 'function') rebuildIslands(); // re-carve island-top cups live as it's dragged
  } else if (teState.dragIdx >= 0) {
    let [wx, wy] = teScreenToWorld(sx, sy);
    const idx = teState.dragIdx;
    // Hold shift to snap to a standard angle off EITHER neighbour (or a clean
    // corner off both).
    if (e.shiftKey) {
      const lft = idx > 0 ? baseTerrain[idx - 1] : null;
      const rgt = idx < baseTerrain.length - 1 ? baseTerrain[idx + 1] : null;
      [wx, wy] = _teSnapAngleBoth(wx, wy, lft, rgt);
    }
    const minY = camera.y - 200;
    const maxY = camera.y + H + 200;
    const clampedY = Math.max(minY, Math.min(maxY, wy));
    baseTerrain[idx][0] = wx;
    baseTerrain[idx][1] = clampedY;
    rebuildTerrain();
  } else if (teState.dragCeilIdx >= 0) {
    const pts = ceilingPts();
    if (pts && teState.dragCeilIdx < pts.length) {
      let [wx, wy] = teScreenToWorld(sx, sy);
      const ci = teState.dragCeilIdx;
      if (e.shiftKey) {
        const lft = ci > 0 ? pts[ci - 1] : null;
        const rgt = ci < pts.length - 1 ? pts[ci + 1] : null;
        [wx, wy] = _teSnapAngleBoth(wx, wy, lft, rgt);
      }
      const minY = camera.y - 200, maxY = camera.y + H + 200;
      pts[ci][0] = wx;
      pts[ci][1] = Math.max(minY, Math.min(maxY, wy));
      rebuildTerrain();   // recopies currentLevel.ceiling → ceiling + reindex
    }
  } else if (teState.dragIsland >= 0 && teState.dragIslandVtx >= 0) {
    const poly = islands[teState.dragIsland];
    if (poly && teState.dragIslandVtx < poly.length) {
      let [wx, wy] = teScreenToWorld(sx, sy);
      const vi = teState.dragIslandVtx, n = poly.length;
      if (e.shiftKey) {
        // Closed loop — both neighbours always exist (prev and next around the ring).
        const lft = poly[(vi - 1 + n) % n];
        const rgt = poly[(vi + 1) % n];
        [wx, wy] = _teSnapAngleBoth(wx, wy, lft, rgt);
      }
      poly[vi][0] = wx;
      poly[vi][1] = wy;
      if (typeof rebuildIslands === 'function') rebuildIslands();   // keep runtime (drawn + collided) live during drag
    }
  } else {
    teState.hoverIdx     = teNearestPoint(sx, sy);
    teState.hoverCeilIdx = teNearestCeilVertex(sx, sy);
    teState.hoverHoleIdx = teNearestHole(sx, sy);
    teState.hoverObjIdx  = teNearestObject(sx, sy);
    const _islHover = teNearestIslandVertex(sx, sy);
    teState.hoverIsland    = _islHover ? _islHover.isl : -1;
    teState.hoverIslandVtx = _islHover ? _islHover.vtx : -1;
  }
});

teCanvasEvent('mousedown', (e) => {
  if (e.button !== 0) return;
  e.stopPropagation();

  // Painting/erasing a surface on a segment — floor, cave ceiling OR island edge.
  const _surfCode = teArmedSurfaceCode();
  if (_surfCode) {
    const t = teNearestPaintSeg(e.clientX, e.clientY);
    if (t) {
      teSnapshot();
      const cur = t.arr[t.idx][2] || 0;
      t.arr[t.idx][2] = cur === _surfCode ? 0 : _surfCode;   // toggle
      if (t.kind !== 'island') rebuildTerrain();             // floor/ceiling: working copy → runtime
      else if (typeof rebuildIslands === 'function') rebuildIslands();
      const names = { 1: 'grass', 2: 'ice', 3: 'repulsor', 4: 'fan', 5: 'death', 6: 'flux', 7: 'pulse', 8: 'surge', 9: 'rubber' };
      const added = t.arr[t.idx][2] === _surfCode;
      teStatus(`${names[_surfCode]} ${added ? 'added' : 'removed'} (${t.kind}) · click to paint more`, 1500);
    }
    return;
  }

  // Recolour tool — paint the clicked box/circle object or island with the picker
  // colour. Objects (small, on top) take priority over the island behind them.
  if (teState.recoloring) {
    const oIdx = teNearestObject(e.clientX, e.clientY);
    if (oIdx >= 0 && teObjRecolorable(placedObjects[oIdx])) {
      teSnapshot();
      placedObjects[oIdx].colorOverride = teState.recolorHex;
      teStatus('object recoloured · click more · right-click to clear', 1800);
      return;
    }
    const [wx, wy] = teScreenToWorld(e.clientX, e.clientY);
    const idx = teIslandAtPoint(wx, wy);
    if (idx >= 0) {
      teSnapshot();
      teRecolorIsland(idx, teState.recolorHex);
      teStatus('island recoloured · click more · right-click to clear', 1800);
    } else {
      teStatus('click an island or a box/circle to recolour it', 1500);
    }
    return;
  }

  // Flooding a basin with the selected liquid
  if (teState.placingLiquid) {
    const [wx, wy] = teScreenToWorld(e.clientX, e.clientY);
    const kind = teState.placingLiquid;
    if (teAddLiquidAt(wx, wy, kind)) {
      teStatus(`${kind} added · click another basin · right-click to remove`, 2000);
    } else {
      teStatus('click *inside* a basin — below the surrounding ground rim', 2000);
    }
    return;
  }

  // Drawing a floating island — drop vertices one click at a time. Clicking the
  // first dot back (once there are ≥3) closes the polygon and commits it.
  if (teState.placingIsland) {
    const [wx, wy] = teScreenToWorld(e.clientX, e.clientY);
    const draft = teState.islandDraft;
    if (draft.length >= 3) {
      const [fsx, fsy] = teWorldToScreen(draft[0][0], draft[0][1]);
      if (Math.hypot(e.clientX - fsx, e.clientY - fsy) <= VERT_SCREEN_R * 2) {
        teSnapshot();
        islands.push(draft.map(p => [...p]));
        if (typeof rebuildIslands === 'function') rebuildIslands();
        teState.islandDraft = [];
        teStatus('island created · draw another, or right-click to finish · drag its dots to reshape', 2500);
        return;
      }
    }
    draft.push([wx, wy]);
    teStatus(draft.length < 3
      ? `island: ${draft.length} point${draft.length === 1 ? '' : 's'} — keep clicking (need 3+)`
      : 'click the first dot (or right-click) to finish the island', 0);
    return;
  }

  // Placing a hole
  if (teState.placingHole) {
    teSnapshot();
    const [wx, wy] = teScreenToWorld(e.clientX, e.clientY);
    addHole(wx, wy);
    teStatus('hole placed (terrain, island or under an overhang) · click for more · right-click to finish', 2000);
    return;
  }

  // Add a vertex — to whichever line is nearest the click: terrain, cave ceiling,
  // or a floating island edge.
  if (teState.placingVertex) {
    const seg     = teNearestSegment(e.clientX, e.clientY, 30);
    const ceilSeg = teNearestCeilSegment(e.clientX, e.clientY, 30);
    const islSeg  = teNearestIslandSegment(e.clientX, e.clientY, 30);
    const sd = (c) => {
      if (!c) return Infinity;
      const [px, py] = teWorldToScreen(c.wx, c.wy);
      return Math.hypot(e.clientX - px, e.clientY - py);
    };
    const dT = sd(seg), dC = sd(ceilSeg), dI = sd(islSeg);
    const best = Math.min(dT, dC, dI);
    if (best === Infinity) return;
    teSnapshot();
    if (best === dI && islSeg) {
      islands[islSeg.isl].splice(islSeg.segIdx + 1, 0, [islSeg.wx, islSeg.wy]);
      if (typeof rebuildIslands === 'function') rebuildIslands();
      teStatus('island vertex added · right-click to delete', 2000);
    } else if (best === dC && ceilSeg) {
      ceilingPts().splice(ceilSeg.segIdx + 1, 0, [ceilSeg.wx, ceilSeg.wy]);
      rebuildTerrain();
      teStatus('ceiling vertex added · right-click to delete', 2000);
    } else if (seg) {
      baseTerrain.splice(seg.segIdx + 1, 0, [seg.wx, seg.wy]);
      rebuildTerrain();
      teStatus('vertex added · click to add more · right-click vertex to delete', 2000);
    }
    return;
  }

  // Placing an object from the palette
  if (teState.placingDef) {
    teSnapshot();
    const [wx, wy] = teScreenToWorld(e.clientX, e.clientY);
    const newObj = { defId: teState.placingDef, x: wx, y: wy, angle: 0, scale: 1 };
    // Enemies stand on the ground: snap the spawn down to the terrain surface so
    // the authored anchor is the foot (where the creature will actually walk).
    const _pdef = OBJECT_DEF_BY_ID[teState.placingDef];
    if (_pdef && _pdef.type === 'enemy') { const gy = terrainYAt(wx); if (isFinite(gy)) newObj.y = gy; }
    placedObjects.push(newObj);
    // Initialize caches (incl. _homeX/_homeY for moving objects). Without
    // this, the first stepMovement() turns x/y into NaN and breaks physics.
    cacheOneObject(newObj);
    return;
  }

  // Drag existing object
  const objIdx = teNearestObject(e.clientX, e.clientY);
  if (objIdx >= 0) { teSnapshot(); teState.dragObjIdx = objIdx; return; }

  const holeIdx = teNearestHole(e.clientX, e.clientY);
  if (holeIdx >= 0) { teSnapshot(); teState.dragHoleIdx = holeIdx; return; }

  const vtxIdx = teNearestPoint(e.clientX, e.clientY);
  if (vtxIdx >= 0) { teSnapshot(); teState.dragIdx = vtxIdx; return; }

  const ceilIdx = teNearestCeilVertex(e.clientX, e.clientY);
  if (ceilIdx >= 0) { teSnapshot(); teState.dragCeilIdx = ceilIdx; return; }

  const islHit = teNearestIslandVertex(e.clientX, e.clientY);
  if (islHit) { teSnapshot(); teState.dragIsland = islHit.isl; teState.dragIslandVtx = islHit.vtx; return; }

  if (e.shiftKey) {
    teSnapshot();
    const [wx, wy] = teScreenToWorld(e.clientX, e.clientY);
    addHole(wx, wy);
    teStatus('hole added · right-click a hole to delete', 2500);
  }
});

teCanvasEvent('mouseup', () => {
  teState.dragIdx = -1;
  teState.dragCeilIdx = -1;
  teState.dragHoleIdx = -1;
  teState.dragObjIdx = -1;
  if (teState.dragIsland >= 0 && typeof rebuildIslands === 'function') rebuildIslands();
  teState.dragIsland = -1;
  teState.dragIslandVtx = -1;
});

teCanvasEvent('contextmenu', (e) => {
  e.preventDefault();

  // Recolour tool: right-click clears the override under the cursor rather than
  // deleting geometry. A box/circle tint always reverts cleanly to the def colour;
  // an island tint is only cleared on generic levels (the Spire's holds and Neo's
  // panels ship designed base colours we don't want to blank to nothing).
  if (teState.recoloring) {
    const oIdx = teNearestObject(e.clientX, e.clientY);
    if (oIdx >= 0 && placedObjects[oIdx].colorOverride) {
      teSnapshot();
      delete placedObjects[oIdx].colorOverride;
      teStatus('object colour cleared', 1500);
      return;
    }
    if (currentLevel && !currentLevel.holdColors && !currentLevel.neoConcrete && Array.isArray(currentLevel.islandColors)) {
      const [wx, wy] = teScreenToWorld(e.clientX, e.clientY);
      const idx = teIslandAtPoint(wx, wy);
      if (idx >= 0 && currentLevel.islandColors[idx] && currentLevel.islandColors[idx].col) {
        teSnapshot();
        delete currentLevel.islandColors[idx].col;
        teStatus('island colour cleared', 1500);
      }
    }
    return;
  }

  // While drawing an island, right-click finishes the current polygon (commits
  // it if it has ≥3 points) or, on an empty draft, exits the island tool.
  if (teState.placingIsland) {
    if (teState.islandDraft.length >= 3) {
      teSnapshot();
      islands.push(teState.islandDraft.map(p => [...p]));
      if (typeof rebuildIslands === 'function') rebuildIslands();
      teState.islandDraft = [];
      teStatus('island created · draw another, or click ⬡ island to finish · drag dots to reshape', 2500);
    } else {
      teState.islandDraft = [];
      teClearModes();
    }
    return;
  }

  // Right-click on a floating-island vertex deletes it; if that would drop the
  // polygon below a triangle, the whole island is removed.
  const islDel = teNearestIslandVertex(e.clientX, e.clientY);
  if (islDel) {
    teSnapshot();
    const poly = islands[islDel.isl];
    if (poly.length <= 3) { islands.splice(islDel.isl, 1); teStatus('island deleted', 1500); }
    else { poly.splice(islDel.vtx, 1); teStatus('island vertex deleted', 1500); }
    if (typeof rebuildIslands === 'function') rebuildIslands();
    return;
  }

  // Right-click on a terrain vertex deletes it (keep at least 2 vertices)
  const vtxDel = teNearestPoint(e.clientX, e.clientY);
  if (vtxDel >= 0 && baseTerrain.length > 2) {
    teSnapshot();
    baseTerrain.splice(vtxDel, 1);
    rebuildTerrain();
    teStatus('vertex deleted', 1500);
    return;
  }

  // Right-click on a cave-ceiling vertex deletes it (keep at least 2)
  const ceilDel = teNearestCeilVertex(e.clientX, e.clientY);
  if (ceilDel >= 0) {
    const pts = ceilingPts();
    if (pts && pts.length > 2) {
      teSnapshot();
      pts.splice(ceilDel, 1);
      rebuildTerrain();
      teStatus('ceiling vertex deleted', 1500);
    }
    return;
  }

  // Cancel active palette selection on right-click with no target
  const objIdx = teNearestObject(e.clientX, e.clientY);
  if (objIdx >= 0) {
    teSnapshot();
    placedObjects.splice(objIdx, 1);
    teStatus('object deleted', 1500);
    return;
  }

  const holeIdx = teNearestHole(e.clientX, e.clientY);
  if (holeIdx >= 0) {
    teSnapshot();
    holes.splice(holeIdx, 1);
    holes.forEach((h, i) => h.label = i + 1);
    rebuildTerrain();
    if (typeof rebuildIslands === 'function') rebuildIslands(); // un-carve a removed island-top cup
    teStatus('hole deleted', 1500);
    return;
  }

  // Right-click inside a water body removes it (checked after vertices/objects/
  // holes so those take precedence where they overlap the water).
  const watIdx = teNearestWater(e.clientX, e.clientY);
  if (watIdx >= 0) {
    teSnapshot();
    waterBodies.splice(watIdx, 1);
    teStatus('liquid removed', 1500);
    return;
  }

  // Right-click on empty space cancels any active placement mode.
  if (teState.placingDef || teState.placingHole || teState.placingVertex || teState.placingLiquid) {
    teClearModes();
  }
});

// Flood the basin containing world point (wx, wy) with the given liquid type
// ('water' | 'sand' | 'lava'). The surface sits at wy; the body grows left and
// right until the terrain surface rises to meet that level (the basin rim) or
// the terrain data runs out. Returns false if the click wasn't inside a basin
// (terrain at wx is at/above the click height).
function teAddLiquidAt(wx, wy, type = 'water') {
  const here = terrainYAt(wx);
  if (!isFinite(here) || here <= wy) return false; // not below a rim — no basin
  const MAX_SPAN = 14000, STEP = 4;
  let xMin = wx;
  while (xMin > wx - MAX_SPAN) {
    const s = terrainYAt(xMin - STEP);
    if (!isFinite(s) || s <= wy) break;
    xMin -= STEP;
  }
  let xMax = wx;
  while (xMax < wx + MAX_SPAN) {
    const s = terrainYAt(xMax + STEP);
    if (!isFinite(s) || s <= wy) break;
    xMax += STEP;
  }
  if (xMax - xMin < 10) return false;
  teSnapshot();
  waterBodies.push({ y: wy, xMin, xMax, type });
  return true;
}

// Index of the topmost water body under screen point (sx, sy), or -1.
function teNearestWater(sx, sy) {
  const [wx, wy] = teScreenToWorld(sx, sy);
  for (let i = waterBodies.length - 1; i >= 0; i--) {
    const w = waterBodies[i];
    if (wx >= w.xMin && wx <= w.xMax && wy >= w.y - 6) return i;
  }
  return -1;
}

// Find the best upward-facing surface to drop a hole on, nearest the cursor —
// across the main terrain top, lower terrain floors (under self-folds/overhangs)
// AND island tops. Returns { x, y, free } or null. free=false ONLY for the main
// terrain top (which gets a carved ditch); everything else is a free-standing cup
// that stores its own surface y. The "cursor above the surface" test is what lets
// you target a floor under an overhang (you can't click from above a ceiling).
const HOLE_SURF_MAX_SLOPE = 1.2;   // |dy/dx| ceiling — too steep to seat a cup
function holeSurfaceAt(wx, wy) {
  let best = null, bestD = Infinity;
  const consider = (ax, ay, bx, by, kind) => {
    const dx = bx - ax, dy = by - ay;
    if (Math.abs(dx) < 1e-6) return;                          // vertical wall
    if (Math.abs(dy) > Math.abs(dx) * HOLE_SURF_MAX_SLOPE) return; // too steep
    const len2 = dx*dx + dy*dy;
    const t = Math.max(0, Math.min(1, ((wx-ax)*dx + (wy-ay)*dy) / len2));
    const px = ax + t*dx, py = ay + t*dy;
    if (wy > py + 16) return;                                 // must be (roughly) above the surface
    const d = Math.hypot(wx - px, wy - py);
    if (d < bestD) { bestD = d; best = { x: px, y: py, kind }; }
  };
  for (let i = 0; i < baseTerrain.length - 1; i++)
    consider(baseTerrain[i][0], baseTerrain[i][1], baseTerrain[i+1][0], baseTerrain[i+1][1], 'terrain');
  if (typeof islands !== 'undefined') for (const poly of islands) {
    if (poly.length < 3) continue;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i+1) % poly.length];
      consider(a[0], a[1], b[0], b[1], 'island');
    }
  }
  if (!best) return null;
  const topY = terrainYAt(best.x);                            // topmost terrain at this x
  const isTop = best.kind === 'terrain' && isFinite(topY) && Math.abs(best.y - topY) < 3;
  return { x: best.x, y: best.y, free: !isTop };
}

function addHole(wx, wy) {
  const surf = (wy !== undefined) ? holeSurfaceAt(wx, wy) : null;
  const label = holes.length > 0 ? Math.max(...holes.map(h => h.label)) + 1 : 1;
  const h = { x: surf ? surf.x : wx, y: 0, free: false, label, radius: 10, sinkRadius: 14, sunk: false, sunkSession: false };
  if (surf && surf.free) { h.free = true; h.y = surf.y; }
  holes.push(h);
  holes.forEach((h, i) => h.label = i + 1);
  rebuildTerrain();
  if (typeof rebuildIslands === 'function') rebuildIslands(); // carve cup into an island top, if that's where it landed
}

// Toolbar buttons
DOM.teClose.addEventListener('click', teExit);
DOM.teUndo.addEventListener('click', teUndo);

const TE_DEFAULT_STATUS = 'drag vertices · right-click vertex to delete · shift+click to add hole';

DOM.teModeDefault.addEventListener('click', teClearModes);

DOM.teAddVtx.addEventListener('click', () => {
  const wasPlacing = teState.placingVertex;
  teClearModes(); // ensure all other modes (liquids, painting, etc.) are cleared first
  if (!wasPlacing) {
    teState.placingVertex = true;
    DOM.teAddVtx.classList.add('active');
    DOM.teModeDefault.classList.remove('active');
    teStatus('click near terrain, ceiling or an island edge to add a vertex · right-click to cancel');
  }
});

// Floating-island draw tool. Toggling on enters draw mode (click to drop
// vertices); toggling off commits an in-progress polygon if it has ≥3 points.
DOM.teAddIsland.addEventListener('click', () => {
  const wasDrawing = teState.placingIsland;
  const draft = teState.islandDraft;
  if (wasDrawing && draft.length >= 3) { teSnapshot(); islands.push(draft.map(p => [...p])); if (typeof rebuildIslands === 'function') rebuildIslands(); }
  teClearModes(); // resets every mode (incl. islandDraft) back to default
  if (!wasDrawing) {
    teState.placingIsland = true;
    teState.islandDraft = [];
    DOM.teAddIsland.classList.add('active');
    DOM.teModeDefault.classList.remove('active');
    teStatus('click to drop island vertices · click the first dot (or right-click) to finish · then drag dots to reshape', 0);
  }
});

// Recolour tool — arm it, then click islands / box+circle objects to paint them
// the picked colour (right-click to clear). The colour picker sits beside it.
if (DOM.teRecolor) {
  DOM.teRecolor.addEventListener('click', () => {
    const wasActive = teState.recoloring;
    teClearModes();
    if (!wasActive) {
      teState.recoloring = true;
      DOM.teRecolor.classList.add('active');
      DOM.teModeDefault.classList.remove('active');
      teStatus('recolour: click an island or a box/circle · colour picker at right · right-click to clear', 0);
    }
  });
}
if (DOM.teRecolorColor) {
  teState.recolorHex = DOM.teRecolorColor.value || teState.recolorHex;
  DOM.teRecolorColor.addEventListener('input', () => {
    teState.recolorHex = DOM.teRecolorColor.value;
    if (!teState.recoloring) DOM.teRecolor.click();   // picking a colour arms the tool
  });
}

function teStatus(msg, durationMs) {
  const el = DOM.teStatus;
  el.textContent = msg;
  if (durationMs) {
    setTimeout(() => { if (el.textContent === msg) el.textContent = TE_DEFAULT_STATUS; }, durationMs);
  }
}

// Level-export rounding. Full float precision is meaningless at the game's pixel
// scale, so coordinates collapse to whole pixels; the handful of fields that need
// a fraction (scale, angle) keep just enough to stay smooth. Keeps exported (and
// thus committed) level data legible instead of 15-significant-digit noise.
const _expInt = (n) => Math.round(n);                         // whole pixels
const _expPt  = (p) => {                                       // [x, y] or [x, y, surfaceCode]
  const q = [_expInt(p[0]), _expInt(p[1])];
  if (p.length > 2) q.push(p[2]);
  return q;
};

// Export the current level (terrain + holes + objects) as a single bundle ready
// to paste into levels.js. We default the id/name to "edited-<id>" so authors
// don't accidentally clobber the source level — they can rename in the file.
DOM.teExportLevel.addEventListener('click', () => {
  const exportId = currentLevel && currentLevel.id ? currentLevel.id : 'edited';
  const exportName = currentLevel && currentLevel.name ? currentLevel.name : 'Edited Course';
  const level = {
    id: exportId,
    name: exportName,
    worldWidth: WORLD_WIDTH,
    terrain: baseTerrain.map(_expPt),
    holes: holes.map(h => h.free
      ? { worldX: _expInt(h.x), worldY: _expInt(h.y), label: h.label, free: true }
      : { worldX: _expInt(h.x), label: h.label }),
    objects: placedObjects.map(o => {
      // Save the CENTRE of movement, not the live physics position.
      // For linear ping-pong movers the centre is _homeX/Y + half-dist along
      // the angle; for circle orbiters the centre is _homeX/Y directly.
      // cacheOneObject() re-derives _homeX/Y from the saved centre on reload.
      const d = objDef(o);
      let x = o.x, y = o.y;
      if (d?.moveSpeed && d?.moveDist && o._homeX !== undefined) {
        const rad  = (d.moveAngle ?? 0) * Math.PI / 180;
        const half = d.moveDist / 2;
        x = o._homeX + Math.cos(rad) * half;
        y = o._homeY + Math.sin(rad) * half;
      } else if (d?.moveType === 'circle' && o._homeX !== undefined) {
        x = o._homeX;
        y = o._homeY;
      }
      const out = {
        defId: o.defId,
        x: _expInt(x), y: _expInt(y),
        angle: +(o.angle ?? 0).toFixed(3),   // radians — 0.001 ≈ 0.06°, plenty
        scale: +(o.scale ?? 1).toFixed(2),
      };
      if (o.circleRadius !== undefined) out.circleRadius = _expInt(o.circleRadius);
      if (o.colorOverride) out.colorOverride = o.colorOverride;   // recolour-tool tint
      return out;
    }),
    water: waterBodies.map(w => {
      const e = { y: _expInt(w.y), xMin: _expInt(w.xMin), xMax: _expInt(w.xMax) };
      if ((w.type || 'water') !== 'water') e.type = w.type;
      return e;
    }),
  };
  // Underground courses carry an editable rock-ceiling polyline.
  if (baseCeiling.length >= 2) level.ceiling = baseCeiling.map(_expPt);
  // Floating islands — standalone closed polygons (≥3 points each).
  const exportIslands = islands.filter(poly => poly.length >= 3);
  if (exportIslands.length) level.islands = exportIslands.map(poly => poly.map(_expPt));
  // Per-island colour overrides from the recolour tool (holdColors on the Spire,
  // islandColors elsewhere) — export so a pasted level keeps its recolours.
  const _icArr = currentLevel && (currentLevel.holdColors || currentLevel.islandColors);
  if (Array.isArray(_icArr) && _icArr.some(c => c && c.col)) {
    if (currentLevel.holdColors) level.holdColors = _icArr;
    else level.islandColors = _icArr;
  }
  const js = JSON.stringify(level);
  navigator.clipboard.writeText(js).then(() => {
    teStatus('level copied — paste into levels.js ✓', 3000);
  }).catch(() => {
    prompt('Copy this into levels.js:', js);
  });
  // Save in-session drafts (terrain + ceiling) so reloads restore the edit state.
  try {
    if (currentLevel) {
      localStorage.setItem(levelDraftKey(currentLevel), JSON.stringify(baseTerrain));
      if (baseCeiling.length > 0) {
        localStorage.setItem(levelDraftKey(currentLevel) + '_ceiling', JSON.stringify(baseCeiling));
      }
      localStorage.setItem(levelDraftKey(currentLevel) + '_islands', JSON.stringify(islands));
      const _icDraft = currentLevel.holdColors || currentLevel.islandColors;
      if (_icDraft) localStorage.setItem(levelDraftKey(currentLevel) + '_islandcolors', JSON.stringify(_icDraft));
    }
  } catch (e) {}
});

// Build (or rebuild) the object picker menu from OBJECT_DEFS
function buildObjMenu() {
  const menu = DOM.teObjMenu;
  menu.innerHTML = '';
  OBJECT_DEFS.forEach(def => {
    const btn = document.createElement('button');
    btn.className = 'te-btn te-obj-btn';
    btn.dataset.def = def.id;
    btn.textContent = def.id;
    btn.addEventListener('click', () => {
      const isActive = teState.placingDef === def.id;
      teClearModes(); // ensure any armed mode (liquids, painting) is cleared first
      if (!isActive) {
        teState.placingDef = def.id;
        btn.classList.add('active');
        DOM.teObjMenu.classList.remove('visible');
        DOM.teModeDefault.classList.remove('active');
        teStatus(`click to place ${def.id} · scroll to resize · right-click to cancel`, 0);
      }
    });
    menu.appendChild(btn);
  });
}

DOM.tePaintGrass.addEventListener('click', () => {
  const wasActive = teState.paintingGrass;
  teClearModes();
  if (!wasActive) {
    teState.paintingGrass = true;
    DOM.tePaintGrass.classList.add('active');
    DOM.teModeDefault.classList.remove('active');
    if (DOM.teSurfaceToggle) {
      DOM.teSurfaceToggle.classList.add('active');
      DOM.teSurfaceToggle.dataset.surface = 'grass';
      DOM.teSurfaceToggle.textContent = '▒ grass';
    }
    teStatus('click a segment to toggle tall grass · green = grass · red hover = will remove');
  }
});

DOM.tePaintIce.addEventListener('click', () => {
  const wasActive = teState.paintingIce;
  teClearModes();
  if (!wasActive) {
    teState.paintingIce = true;
    DOM.tePaintIce.classList.add('active');
    DOM.teModeDefault.classList.remove('active');
    if (DOM.teSurfaceToggle) {
      DOM.teSurfaceToggle.classList.add('active');
      DOM.teSurfaceToggle.dataset.surface = 'ice';
      DOM.teSurfaceToggle.textContent = '❄ ice';
    }
    teStatus('click a segment to toggle ice · blue = ice · red hover = will remove');
  }
});

DOM.tePaintRepulsor.addEventListener('click', () => {
  const wasActive = teState.paintingRepulsor;
  teClearModes();
  if (!wasActive) {
    teState.paintingRepulsor = true;
    DOM.tePaintRepulsor.classList.add('active');
    DOM.teModeDefault.classList.remove('active');
    if (DOM.teSurfaceToggle) {
      DOM.teSurfaceToggle.classList.add('active');
      DOM.teSurfaceToggle.dataset.surface = 'repulsor';
      DOM.teSurfaceToggle.textContent = '⚡ repulsor';
    }
    teStatus('click a segment to toggle repulsor · cyan = repulsor · red hover = will remove');
  }
});

// Fan — same arm/disarm pattern as the other surface paints.
if (DOM.tePaintFan) {
  DOM.tePaintFan.addEventListener('click', () => {
    const wasActive = teState.paintingFan;
    teClearModes();
    if (!wasActive) {
      teState.paintingFan = true;
      DOM.tePaintFan.classList.add('active');
      DOM.teModeDefault.classList.remove('active');
      if (DOM.teSurfaceToggle) {
        DOM.teSurfaceToggle.classList.add('active');
        DOM.teSurfaceToggle.dataset.surface = 'fan';
        DOM.teSurfaceToggle.textContent = '≋ fan';
      }
      teStatus('click a segment to toggle a fan · violet = fan field · red hover = will remove');
    }
  });
}

// Death — a lethal glowing surface; same arm/disarm pattern.
if (DOM.tePaintDeath) {
  DOM.tePaintDeath.addEventListener('click', () => {
    const wasActive = teState.paintingDeath;
    teClearModes();
    if (!wasActive) {
      teState.paintingDeath = true;
      DOM.tePaintDeath.classList.add('active');
      DOM.teModeDefault.classList.remove('active');
      if (DOM.teSurfaceToggle) {
        DOM.teSurfaceToggle.classList.add('active');
        DOM.teSurfaceToggle.dataset.surface = 'death';
        DOM.teSurfaceToggle.textContent = '☠ death';
      }
      teStatus('click a segment to toggle a death surface · red glow = lethal · red hover = will remove');
    }
  });
}

if (DOM.tePaintRubber) {
  DOM.tePaintRubber.addEventListener('click', () => {
    const wasActive = teState.paintingRubber;
    teClearModes();
    if (!wasActive) {
      teState.paintingRubber = true;
      DOM.tePaintRubber.classList.add('active');
      DOM.teModeDefault.classList.remove('active');
      if (DOM.teSurfaceToggle) {
        DOM.teSurfaceToggle.classList.add('active');
        DOM.teSurfaceToggle.dataset.surface = 'rubber';
        DOM.teSurfaceToggle.textContent = '◉ rubber';
      }
      teStatus('click a segment to toggle rubber · green = rubber · red hover = will remove');
    }
  });
}

// Wavy energy-ribbon surfaces (flux/pulse/surge) — share one armed code via
// teState.paintingWavy. Same arm/disarm pattern as the other surface paints.
[['tePaintFlux', 6, '∿ flux', 'flux'],
 ['tePaintPulse', 7, '⌇ pulse', 'pulse'],
 ['tePaintSurge', 8, '〜 surge', 'surge']].forEach(([dom, code, label, sname]) => {
  const btn = DOM[dom];
  if (!btn) return;
  btn.addEventListener('click', () => {
    const wasActive = teState.paintingWavy === code;
    teClearModes();
    if (!wasActive) {
      teState.paintingWavy = code;
      btn.classList.add('active');
      DOM.teModeDefault.classList.remove('active');
      if (DOM.teSurfaceToggle) {
        DOM.teSurfaceToggle.classList.add('active');
        DOM.teSurfaceToggle.dataset.surface = sname;
        DOM.teSurfaceToggle.textContent = label;
      }
      teStatus(`click a segment to toggle a ${sname} wave · glowing = ${sname} · red hover = will remove`);
    }
  });
});

// Surfaces dropdown toggle — shows/hides the grass/ice/repulsor/fan/death/wavy menu like the liquids toggle.
if (DOM.teSurfaceToggle) {
  DOM.teSurfaceToggle.addEventListener('click', () => {
    if (teState.paintingGrass || teState.paintingIce || teState.paintingRepulsor || teState.paintingFan || teState.paintingDeath || teState.paintingRubber || teState.paintingWavy) {
      teClearModes(); return;
    }
    const wasVisible = DOM.teSurfaceMenu && DOM.teSurfaceMenu.classList.contains('visible');
    teClearModes();
    if (!wasVisible && DOM.teSurfaceMenu) DOM.teSurfaceMenu.classList.add('visible');
  });
}

// Shop button — loads the shop with generous test resources for easy exotic testing.
if (DOM.teShop) {
  DOM.teShop.addEventListener('click', () => {
    if (!currentLevel) return;
    game.money = 9999;
    game.gems  = 12;
    game.gemsCollected = Math.max(game.gemsCollected, 12); // unlock the exotic row for testing
    game.rounds = Math.max(game.rounds, 2); // allow sales to roll
    teExit(); // hide editor bar so it doesn't sit over the shop overlay
    showShop('outshot');
  });
}

// Liquids dropdown — the toggle reveals a small menu (water/sand/lava); picking
// one arms basin-flood placement for that liquid. Mirrors the objects picker.
DOM.teLiquidToggle.addEventListener('click', () => {
  if (teState.placingLiquid) { teClearModes(); return; }
  const wasVisible = DOM.teLiquidMenu.classList.contains('visible');
  teClearModes(); // clear any other armed mode first (painting, vertex, etc.)
  if (!wasVisible) DOM.teLiquidMenu.classList.add('visible');
});

DOM.teLiquidMenu.querySelectorAll('.te-liquid-btn').forEach(btn => {
  const kind = btn.dataset.liquid;
  btn.addEventListener('click', () => {
    teClearModes();                 // clears other modes + resets the toggle
    teState.placingLiquid = kind;
    DOM.teLiquidToggle.classList.add('active');
    DOM.teLiquidToggle.dataset.liquid = kind;
    DOM.teLiquidToggle.textContent = btn.textContent;
    DOM.teModeDefault.classList.remove('active');
    teStatus(`click inside a basin to flood it with ${kind} · right-click to remove`, 0);
  });
});

DOM.teAddHole.addEventListener('click', () => {
  const wasPlacing = teState.placingHole;
  teClearModes(); // ensure all other modes are cleared first
  if (!wasPlacing) {
    teState.placingHole = true;
    DOM.teAddHole.classList.add('active');
    DOM.teModeDefault.classList.remove('active');
    teStatus('click terrain to place hole · right-click to cancel');
  }
});

DOM.teObjToggle.addEventListener('click', () => {
  const wasVisible = DOM.teObjMenu.classList.contains('visible');
  teClearModes(); // clear any armed mode (liquids, painting, etc.) before showing the menu
  if (!wasVisible) DOM.teObjMenu.classList.add('visible');
});

// Testing aid: force-spawn a birdie immediately. Skips the spawn schedule
// entirely — the next "natural" birdie still fires on its normal timer.
// Replaces any in-flight bird so repeated clicks always produce a fresh one.
// In normal play birdies fly at params.ceilingY (well above the viewport when
// the ball is on the ground), so for testing we lower the spawn into view if
// the ceiling is currently off-screen above.
if (DOM.teSpawnBird) DOM.teSpawnBird.addEventListener('click', () => {
  if (!currentLevel) return;
  birdieSpawn();
  // birdieSpawn refuses on enclosed cave courses (solid rock ceiling overhead).
  if (!birdie) { teStatus('no birdies in caves', 1500); return; }
  // Clamp spawn Y so it's visible at whatever zoom/camera we're currently at.
  const viewTop = camera.y + 30;       // 30 px below the top of the viewport
  if (birdie.y < viewTop) birdie.y = viewTop;
  teStatus('birdie spawned · flies right → left', 1500);
});

// Scroll wheel on a hovered object: resize (plain) or adjust orbit radius (Alt)
canvas.addEventListener('wheel', (e) => {
  if (!teState.active) return;
  const idx = teState.hoverObjIdx >= 0 ? teState.hoverObjIdx
            : teState.dragObjIdx  >= 0 ? teState.dragObjIdx : -1;
  if (idx < 0) return;
  e.preventDefault();
  const obj = placedObjects[idx];
  const _sdef = objDef(obj);

  if (e.altKey && _sdef?.moveType === 'circle') {
    // Alt+scroll adjusts the per-instance orbit radius
    const current = obj.circleRadius ?? _sdef.circleRadius ?? 80;
    obj.circleRadius = Math.max(20, Math.round(current + (e.deltaY < 0 ? 10 : -10)));
    teStatus(`orbit radius: ${obj.circleRadius}`, 800);
    return;
  }

  obj.scale = parseFloat(Math.max(0.25, Math.min(5.0, (obj.scale ?? 1) + (e.deltaY < 0 ? 0.1 : -0.1))).toFixed(2));
  // Scale changed — invalidate cached vertices and recompute radii.
  obj._verts = null;
  if (_sdef) {
    obj._physRadius = objectPhysicsRadius(obj, _sdef);
    if (obj._mRadius !== undefined) {
      obj._mRadius  = (_sdef.magRadius ?? 120) * obj.scale;
      obj._mRadius2 = obj._mRadius * obj._mRadius;
    }
  }
  teStatus(`scale: ${obj.scale}`, 800);
}, { passive: false, capture: true });

DOM.teExportParams.addEventListener('click', () => {
  const sliderKeys = ['gravity','bounce','airDrag','groundDrag','rollDec','power',
                      'flapStrength','flapCooldown','slamStrength','slamCooldown',
                      'grassDrag','grassBounce','iceDrag','iceBounce'];
  const out = Object.assign({}, PARAM_DEFAULTS);
  sliderKeys.forEach(k => { out[k] = params[k]; });
  const js = 'const PARAM_DEFAULTS = ' + JSON.stringify(out) + ';';
  navigator.clipboard.writeText(js).then(() => {
    teStatus('params copied — paste into params.js ✓', 3000);
  }).catch(() => {
    prompt('Copy this into params.js:', js);
  });
});

// Reset terrain/holes/objects back to the level's original definition (clears
// any in-session draft for this level). For procedural courses this re-runs
// the generator with the same seed, so you get the same world back.
DOM.teReset.addEventListener('click', () => {
  if (!currentLevel) return;
  teSnapshot();
  try {
    localStorage.removeItem(levelDraftKey(currentLevel));
    localStorage.removeItem(levelDraftKey(currentLevel) + '_ceiling');
  } catch (e) {}
  // Re-derive from the source level (procedural levels regenerate from seed,
  // reusing the *original* opts so the regenerated course matches the one the
  // player started editing — not a defaults-only version).
  const fresh = currentLevel.procedural
    ? makeProceduralVariant(currentLevel.variant, currentLevel.seed, currentLevel.proceduralOpts || {})
    : currentLevel;
  baseTerrain = fresh.terrain.map(p => [...p]);
  // Photocopy the fresh ceiling master into baseCeiling — same pattern as the
  // floor. currentLevel.ceiling (the master) was never touched, so fresh and
  // currentLevel are identical here; we just rederive the working copy cleanly.
  baseCeiling = Array.isArray(fresh.ceiling) ? fresh.ceiling.map(p => [...p]) : [];
  holes = fresh.holes.map(def => ({
    x: def.worldX, y: def.free ? def.worldY : 0, free: !!def.free, label: def.label,
    radius: 10, sinkRadius: 14, sunk: false,
  }));
  placedObjects = fresh.objects.map(o => ({ ...o }));
  waterBodies = (fresh.water || []).map(w => ({ ...w }));
  cacheObjectData();
  rebuildTerrain();
  teStatus('level reset to source ✓', 2000);
});

// T key toggles terrain editor
// (added to existing keydown handler below — we patch the keydown to also check T)

// Grant every test-mode perk: max Drive, Super Slam and Super Flap, plus a full
// missile stock. Split out from setInfiniteMode so pickLevel() can re-apply it
// after a fresh course wipes progression (otherwise infinite mode would start
// each course with the upgrades zeroed). Money is effectively infinite already —
// game.infinite makes every shop purchase free and shows ∞ in the HUD/shop.
function applyInfiniteGrants() {
  game.driveLevel     = DRIVE_MAX;
  game.superSlamLevel = SUPER_SLAM_MAX;
  game.superFlapLevel = SUPER_FLAP_MAX;
  // Stock missiles + tee gliders in test mode (infinite bypasses the counts, but
  // this makes the HUD hints + shop row show ∞ rather than 0).
  game.missilesTotal  = 9;
  game.missiles       = game.missilesTotal;
  game.planesTotal    = 9;
  game.planes         = game.planesTotal;
}

// Editor: infinite mode toggle (test/sandbox mode — bypasses budgets and prices).
// Persisted via Save so reloads in the middle of testing keep the setting.
function setInfiniteMode(on) {
  game.infinite = !!on;
  if (game.infinite) {
    applyInfiniteGrants();
  } else {
    game.driveLevel     = 0;
    game.superSlamLevel = 0;
    game.superFlapLevel = 0;
    game.missilesTotal  = 0;
    game.missiles       = game.missilesTotal;
    game.planesTotal    = 0;
    game.planes         = game.planesTotal;
  }
  DOM.teInfinite.classList.toggle('active', game.infinite);
  Save.set('settings.infinite', game.infinite);
  // If the shop happens to be open, refresh its prices/buttons.
  if (game.menuOpen) refreshShopUI();
  renderHUD();
  teStatus(game.infinite ? 'infinite mode ON · free shop, max upgrades, nothing decrements' : 'infinite mode OFF', 2000);
}
DOM.teInfinite.addEventListener('click', () => setInfiniteMode(!game.infinite));
// Reflect persisted state on initial load
DOM.teInfinite.classList.toggle('active', game.infinite);

