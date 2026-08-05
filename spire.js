// ═══════════════════════════════════════════════════════════════════
//  THE SPIRE — climbing-wall backdrop + hold rendering + edge zap.
//
//  The Spire (see makeSpireLevel in levels.js) is a vertical climbing
//  WALL: a broad indigo face studded with dozens of bright, bolt-on
//  climbing HOLDS. The holds are ordinary floating islands (real
//  collision — you land and bounce off them); this file only overrides
//  how the wall and the holds LOOK, and paints the flash when the ball
//  is flung off a charged side edge.
//
//  Active only while `currentLevel.spire` is set, so every hook below is
//  a cheap early-return on every other course.
// ═══════════════════════════════════════════════════════════════════

// ── TUNING ───────────────────────────────────────────────────────────
const SPIRE = {
  panelGrid:   180,               // px spacing of the wall's bolt/seam grid
  seamAlpha:   0.06,              // faint panel seams
  boltDark:    'rgba(0,0,0,0.22)',    // bolt-hole shadow
  boltLight:   'rgba(255,255,255,0.13)', // bolt-hole highlight
  holdSheen:   0.45,              // strength of the glossy highlight on a hold
  zapLife:     18,               // frames an edge-fling flash lasts
  zapColor:    '#bfe4ff',         // charged-edge electric tint
};

function _spireActive() {
  return typeof currentLevel !== 'undefined' && currentLevel && currentLevel.spire;
}

// Lighten (amt>0, toward white) or darken (amt<0, toward black) a #hex colour.
function _spireShade(hex, amt) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  let r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else          { r *= (1 + amt);       g *= (1 + amt);       b *= (1 + amt); }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// ── WALL BACKDROP ────────────────────────────────────────────────────
// An opaque stone face filling the viewport, tinted from the level palette
// (so day/night rides it), with a scrolling grid of panel seams + bolt holes
// that sells the vertical climb as the camera rises. Drawn in world space,
// before the intro text (which is deferred on top — see draw()).
function drawSpireBackdrop() {
  if (!_spireActive()) return;
  const L = camera.x - 120, T = camera.y - 120, w = W + 240, h = H + 240;

  // Face — a soft vertical gradient from the darker "mid" stone to the base stone.
  const g = ctx.createLinearGradient(0, T, 0, T + h);
  g.addColorStop(0, COLORS.groundMid);
  g.addColorStop(1, COLORS.ground);
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(L, T, w, h);

  // Panel seams — faint white grid lines on the world grid, so they scroll.
  const G = SPIRE.panelGrid;
  ctx.strokeStyle = `rgba(255,255,255,${SPIRE.seamAlpha})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = Math.floor(L / G) * G; x < L + w; x += G) { ctx.moveTo(x, T); ctx.lineTo(x, T + h); }
  for (let y = Math.floor(T / G) * G; y < T + h; y += G) { ctx.moveTo(L, y); ctx.lineTo(L + w, y); }
  ctx.stroke();

  // Bolt holes at every grid intersection — a shadowed pit with a top highlight.
  for (let x = Math.floor(L / G) * G; x < L + w; x += G) {
    for (let y = Math.floor(T / G) * G; y < T + h; y += G) {
      ctx.fillStyle = SPIRE.boltDark;
      ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = SPIRE.boltLight;
      ctx.beginPath(); ctx.arc(x - 0.7, y - 0.7, 1.1, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// ── HOLD RENDERING ───────────────────────────────────────────────────
// Per-hold colour/flags live on currentLevel.holdColors (aligned to the islands
// array by index, set by makeSpireLevel). Returns true if it drew, so drawIslands
// falls back to its default terrain look for any untagged island.
function _spireHoldStyle(idx) {
  if (!_spireActive()) return null;
  const cols = currentLevel.holdColors;
  return (Array.isArray(cols) && cols[idx]) ? cols[idx] : null;
}

function drawSpireIslandBody(poly, idx) {
  const st = _spireHoldStyle(idx);
  if (!st) return false;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, cx = 0, cy = 0;
  for (const p of poly) {
    if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    cx += p[0]; cy += p[1];
  }
  cx /= poly.length; cy /= poly.length;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.closePath();
  };

  // Summit capstone — a flat sandstone shelf, no gloss (the top of the wall).
  if (st.summit) {
    trace(); ctx.fillStyle = st.col; ctx.fill();
    ctx.save(); trace(); ctx.clip();
    ctx.fillStyle = _spireShade(st.col, -0.22);
    ctx.fillRect(minX - 2, cy, (maxX - minX) + 4, (maxY - cy) + 4);
    ctx.restore();
    trace(); ctx.strokeStyle = _spireShade(st.col, -0.4); ctx.lineWidth = 2.5; ctx.stroke();
    return true;
  }

  // Body — bold flat fill with a darker lower half for a little weight.
  trace(); ctx.fillStyle = st.col; ctx.fill();
  ctx.save(); trace(); ctx.clip();
  ctx.fillStyle = _spireShade(st.col, -0.28);
  ctx.fillRect(minX - 2, cy + (maxY - cy) * 0.06, (maxX - minX) + 4, (maxY - cy) + 4);
  ctx.restore();

  // Matte keyline.
  trace(); ctx.strokeStyle = _spireShade(st.col, -0.45); ctx.lineWidth = 2.5; ctx.stroke();

  // Glossy corner sheen — reads as moulded resin.
  ctx.save(); trace(); ctx.clip();
  const gx = minX + (maxX - minX) * 0.38, gy = minY + (maxY - minY) * 0.26;
  const gg = ctx.createRadialGradient(gx, gy, 1, gx, gy, (maxX - minX) * 0.6 + 6);
  gg.addColorStop(0, `rgba(255,255,255,${SPIRE.holdSheen})`);
  gg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gg;
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
  ctx.restore();

  // Mounting bolt in the centre.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.arc(cx, cy + 1, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.arc(cx - 0.7, cy + 0.3, 1.1, 0, Math.PI * 2); ctx.fill();
  return true;
}

// ── CHARGED-EDGE ZAP ─────────────────────────────────────────────────
// game-physics calls spireEdgeZap() when the ball is flung off a side edge; we
// pop a brief electric flash at the contact point. drawSpireForeground() renders
// and ages it; spireReset() clears it on level load.
let _spireFlash = null;
function spireEdgeZap(x, y) {
  if (!_spireActive()) return;
  _spireFlash = { x, y, t: SPIRE.zapLife };
  if (typeof SFX !== 'undefined') SFX.play('windGust', { gain: 0.5, rate: 1.4 });
}
function spireReset() { _spireFlash = null; }

function drawSpireForeground() {
  if (!_spireActive() || !_spireFlash) return;
  const f = _spireFlash;
  const a = f.t / SPIRE.zapLife;              // fade out
  const r = 26 + (1 - a) * 26;                // expanding ring
  ctx.save();
  ctx.globalAlpha = a;
  // Bright core + a couple of jagged sparks radiating inward from the edge.
  const g = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, r);
  g.addColorStop(0, SPIRE.zapColor);
  g.addColorStop(0.5, 'rgba(150,200,255,0.35)');
  g.addColorStop(1, 'rgba(150,200,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = SPIRE.zapColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + (1 - a) * 1.2;
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(f.x + Math.cos(ang) * r * 0.9, f.y + Math.sin(ang) * r * 0.9);
  }
  ctx.stroke();
  ctx.restore();
  if (--f.t <= 0) _spireFlash = null;
}
