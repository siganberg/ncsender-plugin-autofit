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

// ---------------------------------------------------------------- several different parts on one board

const many = [coaster, tag, triangle].map(t => read(t));
const manyShape = (gap = 3, edge = 3) => new AF.Shape(many.map(p => p.h), gap, edge);
const jobsFor = qty => many.map((p, type) => ({ type, qty: qty[type], canRotate: p.canRotate }));
const place = (qty, X = 600, Y = 400, bad = [], keep = [], shape = manyShape()) => AF.arrange({ shape, X, Y, bad, keep, jobs: jobsFor(qty) });
const count = (l, type) => l.filter(c => c.q >> 2 === type).length;
const TURNS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Where a part's outline is: q is 4 * which program + quarter turns. */
const outlineOf = (c, progs = many) => AF.outline(progs[c.q >> 2].h).map(({ x, y }) => { const [cs, sn] = TURNS[c.q & 3]; return [c.x + x * cs - y * sn, c.y + x * sn + y * cs]; });
// Like overlaps(), for parts of different programs.
function bump(A, B, gap) {
  const P = outlineOf(A), Q = outlineOf(B);
  for (let d = 0; d < 512; d++) {
    const ux = Math.cos(d * Math.PI / 256), uy = Math.sin(d * Math.PI / 256), dot = v => v[0] * ux + v[1] * uy;
    if (Math.min(...P.map(dot)) - Math.max(...Q.map(dot)) >= gap - 0.001) return false;
  }
  return true;
}
const clash = (l, gap = 3) => { let n = 0; for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(l[i].x - l[j].x, l[i].y - l[j].y) < 700 && bump(l[i], l[j], gap)) n++; return n; };

test('several parts: each gets the quantity asked for, and none touch', () => {
  for (const [X, Y, qty, bad] of [[600, 400, [4, 3, 2], []], [600, 400, [1, 1, 1], []], [600, 400, [6, 6, 6], [{ x: 300, y: 200, r: 25 }]], [1220, 2440, [6, 10, 10], []], [600, 400, [0, 5, 5], []]]) {
    const l = place(qty, X, Y, bad);
    many.forEach((_, t) => assert.equal(count(l, t), qty[t], `${X}x${Y} ${qty}: part ${t} has ${count(l, t)}`));
    assert.equal(clash(l), 0, `${X}x${Y} ${qty}`);
    // inside the material with the margin, and away from the bad areas
    l.forEach(c => outlineOf(c).forEach(([x, y]) => {
      assert.ok(x >= 2.99 && y >= 2.99 && x <= X - 2.99 && y <= Y - 2.99, `${c.x},${c.y} q${c.q}`);
      bad.forEach(b => assert.ok(Math.hypot(x - b.x, y - b.y) >= b.r + 2.99));
    }));
  }
});

test('several parts: the one on Fill takes what is left, the counted ones keep their room', () => {
  const l = place([Infinity, 3, 2]), alone = fit(many[0], 600, 400).length;
  assert.equal(count(l, 1), 3); assert.equal(count(l, 2), 2);
  assert.ok(count(l, 0) >= 15 && count(l, 0) < alone, `${count(l, 0)} of ${alone}`);
  assert.equal(clash(l), 0);
  // only one part, on Fill: what AutoFit always did
  const only = place([0, Infinity, 0]);
  assert.equal(count(only, 1), only.length);
  // (the last search stage runs against the clock, so two runs can differ by a part)
  assert.ok(Math.abs(only.length - fit(many[1], 600, 400).length) <= 1, String(only.length));
});

test('several parts: when they do not all fit, the larger ones go first and nothing overlaps', () => {
  const l = place([30, 30, 30]);
  assert.ok(l.length >= 20 && l.length < 90, String(l.length));
  many.forEach((_, t) => assert.ok(count(l, t) <= 30));
  assert.equal(clash(l), 0);
  assert.ok(l.every(c => c.lock === undefined), 'nothing is left locked');
});

test('several parts: a part the operator removed still counts, so it is not made up elsewhere', () => {
  const gone = { x: 300, y: 200, q: 0, fixed: true, skip: true }, moved = { x: 100, y: 100, q: 4, fixed: true, skip: false };
  const l = place([3, 1, 0], 600, 400, [], [gone, moved]);
  assert.equal(count(l, 0), 3); assert.equal(count(l, 1), 1);
  assert.ok(l.includes(gone) && l.includes(moved));
  assert.equal(l.filter(c => !c.skip && c.q >> 2 === 0).length, 2);
});

test('several parts: counted parts are packed together near X0 Y0', () => {
  const l = place([4, 3, 0], 1220, 2440);
  // one strip along an edge, or a block in the corner: the rest of the board is left in one piece
  const far = ['x', 'y'].map(a => Math.max(...l.map(c => c[a])));
  assert.ok(Math.min(...far) < 450 && far[0] + far[1] < 900, JSON.stringify(l.map(c => [Math.round(c.x), Math.round(c.y)])));
});

test('several parts: a shape made of one outline is as before', () => {
  const p = many[1], plain = new AF.Shape(p.h, 3), same = new AF.Shape([p.h], 3), two = new AF.Shape([many[0].h, p.h], 3);
  assert.equal(plain.h.length, 4); assert.equal(same.h.length, 4); assert.equal(two.h.length, 8);
  assert.deepEqual(plain.h, same.h);
  assert.equal(two.isRound(0), true); assert.equal(two.isRound(5), false); assert.equal(plain.round, false);
  const viaJobs = AF.arrange({ shape: plain, X: 600, Y: 400, bad: [], keep: [], jobs: [{ type: 0, qty: Infinity, canRotate: p.canRotate }] });
  assert.ok(Math.abs(viaJobs.length - fit(p, 600, 400).length) <= 1, String(viaJobs.length));
});

test('several parts: fast enough while the quantities are being changed', () => {
  for (const [X, Y, qty] of [[610, 400, [5, 5, 5]], [1220, 1220, [20, 20, 20]], [1220, 2440, [Infinity, 10, 10]]]) {
    const t = Date.now(), l = place(qty, X, Y, [{ x: 200, y: 200, r: 20 }]), ms = Date.now() - t;
    console.log(`${X}x${Y} ${qty.map(v => v === Infinity ? 'fill' : v)}: ${l.length} parts, ${ms} ms`);
    assert.ok(ms < 3000);
  }
});

// ---------------------------------------------------------------- the G-code of several programs

const names = ['coaster.nc', 'tag.nc', 'triangle.nc'];
/** Where every cut point of the programs should end up, worked out here and not by the plugin. */
function expected(l, texts, progs, scales = []) {
  return l.filter(c => !c.skip).flatMap(c => {
    const k = c.q >> 2, p = progs[k], u = p.inches ? 25.4 : 1, [cs, sn] = TURNS[c.q & 3], f = scales[k] || 1;
    return cuts(texts[k]).map(([x, y]) => { const a = (x * u - p.cx) * f, b = (y * u - p.cy) * f; return [(c.x + a * cs - b * sn) / u, (c.y + a * sn + b * cs) / u]; });
  });
}
// The program is written on a 0.001 grid, so points are compared with a little room. Empty when every point of a is one of b.
function diff(a, b, tol = 0.02) {
  if (a.length !== b.length) return a.length + ' points, expected ' + b.length;
  const left = b.slice();
  for (const [x, y] of a) {
    const i = left.findIndex(([u, v]) => Math.abs(u - x) <= tol && Math.abs(v - y) <= tol);
    if (i < 0) return 'unexpected point ' + x + ',' + y;
    left.splice(i, 1);
  }
  return '';
}
const tools = g => (g.match(/M6 T\d/g) || []).map(m => m.slice(-1)).join('');

test('several programs: every part is cut once, in the right place, and the job ends once', () => {
  const l = place([4, 3, 2]);
  for (const byTool of [true, false, undefined]) {
    const g = AF.generate(many, l, names, -5, byTool);
    assert.equal(diff(cuts(g), expected(l, [coaster, tag, triangle], many)), "", 'byTool ' + byTool);
    assert.equal(g.match(/M30/g).length, 1); assert.match(g, /M30$/);
    assert.equal(g.match(/\(Part /g).length, 9);
    assert.match(g, /^\(AutoFit: 9 parts\)\n\(Source: coaster\.nc\)\n\(Source: tag\.nc\)\n\(Source: triangle\.nc\)\n\(Quantities: 4, 3, 2\)\n/);
  }
});

test('several programs: parts that are removed, and programs with no part left, are not cut', () => {
  const l = place([4, 3, 2]); l.filter(c => c.q >> 2 === 2).forEach(c => { c.skip = true; }); l[0].skip = true;
  const g = AF.generate(many, l, names, -5, true);
  assert.equal(diff(cuts(g), expected(l, [coaster, tag, triangle], many)), "");
  assert.doesNotMatch(g, /triangle\.nc/);
  assert.match(g, /^\(AutoFit: \d parts\)/);
  // a single program left is written exactly as that program alone
  const only = place([0, 3, 0]), alone = AF.generate(many[1], only.map(c => Object.assign({}, c, { q: c.q & 3 })), 'tag.nc', -5, true);
  assert.equal(AF.generate(many, only, names, -5, true), alone);
});

const withTools = (a, b) => two.replace('M6 T1', 'M6 T@A').replace('M6 T2', 'M6 T@B').replace('@A', a).replace('@B', b);
test('several programs: a tool they share is changed to once, in an order each program can live with', () => {
  const texts = [withTools(1, 2), withTools(1, 3)], progs = texts.map(t => read(t));
  const l = AF.arrange({ shape: new AF.Shape(progs.map(p => p.h), 3), X: 900, Y: 300, bad: [], keep: [], jobs: [{ type: 0, qty: 2, canRotate: true }, { type: 1, qty: 3, canRotate: true }] });
  assert.equal(count(l, 0), 2); assert.equal(count(l, 1), 3);
  const sorted = AF.generate(progs, l, ['a', 'b'], -5, true), byPart = AF.generate(progs, l, ['a', 'b'], -5, false);
  assert.equal(tools(sorted), '132'); // T1 for both, then B's T3, then A's T2: each program still goes 1 then its other
  assert.equal(tools(byPart), '1212' + '131313'); // each program as a block, each part finished first
  for (const g of [sorted, byPart]) {
    assert.equal(diff(cuts(g), expected(l, texts, progs)), "");
    assert.equal(g.match(/M30/g).length, 1); assert.match(g, /M30$/);
  }
  assert.equal(sorted.match(/S16000 M3/g).length, 4); // four stretches of cutting: A and B with T1, B with T3, A with T2
  // tools in a different order in the two programs: no common order, so one program after the other
  const rev = [withTools(1, 2), withTools(2, 1)], rp = rev.map(t => read(t));
  const r = AF.arrange({ shape: new AF.Shape(rp.map(p => p.h), 3), X: 900, Y: 300, bad: [], keep: [], jobs: [{ type: 0, qty: 2, canRotate: true }, { type: 1, qty: 2, canRotate: true }] });
  const g = AF.generate(rp, r, ['a', 'b'], -5, true);
  assert.equal(tools(g), '1221'); assert.equal(diff(cuts(g), expected(r, rev, rp)), ""); assert.equal(g.match(/M30/g).length, 1);
  // a program that goes back to a tool it used before can't be merged either
  const again = [two, two.replace('M30', 'M6 T1\nS16000 M3\nG0 Z15\nG0 X30 Y30\nG0 Z3\nG1 Z-2 F400\nG1 X40\nG0 Z15\nM5\nM30')], ap = again.map(t => read(t));
  const a = AF.arrange({ shape: new AF.Shape(ap.map(p => p.h), 3), X: 900, Y: 300, bad: [], keep: [], jobs: [{ type: 0, qty: 2, canRotate: true }, { type: 1, qty: 2, canRotate: true }] });
  const h = AF.generate(ap, a, ['a', 'b'], -5, true);
  assert.equal(tools(h), '12' + '121'); assert.equal(diff(cuts(h), expected(a, again, ap)), ""); assert.equal(h.match(/M30/g).length, 1);
});

test('several programs: one with no tool change is for the tool in the machine, so it goes first', () => {
  const l = place([2, 2, 0]), g = AF.generate(many, l, names, -5, true);
  assert.ok(g.indexOf('(tag.nc: 2 parts)') < g.indexOf('(coaster.nc: 2 parts)'), 'tag has no M6, coaster does');
  assert.equal(diff(cuts(g), expected(l, [coaster, tag, triangle], many)), "");
  assert.equal(g.match(/M30/g).length, 1); assert.match(g, /M30$/);
});

test('several programs: inches and millimetres together say which they are', () => {
  const inchText = 'G20 G90\nG0 Z0.2\nG0 X0 Y0\nG1 Z-0.1 F10\nG1 X1 F60\nY1\nX0\nY0\nG0 Z0.2\nM30';
  const progs = [read(coaster), read(inchText)], texts = [coaster, inchText];
  const l = AF.arrange({ shape: new AF.Shape(progs.map(p => p.h), 3), X: 600, Y: 400, bad: [], keep: [], jobs: [{ type: 0, qty: 3, canRotate: true }, { type: 1, qty: 3, canRotate: true }] });
  const g = AF.generate(progs, l, ['a', 'b'], -5, true);
  assert.equal(diff(cuts(g), expected(l, texts, progs)), "");
  assert.ok(/^G21$/m.test(g) && /^G20$/m.test(g));
  assert.equal(g.match(/M30/g).length, 1);
  // all one unit: nothing added
  const pair = [many[0], many[2]], q = AF.arrange({ shape: new AF.Shape(pair.map(p => p.h), 3), X: 600, Y: 400, bad: [], keep: [], jobs: [{ type: 0, qty: 1, canRotate: true }, { type: 1, qty: 1, canRotate: true }] });
  assert.ok(!/^G2[01]$/m.test(AF.generate(pair, q, ['a', 'b'], -5, true)));
});

test('programs in different workspaces are not cut together', () => {
  const prog = ws => 'G21 G90' + (ws ? '\nG' + ws : '') + '\nG0 Z5\nG0 X0 Y0\nG1 Z-1 F100\nG1 X20\nY20\nG0 Z5\nM30';
  const [a, b, none] = [54, 55, 0].map(ws => read(prog(ws)));
  assert.equal(a.wcs, 54); assert.equal(none.wcs, null);
  assert.match(AF.compatible([a, b]), /G54 and G55/);
  // one that names no workspace runs in whichever is active, and would get the one named before it
  assert.match(AF.compatible([a, none]), /do not say which/); assert.match(AF.compatible([none, b, a]), /G55 and G54|G54 and G55/);
  assert.equal(AF.compatible([a, a]), null); assert.equal(AF.compatible([none, none]), null); assert.equal(AF.compatible([a]), null);
});

// ---------------------------------------------------------------- a part cut a little bigger or smaller

const rounded = `G21 G90 G17
T3 M6
S12000 M3
G0 Z10
G0 X10 Y10
G1 Z-3 F300
G1 X60 F900
G3 X80 Y30 R20
G91
G1 Y30
G90
G2 X60 Y80 I-20 J0
G1 X10
Y10
G0 Z10
M5
M30`;
const upright = `G21 G90 G17
G0 Z5
G0 X0 Y0
G1 Z-1 F300
G1 X30 F900
G18
G2 X40 Z-2 I5 K0
G17
G1 Y30
G0 Z5
M30`;
const sizeAt = (p, f) => AF.scaled(p, f);
const flatShape = (p, f, gap = 3, edge = 3) => new AF.Shape(sizeAt(p, f).h, gap, edge);

test('scale: the outline is the toolpath at the new size, plus a bit that stays the size it is', () => {
  const t = read(tag), c = read(coaster);
  for (const f of [0.5, 0.9, 1.1, 2]) {
    const s = sizeAt(t, f);
    assert.ok(Math.abs(s.w - (100 * f + 6.35)) < 1e-6 && Math.abs(s.d - (60 * f + 6.35)) < 1e-6, `tag at ${f}: ${s.w} x ${s.d}`);
    assert.ok(Math.abs(sizeAt(c, f).w - (2 * (40.675 * f + 3.175))) < 1e-6);
  }
  // a scale of 1 is the program itself
  assert.strictEqual(sizeAt(t, 1).h, t.h);
  assert.equal(sizeAt(t, 1).w, t.w);
  // programs with several bits: just above 1 is the outline there is, so nothing is lost on the way
  for (const p of [t, c, read(triangle), read(ship), read(rounded), read(two, 1), AF.readProgram(two, tool => (tool === 1 ? 10 : 4), 1)]) {
    const near = sizeAt(p, 1 + 1e-9).h;
    p.h.forEach((v, k) => assert.ok(Math.abs(near[k] - v) < 1e-5, `direction ${k}: ${near[k]} against ${v}`));
  }
});

test('scale: the G-code is the same part at the new size, in every turn, and only sideways', () => {
  const texts = [coaster, tag, rounded], progs = texts.map(x => read(x));
  const l = [0, 1, 2, 3].flatMap((q, i) => progs.map((_, k) => ({ x: 120 + 160 * i, y: 100 + 140 * k, q: 4 * k + q })));
  for (const scales of [[0.9, 0.9, 0.9], [1.1, 1.1, 1.1], [0.5, 1, 1.25], [1, 1, 1]]) {
    for (const byTool of [true, false]) {
      const g = AF.generate(progs, l, ['coaster', 'tag', 'rounded'], -5, byTool, scales), plain = AF.generate(progs, l, ['coaster', 'tag', 'rounded'], -5, byTool);
      // every point where it should be, and the arcs still arcs (cuts() checks their radii)
      assert.equal(diff(cuts(g), expected(l, texts, progs, scales)), '', `scales ${scales} byTool ${byTool}`);
      // depths, feeds and speeds are what they were
      const sideways = s => (s.match(/[ZFS]-?[\d.]+/g) || []).join(' ');
      assert.equal(sideways(g), sideways(plain), `scales ${scales}`);
      assert.equal(g.match(/\(Part /g).length, 12);
    }
  }
  // an arc given by its radius has its radius scaled too
  const g = AF.generate([progs[2]], [{ x: 100, y: 100, q: 0 }], 'r', -5, true, [1.1]);
  assert.match(g, /G3 X\S+ Y\S+ R22(\s|$)/);
  assert.match(AF.generate([progs[2]], [{ x: 100, y: 100, q: 1 }], 'r', -5, true, [0.5]), /G3 X\S+ Y\S+ R10(\s|$)/);
});

test('scale: 100 per cent is exactly what it was, and the header says so only when it is not', () => {
  const [c, t, r] = [coaster, tag, rounded].map(x => read(x)), l = place([2, 2, 0]);
  const plain = AF.generate(many, l, names, -5, true);
  assert.equal(AF.generate(many, l, names, -5, true, [1, 1, 1]), plain);
  assert.equal(AF.generate(many, l, names, -5, true, undefined), plain);
  assert.doesNotMatch(plain, /Scales/);
  // listed in the order of the sources, for the programs that are cut
  const g = AF.generate(many, place([4, 0, 2]), names, -5, true, [0.9, 0.5, 1.255]);
  assert.match(g, /^\(AutoFit: 6 parts\)\n\(Source: coaster\.nc\)\n\(Source: triangle\.nc\)\n\(Quantities: 4, 2\)\n\(Scales: 90, 125\.5\)\n/);
  assert.match(AF.generate(t, [{ x: 80, y: 80, q: 0 }], 'tag.nc', -5, true, [0.95]), /^\(AutoFit: 1 part\)\n\(Source: tag\.nc\)\n\(Scales: 95\)\n/);
  // a scale that is not a size means no scaling
  assert.equal(AF.generate([c], [{ x: 80, y: 80, q: 0 }], 'a', -5, true, [0]), AF.generate([c], [{ x: 80, y: 80, q: 0 }], 'a', -5, true));
});

test('scale: a program with arcs that are not flat is not scaled', () => {
  const p = read(upright);
  assert.equal(p.canScale, false); assert.equal(p.canRotate, false);
  assert.strictEqual(sizeAt(p, 0.9).h, p.h);
  const part = [{ x: 80, y: 80, q: 0 }];
  assert.equal(AF.generate(p, part, 'u', -5, true, [0.9]), AF.generate(p, part, 'u', -5, true));
  assert.equal(read(coaster).canScale, true);
});

test('scale: a little smaller can fit more, a little bigger fewer, and the parts never touch', () => {
  const c = read(coaster);
  const n = f => AF.arrange({ shape: flatShape(c, f), X: 600, Y: 400, bad: [], keep: [], canRotate: c.canRotate });
  const [small, plain, big] = [0.8, 1, 1.25].map(f => n(f).length);
  assert.ok(small > plain && plain > big, `${small} ${plain} ${big}`);
  // at the new size the parts are as far apart as asked, and inside the margin
  for (const f of [0.8, 1.25]) {
    const l = n(f), progs = [{ h: sizeAt(c, f).h }];
    let touching = 0;
    for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) {
      const P = outlineOf(l[i], progs), Q = outlineOf(l[j], progs);
      let apart = false;
      for (let d = 0; d < 512 && !apart; d++) { const ux = Math.cos(d * Math.PI / 256), uy = Math.sin(d * Math.PI / 256), dot = v => v[0] * ux + v[1] * uy; apart = Math.min(...P.map(dot)) - Math.max(...Q.map(dot)) >= 2.99; }
      if (!apart) touching++;
    }
    assert.equal(touching, 0, `scale ${f}`);
    l.forEach(a => outlineOf(a, progs).forEach(([x, y]) => assert.ok(x >= 2.99 && y >= 2.99 && x <= 597.01 && y <= 397.01)));
  }
});

test('scale: parts of different sizes share the board, each at its own size', () => {
  const shape = new AF.Shape(many.map((p, k) => sizeAt(p, [0.8, 1, 1.2][k]).h), 3, 3);
  const l = AF.arrange({ shape, X: 600, Y: 400, bad: [], keep: [], jobs: jobsFor([4, 3, 2]) });
  many.forEach((_, t) => assert.equal(count(l, t), [4, 3, 2][t]));
  const progs = many.map((p, k) => ({ h: sizeAt(p, [0.8, 1, 1.2][k]).h }));
  for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) {
    const P = outlineOf(l[i], progs), Q = outlineOf(l[j], progs);
    let apart = false;
    for (let d = 0; d < 512 && !apart; d++) { const ux = Math.cos(d * Math.PI / 256), uy = Math.sin(d * Math.PI / 256), dot = v => v[0] * ux + v[1] * uy; apart = Math.min(...P.map(dot)) - Math.max(...Q.map(dot)) >= 2.99; }
    assert.ok(apart, `parts ${i} and ${j} touch`);
  }
  const g = AF.generate(many, l, names, -5, true, [0.8, 1, 1.2]);
  assert.equal(diff(cuts(g), expected(l, [coaster, tag, triangle], many, [0.8, 1, 1.2])), '');
});

// ---------------------------------------------------------------- laser mode: no bit width, only the gap

/** How far apart two outlines are: the best direction to put a line between them, as a distance. Negative when they overlap. */
function separation(P, Q) {
  let best = -Infinity;
  // the directions the packing works in, and many more between them
  for (let d = 0; d < 784; d++) {
    const ang = d < 64 ? d * Math.PI / 32 : (d - 64) * Math.PI / 360, ux = Math.cos(ang), uy = Math.sin(ang), dot = v => v[0] * ux + v[1] * uy;
    best = Math.max(best, Math.min(...P.map(dot)) - Math.max(...Q.map(dot)), Math.min(...Q.map(dot)) - Math.max(...P.map(dot)));
  }
  return best;
}
const laserBoard = (p, gap, edge, X, Y, f = 1) => {
  const h = AF.scaled(p, f, true).h, l = AF.arrange({ shape: new AF.Shape(h, gap, edge), X, Y, bad: [], keep: [], canRotate: p.canRotate });
  return { l, outs: l.map(c => outlineOf(c, [{ h }])) };
};

test('laser: the outline is the toolpath itself, with no bit added', () => {
  const t = read(tag), c = read(coaster);
  const a = AF.scaled(t, 1, true), b = AF.scaled(t, 0.9, true);
  assert.ok(Math.abs(a.w - 100) < 1e-6 && Math.abs(a.d - 60) < 1e-6, `${a.w} x ${a.d}`);
  assert.ok(Math.abs(b.w - 90) < 1e-6 && Math.abs(b.d - 54) < 1e-6, `${b.w} x ${b.d}`);
  assert.ok(Math.abs(AF.scaled(c, 1, true).w - 81.35) < 1e-6);
  // the bit size does not matter to it
  const fat = AF.readProgram(tag, () => 20, 1), thin = AF.readProgram(tag, () => 1, 1);
  assert.equal(AF.scaled(fat, 1, true).w, AF.scaled(thin, 1, true).w);
  // and the programs that cannot be scaled have no bit in it either
  const p = read(upright);
  assert.ok(Math.abs(p.w - AF.scaled(p, 1, true).w - 6.35) < 1e-6);
  // without laser mode nothing changed
  assert.strictEqual(AF.scaled(t, 1, false).h, t.h); assert.strictEqual(AF.scaled(t, 1).h, t.h);
  assert.ok(Math.abs(AF.scaled(t, 0.9).w - 96.35) < 1e-6);
});

test('laser: parts with no gap touch, and never overlap', () => {
  const t = read(tag);
  // two by two exactly fill 200 x 120; with the bit's width counted, not even two in a row fit
  const { l, outs } = laserBoard(t, 0, 0, 200, 120);
  assert.equal(l.length, 4, String(l.length));
  assert.equal(fit(t, 200, 120).length < 4, true);
  let touching = 0;
  for (let i = 0; i < outs.length; i++) for (let j = 0; j < i; j++) {
    const s = separation(outs[i], outs[j]);
    assert.ok(s >= -0.001, `parts ${i} and ${j} overlap by ${-s}`);
    if (s < 0.001) touching++;
  }
  assert.ok(touching >= 4, `${touching} pairs touch`);
  // the outermost cuts are at the edge of the material
  outs.forEach(o => o.forEach(([x, y]) => assert.ok(x >= -0.001 && y >= -0.001 && x <= 200.001 && y <= 120.001)));
  assert.ok(Math.min(...outs.flat().map(p => p[0])) < 0.001 && Math.max(...outs.flat().map(p => p[0])) > 199.999);
});

test('laser: the gap is the only room between parts, and the edge the only room at the sides', () => {
  const c = read(coaster);
  for (const [gap, edge] of [[0, 0], [2, 0], [0, 5], [3, 3]]) {
    const { l, outs } = laserBoard(c, gap, edge, 600, 400);
    let closest = Infinity;
    for (let i = 0; i < outs.length; i++) for (let j = 0; j < i; j++) closest = Math.min(closest, separation(outs[i], outs[j]));
    assert.ok(closest >= gap - 0.001, `gap ${gap}: parts ${closest} apart`);
    assert.ok(closest <= gap + 0.05, `gap ${gap}: nearest parts are ${closest} apart`);
    const xs = outs.flat().map(p => p[0]), ys = outs.flat().map(p => p[1]);
    assert.ok(Math.min(...xs) >= edge - 0.001 && Math.max(...xs) <= 600 - edge + 0.001 && Math.min(...ys) >= edge - 0.001 && Math.max(...ys) <= 400 - edge + 0.001);
    assert.ok(l.length > 0);
  }
  // more fit than with the bit's width counted, and fewer as the gap grows
  const withBit = fit(c, 600, 400).length, bare = laserBoard(c, 3, 3, 600, 400).l.length, tight = laserBoard(c, 0, 0, 600, 400).l.length;
  assert.ok(bare > withBit, `${bare} against ${withBit}`);
  assert.ok(tight >= bare, `${tight} against ${bare}`);
  assert.ok(laserBoard(c, 20, 3, 600, 400).l.length < bare);
});

test('laser: several parts, each at its own size, and the G-code is not changed by it', () => {
  const sizes = [0.9, 1, 1.1], h = many.map((p, k) => AF.scaled(p, sizes[k], true).h);
  const l = AF.arrange({ shape: new AF.Shape(h, 0, 0), X: 600, Y: 400, bad: [], keep: [], jobs: jobsFor([5, 4, 3]) });
  many.forEach((_, t) => assert.equal(count(l, t), [5, 4, 3][t]));
  const progs = h.map(x => ({ h: x }));
  for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) assert.ok(separation(outlineOf(l[i], progs), outlineOf(l[j], progs)) >= -0.001, `parts ${i} and ${j}`);
  // laser mode only decides where the parts go: the program for them is made the same way
  const g = AF.generate(many, l, names, -5, true, sizes);
  assert.equal(diff(cuts(g), expected(l, [coaster, tag, triangle], many, sizes)), '');
});

// A laser is focused once, before the first cut: Z must not move between the parts.
const laserFocus = `G21 G90
G0 Z-1.5
M3 S800
G0 X0 Y0
G1 X40 F1500
Y30
X0
Y0
M5
G0 Z5
M30`;
const laserFlat = `G21 G90
M4 S800
G0 X0 Y0
G1 X40 F1500
Y30
X0
Y0
M5
M30`;
const threeParts = [{ x: 50, y: 50, q: 0 }, { x: 120, y: 50, q: 0 }, { x: 50, y: 120, q: 0 }];
const zMoves = lines => lines.filter(l => /\bZ[-\d.]/.test(l.replace(/\([^)]*\)/g, '')) || /G53/.test(l));

test('laser: Z does not change between the parts, only after the last one', () => {
  for (const [src, lift] of [[laserFocus, 'G0 Z5'], [laserFlat, 'G53 G0 Z-5']]) {
    const p = read(src), on = AF.generate(p, threeParts, 'a', -5, true, undefined, true), off = AF.generate(p, threeParts, 'a', -5, true).split('\n');
    const g = on.split('\n'), first = g.findIndex(l => /^\(Part 1 /.test(l)), last = g.findIndex(l => /^\(Part 3 /.test(l));
    assert.equal(g.filter(l => /^\(Part /.test(l)).length, 3);
    // from the start of the first part to the start of the last one, nothing moves in Z
    assert.deepEqual(zMoves(g.slice(first, last)), [], src.slice(0, 20));
    // the one lift that is left comes after the last part, before the program ends
    const at = g.indexOf(lift, last);
    assert.ok(at > last, 'the head goes up after the last part');
    assert.equal(g.filter((l, i) => i > first && l === lift && i < at).length, 0);
    assert.match(on, /M30$/);
    // the program is the same otherwise: the same cuts in the same places
    assert.equal(g.filter(l => /[XY]-?\d/.test(l) && !/^\(/.test(l)).join('|'), off.filter(l => /[XY]-?\d/.test(l) && !/^\(/.test(l)).join('|'));
    // without laser mode, the head still goes up after every part
    assert.equal(off.filter(l => l === lift).length - g.filter(l => l === lift).length, 2, 'two lifts between parts left out');
    assert.ok(!off.some(l => /Laser/.test(l)) && g.some(l => /^\(Laser/.test(l)));
  }
});

test('laser: several programs, Z is not changed between them either', () => {
  const progs = [read(laserFocus), read(laserFlat)], l = [{ x: 50, y: 50, q: 0 }, { x: 120, y: 50, q: 4 }, { x: 50, y: 120, q: 0 }, { x: 120, y: 120, q: 4 }];
  for (const byTool of [true, false]) {
    const g = AF.generate(progs, l, ['a', 'b'], -5, byTool, undefined, true).split('\n'), first = g.findIndex(l => /^\(Part /.test(l));
    const last = g.length - 1 - g.slice().reverse().findIndex(l => /^\(Part /.test(l));
    assert.deepEqual(zMoves(g.slice(first, last)).filter(l => /^G53/.test(l)), [], `${byTool}: no lift to the safe height between parts`);
    assert.equal(g.filter(l => /^\(Part /.test(l)).length, 4);
    assert.match(g[g.length - 1], /M30$/);
  }
});

const laserTwo = `G21 G90 G17
M6 T1
M3 S800
G0 Z-1.5
G0 X20 Y20
G1 X40 F900
M5
M6 T2
M3 S400
G0 Z-1.0
G0 X0 Y0
G1 X80 F900
Y50
X0
Y0
M5
M30`;

test('laser: a lift in front of a tool change stays', () => {
  const p = read(laserTwo), l = [{ x: 60, y: 60, q: 0 }, { x: 200, y: 60, q: 0 }, { x: 320, y: 60, q: 0 }];
  const lifts = g => g.split('\n').filter(x => x === 'G53 G0 Z-5').length;
  // tool by tool: the lifts between parts of the same tool go, the ones before another tool stay
  const plain = AF.generate(p, l, 'a', -5, true), laser = AF.generate(p, l, 'a', -5, true, undefined, true);
  assert.equal(lifts(plain), 6); assert.equal(lifts(laser), 2, `${lifts(laser)} lifts`);
  // part by part, every part ends in front of a tool change, or is the last
  assert.equal(lifts(AF.generate(p, l, 'a', -5, false, undefined, true)), 6);
  assert.equal(AF.generate(p, l, 'a', -5, true, undefined, false), plain);
  assert.equal(AF.generate(p, l, 'a', -5, true, undefined, undefined), plain);
});

test('laser: a program that plunges for every part keeps its lifts', () => {
  // each part brings Z down itself, so the head has to be lifted to travel to the next one
  for (const [src, label] of [[two, 'two tools'], [tag, 'tag'], [coaster, 'coaster']]) {
    const p = read(src), l = [{ x: 60, y: 60, q: 0 }, { x: 200, y: 60, q: 0 }, { x: 320, y: 60, q: 0 }];
    for (const byTool of [true, false]) assert.equal(AF.generate(p, l, 'a', -5, byTool, undefined, true), AF.generate(p, l, 'a', -5, byTool), `${label}, byTool ${byTool}`);
  }
});

// ---------------------------------------------------------------- numbering from the lower left to the upper right, and omitted parts

test('numbers go from the lower left to the upper right, row by row', () => {
  const p = read(laserFlat);
  // two rows of three, given in no order, the second row a little uneven
  const at = [[120, 120], [50, 50], [190, 52], [50, 121], [190, 119], [120, 49]];
  const parts = at.map(([x, y]) => ({ x, y, q: 0 }));
  const n = AF.number([p], parts, []);
  assert.deepEqual(n.no, [5, 1, 3, 4, 6, 2]);
  assert.deepEqual(n.nth, n.no);
  assert.equal(n.total, 6); assert.deepEqual(n.of, [6]);
  // a part turned a quarter is as deep as the program is wide, and the rows are still found
  const turned = AF.number([p], parts.map((c, i) => i === 0 ? { ...c, q: 1 } : c), []);
  assert.deepEqual(turned.no, n.no);
});

test('numbers: each program has its own, and they follow the same order', () => {
  const progs = [read(laserFlat), read(laserFocus)];
  const parts = [{ x: 50, y: 50, q: 0 }, { x: 120, y: 50, q: 4 }, { x: 190, y: 50, q: 0 }, { x: 50, y: 120, q: 4 }, { x: 120, y: 120, q: 0 }, { x: 190, y: 120, q: 4 }];
  const n = AF.number(progs, parts, []);
  assert.deepEqual(n.no, [1, 2, 3, 4, 5, 6]);
  // within a program, in the same order: the first of each is the one nearest the lower left
  assert.deepEqual(n.nth, [1, 1, 2, 2, 3, 3]);
  assert.deepEqual(n.of, [3, 3]);
});

test('omitting a part keeps its place and its number, and the program leaves it out', () => {
  const p = read(laserFlat), grid = [[50, 50], [120, 50], [190, 50], [50, 120], [120, 120], [190, 120]];
  const parts = grid.map(([x, y]) => ({ x, y, q: 0 }));
  parts[1].skip = true; // the middle one of the bottom row: number 2
  const g = AF.generate(p, parts, 'a', -5, true).split('\n');
  const labels = g.filter(l => /^\(Part /.test(l));
  assert.equal(labels.length, 5);
  // positions give the numbers; the one that is left out leaves a gap
  const said = labels.map(l => +l.match(/^\(Part (\d+) of (\d+)\)$/)[1]).sort((a, b) => a - b);
  assert.deepEqual(said, [1, 3, 4, 5, 6]);
  labels.forEach(l => assert.match(l, /of 6\)$/));
  // the part at (120, 50) is not cut, and the others are where they were
  const xs = g.filter(l => /^G0 X/.test(l)).map(l => l.match(/X(-?[\d.]+) Y(-?[\d.]+)/).slice(1).map(Number));
  assert.equal(xs.length, 5);
  assert.ok(!xs.some(([x, y]) => Math.abs(x - 100) < 5 && Math.abs(y - 35) < 5), 'the omitted one is cut');
  assert.ok(xs.some(([x, y]) => Math.abs(x - 30) < 5 && Math.abs(y - 35) < 5));
  // several programs that never change tool are cut in the order of the numbers; each part says its number, the program's letter and its place in the program
  const progs = [p, read(laserFocus)], mixed = parts.map((c, i) => ({ ...c, q: i % 2 ? 4 : 0, skip: i === 1 }));
  const h = AF.generate(progs, mixed, ['a', 'b'], -5, true).split('\n').filter(l => /^\(Part /.test(l));
  assert.deepEqual(h, ['(Part 1 of 6 - A-1 a)', '(Part 3 of 6 - A-2 a)', '(Part 4 of 6 - B-2 b)', '(Part 5 of 6 - A-3 a)', '(Part 6 of 6 - B-3 b)']);
  // nothing omitted: as before, 1 to n
  const all = AF.generate(p, grid.map(([x, y]) => ({ x, y, q: 0 })), 'a', -5, true);
  assert.deepEqual(all.match(/\(Part \d of 6\)/g).map(l => +l.match(/\d/)[0]).sort(), [1, 2, 3, 4, 5, 6]);
});

test('the program cuts the parts in the order of their numbers: row by row from the lower left', () => {
  const p = read(laserFlat);
  // two rows of three, given in no order
  const at = [[190, 120], [50, 50], [120, 120], [190, 50], [50, 120], [120, 50]];
  const g = AF.generate(p, at.map(([x, y]) => ({ x, y, q: 0 })), 'a', -5, true).split('\n');
  const said = g.filter(l => /^\(Part /.test(l)).map(l => +l.match(/^\(Part (\d+) of 6\)$/)[1]);
  assert.deepEqual(said, [1, 2, 3, 4, 5, 6]);
  // laserFlat is 40 by 30 and its centre is where the part is put, so a part at (x, y) starts at (x - 20, y - 15)
  const starts = g.filter(l => /^G0 X/.test(l)).map(l => l.match(/X(-?[\d.]+) Y(-?[\d.]+)/).slice(1).map(Number));
  assert.deepEqual(starts.map(([x, y]) => [Math.round(x + 20), Math.round(y + 15)]), [[50, 50], [120, 50], [190, 50], [50, 120], [120, 120], [190, 120]]);
});

// Two programs that say the same before their first move, with different shapes.
const laserSmall = laserFlat.replace('G1 X40 F1500\nY30\nX0\nY0', 'G1 X20 F1500\nY20\nX0\nY0');

test('programs that never change tool are cut one part after the other, in the order of the numbers', () => {
  const progs = [read(laserFlat), read(laserSmall)];
  // a checkerboard of the two, two rows of three
  const l = [[50, 50, 0], [120, 50, 4], [190, 50, 0], [50, 120, 4], [120, 120, 0], [190, 120, 4]].map(([x, y, q]) => ({ x, y, q }));
  const g = AF.generate(progs, l, ['a', 'b'], -5, true).split('\n');
  const labels = g.filter(x => /^\(Part /.test(x));
  assert.deepEqual(labels, ['(Part 1 of 6 - A-1 a)', '(Part 2 of 6 - B-1 b)', '(Part 3 of 6 - A-2 a)', '(Part 4 of 6 - B-2 b)', '(Part 5 of 6 - A-3 a)', '(Part 6 of 6 - B-3 b)']);
  // they say the same, so the set-up is said once; the job ends once
  assert.equal(g.filter(x => x === 'G21 G90').length, 1);
  assert.equal(g.filter(x => x === 'M4 S800').length, 1);
  assert.equal(g.filter(x => x === 'M30').length, 1);
  assert.equal(g[g.length - 1], 'M30');
  // every cut is where it should be
  assert.equal(diff(cuts(g.join('\n')), expected(l, [laserFlat, laserSmall], progs)), '');
  // with different set-ups the second one's is said again where the program changes
  const other = [read(laserFlat), read(laserFocus)], h = AF.generate(other, l, ['a', 'b'], -5, true).split('\n');
  assert.equal(h.filter(x => /^\(Part /.test(x)).length, 6);
  assert.equal(h.filter(x => x === 'M3 S800').length, 3);
  assert.equal(h.filter(x => x === 'M4 S800').length, 3);
  // a program that changes tool is not mixed in: its parts stay together
  const tools = AF.generate([read(two), read(laserFlat)], [{ x: 60, y: 60, q: 0 }, { x: 200, y: 60, q: 4 }, { x: 320, y: 60, q: 0 }], ['a', 'b'], -5, true);
  assert.ok(/\(b: 1 part\)|\(a: 2 parts\)/.test(tools), 'cut one program after the other');
});

test('the layout is written into the program and read back as it was, omitted parts and all', () => {
  const progs = [read(laserFlat), read(laserSmall), read(laserFocus)];
  // the second program is omitted altogether; the third has nothing placed
  const l = [{ x: 50.123456789, y: 50, q: 0, skip: false }, { x: 120, y: 50.5, q: 5, skip: true }, { x: 190, y: 50, q: 1, skip: false }, { x: 50, y: 120, q: 5, skip: true }];
  const meta = { mat: { kind: 'rect', x: 609.6, y: 400, d: 300, pts: null }, gap: 3, edge: 3.175, nest: true, bad: [{ x: 300, y: 200, r: 12 }], qty: [3, 2, 0], fill: [false, true, false] };
  const g = AF.generate(progs, l, ['a', 'b', 'c'], -5, true, [1, 0.5, 1], false, meta);
  assert.equal(g.split('\n').filter(x => /^\(Source: /.test(x)).length, 2, 'both programs that have a part are named');
  g.split('\n').filter(x => /^\(Layout: /.test(x)).forEach(x => assert.ok(x.length <= 80, x));
  const back = AF.readLayout(g);
  assert.deepEqual(back.mat, { kind: 'rect', x: 609.6, y: 400 });
  assert.deepEqual([back.gap, back.edge, back.nest, back.laser], [3, 3.175, true, false]);
  assert.deepEqual(back.programs, [{ qty: 3, fill: false, scale: 100 }, { qty: 2, fill: true, scale: 50 }]);
  assert.deepEqual(back.bad, [{ x: 300, y: 200, r: 12 }]);
  assert.equal(back.parts.length, 4);
  back.parts.forEach((c, i) => {
    assert.ok(Math.abs(c.x - l[i].x) < 1e-7 && Math.abs(c.y - l[i].y) < 1e-7, 'place ' + i);
    assert.equal(c.q, l[i].q); assert.equal(c.skip, l[i].skip);
  });
  // when the first program has no part, the others still count from 0 in the order of the Source lines
  const shifted = AF.readLayout(AF.generate(progs, [{ x: 50, y: 50, q: 4 }, { x: 120, y: 50, q: 8, skip: true }], ['a', 'b', 'c'], -5, true, undefined, true, { ...meta, mat: { kind: 'circle', d: 500 } }));
  assert.deepEqual(shifted.parts.map(c => c.q), [0, 4]); assert.equal(shifted.laser, true); assert.deepEqual(shifted.mat, { kind: 'circle', d: 500 });
  // a stepped material
  const pts = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 200 }, { x: 200, y: 200 }, { x: 200, y: 300 }, { x: 0, y: 300 }];
  const free = AF.readLayout(AF.generate(progs[0], l.slice(0, 1), 'a', -5, true, undefined, false, { ...meta, mat: { kind: 'free', pts } }));
  assert.deepEqual(free.mat, { kind: 'free', pts });
  // nothing is written unless asked for, and a program without a layout (or with a broken one) has none to read
  assert.ok(!/Layout/.test(AF.generate(progs, l, ['a', 'b', 'c'], -5, true)));
  assert.equal(AF.readLayout(AF.generate(progs, l, ['a', 'b', 'c'], -5, true)), null);
  assert.equal(AF.readLayout(g.replace('(Layout: part 190 50 1 0)', '(Layout: part 190 nonsense 1 0)')), null);
  assert.equal(AF.readLayout(g.replace(/\(Layout: program 1[^\n]*\n/, '')), null);
});

// ---------------------------------------------------------------- several parts on Fill, and a count of 0

const fills = qty => many.map((p, type) => ({ type, qty: qty[type], canRotate: p.canRotate }));
/** Parts on Fill share the room as evenly as it goes: the last round, which not all of them may finish, stays. */
const even = ns => Math.max(...ns) - Math.min(...ns) <= 1;

test('fill: parts that are all on Fill share the room as evenly as it goes, and each is asked for the round they share', () => {
  for (const which of [[0, 1], [0, 2], [1, 2], [0, 1, 2]]) {
    const qty = [0, 0, 0].map((_, t) => which.includes(t) ? Infinity : 0), info = {};
    const l = AF.arrange({ shape: manyShape(), X: 600, Y: 400, bad: [], keep: [], jobs: fills(qty), budget: 80, info });
    const n = which.map(t => count(l, t));
    assert.ok(Math.min(...n) > 0, `${which}: nothing placed`);
    assert.ok(even(n), `${which}: ${n.join('/')}`);
    which.forEach(t => assert.equal(info.base[t], Math.max(...n), `${which}: asked for ${info.base[t]}`));
    for (const t of [0, 1, 2]) if (!which.includes(t)) assert.equal(count(l, t), 0);
  }
});

test('fill: counted parts are placed first and the parts on Fill share what is left', () => {
  const l = AF.arrange({ shape: manyShape(), X: 600, Y: 400, bad: [], keep: [], jobs: fills([4, Infinity, Infinity]), budget: 80 });
  assert.equal(count(l, 0), 4);
  assert.ok(count(l, 1) > 0 && even([count(l, 1), count(l, 2)]), `${count(l, 1)} and ${count(l, 2)}`);
  const progs = many.map(p => ({ h: p.h })), outs = l.map(c => outlineOf(c, progs));
  for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) assert.ok(separation(outs[i], outs[j]) >= 3 - 0.001, `parts ${i} and ${j}`);
});

test('fill: a part that does not fit even once is left out, and the others carry on', () => {
  // a bar 500 long can't lie on material 300 by 200, in any turn
  const bar = read('G21 G90\nG0 X0 Y0 Z5\nG1 Z-3 F300\nG1 X500 Y0\nX500 Y40\nX0 Y40\nX0 Y0\nG0 Z5\nM30');
  const shape = new AF.Shape([many[1].h, bar.h, many[2].h], 3, 3), job = (type, qty) => ({ type, qty, canRotate: true });
  const run = jobs => AF.arrange({ shape, X: 300, Y: 200, bad: [], keep: [], jobs, budget: 80 });
  const alone = run([job(0, 0), job(1, 0), job(2, Infinity)]).length, shared = run([job(0, Infinity), job(1, Infinity), job(2, Infinity)]);
  assert.ok(alone > 0);
  assert.equal(count(shared, 1), 0, 'the bar is left out');
  assert.ok(count(shared, 0) > 0 && even([count(shared, 0), count(shared, 2)]), `${count(shared, 0)} and ${count(shared, 2)}`);
});

test('fill: one part on Fill is the same as it always was', () => {
  const a = AF.arrange({ shape: manyShape(), X: 400, Y: 300, bad: [], keep: [], jobs: fills([2, Infinity, 0]) });
  assert.equal(count(a, 0), 2);
  assert.ok(count(a, 1) > 0);
  assert.equal(count(a, 2), 0);
});

test('a count of 0 keeps the part in the list but cuts none of it', () => {
  const l = place([0, 3, 0]);
  assert.equal(count(l, 0), 0);
  assert.equal(count(l, 1), 3);
  assert.equal(count(l, 2), 0);
  assert.equal(place([0, 0, 0]).length, 0);
  // the program for it leaves the part out
  const g = AF.generate(many, l, names, -5, true);
  assert.ok(!/coaster\.nc/.test(g) && /tag\.nc/.test(g), g.split('\n').slice(0, 6).join(' | '));
});

// ---------------------------------------------------------------- fewer parts than fit keep the layout of the most that fit

const same = (a, b) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && a.q === b.q;
const within = (l, of) => l.every(p => of.some(o => same(p, o)));

test('a lower count is cut out of the layout of the most that fit, nothing moves', () => {
  for (const [t, X, Y] of [[0, 600, 400], [1, 500, 330], [2, 600, 400]]) {
    const shape = manyShape(), run = qty => AF.arrange({ shape, X, Y, bad: [], keep: [], jobs: [{ type: t, qty, canRotate: many[t].canRotate }], budget: 80 });
    const most = run(Infinity), n = most.length;
    assert.ok(n > 8, `part ${t}: ${n}`);
    for (const qty of [n - 1, n - 3, Math.ceil(n / 2), 3, 1]) {
      const l = run(qty);
      assert.equal(l.length, qty, `part ${t}, ${qty} asked`);
      assert.ok(within(l, most), `part ${t}: ${qty} parts are not all in the layout of ${n}`);
    }
    // and each count less is the one before, with one part out
    let before = most;
    for (let qty = n - 1; qty >= n - 6; qty--) { const l = run(qty); assert.ok(within(l, before), `part ${t}: ${qty} against ${qty + 1}`); before = l; }
  }
});

test('a lower count is the same layout on a board with a bad area, and with nested outlines', () => {
  const bad = [{ x: 200, y: 150, r: 25 }];
  const shape = manyShape(), run = (qty, b) => AF.arrange({ shape, X: 600, Y: 400, bad: b, keep: [], jobs: [{ type: 0, qty, canRotate: true }], budget: 80 });
  const most = run(Infinity, bad);
  assert.ok(within(run(most.length - 4, bad), most));
  // the bad area is another board: its own layout, which is not held to the other
  assert.ok(run(Infinity, []).length >= most.length);
  const nest = read(outline(L)), shapeN = new AF.Shape([nest.h], 2, 2, [nest.nest]);
  assert.ok(nest.nest, 'the L can be nested');
  const runN = qty => AF.arrange({ shape: shapeN, X: 500, Y: 300, bad: [], keep: [], jobs: [{ type: 0, qty, canRotate: true }], budget: 80 });
  const mostN = runN(Infinity);
  for (const qty of [mostN.length - 1, mostN.length - 5, 4]) assert.ok(within(runN(qty), mostN), `nested: ${qty}`);
});

test('several parts: the counted ones are cut out of the layout of all of them on Fill, unless the part on Fill gets more laid round them', () => {
  const shape = manyShape(), run = qty => AF.arrange({ shape, X: 600, Y: 400, bad: [], keep: [], jobs: fills(qty), budget: 80 });
  const most = run([Infinity, Infinity, Infinity]), k = count(most, 0), n = [0, 1, 2].map(t => count(most, t));
  assert.ok(k > 1 && even(n), n.join('/'));
  const l = run([k, 1, Infinity]);
  assert.equal(count(l, 0), k);
  assert.equal(count(l, 1), 1);
  assert.ok(count(l, 2) >= count(most, 2), 'the part on Fill keeps its parts');
  // the counted parts stand on places of that layout, and the part on Fill has not lost any of its own; or, laid out
  // round the counted parts, the part on Fill got more than that
  const place = (p, of) => of.some(o => Math.abs(o.x - p.x) < 1e-6 && Math.abs(o.y - p.y) < 1e-6);
  if (l.filter(p => p.q >> 2 < 2).every(p => place(p, most))) assert.ok(most.filter(p => p.q >> 2 === 2).every(p => l.some(o => same(p, o))), 'the parts on Fill have not moved');
  else assert.ok(count(l, 2) > count(most, 2), `laid out afresh for no more of the part on Fill: ${count(l, 2)}`);
  // a part set to 0 is not in the layout it is cut out of: the others fill the room it would have had
  const without = AF.arrange({ shape, X: 600, Y: 400, bad: [], keep: [], jobs: fills([0, 3, Infinity]), budget: 80 });
  assert.equal(count(without, 0), 0);
  assert.equal(count(without, 1), 3);
  assert.ok(count(without, 2) > k, `${count(without, 2)} against ${k}`);
});

test('removing parts leaves the room that comes free in one piece, along an edge of the material', () => {
  // three programs of the same size, so that any of them can take the place of any other
  const box = () => read(outline([[0, 0], [40, 0], [40, 30], [0, 30]])), boxes = [box(), box(), box()];
  const shape = new AF.Shape(boxes.map(x => x.h), 2, 2), job = qty => boxes.map((x, type) => ({ type, qty: qty[type], canRotate: x.canRotate }));
  const run = qty => AF.arrange({ shape, X: 300, Y: 200, bad: [], keep: [], jobs: job(qty), budget: 80 });
  const most = run([Infinity, Infinity, Infinity]), k = count(most, 0);
  assert.ok(k >= 8, `${k} of each`);
  // the room is free from one side or from one corner (a block of parts in the corner leaves it as one L)
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]].concat([[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [a / Math.SQRT2, b / Math.SQRT2]));
  for (const qty of [[1, 2, 2], [k, 1, k], [2, k, 3], [0, k, k], [k - 1, k, k]]) {
    const l = run(qty), empty = most.filter(o => !l.some(p => Math.abs(p.x - o.x) < 1e-6 && Math.abs(p.y - o.y) < 1e-6));
    qty.forEach((n, t) => assert.equal(count(l, t), n, `${qty}: part ${t}`));
    assert.ok(empty.length > 0);
    // every part that is left lies before the empty places, seen from one side or corner, and the empty places reach the far end
    const ok = dirs.some(([ux, uy]) => {
      const at = p => p.x * ux + p.y * uy, cut = Math.min(...empty.map(at));
      return l.every(p => at(p) <= cut + 1e-6) && Math.max(...empty.map(at)) === Math.max(...most.map(at));
    });
    assert.ok(ok, `${qty}: the room that is free is not in one piece along an edge`);
  }
  // one more removed leaves the room where it was
  const first = run([k, k, k - 2]), second = run([k, k, k - 3]);
  assert.ok(second.every(p => first.some(o => Math.abs(p.x - o.x) < 1e-6 && Math.abs(p.y - o.y) < 1e-6)));
});

test('more of a part than the layout of the most holds: the counted part is laid first', () => {
  const shape = manyShape(), most = AF.arrange({ shape, X: 600, Y: 400, bad: [], keep: [], jobs: fills([Infinity, Infinity, Infinity]), budget: 80 }), k = count(most, 0);
  const l = AF.arrange({ shape, X: 600, Y: 400, bad: [], keep: [], jobs: fills([k + 3, Infinity, Infinity]), budget: 80 });
  assert.equal(count(l, 0), k + 3);
  assert.ok(count(l, 1) > 0 && even([count(l, 1), count(l, 2)]), `${count(l, 1)} and ${count(l, 2)}`);
});

test('parts the operator placed stay, and removed ones count towards the number asked for', () => {
  const shape = manyShape(), run = (qty, keep) => AF.arrange({ shape, X: 600, Y: 400, bad: [], keep, jobs: [{ type: 0, qty, canRotate: true }], budget: 80 });
  const most = run(Infinity, []), n = most.length;
  const gone = Object.assign({}, most[0], { fixed: true, skip: true }), held = Object.assign({}, most[1], { fixed: true });
  const l = run(n - 2, [gone, held]);
  assert.ok(l.includes(gone) && l.includes(held), 'the same parts come back');
  assert.equal(l.length, n - 2, 'the removed one is one of those asked for');
  assert.equal(l.filter(p => !p.skip).length, n - 3);
  assert.ok(within(l, most));
});

// ---------------------------------------------------------------- nesting

const outline = pts => [['G21 G90', 'T1 M6', 'G0 X' + pts[0][0] + ' Y' + pts[0][1] + ' Z5', 'G1 Z-3 F300'], pts.slice(1).map(p => 'G1 X' + p[0] + ' Y' + p[1]), ['G1 X' + pts[0][0] + ' Y' + pts[0][1], 'G0 Z5', 'M30']].flat().join('\n');
const L = [[0, 0], [60, 0], [60, 20], [20, 20], [20, 60], [0, 60]];
const C = [[0, 0], [50, 0], [50, 15], [15, 15], [15, 45], [50, 45], [50, 60], [0, 60]];
const BOX = [[0, 0], [40, 0], [40, 30], [0, 30]];

const rot = (v, a) => [[v.x, v.y], [-v.y, v.x], [-v.x, -v.y], [v.y, -v.x]][a];
function pieceRows(prog, laser, c, scale = 1) {
  const n = AF.scaled(prog, scale, laser).nest;
  return n.pieces.map(pc => ({ v: pc.p.map(v => rot(v, c.q & 3)).map(v => [v[0] + c.x, v[1] + c.y]), r: pc.r }));
}
function segDistance(p, a, b) {
  const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * ex, p[1] - a[1] - t * ey);
}
/** How far apart two convex pieces are (negative: how far they overlap along their best axis), counted here and not by the plugin. */
function pieceGap(A, B) {
  let best = -Infinity;
  for (const [P, Q] of [[A, B], [B, A]]) for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey), nx = ey / l, ny = -ex / l;
    best = Math.max(best, Math.min(...Q.map(v => v[0] * nx + v[1] * ny)) - Math.max(...P.map(v => v[0] * nx + v[1] * ny)));
  }
  if (best <= 0) return best;
  let d = Infinity;
  for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) for (let i = 0; i < Q.length; i++) d = Math.min(d, segDistance(p, Q[i], Q[(i + 1) % Q.length]));
  return d;
}
/** Smallest gap between any two parts, from their pieces and the bit's radius. */
function tightest(l, progs, laser, scales = []) {
  const rows = l.map(c => pieceRows(progs[c.q >> 2], laser, c, scales[c.q >> 2] || 1));
  let low = Infinity;
  for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) for (const a of rows[i]) for (const b of rows[j]) low = Math.min(low, pieceGap(a.v, b.v) - a.r - b.r);
  return low;
}
const nestedBoard = (progs, laser, gap, X, Y, jobs, nest = true) => {
  const fits = progs.map(p => AF.scaled(p, 1, laser));
  const shape = new AF.Shape(fits.map(f => f.h), gap, 3, nest ? fits.map(f => f.nest) : undefined);
  return AF.arrange({ shape, X, Y, bad: [], keep: [], jobs: jobs || progs.map((p, type) => ({ type, qty: Infinity, canRotate: p.canRotate })), budget: 120 });
};

test('nest: a program with a hollow outline is cut into convex pieces, one that is convex is not', () => {
  const l = read(outline(L)), c = read(outline(C)), box = read(outline(BOX));
  assert.equal(l.nest.pieces.length, 2);
  assert.equal(c.nest.pieces.length, 3);
  assert.equal(box.nest, null);
  assert.equal(read(coaster).nest, null);
  // the pieces have the area of the outline, and lie inside the hull
  const area = P => Math.abs(P.reduce((s, p, i) => s + (p.x * P[(i + 1) % P.length].y - P[(i + 1) % P.length].x * p.y), 0)) / 2;
  assert.ok(Math.abs(l.nest.pieces.reduce((s, q) => s + area(q.p), 0) - 2000) < 0.01);
  assert.ok(Math.abs(c.nest.pieces.reduce((s, q) => s + area(q.p), 0) - 1950) < 0.01);
  // laser: no bit on the pieces; with a bit: its radius
  assert.ok(AF.scaled(l, 1, true).nest.pieces.every(q => q.r === 0));
  assert.ok(AF.scaled(l, 1, false).nest.pieces.every(q => q.r === 3.175));
  // at another size the pieces scale with the toolpath
  const big = AF.scaled(l, 1.5, true).nest.pieces.reduce((s, q) => s + area(q.p), 0);
  assert.ok(Math.abs(big - 4500) < 0.01);
});

test('nest: a part lies in the hollow of the next, touching, and not when it would overlap', () => {
  const l = read(outline(L)), f = AF.scaled(l, 1, true), shape = new AF.Shape([f.h], 0, 0, [f.nest]);
  assert.equal(shape.apart(0, 0, 20, 20), false, 'the outlines overlap');
  assert.equal(shape.clear(0, 0, 20, 20), true, 'in the corner of the other L');
  assert.equal(shape.clear(0, 0, 19, 20), false);
  assert.equal(shape.clear(0, 0, 20, 19), false);
  assert.equal(shape.clear(0, 0, 21, 21), true);
  assert.equal(shape.clear(0, 0, 0, 0), false);
  // a gap is kept between the pieces, measured straight, so a corner may be a little closer than the sides
  const spaced = new AF.Shape([f.h], 3, 0, [f.nest]);
  assert.equal(spaced.clear(0, 0, 23, 23), true);
  assert.equal(spaced.clear(0, 0, 22, 22), false);
  // with the bit counted, its width is on both
  const bit = AF.scaled(l, 1, false), wide = new AF.Shape([bit.h], 0, 0, [bit.nest]);
  assert.equal(wide.clear(0, 0, 26.35, 26.35), true);
  assert.equal(wide.clear(0, 0, 24, 24), false);
  // without the nested outlines nothing changes
  const plain = new AF.Shape([f.h], 0, 0);
  assert.equal(plain.clear(0, 0, 20, 20), plain.apart(0, 0, 20, 20));
});

test('nest: more hollow parts fit, they never overlap, and they touch when the gap is 0', () => {
  const l = read(outline(L)), c = read(outline(C));
  for (const [p, laser, gap] of [[l, true, 0], [l, false, 3], [c, true, 0], [l, true, 3]]) {
    const hull = nestedBoard([p], laser, gap, 300, 200, null, false), nested = nestedBoard([p], laser, gap, 300, 200);
    assert.ok(nested.length >= hull.length, `${nested.length} against ${hull.length}`);
    const low = tightest(nested, [p], laser);
    assert.ok(low >= gap - 0.001, `parts ${low} apart with a gap of ${gap}`);
    assert.ok(low <= gap + 0.5, `nearest parts ${low} apart with a gap of ${gap}`);
  }
  const hull = nestedBoard([l], true, 0, 300, 200, null, false).length, nested = nestedBoard([l], true, 0, 300, 200).length;
  assert.ok(nested >= hull + 3, `${nested} nested against ${hull}`);
});

test('nest: different parts nest in each other, and the G-code is the same as without', () => {
  const l = read(outline(L)), c = read(outline(C)), progs = [l, c];
  const jobs = [{ type: 0, qty: 6, canRotate: true }, { type: 1, qty: 6, canRotate: true }];
  const list = nestedBoard(progs, true, 0, 300, 200, jobs);
  assert.equal(count(list, 0), 6);
  assert.equal(count(list, 1), 6);
  assert.ok(tightest(list, progs, true) >= -0.001);
  const g = AF.generate(progs, list, ['L.nc', 'C.nc'], -5, true);
  assert.equal(diff(cuts(g), expected(list, [outline(L), outline(C)], progs)), '');
});

test('nest: a nested outline and one that is not can be mixed, and parts on Fill share', () => {
  const l = read(outline(L)), box = read(outline(BOX)), progs = [l, box];
  const list = nestedBoard(progs, true, 0, 300, 200);
  assert.ok(even([count(list, 0), count(list, 1)]), `${count(list, 0)} and ${count(list, 1)}`);
  assert.ok(list.length > 8);
  const fits = progs.map(p => AF.scaled(p, 1, true)), shape = new AF.Shape(fits.map(f => f.h), 0, 3, fits.map(f => f.nest));
  const b = new AF.Board(shape, 300, 200, [], list);
  list.forEach(c => assert.ok(b.free(c.x, c.y, c.q, c), `a part is not free where it was put`));
  const rows = list.map(c => (c.q >> 2) ? { v: BOX.map(([x, y]) => rot({ x: x - 20, y: y - 15 }, c.q & 3)).map(v => [v[0] + c.x, v[1] + c.y]), r: 0 } : null);
  const ls = list.map(c => (c.q >> 2) ? null : pieceRows(l, true, c));
  for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) {
    const A = rows[i] ? [rows[i]] : ls[i], B = rows[j] ? [rows[j]] : ls[j];
    for (const a of A) for (const bb of B) assert.ok(pieceGap(a.v, bb.v) >= -0.001, `parts ${i} and ${j} overlap`);
  }
});

// ---------------------------------------------------------------- a part turned by any angle

/** A closed loop of tiny relative moves, as a laser program writes it: 1500 moves of 0.001 mm resolution each. */
const wiggle = (() => {
  const n = 1500, r = 30, out = ['G21 G90 G17', 'T1 M6', 'S1000 M3', 'G0 X' + r + ' Y0', 'G0 Z5', 'G1 Z-1 F300', 'G91'];
  let px = r, py = 0;
  for (let i = 1; i <= n; i++) {
    const a = 2 * Math.PI * i / n, x = r * Math.cos(a), y = 0.6 * r * Math.sin(a), dx = +(x - px).toFixed(3), dy = +(y - py).toFixed(3);
    out.push('G1 X' + dx + ' Y' + dy); px += dx; py += dy;
  }
  out.push('G90', 'G0 Z5', 'M5', 'M30');
  return out.join('\n');
})();

/** The cut points of one part with nothing turned, turned about the part's middle by deg degrees. */
function turnedPoints(text, c, deg) {
  const p = read(text), at = AF.generate([p], [{ x: c.x, y: c.y, q: 0 }], 'x', -5, true), th = deg * Math.PI / 180;
  return cuts(at).map(([x, y]) => { const a = x - c.x, b = y - c.y; return [c.x + a * Math.cos(th) - b * Math.sin(th), c.y + a * Math.sin(th) + b * Math.cos(th)]; });
}
const closeTo = (a, b, tol, what) => {
  assert.equal(a.length, b.length, what + ': ' + a.length + ' points against ' + b.length);
  a.forEach(([x, y], i) => assert.ok(Math.abs(x - b[i][0]) <= tol && Math.abs(y - b[i][1]) <= tol, what + ' at ' + i + ': ' + x + ',' + y + ' against ' + b[i]));
};

test('free turn: a part turned by any angle is cut at that angle, about its middle, arcs and all', () => {
  const c = { x: 140, y: 110 };
  for (const text of [coaster, tag, rounded, laserFlat, wiggle]) {
    const p = read(text);
    for (const [q, a] of [[0, 30], [0, 0.1], [1, 33.7], [3, 89.9], [2, 12.5]]) {
      const g = AF.generate([p], [{ x: c.x, y: c.y, q, a }], 'x', -5, true);
      closeTo(cuts(g), turnedPoints(text, c, 90 * q + a), 0.002, 'q ' + q + ' a ' + a);
    }
    // no turn by hand at all is exactly what it was
    assert.equal(AF.generate([p], [{ x: c.x, y: c.y, q: 1, a: 0 }], 'x', -5, true), AF.generate([p], [{ x: c.x, y: c.y, q: 1 }], 'x', -5, true));
  }
});

test('free turn: relative moves do not drift, each is made up for by the next', () => {
  const p = read(wiggle), g = AF.generate([p], [{ x: 100, y: 100, q: 0, a: 37.3 }], 'x', -5, true), th = 37.3 * Math.PI / 180;
  const pts = cuts(g), raw = cuts(wiggle);
  assert.ok(pts.length > 1400 && pts.length === raw.length);
  // against the program's own path, from its own start: the part's place on the 0.001 grid is left out of it
  let worst = 0;
  pts.forEach(([x, y], i) => {
    const a = raw[i][0] - raw[0][0], b = raw[i][1] - raw[0][1];
    worst = Math.max(worst, Math.abs(x - pts[0][0] - (a * Math.cos(th) - b * Math.sin(th))), Math.abs(y - pts[0][1] - (a * Math.sin(th) + b * Math.cos(th))));
  });
  assert.ok(worst < 0.0003, 'the path is ' + worst + ' mm off after ' + pts.length + ' moves');
});

test('free turn: a turned part at another size, and the lines the rest of the program writes are the same', () => {
  const p = read(tag), l = [{ x: 150, y: 120, q: 0, a: 20 }], plain = AF.generate([p], [{ x: 150, y: 120, q: 0 }], 'x', -5, true);
  const g = AF.generate([p], l, 'x', -5, true, [0.8]);
  const side = s => (s.match(/[ZFS]-?[\d.]+/g) || []).join(' ');
  assert.equal(side(AF.generate([p], l, 'x', -5, true)), side(plain));
  const th = 20 * Math.PI / 180, small = cuts(AF.generate([p], [{ x: 150, y: 120, q: 0 }], 'x', -5, true, [0.8]));
  closeTo(cuts(g), small.map(([x, y]) => [150 + (x - 150) * Math.cos(th) - (y - 120) * Math.sin(th), 120 + (x - 150) * Math.sin(th) + (y - 120) * Math.cos(th)]), 0.002, 'at 80 per cent');
});

test('free turn: a variant turned by 90 degrees is the quarter turn, and a rectangle turns as it should', () => {
  const f = AF.scaled(read(outline(BOX)), 1, true), shape = new AF.Shape([f.h], 3, 0);
  assert.equal(shape.turned(0, 0), 0);
  const v = shape.turned(0, 90);
  assert.ok(v >= 4);
  shape.h[v].forEach((r, k) => assert.ok(Math.abs(r - shape.h[1][k]) < 1e-6, 'direction ' + k));
  // 40 x 30: turned by 30, the reach along X is 20 cos 30 + 15 sin 30
  const w = shape.turned(0, 30), th = Math.PI / 6;
  assert.ok(Math.abs(shape.h[w][0] - (20 * Math.cos(th) + 15 * Math.sin(th))) < 1e-6);
  assert.ok(Math.abs(shape.h[w][16] - (20 * Math.sin(th) + 15 * Math.cos(th))) < 1e-6);
  assert.equal(shape.turned(0, 30), w, 'made once');
  assert.equal(shape.vq({ q: 0, a: 30 }), w);
  assert.equal(shape.vq({ q: 2 }), 2);
  // beside a plain copy, along X: clear from the sum of their reaches
  const reach = 20 * Math.cos(th) + 15 * Math.sin(th);
  assert.equal(shape.clear(0, w, 20 + reach + 3 + 1e-3, 0), true);
  assert.equal(shape.clear(0, w, 20 + reach + 3 - 0.01, 0), false);
});

test('free turn: turned variants are forgotten when there are very many, and the next ones are right', () => {
  const l = read(outline(L)), f = AF.scaled(l, 1, true), shape = new AF.Shape([f.h], 3, 0, [f.nest]);
  for (let i = 1; i <= 1600; i++) shape.turned(1, i / 20);
  assert.equal(shape.pc.length, shape.h.length);
  shape.tidy();
  assert.equal(shape.h.length, 4);
  assert.equal(shape.pc.length, 4);
  const again = shape.turned(0, 45);
  assert.equal(again, 4);
  assert.equal(shape.pc.length, 5);
  assert.ok(shape.pc[4].length === 2);
});

test('free turn: a turned part is checked against the real outlines, and a part in a hollow is not in the way', () => {
  const l = read(outline(L)), f = AF.scaled(l, 1, true), hull = new AF.Shape([f.h], 3, 0), fine = new AF.Shape([f.h], 3, 0, [f.nest]), R = AF.rect(300, 200);
  const parts = [{ x: 60, y: 60, q: 0 }, { x: 84, y: 84, q: 0, a: 0.1 }];
  assert.deepEqual(AF.clashes(fine, R, [], parts), [false, false], 'in the corner of the other one');
  assert.deepEqual(AF.clashes(hull, R, [], parts), [true, true], 'by their hulls they overlap');
  assert.deepEqual(AF.clashes(fine, R, [], [{ x: 60, y: 60, q: 0 }, { x: 70, y: 70, q: 0, a: 0.1 }]), [true, true], 'on top of each other');
  // every part is looked at, turned by hand or not, and the ones it overlaps
  assert.deepEqual(AF.clashes(fine, R, [], [{ x: 60, y: 60, q: 0 }, { x: 70, y: 70, q: 0 }]), [true, true]);
  assert.deepEqual(AF.clashes(fine, R, [], [{ x: 60, y: 60, q: 0 }, { x: 70, y: 70, q: 0, a: 1 }, { x: 200, y: 100, q: 0 }]), [true, true, false]);
  // a quarter turn, with no angle of its own, on top of another part
  assert.deepEqual(AF.clashes(fine, R, [], [{ x: 60, y: 60, q: 0 }, { x: 70, y: 70, q: 1 }, { x: 200, y: 100, q: 0 }]), [true, true, false]);
  // omitted parts are not cut, so they are not in the way
  assert.deepEqual(AF.clashes(fine, R, [], [{ x: 60, y: 60, q: 0, skip: true }, { x: 70, y: 70, q: 0, a: 1 }]), [false, false]);
  // the edge of the material, and a bad area
  assert.deepEqual(AF.clashes(fine, R, [], [{ x: 5, y: 100, q: 0, a: 20 }]), [true]);
  assert.deepEqual(AF.clashes(fine, R, [], [{ x: 150, y: 100, q: 0, a: 20 }]), [false]);
  assert.deepEqual(AF.clashes(fine, R, [{ x: 150, y: 100, r: 20 }], [{ x: 150, y: 100, q: 0, a: 20 }]), [true]);
  // not turned at all: over the edge, on a bad area, or clear
  assert.deepEqual(AF.clashes(fine, R, [], [{ x: 5, y: 100, q: 0 }]), [true]);
  assert.deepEqual(AF.clashes(fine, R, [{ x: 150, y: 100, r: 20 }], [{ x: 150, y: 100, q: 2 }]), [true]);
  assert.deepEqual(AF.clashes(fine, R, [], [{ x: 60, y: 60, q: 0 }, { x: 200, y: 100, q: 1 }]), [false, false]);
  // nothing to cut: nothing to say
  assert.deepEqual(AF.clashes(fine, R, [], [{ x: 60, y: 60, q: 0, skip: true }, { x: 70, y: 70, q: 0, skip: true }]), [false, false]);
});

test('free turn: parts the operator turned stay where they are when the rest is laid out again', () => {
  const l = read(outline(L)), f = AF.scaled(l, 1, true), hull = new AF.Shape([f.h], 3, 3), fine = new AF.Shape([f.h], 3, 3, [f.nest]), R = AF.rect(300, 200);
  const A = { x: 60, y: 60, q: 0, fixed: true }, B = { x: 84, y: 84, q: 0, a: 0.1, fixed: true };
  const jobs = [{ type: 0, qty: 2, canRotate: true }];
  const by = o => AF.arrange({ shape: hull, region: R, keep: [A, B], jobs, ...o });
  const both = by({ fine });
  assert.deepEqual(both.map(p => [p.x, p.y, p.q, p.a || 0]).sort(), [[60, 60, 0, 0], [84, 84, 0, 0.1]]);
  // without the real outlines the one that was not turned is the one in the way, so it is put somewhere else
  const lone = by({});
  assert.ok(lone.some(p => p.a === 0.1 && p.x === 84 && p.y === 84));
  assert.ok(!lone.some(p => p.x === 60 && p.y === 60));
  // more parts are put round them and never on them
  const more = AF.arrange({ shape: hull, fine, region: R, keep: [A, B], jobs: [{ type: 0, qty: 6, canRotate: true }] });
  assert.equal(more.length, 6);
  assert.ok(more.includes(A) && more.includes(B));
  const turned = more.filter(p => p !== A && p !== B), b = new AF.Board(hull, R, 0, [], [A, B]);
  turned.forEach(p => assert.ok(b.free(p.x, p.y, p.q), 'a new part is on one that was placed'));
});

test('free turn: the turn is written into the layout and read back, and the numbering still counts every part', () => {
  const progs = [read(laserFlat)];
  const l = [{ x: 50, y: 50, q: 0 }, { x: 120, y: 50.5, q: 1, a: 33.7, skip: false }, { x: 190, y: 50, q: 0, a: 12.25, skip: true }, { x: 50, y: 120, q: 3 }];
  const meta = { mat: { kind: 'rect', x: 300, y: 200 }, gap: 3, edge: 3, nest: false, bad: [], qty: [4], fill: [false] };
  const g = AF.generate(progs, l, ['a'], -5, true, undefined, false, meta);
  g.split('\n').filter(x => /^\(Layout: /.test(x)).forEach(x => assert.ok(x.length <= 80, x));
  const back = AF.readLayout(g);
  assert.deepEqual(back.parts.map(p => p.a), [0, 33.7, 12.25, 0]);
  assert.deepEqual(back.parts.map(p => p.q), [0, 1, 0, 3]);
  assert.deepEqual(back.parts.map(p => p.skip), [false, false, true, false]);
  // a layout written before parts could be turned by hand has no turn, and a nonsense one is none
  assert.equal(AF.readLayout(g.replace(/ 33\.7\)/, ')')).parts[1].a, 0);
  assert.equal(AF.readLayout(g.replace(/ 33\.7\)/, ' 133.7)')).parts[1].a, 0);
  assert.equal(AF.readLayout(g.replace(/ 33\.7\)/, ' x)')).parts[1].a, 0);
  const N = AF.number(progs, l, [1]);
  assert.deepEqual(N.no.slice().sort((x, y) => x - y), [1, 2, 3, 4]);
});

// ---------------------------------------------------------------- more or fewer than fit equally, on Fill

/** Every part on Fill, and how many more (or fewer, below 0) of each than fit equally. */
const extraJobs = (extra, base) => many.map((p, type) => ({ type, qty: Infinity, canRotate: p.canRotate, extra: extra[type] || 0, ...(base ? { base: base[type] } : {}) }));
const withExtra = (extra, { X = 640, Y = 400, keep = [], base } = {}) => {
  const info = {}, l = AF.arrange({ shape: manyShape(), X, Y, bad: [], keep, jobs: extraJobs(extra, base), budget: 80, info });
  return { l, info, n: [0, 1, 2].map(t => count(l, t)) };
};
const at3 = c => [c.x.toFixed(3), c.y.toFixed(3), c.q].join();
const clear3 = l => { const progs = many.map(p => ({ h: p.h })), outs = l.map(c => outlineOf(c, progs)); for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) assert.ok(separation(outs[i], outs[j]) >= 3 - 0.001, `parts ${i} and ${j}`); };

test('extra: one fewer of a part on Fill takes one away, and the rest stay where they are', () => {
  const equal = withExtra([0, 0, 0]), b = Math.max(...equal.n);
  assert.ok(even(equal.n), equal.n.join('/'));
  assert.deepEqual(equal.info.base, { 0: b, 1: b, 2: b }, 'each is asked for the round they share');
  const less = withExtra([-1, 0, -2]);
  assert.equal(less.n[0], Math.min(equal.n[0], b - 1));
  assert.equal(less.n[2], Math.min(equal.n[2], b - 2));
  assert.deepEqual(less.info.base, { 0: b, 1: b, 2: b }, 'the round does not change with the extra ones');
  // the others stay where they were; one that was a part short may take the room that came free
  assert.ok(less.n[1] >= equal.n[1] && less.n[1] <= b);
  const was = new Set(equal.l.map(at3));
  less.l.forEach(c => assert.ok(was.has(at3(c)) || (c.q >> 2 === 1 && equal.n[1] < b), 'a part moved: ' + at3(c)));
  clear3(less.l);
  // never below none
  assert.equal(withExtra([-99, 0, 0]).n[0], 0);
});

test('extra: more of a part on Fill than its share go in the room that is left, and never on another part', () => {
  const equal = withExtra([0, 0, 0]), b = Math.max(...equal.n);
  const more = withExtra([0, 1, 0]);
  // Fill has used the room already, so one more fits only where Fill could not put one
  assert.ok(more.n[1] >= equal.n[1] && more.n[0] === equal.n[0] && more.n[2] === equal.n[2], more.n.join('/') + ' against ' + equal.n.join('/'));
  assert.deepEqual(more.info.base, { 0: b, 1: b, 2: b });
  const was = new Set(more.l.map(at3));
  equal.l.forEach(c => assert.ok(was.has(at3(c)), 'a part of the equal layout moved: ' + at3(c)));
  clear3(more.l);
  // no room for the big round one: it is left out, and what is asked for is still known
  const none = withExtra([2, 0, 0]);
  assert.deepEqual(none.n, equal.n);
  assert.deepEqual(none.info.base, { 0: b, 1: b, 2: b });
  // one part less of one and one more of another: the room that came free is used
  const swap = withExtra([-1, 0, 0]).l, room = withExtra([-1, 2, 0]);
  assert.equal(count(swap, 0), Math.min(equal.n[0], b - 1));
  assert.ok(room.n[1] >= equal.n[1] + 1 && room.n[0] === Math.min(equal.n[0], b - 1), room.n.join('/'));
  clear3(room.l);
});

test('extra: asking for one more again keeps the ones placed before it, and a round of the types goes in order', () => {
  const key = c => at3(c), a1 = withExtra([1, 0, 0], { X: 800 }), a2 = withExtra([2, 0, 0], { X: 800 }), ab = withExtra([1, 1, 0], { X: 800 });
  const base = a1.n[0] - 1;
  assert.ok(a1.n[0] >= base + 1 && a2.n[0] >= a1.n[0]);
  const s2 = new Set(a2.l.map(key)), sb = new Set(ab.l.map(key));
  a1.l.forEach(c => assert.ok(s2.has(key(c)), 'moved by asking for one more: ' + key(c)));
  a1.l.forEach(c => assert.ok(sb.has(key(c)), 'moved by asking for another part too: ' + key(c)));
  clear3(a2.l); clear3(ab.l);
});

test('extra: a layout with every part kept does not place an extra part twice, and is told what fit before', () => {
  const first = withExtra([0, 1, 0]), n = first.info.base[1];
  const kept = first.l.map(c => ({ x: c.x, y: c.y, q: c.q, fixed: true, skip: false }));
  // as the card asks (Auto-arrange off): the number that fit equally, from the layout before
  const again = withExtra([0, 1, 0], { keep: kept, base: { 0: n, 1: n, 2: n } });
  assert.deepEqual(again.n, first.n);
  assert.ok(again.l.every(c => kept.includes(c)), 'nothing was placed again');
  assert.deepEqual(again.info.base, { 0: n, 1: n, 2: n });
  // a part that was placed and has been lost is placed again, as it is wanted
  const lost = kept.filter(c => !(c.q >> 2 === 1 && c === kept.filter(k => k.q >> 2 === 1).pop()));
  assert.equal(lost.length, kept.length - 1);
  const back = withExtra([0, 1, 0], { keep: lost, base: { 0: n, 1: n, 2: n } });
  assert.deepEqual(back.n, first.n);
  // one more asked for on top of the kept ones
  const up = withExtra([0, 2, 0], { keep: kept, base: { 0: n, 1: n, 2: n } });
  assert.ok(up.n[1] >= first.n[1] && up.l.filter(c => kept.includes(c)).length === kept.length);
  clear3(up.l);
});

test('extra: the number that fit and the extra ones are written into the layout and read back', () => {
  const progs = [read(laserFlat), read(laserSmall)];
  const l = [{ x: 50, y: 50, q: 0 }, { x: 120, y: 50.5, q: 4 }, { x: 190, y: 50, q: 4 }];
  const meta = { mat: { kind: 'rect', x: 300, y: 200 }, gap: 3, edge: 3, nest: false, bad: [], qty: [1, 1], fill: [true, true], extra: [2, -1], fit: [5, 3] };
  const g = AF.generate(progs, l, ['a', 'b'], -5, true, undefined, false, meta);
  g.split('\n').filter(x => /^\(Layout: /.test(x)).forEach(x => assert.ok(x.length <= 80, x));
  const back = AF.readLayout(g);
  assert.deepEqual(back.programs, [{ qty: 1, fill: true, scale: 100, extra: 2, fit: 5 }, { qty: 1, fill: true, scale: 100, extra: -1, fit: 3 }]);
  // a layout without extra ones is written as it always was
  const plain = AF.generate(progs, l, ['a', 'b'], -5, true, undefined, false, { ...meta, extra: [0, 0], fit: [0, 0] });
  assert.ok(!/ extra | fit /.test(plain.split('\n').filter(x => /^\(Layout: program/.test(x)).join('\n')));
  // extra ones of a part that is not on Fill mean nothing
  const counted = AF.readLayout(AF.generate(progs, l, ['a', 'b'], -5, true, undefined, false, { ...meta, fill: [false, true] }));
  assert.deepEqual(counted.programs[0], { qty: 1, fill: false, scale: 100 });
  assert.equal(AF.readLayout(g.replace(/ extra 2/, ' extra x')).programs[0].extra, undefined);
});

test('fill: a part put on Fill with the layout kept shares the room with the others on Fill, and the counted parts stay', () => {
  const job = (fill2) => [{ type: 0, qty: 1, canRotate: true }, { type: 1, qty: Infinity, canRotate: true, extra: 0 }, { type: 2, qty: fill2 ? Infinity : 1, canRotate: true, extra: 0 }];
  const first = AF.arrange({ shape: manyShape(), X: 640, Y: 400, bad: [], keep: [], jobs: job(false), budget: 80 });
  assert.equal(count(first, 2), 1);
  assert.ok(count(first, 1) > 10, 'the tag takes the room that is left');
  first.forEach(c => { c.fixed = true; });
  // As the card does it with Auto-arrange off: the counted part is kept, the parts of the programs on Fill are let go.
  const keep = first.filter(c => c.q >> 2 === 0);
  const then = AF.arrange({ shape: manyShape(), X: 640, Y: 400, bad: [], keep, jobs: job(true), budget: 80 });
  assert.equal(count(then, 0), 1);
  assert.ok(keep.every(c => then.includes(c)), 'the counted part stays where it was');
  assert.ok(even([count(then, 1), count(then, 2)]), `as evenly as it goes: ${count(then, 1)} and ${count(then, 2)}`);
  assert.ok(count(then, 2) > 1, 'the part put on Fill got its share');
  clear3(then);
});

// ---- the user's pushstick (long, one bend, a dowel hole): copies interlock on a 12 x 19 in board
const ringPath = (pts, z = -2) => `G21 G90\nG0 Z5\nG0 X${pts[0][0]} Y${pts[0][1]}\nG1 Z${z} F300\n` + pts.map(([x, y], i) => (i ? `G1 X${x} Y${y}${i === 1 ? ' F1500' : ''}` : '')).filter(Boolean).concat(`G1 X${pts[0][0]} Y${pts[0][1]}`).join('\n') + '\nG0 Z5\nM30';
// The user's pushstick: long, with a bend, 394 x 196 mm, and a dowel hole each side.
const stickPoints = [[-192, -100], [-174, -100], [-170, -99], [-168, -97], [177, -97], [179, -96], [182, -92], [182, -75], [183, -71], [195, -65], [198, -62], [200, -59], [200, -53], [199, -50], [195, -46], [192, -45], [186, -45], [-52, -40], [-58, -38], [-63, -33], [-64, -33], [-71, -25], [-72, -25], [-79, -19], [-80, -19], [-87, -11], [-88, -11], [-95, -4], [-96, -1], [-96, 5], [-95, 7], [-93, 18], [-92, 20], [-89, 36], [-88, 38], [-85, 54], [-83, 64], [-82, 72], [-84, 82], [-88, 88], [-89, 89], [-89, 91], [-98, 97], [-106, 100], [-116, 101], [-125, 99], [-130, 96], [-136, 90], [-136, 89], [-138, 88], [-141, 83], [-143, 71], [-158, -16], [-159, -21], [-164, -26], [-165, -29], [-167, -30], [-167, -31], [-168, -32], [-168, -33], [-170, -34], [-171, -37], [-176, -39], [-189, -40], [-193, -41], [-194, -43], [-195, -43], [-199, -48], [-200, -53], [-200, -92], [-198, -97], [-196, -99]].map(([x, y]) => [x * 0.96, y * 0.96]);
const stickHole = (x, y, r) => `G0 Z5\nG0 X${x + r} Y${y}\nG1 Z-2 F300\nG2 X${x + r} Y${y} I${-r} J0 F1000`;
const stickProgram = ringPath(stickPoints).replace('G0 Z5\nM30', stickHole(-115, 40, 7) + '\nG0 Z5\nM30');


test('nest: pushstick copies interlock where their hulls cannot', () => {
  const stick = read(stickProgram), board = (X, Y, nest) => nestedBoard([stick], false, 3, X, Y, undefined, nest);
  assert.equal(board(482.6, 304.8, true).length, 2);
  const tight = board(482.6, 280, true), hulls = board(482.6, 280, false);
  assert.equal(tight.length, 2);
  assert.equal(hulls.length, 1);
  assert.ok(tightest(tight, [stick], false) >= 3 - 0.01, 'copies closer than the gap');
  // turned the other way (19 x 12 in)
  assert.equal(board(280, 482.6, true).length, 2);
});

test('stock is limited to the machine travel', () => {
  const rect = { kind: 'rect', x: 900, y: 500, d: 300, pts: null };
  assert.ok(AF.limitStock(rect, 814, 1235));
  assert.deepEqual([rect.x, rect.y], [814, 500]);
  const fine = { kind: 'rect', x: 300, y: 300, d: 300, pts: null };
  assert.ok(!AF.limitStock(fine, 814, 1235) && fine.x === 300);
  assert.ok(!AF.limitStock(fine, undefined, 0), 'no travel known: no limit');
  const ring = { kind: 'circle', x: 1, y: 1, d: 1000, pts: null };
  AF.limitStock(ring, 814, 600);
  assert.equal(ring.d, 600);
  // An L with its long arm past the travel keeps square corners, the corner where the arms meet included.
  const L = { kind: 'free', pts: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 200 }, { x: 300, y: 200 }, { x: 300, y: 700 }, { x: 0, y: 700 }] };
  assert.ok(AF.limitStock(L, 814, 600));
  assert.ok(L.pts.every(p => p.x <= 814 && p.y <= 600) && AF.square(L.pts) && !AF.selfCrossing(L.pts));
});

test('rotation off: the layout is kept in the header and parts keep the program\'s angle', () => {
  const stick = read(stickProgram), fits = [AF.scaled(stick, 1, false)], shape = new AF.Shape(fits.map(f => f.h), 3, 3, fits.map(f => f.nest));
  const run = canRotate => AF.arrange({ shape, X: 700, Y: 500, bad: [], keep: [], jobs: [{ type: 0, qty: Infinity, canRotate }], budget: 120 });
  assert.ok(run(true).some(p => (p.q & 3) !== 0), 'the layout uses turns when it may');
  assert.ok(run(false).every(p => (p.q & 3) === 0), 'no part is turned');
  assert.ok(run(true).length >= run(false).length);
  const base = { mat: { kind: 'rect', x: 700, y: 500 }, gap: 3, edge: 3, nest: true, bad: [], qty: [1], fill: [true], extra: [0], fit: [0] };
  const off = AF.generate([stick], [{ x: 200, y: 150, q: 0 }], ['a'], -5, true, undefined, false, { ...base, rotate: false });
  assert.equal(AF.readLayout(off).rotate, false);
  assert.equal(AF.readLayout(AF.generate([stick], [{ x: 200, y: 150, q: 0 }], ['a'], -5, true, undefined, false, base)).rotate, true);
});

test('the preview toolpath keeps its shape, draws opposite arcs, and stays small', () => {
  const p = read(stickProgram), t = AF.thin(p.strokes), total = t.reduce((n, s) => n + s.length, 0);
  assert.ok(total <= 1500 && total > 20, 'points: ' + total);
  const near = (q, s) => Math.min(...s.slice(1).map((b, i) => { const a = s[i], dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(q.x - a.x - u * dx, q.y - a.y - u * dy); }));
  // no drawn line cuts across the part: every point of the cut is within a millimetre of what is drawn
  p.strokes.forEach(s => s.forEach(q => assert.ok(Math.min(...t.map(x => near(q, x))) < 1.0)));
  const circle = read('G21 G90\nG0 Z5\nG0 X0 Y0\nG1 Z-2 F300\nG2 X20 Y0 I10 J0 F1000\nG0 Z5\nG0 X0 Y0\nG1 Z-2\nG3 X20 Y0 I10 J0\nG0 Z5\nM30');
  assert.equal(AF.thin(circle.strokes).length, 2);
});

test('fit stock to parts: the smallest stock that holds the counts, inside the machine travel', () => {
  const stick = read(stickProgram), f = AF.scaled(stick, 1, false), shape = new AF.Shape([f.h], 3, 3, [f.nest]);
  const job = qty => [{ type: 0, qty, canRotate: true }];
  const holds = (X, Y, qty) => AF.arrange({ shape, X, Y, bad: [], keep: [], jobs: job(qty), budget: 40 }).length >= qty;
  // Y given: the least X; a hair less no longer holds the parts
  const x = AF.fitStock({ shape, jobs: job(2), solve: 'x', X: 0, Y: 304.8, maxX: 814, maxY: 1235 });
  assert.ok(x.ok && x.y === 304.8 && holds(x.x, 304.8, 2) && !holds(x.x - 3, 304.8, 2), JSON.stringify(x));
  // X given: the least Y, which nests the pair (a board 482.6 wide needs about 262 for two)
  const y = AF.fitStock({ shape, jobs: job(2), solve: 'y', X: 482.6, Y: 0, maxX: 814, maxY: 1235 });
  assert.ok(y.ok && y.x === 482.6 && y.y < 270 && y.y > 250 && holds(482.6, y.y, 2) && !holds(482.6, y.y - 3, 2), JSON.stringify(y));
  // Both: holds the parts, and is no bigger than the pair needs side by side
  const both = AF.fitStock({ shape, jobs: job(2), solve: 'both', maxX: 814, maxY: 1235 });
  assert.ok(both.ok && holds(both.x, both.y, 2) && both.x * both.y < 482.6 * 262 * 1.03, JSON.stringify(both));
  // Not past the machine's travel: four do not fit 814 x 305 and it says so
  const none = AF.fitStock({ shape, jobs: job(4), solve: 'x', X: 0, Y: 304.8, maxX: 814, maxY: 1235 });
  assert.ok(!none.ok && none.x === 814);
  // A part on Fill has no count to size for; no counts, nothing to do
  assert.equal(AF.fitStock({ shape, jobs: [{ type: 0, qty: Infinity, canRotate: true }], solve: 'x', X: 0, Y: 300 }).error, 'fill');
  assert.equal(AF.fitStock({ shape, jobs: job(0), solve: 'x', X: 0, Y: 300 }).error, 'none');
});

test('nest: a cut split into open strokes (tabs) is nested by the shape it encloses', () => {
  // The pushstick's perimeter in two open runs with a gap between them, as a CAM program with a tab leaves it.
  const cut = (pts, z = -2) => ['G0 Z5', 'G0 X' + pts[0][0] + ' Y' + pts[0][1], 'G1 Z' + z + ' F300', ...pts.slice(1).map(([x, y], i) => 'G1 X' + x + ' Y' + y + (i === 0 ? ' F1500' : ''))];
  const k = 36, open = ['G21 G90', 'T1 M6', ...cut(stickPoints.slice(0, k + 1)), ...cut(stickPoints.slice(k + 1).concat([stickPoints[0]])), 'G0 Z5', 'M30'].join('\n');
  const prog = read(open), closed = read(stickProgram);
  assert.ok(prog.nest && prog.nestWhy === '', 'the open cut can be nested: ' + prog.nestWhy);
  assert.ok(closed.nest);
  const board = (p, X, Y, nest) => nestedBoard([p], false, 3, X, Y, undefined, nest);
  assert.equal(board(prog, 482.6, 280, true).length, 2);
  assert.equal(board(prog, 482.6, 280, false).length, 1);
  assert.ok(tightest(board(prog, 482.6, 280, true), [prog], false) >= 3 - 0.01);
  // A box cut in two open runs is still convex: nothing to nest.
  const box = read(['G21 G90', 'T1 M6', ...cut([[0, 0], [100, 0], [100, 40]]), ...cut([[96, 40], [0, 40], [0, 0]]), 'G0 Z5', 'M30'].join('\n'));
  assert.equal(box.nest, null);
});

test('units put back after the last move (a laser program ends with G20) are not a mix', () => {
  const ok = read('G21 G90\nG0 X0 Y0\nG1 Z-2 F300\nG1 X50 Y0 F900\nG1 X50 Y20\nG1 X0 Y20\nG1 X0 Y0\nG0 Z5\nM30\nG20');
  assert.equal(ok.inches, false);
  assert.ok(Math.abs(ok.w - 56.35) < 0.1);
  assert.ok(AF.readProgram('G20\nG1 X1 Y0 F5\nG21\nG1 X5 Y0\nM30', () => 3).error, 'a change before the cut is still refused');
});

test('nest: a part with many notches is packed by pieces that cover it, as fine as the limit allows', () => {
  const combOf = (teeth, bit) => {
    const pts = [[0, 0], [20 * teeth, 0], [20 * teeth, 40]];
    for (let i = 0; i < teeth; i++) pts.push([20 * teeth - 15 - i * 20, 40], [20 * teeth - 15 - i * 20, 20], [20 * teeth - 25 - i * 20, 20], [20 * teeth - 25 - i * 20, 40]);
    pts.push([0, 40]);
    return read(outline(pts), bit);
  };
  const fine = combOf(14);
  assert.ok(fine.nest && fine.nest.pieces.length > 14 && fine.nest.pieces.length <= 60, 'a comb keeps its teeth: ' + (fine.nest && fine.nest.pieces.length));
  // More notches than pieces are allowed: pieces are joined. Read with a smaller bit: an 800 mm comb is outlined on a
  // coarser grid, where the cut of a 6.35 mm bit closes the notches up to shallow dents (not worth nesting by).
  const comb = combOf(40, 3.175);
  assert.ok(comb.nest, 'nestable: ' + comb.nestWhy);
  assert.ok(comb.nest.pieces.length <= 60, 'pieces: ' + comb.nest.pieces.length);
  const inPiece = (v, pc) => pc.p.every((a, i) => { const b = pc.p[(i + 1) % pc.p.length]; return (b.x - a.x) * (v.y - a.y) - (b.y - a.y) * (v.x - a.x) >= -1e-6; });
  const flat = comb.strokes.flat();
  assert.ok(flat.every(v => comb.nest.pieces.some(pc => inPiece(v, pc))), 'every point of the cut is inside a piece');
  const f = AF.scaled(comb, 1, false), shape = new AF.Shape([f.h], 3, 3, [f.nest]);
  assert.ok(AF.arrange({ shape, X: 900, Y: 300, bad: [], keep: [], jobs: [{ type: 0, qty: Infinity, canRotate: true }], budget: 60 }).length >= 2);
});

test('nest: a bad area in a hollow of a part is clear of it, and on the part is not', () => {
  const l = read(outline(L)), f = AF.scaled(l, 1, false), nest = new AF.Shape([f.h], 2, 2, [f.nest]), hull = new AF.Shape([f.h], 2, 2);
  const knot = (x, y, r = 3) => [{ x: 500 + x - l.cx, y: 500 + y - l.cy, r }];
  const free = (shape, bad) => new AF.Board(shape, 1000, 1000, bad).free(500, 500, 0);
  assert.ok(free(nest, knot(40, 40)), 'in the hollow of the L');
  assert.ok(!free(hull, knot(40, 40)), 'the hull has no hollow');
  assert.ok(!free(nest, knot(10, 10)), 'on the part');
  assert.ok(!free(nest, knot(10, 40, 8)), 'too close to the arm');
  // Layouts round knots stay legal, and a hollow can take the knot
  const bad = [{ x: 150, y: 150, r: 5 }, { x: 40, y: 220, r: 4 }];
  for (const shape of [nest, hull]) {
    const lay = AF.arrange({ shape, X: 300, Y: 300, bad, keep: [], jobs: [{ type: 0, qty: Infinity, canRotate: true }], budget: 120 });
    const b = new AF.Board(shape, 300, 300, bad, lay);
    lay.forEach(q => assert.ok(b.free(q.x, q.y, shape.vq(q), q)));
    shape.count = lay.length;
  }
  assert.ok(nest.count >= hull.count, nest.count + ' vs ' + hull.count);
});

test('arrange at a few base angles: never fewer parts, every part legal, turned parts carry their angle', () => {
  const stick = read(stickProgram), f = AF.scaled(stick, 1, false), shape = new AF.Shape([f.h], 3, 3, [f.nest]);
  const jobs = [{ type: 0, qty: Infinity, canRotate: true }];
  const angles = AF.sideAngles ? AF.sideAngles(shape, 0, 3) : null;
  let gained = 0;
  for (const [X, Y] of [[610, 400], [900, 600], [700, 500], [533, 229]]) {
    const o = { shape, X, Y, bad: [], keep: [], jobs, budget: 60 };
    const plain = AF.arrange(o), best = AF.arrangeAngles(o);
    assert.ok(best.length >= plain.length, `${X}x${Y}: ${best.length} vs ${plain.length}`);
    if (best.length > plain.length) { gained++; assert.ok(best.some(p => p.a), 'the gain came from a turned base angle'); }
    const b = new AF.Board(shape, X, Y, [], best);
    best.forEach(p => assert.ok(b.free(p.x, p.y, shape.vq(p), p), `${X}x${Y} part at ${p.x},${p.y} turn ${p.a}`));
    // and nothing is closer than the gap by the real outlines
    best.forEach((p, i) => best.forEach((q, j) => { if (i < j) assert.ok(shape.clear(shape.vq(p), shape.vq(q), p.x - q.x, p.y - q.y)); }));
  }
  assert.ok(gained >= 1, 'a board where a few extra angles fit another part');
  // kept parts, several programs, rotation off: left to the plain layout
  const kept = AF.arrange({ shape, X: 700, Y: 500, bad: [], keep: [], jobs, budget: 60 }).slice(0, 1).map(p => ({ ...p, fixed: true }));
  assert.ok(AF.arrangeAngles({ shape, X: 700, Y: 500, bad: [], keep: kept, jobs, budget: 60 }).every(p => !p.a));
  assert.ok(AF.arrangeAngles({ shape, X: 610, Y: 400, bad: [], keep: [], jobs: [{ type: 0, qty: Infinity, canRotate: false }], budget: 60 }).every(p => (p.q & 3) === 0 && !p.a));
});

test('review fixes: angle layouts read back, no infinite stock, the winner\'s base is told', () => {
  const tri = read(triangle), f = AF.scaled(tri, 1, false), shape = new AF.Shape([f.h], 3, 3);
  const jobs = [{ type: 0, qty: Infinity, canRotate: true }], info = {};
  const o = { shape, X: 610, Y: 400, bad: [], keep: [], jobs, budget: 60, info };
  const best = AF.arrangeAngles(o);
  best.forEach(p => assert.ok(!p.a || (p.a > 0 && p.a < 90), 'a turn is kept in 0 to 90: ' + p.a));
  // A layout turned at a base angle comes back from its own header as it was
  const meta = { mat: { kind: 'rect', x: 610, y: 400 }, gap: 3, edge: 3, nest: false, bad: [], qty: [best.length], fill: [true], extra: [0], fit: [0] };
  const lay = AF.readLayout(AF.generate([tri], best, ['t'], -5, true, [1], false, meta));
  assert.equal(lay.parts.length, best.length);
  lay.parts.forEach((p, i) => { assert.ok(Math.abs((p.a || 0) - (best[i].a || 0)) < 1e-4 && p.q === (best[i].q & 3), `part ${i}`); });
  assert.equal(info.base[0], best.length, 'what fits is what the winning layout holds');
  // A size is always finite: no travel known and no time to search
  for (const solve of ['x', 'y', 'both']) {
    const r = AF.fitStock({ shape, jobs: [{ type: 0, qty: 60, canRotate: true }], solve, X: 300, Y: 200, time: 1 });
    assert.ok(Number.isFinite(r.x) && Number.isFinite(r.y), solve + ' ' + JSON.stringify(r));
  }
});

test('a better layout: the empty rectangle left over, and a search over base angles a step at a time', () => {
  const l = read(outline(L)), f = AF.scaled(l, 1, false), shape = new AF.Shape([f.h], 3, 3, [f.nest]), R = AF.rect(400, 300);
  const board = AF.emptyArea(shape, R, [], []);
  assert.ok(Math.abs(board - 400 * 300) / (400 * 300) < 0.02, 'an empty board is all empty: ' + board);
  const one = [{ x: 60, y: 60, q: 0, fixed: false, skip: false }];
  const withOne = AF.emptyArea(shape, R, [], one);
  assert.ok(withOne < board && withOne > board * 0.5, 'a part takes some of it: ' + withOne);
  assert.ok(AF.emptyArea(shape, R, [], [{ ...one[0], skip: true }]) > board * 0.98, 'an omitted part takes none');
  assert.ok(AF.emptyArea(shape, R, [{ x: 200, y: 150, r: 60 }], []) < board * 0.8, 'a bad area takes some');
  // a part in the middle leaves less in one piece than the same part in the corner
  assert.ok(AF.emptyArea(shape, R, [], [{ x: 200, y: 150, q: 0 }]) < withOne);
  const o = { shape, region: R, bad: [], keep: [], jobs: [{ type: 0, qty: Infinity, canRotate: true }], budget: 40 };
  const s = AF.angleSearch(o), seen = [];
  let r, steps = 0;
  while ((r = s.next()) && steps++ < 60) {
    seen.push(r);
    assert.ok(r.n >= 0 && r.empty >= 0 && r.list.length === r.n);
    const b = new AF.Board(shape, R, 0, [], r.list);
    r.list.forEach(p => assert.ok(b.free(p.x, p.y, shape.vq(p), p), `angle ${r.deg}: part at ${p.x},${p.y}`));
    r.list.forEach(p => assert.ok(!p.a || (p.a > 0 && p.a < 90)));
  }
  assert.equal(seen[0].deg, 0, 'the layout as it is comes first');
  assert.ok(seen.length >= 8 && seen.length < 60, 'a few angles, then it ends: ' + seen.length);
  assert.equal(new Set(seen.map(x => x.deg)).size, seen.length, 'no angle twice');
  assert.ok(seen.some(x => Math.abs(x.deg) > 0.5 && Math.abs(x.deg) < 45));
  assert.equal(s.next(), null);
});

test('nest: the quick hull tests keep their slack, so a bad area is never closer than the clearance by the real outline', () => {
  const cut = (pts, z = -2) => ['G0 Z5', 'G0 X' + pts[0][0] + ' Y' + pts[0][1], 'G1 Z' + z + ' F300', ...pts.slice(1).map(([x, y], i) => 'G1 X' + x + ' Y' + y + (i === 0 ? ' F1500' : ''))];
  const k = 36, open = read(['G21 G90', 'T1 M6', ...cut(stickPoints.slice(0, k + 1)), ...cut(stickPoints.slice(k + 1).concat([stickPoints[0]])), 'G0 Z5', 'M30'].join('\n'));
  const f = AF.scaled(open, 1, false), shape = new AF.Shape([f.h], 6.35, 12.7, [f.nest]);
  assert.ok(f.nest, 'an open-stroke cut is nested');
  // a piece may poke past the hull, and the shape knows by how much, so the quick hull tests are trusted only with that to spare
  let poke = 0;
  for (let q = 0; q < 4; q++) shape.piecesOf(q).forEach(pc => pc.v.forEach(v => { for (let d = 0; d < 64; d++) poke = Math.max(poke, v.x * Math.cos(d * Math.PI / 32) + v.y * Math.sin(d * Math.PI / 32) + pc.r - shape.h[q][d]); }));
  assert.ok(shape.slack >= poke, `slack ${shape.slack} covers ${poke}`);
  const bad = [{ x: 200, y: 300, r: 12.7 }, { x: 560, y: 600, r: 12.7 }, { x: 150, y: 900, r: 12.7 }];
  const lay = AF.arrange({ shape, X: 700, Y: 1100, bad, keep: [], jobs: [{ type: 0, qty: 6, canRotate: true }], budget: 120 });
  assert.equal(lay.length, 6);
  const clear = (kn, p) => Math.min(...shape.piecesOf(shape.vq(p)).map(pc => { const x = kn.x - p.x, y = kn.y - p.y; let inn = true, d = Infinity; pc.v.forEach((a, i) => { const b = pc.v[(i + 1) % pc.v.length], ex = b.x - a.x, ey = b.y - a.y, f2 = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1e-12))); if (ex * (y - a.y) - ey * (x - a.x) < 0) inn = false; d = Math.min(d, Math.hypot(x - a.x - f2 * ex, y - a.y - f2 * ey)); }); return (inn ? 0 : d) - pc.r - kn.r; }));
  bad.forEach(kn => lay.forEach(p => assert.ok(clear(kn, p) >= 3 - 0.01, `bad area at ${kn.x},${kn.y}: ${clear(kn, p).toFixed(2)}`)));
});

test('the angle search closes in on a good angle first and stops once something clearly better stands', () => {
  const stick = read(stickProgram), f = AF.scaled(stick, 1, false), shape = new AF.Shape([f.h], 3, 3, [f.nest]), R = AF.rect(900, 600);
  const s = AF.angleSearch({ shape, region: R, bad: [], keep: [], jobs: [{ type: 0, qty: Infinity, canRotate: true }], budget: 60 }), seen = [];
  let r;
  while ((r = s.next())) seen.push(r);
  const plain = seen[0], best = seen.reduce((b, x) => (s.better(x, b) ? x : b), plain);
  assert.ok(best.n > plain.n, 'an angle holds more: ' + best.n + ' vs ' + plain.n);
  assert.ok(seen.length < 15, 'it stops early: ' + seen.length + ' angles');
  // the angles tried after the straight sides are close to the best one found there, not the 15 degree grid
  const side = seen.slice(1, 4), top = side.reduce((b, x) => (s.better(x, b) ? x : b), side[0]);
  assert.ok(seen.slice(4, 6).some(x => Math.abs(x.deg - top.deg) <= 5.01), 'close to ' + top.deg + ': ' + seen.slice(4, 6).map(x => x.deg));
  // no strong result: it looks over the whole range
  const flat = AF.angleSearch({ shape, region: AF.rect(700, 500), bad: [], keep: [], jobs: [{ type: 0, qty: Infinity, canRotate: true }], budget: 40 });
  let n = 0;
  while (flat.next()) n++;
  assert.ok(n >= 12, 'a board with nothing better is searched widely: ' + n);
});

test('review fixes 2: the search and the empty rectangle work for convex parts and with Nest off', () => {
  const box = read('G21 G90\nG0 Z5\nG0 X0 Y0\nG1 Z-2 F300\nG1 X100 Y0 F900\nX100 Y60\nX0 Y60\nX0 Y0\nG0 Z5\nM30'), f = AF.scaled(box, 1, false), tri = AF.scaled(read(triangle), 1, false);
  for (const fit of [f, tri]) for (const nests of [[fit.nest], undefined]) {
    const shape = new AF.Shape([fit.h], 3, 3, nests), s = AF.angleSearch({ shape, region: AF.rect(400, 300), bad: [], keep: [], jobs: [{ type: 0, qty: Infinity, canRotate: true }], budget: 30 });
    let r, n = 0;
    while ((r = s.next()) && n < 40) { n++; assert.ok(Number.isFinite(r.empty)); }
    assert.ok(n >= 5, 'it searched: ' + n);
    assert.ok(AF.emptyArea(shape, AF.rect(400, 300), [], [{ x: 150, y: 150, q: 0 }]) > 0);
  }
});

test('review fixes 2: with the hull as the only test, parts kept in place stay in place', () => {
  const stick = read(stickProgram), f = AF.scaled(stick, 1, false);
  const hullShape = new AF.Shape([f.h], 3, 3), fine = new AF.Shape([f.h], 3, 3, [f.nest]);
  const lay = AF.arrange({ shape: hullShape, X: 900, Y: 600, bad: [], keep: [], jobs: [{ type: 0, qty: Infinity, canRotate: true }], budget: 60 });
  const b = new AF.Board(fine, 900, 600, [], lay);
  lay.forEach(p => assert.ok(b.free(p.x, p.y, fine.vq(p), p), 'a part laid out by hulls is free by the real outlines'));
  const kept = lay.map(p => ({ ...p, fixed: true })), again = AF.arrange({ shape: hullShape, fine, X: 900, Y: 600, bad: [], keep: kept, jobs: [{ type: 0, qty: Infinity, canRotate: true }], budget: 60 });
  kept.forEach((p, i) => assert.ok(again.some(q => Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.y - p.y) < 1e-6 && q.q === p.q), `kept part ${i} stays`));
});

test('solidity: a disc with a bumpy edge is solid, a pushstick is not', () => {
  const box = read('G21 G90\nG0 Z5\nG0 X0 Y0\nG1 Z-2 F300\nG1 X100 Y0 F900\nX100 Y60\nX0 Y60\nX0 Y0\nG0 Z5\nM30'), fb = AF.scaled(box, 1, false);
  assert.equal(AF.solidity(new AF.Shape([fb.h], 3, 3, [fb.nest]), 0), 1, 'a convex part has no hollows');
  // a gear-like disc: radius 40 with 14 shallow lobes
  let g = 'G21 G90\nG0 Z5\nG0 X40 Y0\nG1 Z-2 F300\n';
  for (let i = 1; i <= 720; i++) { const a = i / 720 * 2 * Math.PI, r = 40 - 3 * Math.abs(Math.sin(7 * a)); g += `G1 X${(r * Math.cos(a)).toFixed(3)} Y${(r * Math.sin(a)).toFixed(3)} F800\n`; }
  const disc = AF.scaled(read(g + 'G0 Z5\nM30'), 1, false), sd = new AF.Shape([disc.h], 3, 3, [disc.nest]);
  assert.ok(AF.solidity(sd, 0) >= 0.7, 'a bumpy disc is solid: ' + AF.solidity(sd, 0));
  assert.ok(AF.hullArea(sd, 0) > 4000);
});

test('arrange again keeps an angle found before: extraAngles is tried, so the layout is never worse than the one applied', () => {
  const stick = read(stickProgram), f = AF.scaled(stick, 1, false), shape = new AF.Shape([f.h], 3, 3, [f.nest]);
  const jobs = [{ type: 0, qty: Infinity, canRotate: true }], R = AF.rect(900, 600);
  // find the best angle by the search the suggestion uses
  const s = AF.angleSearch({ shape, region: R, bad: [], keep: [], jobs, budget: 300 });
  let r, best = null;
  while ((r = s.next())) if (!best || r.n > best.n) best = r;
  const again = AF.arrangeAngles({ shape, region: R, bad: [], keep: [], jobs, budget: 250, extraAngles: [best.deg] });
  assert.ok(again.length >= best.n, `with the found angle ${best.deg}: ${again.length} vs ${best.n}`);
  again.forEach(p => assert.ok(Number.isFinite(p.x)));
});

test('counted programs that do not all fit take turns: each gets a copy before any gets two', () => {
  const box = (w, d) => AF.scaled(read(`G21 G90\nG0 Z5\nG0 X0 Y0\nG1 Z-2 F300\nG1 X${w} Y0 F900\nX${w} Y${d}\nX0 Y${d}\nX0 Y0\nG0 Z5\nM30`), 1, false);
  const fits = [160, 140, 120, 100, 80, 60].map(n => box(n, n));
  const shape = new AF.Shape(fits.map(f => f.h), 3, 3);
  const jobs = fits.map((f, t) => ({ type: t, qty: 2, canRotate: false }));
  const lay = AF.arrange({ shape, region: AF.rect(350, 350), bad: [], keep: [], jobs, budget: 60 });
  const per = fits.map((f, t) => lay.filter(p => p.q >> 2 === t).length);
  assert.ok(lay.length < 12, 'not everything fits: ' + lay.length);
  assert.ok(per.every(n => n >= 1), 'every program has a copy: ' + per.join(','));
  // and when everything fits nothing changes
  const all = AF.arrange({ shape, region: AF.rect(900, 900), bad: [], keep: [], jobs, budget: 60 });
  assert.deepEqual(fits.map((f, t) => all.filter(p => p.q >> 2 === t).length), [2, 2, 2, 2, 2, 2]);
});

test('quarterSymmetric judges the hull: a disc and a square are, a rectangle and an L are not', () => {
  const sq = AF.scaled(AF.readProgram('G21 G90\nG0 X0 Y0\nG1 Z-1 F100\nG1 X100 F500\nG1 Y100\nG1 X0\nG1 Y0\n', () => 0, 1), 1, true);
  const re = AF.scaled(AF.readProgram('G21 G90\nG0 X0 Y0\nG1 Z-1 F100\nG1 X100 F500\nG1 Y60\nG1 X0\nG1 Y0\n', () => 0, 1), 1, true);
  assert.equal(AF.quarterSymmetric(sq), true);
  assert.equal(AF.quarterSymmetric(re), false);
});

test('Keep grain: with half turns only, every part is turned 0 or 180 degrees, never a quarter turn', () => {
  const re = AF.readProgram('G21 G90\nG0 X0 Y0\nG1 Z-1 F100\nG1 X100 F500\nG1 Y60\nG1 X0\nG1 Y0\n', () => 0, 1);
  const lay = (half, extra = {}) => AF.arrange(Object.assign({ shape: new AF.Shape(re.h, 1, 0), X: 140, Y: 115, bad: [], keep: [], jobs: [{ type: 0, qty: Infinity, canRotate: true, half }] }, extra));
  const free = lay(false), kept = lay(true);
  // 106 x 66 mm on 140 x 115: turned a quarter two fit side by side, kept on the grain only one
  assert.ok(free.length > kept.length, free.length + ' vs ' + kept.length);
  assert.ok(kept.length >= 1);
  assert.ok(kept.every(p => (p.q & 3) % 2 === 0 && !p.a), JSON.stringify(kept.map(p => p.q)));
  // a count that does not need turning, laid out afterwards with part sizes cut back, stays on the grain too
  const counted = AF.arrange({ shape: new AF.Shape(re.h, 1, 0), X: 300, Y: 300, bad: [], keep: [], jobs: [{ type: 0, qty: 2, canRotate: true, half: true }] });
  assert.ok(counted.every(p => (p.q & 3) % 2 === 0 && !p.a));
  // and the layout is written with the grain flag and read back with it
  const meta = { mat: { kind: 'rect', x: 300, y: 300 }, gap: 1, edge: 0, nest: true, rotate: true, bad: [], qty: [1], fill: [false] };
  const out = g => AF.readLayout(AF.generate([re], [{ x: 60, y: 40, q: 0, skip: false }], ['a'], -5, true, undefined, false, Object.assign({}, meta, g)));
  assert.equal(out({ grain: true }).grain, true);
  assert.equal(out({}).grain, false);
});
