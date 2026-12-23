// Converts the browser game's hand-authored content (levels.js, objects.js,
// game-ui.js) into Lua data files, tidying it on the way:
//   · terrain vertices land on a 20 px grid (the Vault, being all shelves and lips,
//     keeps 10 px in height), objects on a 10 px one
//   · girders are placed by their edges, so gaps stay open and shelves stay flush
//   · built things land on 30° steps (squares on 45°), rocks on 15°, and anything within 12° of upright IS upright
//   · freehand scales become whole-grid sizes
// Run from the repo root:  node love/tools/convert_levels.js
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..');
const out = path.resolve(__dirname, '../data');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const { LEVELS, OBJECT_DEFS } = new Function('window', 'document', 'localStorage',
  ['params.js', 'objects.js', 'levels.js'].map(read).join('\n') + ';return {LEVELS,OBJECT_DEFS};')({}, {}, { getItem() {}, setItem() {} });
const DEF = Object.fromEntries(OBJECT_DEFS.map(d => [d.id, d]));

const snap = (v, g) => Math.round(v / g) * g;
const GT = 20, GO = 10;

function lua(v, ind = 0) {
  if (Array.isArray(v)) {
    if (v.every(x => typeof x === 'number')) return '{' + v.map(n => lua(n)).join(',') + '}';
    const p = '  '.repeat(ind + 1);
    let s = '{\n', line = p;
    for (const x of v) {
      const t = lua(x, ind + 1) + ',';
      if (line.length + t.length > 118 && line !== p) { s += line + '\n'; line = p; }
      line += t;
    }
    return s + line + '\n' + '  '.repeat(ind) + '}';
  }
  if (typeof v === 'object') return '{' + Object.entries(v).filter(([, x]) => x !== undefined)
    .map(([k, x]) => (/^[a-z_]\w*$/i.test(k) && k !== 'end' ? k : `["${k}"]`) + '=' + lua(x, ind)).join(',') + '}';
  if (typeof v === 'number') return String(+v.toFixed(3));
  return JSON.stringify(v);
}

// Snap a polyline; drop the duplicates and dead-straight middles that creates.
function tidy(pts, closed, gy = GT) {
  let p = pts.map(q => [snap(q[0], GT), snap(q[1], gy), q[2] || 0]);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < p.length; i++) {
      const n = p.length, j = i + 1;
      if (!closed && j >= n) break;
      const a = p[i], b = p[j % n];
      if (a[0] === b[0] && a[1] === b[1]) { a[2] = b[2]; p.splice(j % n, 1); changed = true; break; }
      if (!closed && j + 1 >= n) continue;
      const c = p[(j + 1) % n];
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      const dot = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
      if (cross === 0 && dot > 0 && a[2] === b[2]) { p.splice(j % n, 1); changed = true; break; }
      if (cross === 0 && dot < 0) { p.splice(j % n, 1); changed = true; break; }   // needle-thin spur
    }
  }
  return p.map(q => q[2] ? q : [q[0], q[1]]);
}

const topAt = (pts, x) => {
  let y = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    if (x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && x1 !== x2) y = Math.min(y, y1 + (y2 - y1) * (x - x1) / (x2 - x1));
  }
  return y;
};

function deg(a, sym, step = 15) {
  let d = (a || 0) * 180 / Math.PI;
  d = ((d % sym) + sym) % sym; if (d > sym / 2) d -= sym;
  return Math.abs(d) <= 12 ? 0 : snap(d, step);
}
const size = (v, g, min) => Math.max(min, snap(v, g));

// Snap a span by whichever end is in play: the far end if it starts off the top of the course.
function span(mid, len) {
  const a = mid - len / 2, n = size(len, 20, 20);
  return a < 0 ? [snap(mid + len / 2, 10) - n / 2, n] : [snap(a, 10) + n / 2, n];
}

function object(o) {
  const d = DEF[o.defId], s = o.scale ?? 1;
  const r = { id: o.defId, x: snap(o.x, GO), y: snap(o.y, GO) };
  const box = (id, gw, gh, sym) => { r.id = id; r.w = size(d.w * s, gw, 10); r.h = size(d.h * s, gh, 10); r.angle = deg(o.angle, sym || 180, r.w === r.h ? 45 : 30); };
  switch (o.defId) {
    case 'box-s': case 'box-l': box('plank', 20, 10); break;
    case 'wall': case 'tall-wall': box('wall', 10, 20); break;
    case 'cube': box('block', 20, 20, 90); break;
    case 'sand': box('sandbox', 20, 20); break;
    case 'spinner': case 'spinner-fast': box('spinner', 20, 10); r.angle = 0; r.spin = d.rotSpeed; break;
    case 'moving-bar': case 'h-mover': box('mover', 20, 10); r.angle = deg(o.angle, 180);
      r.move = { angle: d.moveAngle, dist: d.moveDist, speed: d.moveSpeed }; break;
    case 'bounce-pad': box('bounce-pad', 20, 10); break;
    case 'ice-shelf': box('ice-shelf', 20, 10); break;
    case 'grid-wall': r.id = 'girder'; r.w = size(d.w * s, 10, 10); r.angle = snap(((o.angle || 0) * 180 / Math.PI + 270) % 180 - 90, 15);
      [r.y, r.h] = r.angle ? [r.y, size(d.h * s, 20, 20)] : span(o.y, d.h * s); break;
    case 'grid-deck': r.id = 'girder'; r.h = size(d.h * s, 10, 10); r.angle = deg(o.angle, 180);
      [r.x, r.w] = r.angle ? [r.x, size(d.w * s, 20, 20)] : span(o.x, d.w * s);
      if (!r.angle) r.y = snap(o.y - d.h * s / 2, 10) + r.h / 2; break;
    case 'glass': case 'glass-tall': box('glass', 10, 20); break;
    case 'fan-cube': r.w = r.h = size(d.w * s, 20, 40); r.angle = deg(o.angle, 360); break;
    case 'slowzone': case 'slowzone-tall': box('slowzone', 20, 20); break;
    case 'bumper': r.r = size(d.r * s, 5, 10); break;
    case 'bumper-move': r.id = 'bumper'; r.r = size(d.r * s, 5, 10); r.move = { angle: d.moveAngle, dist: d.moveDist, speed: d.moveSpeed }; break;
    case 'magnet': case 'anti-magnet': r.r = size(d.r * s, 5, 10); break;
    case 'circle-orbiter': r.id = 'orbiter'; r.r = size(d.r * s, 5, 10); break;
    case 'portal': r.r = size(d.r * s, 5, 20); r.angle = deg(o.angle, 360); break;
    default:
      if (/^killbox/.test(o.defId)) {
        r.id = 'killbox'; r.w = r.h = size(d.w * s, 10, 20);
        if (d.flicker) r.flicker = d.flickerPhase;
        if (d.moveSpeed) r.move = { angle: d.moveAngle, dist: d.moveDist, speed: d.moveSpeed };
      } else if (/^grid-/.test(o.defId)) {
        r.id = 'girder'; r.w = size(d.w * s, 10, 10); r.h = size(d.h * s, 10, 10); r.flicker = d.flickerPhase;
      } else {
        const q = size(s, 0.25, 0.5); if (q !== 1) r.scale = q;
        r.angle = d.rotSpeed ? 0 : deg(o.angle, 360);
      }
  }
  if (!r.angle) delete r.angle;
  return r;
}

// Re-measure a pool's shoreline against the tidied ground.
function liquid(w, terrain) {
  const y = snap(w.y, 5), mid = (w.xMin + w.xMax) / 2;
  const reach = dir => {
    let x = mid;
    const lim = dir < 0 ? w.xMin - 80 : w.xMax + 80;
    while (dir < 0 ? x > lim : x < lim) { if (topAt(terrain, x + dir * 5) <= y) break; x += dir * 5; }
    return snap(x, 5) + dir * 5;
  };
  const under = topAt(terrain, mid) > y;      // overhangs hide the surface from above
  const r = { type: w.type || 'water', y, x1: under ? reach(-1) : snap(w.xMin, 10), x2: under ? reach(1) : snap(w.xMax, 10) };
  return r;
}

// Last touches by hand: things that snapped to just beside what they were meant to touch.
// Each names a thing by where it landed, and says what to change.
const NUDGE = {
  classic: { objects: [['bumper', 10700, 520, { y: 505 }], ['bumper', 10200, 510, { y: 505 }], ['bumper', 11230, 510, { y: 500 }]] },   // up out of the turf, far enough to see the star
  vault: {
    objects: [
      ['girder', 2040, 400, { x: 2045 }], ['girder', 1850, 110, { x: 1855, w: 410 }],        // the shelf and its post, against the step
      ['fan-cube', 3220, 550, { x: 3190 }], ['fan-cube', 12130, 310, { x: 12110 }], ['fan-cube', 18060, 500, { x: 18070 }],   // fans, backs to the wall
      ['girder', 5380, 300, { x: 5395 }],                                                    // clear of the shaft's edge
      ['fan-cube', 5670, 240, { x: 5640, y: 270 }], ['fan-cube', 8740, 360, { x: 8730 }],
      ['glass', 6410, 370, { x: 6412.5, h: 145 }], ['glass', 6630, 370, { x: 6632.5, h: 235 }],
      ['glass', 4260, 560, { x: 4255 }], ['glass', 17660, 540, { x: 17650 }],                // panes under the middle of the roof's tip
      ['girder', 12070, 310, { y: 305, h: 310 }],                                            // between its two hot boxes, not through them
      ['girder', 13190, 50, { x: 13195 }], ['turret', 13150, 320, { x: 13155 }], ['girder', 13840, 10, { x: 13860, h: 520 }],
      ['girder', 15420, 270, { x: 15425 }], ['girder', 16560, 540, { x: 16555 }],
    ],
    terrain: [[-140, 460], [[-140, 460], [-130, 460], [-90, 500], [-50, 460]]],               // a cradle for the first fan
    ceiling: [[5680, 230], [[5640, 230], [5680, 270]]],                                      // and a bevel for the third
  },
};
function nudge(L) {
  const n = NUDGE[L.id];
  if (!n) return L;
  for (const [id, x, y, to] of n.objects) {
    const o = L.objects.find(q => q.id === id && q.x === x && q.y === y);
    if (!o) throw new Error(`nothing to nudge: ${L.id} ${id} ${x},${y}`);
    Object.assign(o, to);
  }
  for (const k of ['terrain', 'ceiling']) if (n[k]) {
    const [[x, y], put] = n[k], i = L[k].findIndex(p => p[0] === x && p[1] === y);
    if (i < 0) throw new Error(`no ${k} corner at ${x},${y}`);
    L[k].splice(i, 1, ...put);
  }
  return L;
}

const META = {
  'classic': 'classic', 'desert-469497699': 'desert', 'cube-vault': 'vault',
};
for (const l of LEVELS) {
  const id = META[l.id];
  if (!id) continue;
  const gy = id === 'vault' ? 10 : GT, terrain = tidy(l.terrain, false, gy);
  const L = {
    id, name: l.name, worldWidth: snap(l.worldWidth, 20), terrain,
    ceiling: l.ceiling && l.ceiling.length ? tidy(l.ceiling, false, gy) : undefined,
    islands: l.islands && l.islands.length ? l.islands.map(p => tidy(p, true, gy)).filter(p => p.length > 2) : undefined,
    holes: l.holes.map((h, i) => ({ x: snap(h.worldX, 10), y: h.worldY !== undefined ? snap(h.worldY, 20) : undefined, free: h.free || undefined })),
    liquids: (l.water || []).map(w => liquid(w, terrain)),
    objects: l.objects.map(object),
  };
  nudge(L);
  let s = `-- ${l.name}: converted from levels.js by tools/convert_levels.js, then snapped to grid.\nreturn {\n`;
  for (const [k, v] of Object.entries(L)) if (v !== undefined) s += `  ${k} = ${lua(v, 1)},\n`;
  fs.writeFileSync(path.join(out, id + '.lua'), s + '}\n');
  console.log(id, 'verts', l.terrain.length, '->', terrain.length, 'objects', L.objects.length, 'holes', L.holes.map(h => h.free ? 'F' : h.y !== undefined ? 'Y' : '.').join(''));
}

// Facts: verbatim.
const ui = read('game-ui.js');
const facts = new Function(ui.slice(ui.indexOf('const GOFL_FACTS'), ui.indexOf('];', ui.indexOf('const GOFL_FACTS')) + 2) + ';return GOFL_FACTS;')();
fs.writeFileSync(path.join(out, 'facts.lua'), '-- Gofl Facts, verbatim from the original (one typo mended).\nreturn {\n' + facts.map(f => '  ' + JSON.stringify(f.replace('excluisively', 'exclusively')).replace(/\\u([0-9a-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) + ',').join('\n') + '\n}\n');
console.log('facts', facts.length);

// Polygon outlines for the sculpted props.
const polys = {};
for (const d of OBJECT_DEFS) if (d.verts) polys[d.id] = d.verts.flat();
// Three of them were drawn freehand and nearly square. These are the squared versions.
Object.assign(polys, {
  'windmill': [-95,-7,-12,-12,-7,-95,7,-95,12,-12,95,-7,95,7,12,12,7,95,-7,95,-12,12,-95,7],
  'ruins-big': [-68,48,-68,-40,-78,-40,-78,-54,78,-54,78,-40,68,-40,68,48,52,48,52,-40,28,-40,28,48,12,48,12,-40,-12,-40,-12,48,-28,48,-28,-40,-52,-40,-52,48],
  'ruins-column': [-10,60,-10,-54,-26,-54,-26,-68,26,-68,26,-54,10,-54,10,60,26,60,26,74,-26,74,-26,60],
});
fs.writeFileSync(path.join(out, 'shapes.lua'), '-- Outlines of the sculpted props: flat {x,y,x,y,...} lists.\nreturn {\n' + Object.entries(polys).map(([k, v]) => `  ["${k}"] = ${lua(v)},`).join('\n') + '\n}\n');
