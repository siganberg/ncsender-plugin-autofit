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
