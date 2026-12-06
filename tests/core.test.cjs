// node --test tests/core.test.cjs
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'config.html'), 'utf8');
const core = html.slice(html.indexOf('// ==== core start'), html.indexOf('// ==== core end'));
const AF = new Function(core + '\nreturn AF;')();

const coaster = `(Coaster)
G21 G90 G17
T1 M6
S18000 M3
G0 X68.175 Y0
G0 Z5
G1 Z-3 F300
G2 X68.175 Y0 I-40.675 J0 F2000
G0 Z15
G0 X0 Y0
M5
M30`;
const tag = `G21
G90
M3 S10000
G0 X0 Y0
Z5
G1 Z-2 F300
G1 X100 F1500
Y50
G3 X90 Y60 I-10 J0
G1 X0
Y0
G0 Z5
M5
M30`;
const triangle = `G21 G90
G0 Z5
G0 X0 Y0
G1 Z-2 F300
G1 X100 Y0 F1500
X50 Y86
X0 Y0
G0 Z5
M30`;
const read = (t, d = 6.35) => { const p = AF.readProgram(t, () => d, 1); assert.ifError(p.error); return p; };
const fit = (p, X, Y, bad = [], keep = []) => AF.arrange({ shape: new AF.Shape(p.h, 3), X, Y, bad, keep, canRotate: p.canRotate });

/** Cutting points (feed moves below zero) of a program, by plain interpretation. */
function cuts(text) {
  let x = 0, y = 0, z = 99, g = 0, abs = true; const out = [];
  for (let l of text.split('\n')) {
    l = l.replace(/\([^)]*\)/g, '');
    if (/G53/.test(l)) { z = 99; continue; }
    const w = {}; for (const m of l.matchAll(/([A-Z])([+-]?[\d.]+)/g)) { if (m[1] === 'G') { if (+m[2] < 4) g = +m[2]; if (+m[2] === 90) abs = true; if (+m[2] === 91) abs = false; } else w[m[1]] = +m[2]; }
    const px = x, py = y, pz = z;
    if ('X' in w) x = abs ? w.X : x + w.X; if ('Y' in w) y = abs ? w.Y : y + w.Y; if ('Z' in w) z = abs ? w.Z : z + w.Z;
    if (g === 0 && (x !== px || y !== py)) assert.ok(Math.min(pz, z) > 0, 'rapid through the material: ' + l);
    if (g > 0 && z < 0 && Object.keys(w).some(k => 'XYZIJ'.includes(k))) {
      out.push([x, y]);
      if (g > 1 && 'I' in w) {
        const cx = px + w.I, cy = py + (w.J || 0);
        assert.ok(Math.abs(Math.hypot(px - cx, py - cy) - Math.hypot(x - cx, y - cy)) < 0.002, 'arc radii differ: ' + l);
      }
    }
  }
  return out;
}

test('outline includes the bit and leaves out travel', () => {
  const p = read(coaster);
  assert.ok(Math.abs(p.w - (81.35 + 6.35)) < 0.1 && Math.abs(p.d - 87.7) < 0.1, p.w + ' x ' + p.d);
  assert.ok(new AF.Shape(p.h, 3).round);
  assert.equal(p.clearZ, 15);
});

test('feed moves used as travel are not part of the cut', () => {
  const p = read(coaster.replace(/G0/g, 'G1').replace('G1 X0 Y0', 'G1 X-300 Y-300'));
  assert.ok(Math.abs(p.w - 87.7) < 0.1, p.w);
  const t = AF.generate(p, fit(p, 400, 400), 'a', -5);
  assert.equal(t.match(/X-300/g).length, 1);
});

test('round parts zigzag on a narrow board', () => {
  const p = read(coaster);
  assert.ok(fit(p, 610, 160).length > Math.floor((610 - 6 + 3) / 90.7), String(fit(p, 610, 160).length));
});

test('every layout is legal, with and without bad areas', () => {
  for (const t of [coaster, tag, triangle]) {
    const p = read(t), s = new AF.Shape(p.h, 3);
    for (const bad of [[], [{ x: 200, y: 150, r: 20 }, { x: 420, y: 90, r: 8 }]]) {
      const l = fit(p, 600, 400, bad), b = new AF.Board(s, 600, 400, bad, l);
      assert.ok(l.length > 5);
      l.forEach(q => assert.ok(b.free(q.x, q.y, q.q, q)));
    }
  }
});

// Independent of the plugin's own check: real outlines, separating axes.
function overlaps(p, A, B, gap) {
  const at = c => AF.outline(p.h).map(({ x, y }) => { const [cs, sn] = [[1, 0], [0, 1], [-1, 0], [0, -1]][c.q]; return [c.x + x * cs - y * sn, c.y + x * sn + y * cs]; });
  const P = at(A), Q = at(B);
  for (let d = 0; d < 512; d++) {
    const ux = Math.cos(d * Math.PI / 256), uy = Math.sin(d * Math.PI / 256), dot = v => v[0] * ux + v[1] * uy;
    if (Math.min(...P.map(dot)) - Math.max(...Q.map(dot)) >= gap - 0.001) return false;
  }
  return true;
}
// Lopsided on both axes, like a ship: long nose, round tail.
const ship = `G21 G90
G0 Z5
G0 X0 Y120
G1 Z-2 F300
G1 X40 Y230 F1500
X100 Y315
X135 Y315
X230 Y210
X235 Y110
X160 Y0
X70 Y0
X0 Y120
G0 Z5
M30`;

test('parts never overlap, lopsided ones included', () => {
  for (const t of [ship, triangle, tag, coaster]) for (const gap of [0, 3, 12]) for (const [X, Y] of [[600, 600], [1000, 700], [800, 330]]) {
    const p = read(t), l = AF.arrange({ shape: new AF.Shape(p.h, gap), X, Y, bad: [{ x: 300, y: 300, r: 10 }], keep: [], canRotate: true });
    for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) {
      if (Math.hypot(l[i].x - l[j].x, l[i].y - l[j].y) < 700) assert.ok(!overlaps(p, l[i], l[j], gap), `${X}x${Y} gap ${gap}: ${JSON.stringify([l[i], l[j]])}`);
    }
  }
});

test('edge margin is kept on every side', () => {
  const p = read(tag, 3);
  for (const edge of [0, 3, 25]) {
    const l = AF.arrange({ shape: new AF.Shape(p.h, 3, edge), X: 600, Y: 400, bad: [], keep: [], canRotate: true });
    assert.ok(l.length);
    for (const c of l) {
      const w = (c.q % 2 ? p.d : p.w) / 2, d = (c.q % 2 ? p.w : p.d) / 2;
      assert.ok(c.x - w >= edge - 0.01 && c.y - d >= edge - 0.01 && c.x + w <= 600 - edge + 0.01 && c.y + d <= 400 - edge + 0.01);
    }
  }
});

test('parts stay on round and odd-shaped material', () => {
  const L = [[0, 0], [600, 0], [600, 250], [280, 250], [280, 500], [0, 500]], skew = [[0, 0], [500, 60], [620, 380], [200, 450], [-40, 260]];
  const notch = [[0, 0], [600, 0], [600, 400], [330, 400], [300, 180], [270, 400], [0, 400]];
  const pt = a => a.map(([x, y]) => ({ x, y }));
  for (const [name, R, test] of [
    ['circle', AF.circle(600), null], ['L', AF.polygon(pt(L)), L], ['L reversed', AF.polygon(pt(L.slice().reverse())), L],
    ['skew', AF.polygon(pt(skew)), skew], ['notch', AF.polygon(pt(notch)), notch]]) {
    for (const t of [coaster, ship, tag, triangle]) for (const edge of [0, 10]) {
      const p = read(t), l = AF.arrange({ shape: new AF.Shape(p.h, 3, edge), region: R, bad: [], keep: [], canRotate: true });
      assert.ok(l.length >= 1, name);
      for (const c of l) {
        const [cs, sn] = [[1, 0], [0, 1], [-1, 0], [0, -1]][c.q];
        const o = AF.outline(p.h).map(({ x, y }) => [c.x + x * cs - y * sn, c.y + x * sn + y * cs]);
        if (!test) { o.forEach(([x, y]) => assert.ok(Math.hypot(x, y) <= 300 - edge + 0.01)); continue; }
        // every point round the part is inside, and every side is at least the margin away
        const dist = ([x, y], [ax, ay], [bx, by]) => { const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))); return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)); };
        o.forEach((v, i) => {
          const w = o[(i + 1) % o.length];
          for (let f = 0; f < 1; f += 0.25) {
            const s = [v[0] + (w[0] - v[0]) * f, v[1] + (w[1] - v[1]) * f], near = Math.min(...test.map((a, j) => dist(s, a, test[(j + 1) % test.length])));
            assert.ok((AF.inside(R, ...s) || near < 0.01) && near >= edge - 0.05, `${name} edge ${edge} ${s} ${near}`);
          }
        });
      }
      for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) assert.ok(!overlaps(p, l[i], l[j], 3), name);
    }
  }
});

test('typing a side length keeps square corners and X0 Y0', () => {
  const pt = a => a.map(([x, y]) => ({ x, y })), str = P => P.map(p => [+p.x.toFixed(3), +p.y.toFixed(3)].join()).join(' ');
  const R = pt([[0, 0], [600, 0], [600, 400], [0, 400]]);
  assert.equal(str(AF.setSide(R, 0, 500)), '0,0 500,0 500,400 0,400');
  assert.equal(str(AF.setSide(R, 1, 300)), '0,0 600,0 600,300 0,300');
  assert.equal(str(AF.setSide(R, 2, 500)), '0,0 500,0 500,400 0,400');
  assert.equal(str(AF.setSide(R, 3, 300)), '0,0 600,0 600,300 0,300');
  const L = pt([[0, 0], [600, 0], [600, 250], [280, 250], [280, 500], [0, 500]]);
  assert.equal(str(AF.setSide(L, 1, 200)), '0,0 600,0 600,200 280,200 280,500 0,500');
  assert.equal(str(AF.setSide(L, 4, 200)), '0,0 600,0 600,250 200,250 200,500 0,500');
  const T = pt([[0, 0], [300, 0], [0, 400]]);
  assert.equal(str(AF.setSide(T, 0, 200)), '0,0 200,0 0,400');
});

test('stepped material stays square while it is edited', () => {
  const pt = a => a.map(([x, y]) => ({ x, y })), str = P => P.map(p => [+p.x.toFixed(3), +p.y.toFixed(3)].join()).join(' ');
  const R = pt([[0, 0], [600, 0], [600, 400], [0, 400]]);
  assert.equal(str(AF.dragCorner(R, 2, { x: 500, y: 300 })), '0,0 500,0 500,300 0,300');
  assert.equal(str(AF.dragCorner(R, 1, { x: 500, y: 90 })), '0,0 500,0 500,400 0,400'); // the bottom stays on Y0
  const L = AF.addStep(R, 1, { x: 450, y: 250 });
  assert.equal(str(L), '0,0 600,0 600,250 450,250 450,400 0,400');
  assert.equal(str(AF.addStep(R, 2, { x: 450, y: 250 })), '0,0 600,0 600,250 450,250 450,400 0,400');
  assert.equal(str(AF.tidy(AF.dragCorner(L, 3, { x: 600, y: 250 }))), str(R)); // pulled flat again
  assert.ok(AF.square(L) && !AF.square(pt([[0, 0], [10, 0], [5, 9]])));
});

test('packs towards X0 Y0 and leaves one offcut', () => {
  const p = read(coaster, 6.35), free = (X, Y, gap) => {
    const s = new AF.Shape(p.h, gap, 3), l = AF.arrange({ shape: s, X, Y, bad: [], keep: [], canRotate: true });
    return [l.length, X - Math.max(...l.map(c => c.x)) - 43.85, Y - Math.max(...l.map(c => c.y)) - 43.85];
  };
  // room for 3 in a row with 80 mm to spare: the spare is at the far end
  const [n, x] = free(3 + 3 * 90.7 + 80, 95, 3);
  assert.equal(n, 3); assert.ok(x > 78, String(x));
  assert.ok(free(800, 200, 15)[0] >= 14);
});

test('round parts fill round material about as well as known packings', () => {
  const p = read(coaster); // 87.7 mm circles
  const n = d => AF.arrange({ shape: new AF.Shape(p.h, 0, 0), region: AF.circle(d), bad: [], keep: [], canRotate: true }).length;
  assert.ok(n(87.7 * 3.02) >= 7, 'seven: ' + n(87.7 * 3.02));
  assert.ok(n(87.7 * 5.02) >= 19, 'nineteen: ' + n(87.7 * 5.02));
});

test('turns some parts when that fits more', () => {
  assert.ok(fit(read(ship), 600, 600).length >= 4, String(fit(read(ship), 600, 600).length));
  const board = read('G21 G90\nG0 Z5\nG0 X0 Y0\nG1 Z-2 F300\nG1 X300 F900\nY200\nX0\nY0\nG0 Z5\nM30', 2);
  assert.equal(fit(board, 520, 520).length, 4); // a pinwheel: 2 of 4 turned
});

test('finds at least the plain grid, turned whichever way is better', () => {
  const p = read(tag, 3);
  for (const [X, Y] of [[600, 400], [1220, 610], [330, 210], [240, 120]]) {
    const g = (a, b) => Math.floor((X - 3) / (a + 3)) * Math.floor((Y - 3) / (b + 3));
    assert.ok(fit(p, X, Y).length >= Math.max(g(p.w, p.d), g(p.d, p.w)), X + 'x' + Y + ' ' + fit(p, X, Y).length + ' vs ' + Math.max(g(p.w, p.d), g(p.d, p.w)));
  }
});

test('triangles nest head to tail', () => {
  const p = read(triangle, 3), n = fit(p, 1000, 300).length;
  assert.ok(n > Math.floor(997 / 106) * Math.floor(297 / 92), String(n));
});

test('parts the operator placed stay put', () => {
  const p = read(coaster), keep = [{ x: 300, y: 200, q: 0, fixed: true, skip: false }];
  assert.ok(fit(p, 600, 400, [], keep).includes(keep[0]));
});

test('cuts stay inside the material and off the bad areas, in every rotation', () => {
  for (const t of [coaster, tag, triangle]) {
    const p = read(t), bad = [{ x: 200, y: 150, r: 20 }];
    const s = new AF.Shape(p.h, 3), b = new AF.Board(s, 600, 400, bad);
    for (const [q, x, y] of [[0, 90, 90], [1, 300, 90], [2, 90, 280], [3, 420, 280]]) b.add({ x, y, q, skip: false });
    const pts = cuts(AF.generate(p, b.list, 'part (v2).nc', -5));
    assert.equal(pts.length, 4 * cuts(t).length);
    const each = pts.length / 4;
    pts.forEach(([x, y], i) => {
      const c = b.list[Math.floor(i / each)], odd = c.q % 2;
      assert.ok(Math.abs(x - c.x) <= (odd ? p.d : p.w) / 2 - 3 && Math.abs(y - c.y) <= (odd ? p.w : p.d) / 2 - 3, [x, y, c.x, c.y, c.q].join());
    });
  }
});

test('one tool change per tool, tail runs once, skipped parts are left out', () => {
  const p = read(coaster), l = fit(p, 600, 400); l[0].skip = true;
  const g = AF.generate(p, l, 'part (v2).nc', -5);
  assert.equal(g.match(/M6/g).length, 1); assert.equal(g.match(/M5/g).length, 1); assert.equal(g.match(/M30/g).length, 1);
  assert.equal(g.match(/\(Part /g).length, l.length - 1);
  assert.match(g, /\(Source: part \[v2\]\.nc\)/);
});

const two = `G21 G90 G17
M6 T1
S16000 M3
G0 Z15
G0 X20 Y20
G0 Z3
G1 Z-6 F400
G0 Z15
M5
M6 T2
S16000 M3
G0 Z15
G0 X0 Y0
G0 Z3
G1 Z-2 F400
G1 X80 F900
Y50
X0
Y0
G0 Z15
M5
M30`;
test('Sort by Tool: on changes each tool once, off finishes part by part', () => {
  const p = read(two), l = [{ x: 60, y: 60, q: 0 }, { x: 200, y: 60, q: 1 }, { x: 320, y: 60, q: 0 }];
  const tools = g => g.match(/M6 T\d/g).map(m => m.slice(-1)).join('');
  const on = AF.generate(p, l, 'a', -5, true), off = AF.generate(p, l, 'a', -5, false);
  assert.equal(tools(on), '12'); assert.equal(tools(off), '121212');
  for (const g of [on, off]) { assert.equal(g.match(/M30/g).length, 1); assert.match(g, /M30$/); }
  const key = g => cuts(g).map(String).sort().join(' ');
  assert.equal(key(on), key(off));
  // no tool change before the first tool: going back must load it
  const bare = AF.readProgram(two.replace('M6 T1\n', ''), () => 6, 7);
  assert.equal(tools(AF.generate(bare, l, 'a', -5, false)), '27272');
});

test('inch programs are placed in inches', () => {
  const p = read('G20 G90\nG0 Z0.2\nG0 X0 Y0\nG1 Z-0.1 F10\nG1 X1 F60\nY1\nX0\nY0\nG0 Z0.2\nM30');
  assert.ok(Math.abs(p.w - 31.75) < 0.01);
  const xs = cuts(AF.generate(p, fit(p, 254, 254), 'a', -5)).map(c => c[0]);
  assert.ok(Math.max(...xs) < 10 && Math.max(...xs) > 6);
});

test('programs that cannot be copied safely are refused', () => {
  for (const t of ['G1 X#1', 'G92 X0\nG1 X5', 'G1 X5 A10', 'G91\nG1 X5', 'M98 P1', 'G54\nG1 X5\nG55\nG1 X6', 'G20\nG21\nG1 X5', 'M3']) assert.ok(AF.readProgram(t, () => 3).error, t);
});

test('fast enough while dragging', () => {
  const p = read(tag, 3), small = read(triangle.replace(/100/g, '20').replace('X50 Y86', 'X10 Y17'), 1);
  for (const [a, X, Y] of [[p, 610, 400], [p, 1220, 1220], [small, 600, 400], [small, 1220, 2440]]) {
    const t = Date.now(), n = fit(a, X, Y, [{ x: 200, y: 200, r: 20 }]).length, ms = Date.now() - t;
    console.log(`${X}x${Y}: ${n} parts, ${ms} ms`);
    assert.ok(ms < 1500);
  }
});

// ---- real outline: parts with a notch are packed by their cut, not by their hull ----

const ring = (pts, z = -2) => `G21 G90\nG0 Z5\nG0 X${pts[0][0]} Y${pts[0][1]}\nG1 Z${z} F300\n` + pts.map(([x, y], i) => (i ? `G1 X${x} Y${y}${i === 1 ? ' F1500' : ''}` : '')).filter(Boolean).concat(`G1 X${pts[0][0]} Y${pts[0][1]}`).join('\n') + '\nG0 Z5\nM30';
const ell = ring([[0, 0], [100, 0], [100, 25], [30, 25], [30, 100], [0, 100]]);
// The user's pushstick: long, with a bend, 394 x 196 mm, and a dowel hole each side.
const push = [[-192, -100], [-174, -100], [-170, -99], [-168, -97], [177, -97], [179, -96], [182, -92], [182, -75], [183, -71], [195, -65], [198, -62], [200, -59], [200, -53], [199, -50], [195, -46], [192, -45], [186, -45], [-52, -40], [-58, -38], [-63, -33], [-64, -33], [-71, -25], [-72, -25], [-79, -19], [-80, -19], [-87, -11], [-88, -11], [-95, -4], [-96, -1], [-96, 5], [-95, 7], [-93, 18], [-92, 20], [-89, 36], [-88, 38], [-85, 54], [-83, 64], [-82, 72], [-84, 82], [-88, 88], [-89, 89], [-89, 91], [-98, 97], [-106, 100], [-116, 101], [-125, 99], [-130, 96], [-136, 90], [-136, 89], [-138, 88], [-141, 83], [-143, 71], [-158, -16], [-159, -21], [-164, -26], [-165, -29], [-167, -30], [-167, -31], [-168, -32], [-168, -33], [-170, -34], [-171, -37], [-176, -39], [-189, -40], [-193, -41], [-194, -43], [-195, -43], [-199, -48], [-200, -53], [-200, -92], [-198, -97], [-196, -99]].map(([x, y]) => [x * 0.96, y * 0.96]);
const hole = (x, y, r) => `G0 Z5\nG0 X${x + r} Y${y}\nG1 Z-2 F300\nG2 X${x + r} Y${y} I${-r} J0 F1000`;
const stick = ring(push).replace('G0 Z5\nM30', hole(-115, 40, 7) + '\nG0 Z5\nM30');

/** Smallest distance between two sets of polygons, 0 when they touch or cross. */
function polyDist(A, B) {
  const sd = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  const cross = (a, b, c, d) => { const s = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
  const inside = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  let best = Infinity;
  for (const P of A) for (const Q of B) {
    for (let i = 0; i < P.length; i++) for (let j = 0; j < Q.length; j++) {
      const a = P[i], b = P[(i + 1) % P.length], c = Q[j], d = Q[(j + 1) % Q.length];
      if (cross(a, b, c, d)) return 0;
      best = Math.min(best, sd(a, c, d), sd(b, c, d), sd(c, a, b), sd(d, a, b));
    }
    if (inside(P[0], Q) || inside(Q[0], P)) return 0;
  }
  return best;
}
const placed = (p, c) => p.outline.map(l => l.map(({ x, y }) => { const [cs, sn] = [[1, 0], [0, 1], [-1, 0], [0, -1]][c.q]; return [c.x + x * cs - y * sn, c.y + x * sn + y * cs]; }));

test('the outline is the cut with the bit, holes filled, never smaller than the cut', () => {
  const p = read(stick, 6.35), P = p.outline;
  assert.equal(P.length, 1);
  assert.ok(P[0].length > 10 && P[0].length < 200, 'vertices: ' + P[0].length);
  const loop = P[0].map(({ x, y }) => [x, y]);
  assert.equal(polyDist([loop], [loop]), 0);
  // Every point of the cut is inside, at least the bit radius from the edge.
  const edgeDist = (q) => { let d = Infinity; loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q.x - a[0]) * dx + (q.y - a[1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(q.x - a[0] - t * dx, q.y - a[1] - t * dy)); }); return d; };
  assert.ok(Math.min(...p.strokes.flat().map(edgeDist)) >= 3.175 - 0.01, 'outline is smaller than the cut');
  assert.ok(p.strokes.flat().every(q => AF.inside({ pts: P[0] }, q.x, q.y)));
  const holeAt = p.strokes[1][0];
  assert.ok(Math.abs(holeAt.x + p.cx + 108) < 1 && edgeDist(holeAt) > 20, 'the hole stays inside the outline');
  // And not much bigger than it: within the grid of the hull's reach.
  assert.ok(Math.abs(Math.max(...loop.map(v => v[0])) - p.h[0]) < 2);
  assert.equal(read(coaster).outline.length, 1);
});

test('outline of a round or a convex part keeps the hull', () => {
  for (const t of [coaster, triangle, tag]) { const p = read(t); assert.equal(new AF.Shape(p.h, 3, 3, p.outline).poly, null); }
  assert.ok(new AF.Shape(read(ell).h, 3, 3, read(ell).outline).poly);
  assert.equal(new AF.Shape(read(ell).h, 3, 3, null).poly, null); // no outline: as before
});

test('pushstick copies interlock on a 12 x 19 in board', () => {
  const p = read(stick, 6.35), poly = new AF.Shape(p.h, 3, 3, p.outline), hull = new AF.Shape(p.h, 3, 3);
  const run = (sh, X, Y) => AF.arrange({ shape: sh, X, Y, bad: [], keep: [], canRotate: true });
  const a = run(poly, 482.6, 304.8), b = run(hull, 482.6, 304.8);
  assert.equal(a.length, 2);
  // The hull layout spreads them out; the outline layout lies them side by side, nested.
  const spread = l => Math.abs(l[0].y - l[1].y) + Math.abs(l[0].x - l[1].x);
  assert.ok(b.length < 2 || spread(a) < spread(b) - 20, spread(a) + ' vs ' + spread(b));
  // A board only the nested pair fits on.
  const c = run(poly, 482.6, 280), d = run(hull, 482.6, 280);
  assert.equal(c.length, 2); assert.equal(d.length, 1);
  assert.ok(polyDist(placed(p, c[0]), placed(p, c[1])) >= 3 - 0.01, 'copies closer than the gap');
  const bo = new AF.Board(poly, 482.6, 280, [], c);
  c.forEach(q => assert.ok(bo.free(q.x, q.y, q.q, q)));
  // And the other way round (19 x 12 in).
  const e = run(poly, 280, 482.6);
  assert.equal(e.length, 2);
  assert.ok(polyDist(placed(p, e[0]), placed(p, e[1])) >= 3 - 0.01);
});

test('a notch is really used: fill it and the copies no longer fit', () => {
  const p = read(stick, 6.35), poly = new AF.Shape(p.h, 3, 3, p.outline), l = AF.arrange({ shape: poly, X: 482.6, Y: 280, bad: [], keep: [], canRotate: true });
  assert.equal(l.length, 2);
  // Same part with the bend filled in: its outline is the convex hull of the first.
  const hullPath = ring(push.filter((_, i) => i % 1 === 0).concat([[-200, 100], [200, 100], [200, -100]]));
  const filled = read(hullPath, 6.35), fs = new AF.Shape(filled.h, 3, 3, filled.outline);
  assert.ok(!fs.apart(l[0].q, l[1].q, l[0].x - l[1].x, l[0].y - l[1].y), 'the filled part would overlap its copy');
  assert.equal(AF.arrange({ shape: fs, X: 482.6, Y: 280, bad: [], keep: [], canRotate: true }).length, 1);
  // Mutation: the same layout but the copies nudged into the notch's wall must be refused.
  const b = new AF.Board(poly, 482.6, 280, [], l);
  assert.ok([[5, 0], [-5, 0], [0, 5], [0, -5]].some(([dx, dy]) => !b.free(l[1].x + dx, l[1].y + dy, l[1].q, l[1])), 'the second copy has room to spare');
});

test('a bad area can sit in the notch of a part', () => {
  const p = read(ell, 6.35), poly = new AF.Shape(p.h, 3, 3, p.outline), hull = new AF.Shape(p.h, 3, 3);
  const bad = [{ x: 500 + 55 - p.cx, y: 500 + 45 - p.cy, r: 5 }];
  assert.ok(new AF.Board(poly, 1000, 1000, bad).free(500, 500, 0));
  assert.ok(!new AF.Board(hull, 1000, 1000, bad).free(500, 500, 0));
  assert.ok(!new AF.Board(poly, 1000, 1000, [{ x: 500 + 10 - p.cx, y: 500 + 10 - p.cy, r: 5 }]).free(500, 500, 0), 'a bad area on the part itself');
  const l = AF.arrange({ shape: poly, X: 600, Y: 400, bad: [{ x: 200, y: 150, r: 20 }], keep: [], canRotate: true }), b = new AF.Board(poly, 600, 400, [{ x: 200, y: 150, r: 20 }], l);
  l.forEach(q => assert.ok(b.free(q.x, q.y, q.q, q)));
});

test('L parts nest closer by outline than by hull, and never touch', () => {
  const p = read(ell, 6.35), poly = new AF.Shape(p.h, 3, 3, p.outline), hull = new AF.Shape(p.h, 3, 3);
  for (const [X, Y, gap] of [[600, 400, 3], [300, 300, 3], [500, 500, 12]]) {
    const a = AF.arrange({ shape: new AF.Shape(p.h, gap, 3, p.outline), X, Y, bad: [], keep: [], canRotate: true }), b = AF.arrange({ shape: new AF.Shape(p.h, gap, 3), X, Y, bad: [], keep: [], canRotate: true });
    assert.ok(a.length >= b.length, `${X}x${Y}`);
    for (let i = 0; i < a.length; i++) for (let j = 0; j < i; j++) assert.ok(polyDist(placed(p, a[i]), placed(p, a[j])) >= gap - 0.01, `${X}x${Y} gap ${gap}`);
  }
  assert.ok(AF.arrange({ shape: poly, X: 600, Y: 400, bad: [], keep: [], canRotate: true }).length > AF.arrange({ shape: hull, X: 600, Y: 400, bad: [], keep: [], canRotate: true }).length);
});

test('edge margin and rotated copies hold with outlines', () => {
  const p = read(stick, 6.35), edge = 12, sh = new AF.Shape(p.h, 3, edge, p.outline);
  const l = AF.arrange({ shape: sh, X: 700, Y: 500, bad: [], keep: [], canRotate: true });
  assert.ok(l.length >= 3);
  l.forEach(c => placed(p, c).flat().forEach(([x, y]) => assert.ok(x >= edge - 0.01 && y >= edge - 0.01 && x <= 700 - edge + 0.01 && y <= 500 - edge + 0.01, JSON.stringify(c))));
  const t = AF.generate(p, l, 'a', -5), at = cuts(t);
  assert.ok(at.every(([x, y]) => x > 0 && x < 700 && y > 0 && y < 500));
});

test('the preview toolpath keeps its shape and stays small', () => {
  const p = read(stick, 6.35), t = AF.thin(p.strokes), total = t.reduce((n, s) => n + s.length, 0);
  assert.ok(total <= 1500 && total > 20, 'points: ' + total);
  // Nowhere does a drawn line cut across the cut by more than a millimetre.
  const near = (q, s) => Math.min(...s.slice(1).map((b, i) => { const a = s[i], dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(q.x - a.x - u * dx, q.y - a.y - u * dy); }));
  p.strokes.forEach(s => { const m = t.map(x => near(s[0], x)); assert.ok(Math.min(...m) < 1.0); });
  p.strokes.forEach((s, i) => { const drawn = t.find(x => Math.hypot(x[0].x - s[0].x, x[0].y - s[0].y) < 1e-6); if (drawn) s.forEach(q => assert.ok(near(q, drawn) < 1.0)); });
});

test('outlines are fast enough while dragging', () => {
  const p = read(stick, 6.35), sh = new AF.Shape(p.h, 3, 3, p.outline), q = read(ell, 6.35), sq = new AF.Shape(q.h, 3, 3, q.outline);
  for (const [s, X, Y] of [[sh, 482.6, 304.8], [sh, 1220, 1220], [sq, 610, 400], [sq, 1220, 2440]]) {
    const t = Date.now(), n = AF.arrange({ shape: s, X, Y, bad: [{ x: 200, y: 200, r: 20 }], keep: [], canRotate: true }).length, ms = Date.now() - t;
    console.log(`outline ${X}x${Y}: ${n} parts, ${ms} ms`);
    assert.ok(ms < 1500);
  }
});

test('big parts: the outline is still never smaller than the cut; opposite arcs are both drawn', () => {
  const big = read(ring([[0, 0], [1500, 0], [1500, 300], [600, 300], [600, 1000], [0, 1000]]), 6.35), loop = big.outline[0];
  const d = q => Math.min(...loop.map((a, i) => { const b = loop[(i + 1) % loop.length], dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(q.x - a.x - u * dx, q.y - a.y - u * dy); }));
  assert.ok(Math.min(...big.strokes.flat().map(d)) >= 3.175 - 0.001);
  const circle = read('G21 G90\nG0 Z5\nG0 X0 Y0\nG1 Z-2 F300\nG2 X20 Y0 I10 J0 F1000\nG0 Z5\nG0 X0 Y0\nG1 Z-2\nG3 X20 Y0 I10 J0\nG0 Z5\nM30');
  assert.equal(AF.thin(circle.strokes).length, 2);
});
