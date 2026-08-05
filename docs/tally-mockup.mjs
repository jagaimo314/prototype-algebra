// Emits docs/tally-mockup.svg — a still of the conveyor board with the wall and
// the tally in it, drawn against the same constants the components use.
//
// The moment shown: the run is over (both machines spent), the row has reached
// the wall, and the output is discharging through the pipe. 15 units — 11 in the
// tally, 1 crossing, 3 still on the deck.
import { writeFileSync } from 'node:fs';

// ------------------------------------------------------------------ palette
const P = {
  table: '#6f5133', tableLight: '#83603d', tableDark: '#543c24', tableEdge: '#3f2c19',
  sheet: '#f4f1e8', sheetEdge: '#e0dbc9', line: '#1a1a1a',
  carrier: '#1a1a1a', tileStroke: '#2c3e50',
  stock: '#f4f1e8', stockEdge: '#e0dbc9',
};

// ------------------------------------------------------------------ constants
const BOARD = { width: 1280, height: 800 };
const SHEET = { x: 92, y: 40, width: 992, height: 528, margin: 32, topMargin: 48 };
const GRID_UNIT = 32, GRID_MAJOR = 5;

const NOMINAL = 128, RUN_SIZE = 96, PORT_Y = 64;
// One box, one size — the unit grew to the crate rather than the crate shrinking
// to the unit, so the machine mouths are untouched: PORT_HEIGHT was always cut
// to Crate.HEIGHT and Crate.HEIGHT has not moved.
const CRATE = { W: 32, H: 32, INSET: 5 };
const PORT_HEIGHT = (CRATE.H * NOMINAL) / RUN_SIZE;      // 42.67
const OUTER_R = 22, BARREL_R = 16, BAND = 6;
const BELT_DEPTH = OUTER_R * 2;
const RUN_BASE = PORT_Y + ((CRATE.H / 2 + BELT_DEPTH) * NOMINAL) / RUN_SIZE;  // 144
const RUN_HEIGHT = (RUN_BASE * RUN_SIZE) / NOMINAL;      // 108
const UNIT = CRATE.H;

const BELT = { x: 40, deckY: 288, pitch: RUN_SIZE, cells: 7 };
const MACHINE_TOP = BELT.deckY - CRATE.H / 2 - (PORT_Y * RUN_SIZE) / NOMINAL;  // 224

const DRAW = { left: SHEET.margin, right: SHEET.width - SHEET.margin, top: SHEET.topMargin, bottom: SHEET.height - SHEET.margin };

// the wall
const TALLY = { x: 768 };
const BORE_TOP = BELT.deckY - CRATE.H;          // 264
const BORE_BOTTOM = BELT.deckY;                 // 288
// The pipe reaches back to the axis of the barrel feeding it, and the same
// distance the other way because an equals sign has to be symmetric.
const LAST_AXIS = BELT.x + (BELT.cells * BELT.pitch + OUTER_R * 2) - OUTER_R;  // 734
const PIPE_REACH = TALLY.x - LAST_AXIS;         // 34

// the scale — every number here matches components/Tally.js
const PER_COURSE = 5;
const PLATE = { lip: 5, thickness: 6 };
const POST = { width: 14, min: 20 };
const FOOT = { width: 64, thickness: 6 };

const TALLY_DEPTH = DRAW.bottom - BELT.deckY;   // 208
const TALLY_WIDTH = DRAW.right - TALLY.x;       // 192
const PLATE_W = PER_COURSE * UNIT;              // 160
const DECK_X = TALLY.x + Math.round((TALLY_WIDTH - (PLATE_W + PLATE.lip * 2)) / 2) + PLATE.lip;
const PLATE_CX = DECK_X + PLATE_W / 2;
const FOOT_Y = BELT.deckY + TALLY_DEPTH - FOOT.thickness;
// The ceiling is the paper: the mechanism takes the bottom of the column and
// what is left over divides into whole boxes.
const DROPS = Math.floor((TALLY_DEPTH - (PLATE.thickness + POST.min + FOOT.thickness)) / UNIT);

const cellX = (c) => BELT.x + OUTER_R + (c + 0.5) * BELT.pitch;
const stationX = (c) => Math.round(cellX(c) - RUN_SIZE / 2);

const out = [];
const push = (s) => out.push(s);
const n = (v) => Number(v.toFixed(2));

// ------------------------------------------------------------------ the table
push(`<rect width="${BOARD.width}" height="${BOARD.height}" fill="${P.table}"/>`);

let seed = 20260731;
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
push(`<g opacity="0.5">`);
for (let x = -40; x < BOARD.width + 40; ) {
  const w = 2 + rnd() * 7;
  const light = rnd() > 0.55;
  push(`<path d="M${n(x)},0 L${n(x + w)},0 L${n(x + w + 7)},${BOARD.height} L${n(x + 7)},${BOARD.height} Z" fill="${light ? P.tableLight : P.tableDark}" opacity="${n(0.18 + rnd() * 0.22)}"/>`);
  x += w + 9 + rnd() * 18;
}
push(`</g>`);

// ------------------------------------------------------------------ tray cards
const CARD = { y: 596, w: 168, h: 168, gap: 32 };
const cardCount = 3;
const trayWidth = cardCount * CARD.w + (cardCount - 1) * CARD.gap;
const trayX = SHEET.x + SHEET.width / 2 - trayWidth / 2;
for (let i = 0; i < cardCount; i++) {
  const x = trayX + i * (CARD.w + CARD.gap);
  push(`<rect x="${x + 3}" y="${CARD.y + 3}" width="${CARD.w}" height="${CARD.h}" rx="2" fill="#000" opacity="0.3"/>`);
  push(`<rect x="${x}" y="${CARD.y}" width="${CARD.w}" height="${CARD.h}" rx="2" fill="${P.stock}" stroke="${P.stockEdge}" stroke-width="1.5"/>`);
}

// ------------------------------------------------------------------ the sheet
push(`<g transform="translate(${SHEET.x},${SHEET.y})">`);
push(`<rect width="${SHEET.width}" height="${SHEET.height}" fill="${P.sheet}"/>`);

// stepped edge falloff
const STEPS = 14, DEPTH = 120;
for (let i = 0; i < STEPS; i++) {
  const w = DEPTH / STEPS;
  const inset = w * i + w / 2; // stroke is centred on the path: keep it on the paper
  push(`<rect x="${n(inset)}" y="${n(inset)}" width="${n(SHEET.width - inset * 2)}" height="${n(SHEET.height - inset * 2)}" fill="none" stroke="${P.sheetEdge}" stroke-width="${n(w)}" opacity="${n(0.10 - (i / STEPS) * 0.085)}"/>`);
}

// ruled border with zone ticks
const B = 10;
push(`<rect x="${B}" y="${B}" width="${SHEET.width - B * 2}" height="${SHEET.height - B * 2}" fill="none" stroke="${P.line}" stroke-width="1.3" opacity="0.55"/>`);
const ticks = [];
for (let x = B + 116; x < SHEET.width - B; x += 116) {
  ticks.push(`M${x},${B} v5`, `M${x},${SHEET.height - B} v-5`);
}
for (let y = B + 116; y < SHEET.height - B; y += 116) {
  ticks.push(`M${B},${y} h5`, `M${SHEET.width - B},${y} h-5`);
}
push(`<path d="${ticks.join(' ')}" stroke="${P.line}" stroke-width="1.1" opacity="0.55" fill="none"/>`);

// grid dots
const dots = [];
let col = 0;
for (let x = DRAW.left; x <= DRAW.right + 0.1; x += GRID_UNIT, col++) {
  let row = 0;
  for (let y = DRAW.top; y <= DRAW.bottom + 0.1; y += GRID_UNIT, row++) {
    const major = col % GRID_MAJOR === 0 && row % GRID_MAJOR === 0;
    dots.push(`<circle cx="${x}" cy="${y}" r="${major ? 1.7 : 1.1}" fill="${P.line}" opacity="${major ? 0.26 : 0.17}"/>`);
  }
}
push(dots.join(''));

// legend: the only text on the sheet
// The swatch is the tile, so it grew with it — Legend.SWATCH_SIZE is read off
// UnitTile now rather than being a literal that happened to agree.
push(`<rect x="${DRAW.left}" y="8" width="${UNIT}" height="${UNIT}" fill="${P.carrier}" stroke="${P.tileStroke}" stroke-width="2"/>`);
push(`<text x="${DRAW.left + UNIT + 8}" y="${8 + UNIT / 2 + 7}" font-family="Arial, Helvetica, sans-serif" font-size="20" fill="${P.line}">= 1</text>`);

// --------------------------------------------------------------- the conveyor
function belt(x, cells) {
  const g = [`<g transform="translate(${x},${BELT.deckY})">`];
  const tail = OUTER_R, span = cells * BELT.pitch, head = tail + span, axis = OUTER_R;
  const total = span + OUTER_R * 2;

  // stringer
  g.push(`<rect x="${tail}" y="${axis + 4}" width="${span}" height="10" fill="${P.sheet}" stroke="${P.line}" stroke-width="1.3"/>`);
  // barrel axis, dash-dot
  g.push(`<path d="M0,${axis} H${total}" stroke="${P.line}" stroke-width="0.9" opacity="0.55" stroke-dasharray="14 4 2 4"/>`);
  // carrying idlers
  for (let i = 0; i < cells; i++) {
    g.push(`<circle cx="${tail + (i + 0.5) * BELT.pitch}" cy="${BAND + 6}" r="6" fill="${P.sheet}" stroke="${P.line}" stroke-width="1.3"/>`);
  }
  // return rollers on hairline hangers
  const rollers = Math.max(1, Math.round(cells / 3));
  const returnY = axis + OUTER_R + 7;
  for (let i = 0; i < rollers; i++) {
    const rx = tail + (span * (i + 0.5)) / rollers;
    g.push(`<path d="M${n(rx)},${axis + 14} V${returnY}" stroke="${P.line}" stroke-width="0.9" opacity="0.8"/>`);
    g.push(`<circle cx="${n(rx)}" cy="${returnY}" r="7" fill="${P.sheet}" stroke="${P.line}" stroke-width="1.3"/>`);
  }
  // the chain: a true ring, so the frame shows through the loop
  const stadium = (r) => `M${tail},${axis - r} H${head} A${r},${r} 0 0 1 ${head},${axis + r} H${tail} A${r},${r} 0 0 1 ${tail},${axis - r} Z`;
  g.push(`<path d="${stadium(OUTER_R)} ${stadium(BARREL_R)}" fill="${P.sheet}" fill-rule="evenodd"/>`);
  g.push(`<path d="${stadium(OUTER_R)}" fill="none" stroke="${P.line}" stroke-width="2.2"/>`);
  g.push(`<path d="${stadium(BARREL_R)}" fill="none" stroke="${P.line}" stroke-width="2.2"/>`);
  // flights, one at every cell boundary
  const flights = [];
  for (let i = 0; i <= cells; i++) flights.push(`M${tail + i * BELT.pitch},${BAND} V-20`);
  g.push(`<path d="${flights.join(' ')}" stroke="${P.line}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`);
  // barrels
  for (const bx of [tail, head]) {
    g.push(`<circle cx="${bx}" cy="${axis}" r="11" fill="none" stroke="${P.line}" stroke-width="0.9" opacity="0.8"/>`);
    g.push(`<circle cx="${bx}" cy="${axis}" r="5" fill="${P.sheet}" stroke="${P.line}" stroke-width="1.3"/>`);
  }
  // rotation arrow, on the tail barrel
  const ar = 10, a0 = -2.2, a1 = 1.1;
  const ax0 = tail + ar * Math.cos(a0), ay0 = axis + ar * Math.sin(a0);
  const ax1 = tail + ar * Math.cos(a1), ay1 = axis + ar * Math.sin(a1);
  g.push(`<path d="M${n(ax0)},${n(ay0)} A${ar},${ar} 0 1 1 ${n(ax1)},${n(ay1)}" fill="none" stroke="${P.line}" stroke-width="1.3"/>`);
  g.push(`<path d="M${n(ax1 - 5)},${n(ay1 - 2)} L${n(ax1)},${n(ay1 + 5)} L${n(ax1 + 4)},${n(ay1 - 3)} Z" fill="${P.line}"/>`);

  g.push(`</g>`);
  return g.join('');
}

// The run is broken where a machine stands and nowhere else: machines in cells
// 1 and 3, station 5 open, so three segments.
push(`<g>`);
push(belt(BELT.x + 0 * BELT.pitch, 1));
push(belt(BELT.x + 2 * BELT.pitch, 1));
push(belt(BELT.x + 4 * BELT.pitch, 3));
push(`</g>`);

// ---------------------------------------------------------------- machines
let hatchId = 0;
function machine({ x, y, mounted, operator = null, operand = 0 }) {
  const s = RUN_SIZE / NOMINAL;
  const bodyH = mounted ? RUN_BASE - 28 : 64;
  const id = `hatch${hatchId++}`;
  const g = [`<g transform="translate(${x},${y}) scale(${s})">`];

  // inlet and outlet stubs with their flanges
  const py = PORT_Y - PORT_HEIGHT / 2;
  g.push(`<g fill="${P.sheet}" stroke="${P.line}" stroke-width="1.4">`);
  g.push(`<rect x="4" y="${n(py)}" width="24" height="${n(PORT_HEIGHT)}"/>`);
  g.push(`<rect x="100" y="${n(py)}" width="24" height="${n(PORT_HEIGHT)}"/>`);
  g.push(`</g>`);
  g.push(`<path d="M6,${n(py - 4)} V${n(py + PORT_HEIGHT + 4)} M122,${n(py - 4)} V${n(py + PORT_HEIGHT + 4)}" stroke="${P.line}" stroke-width="1.4"/>`);

  if (!mounted) {
    g.push(`<path d="M36,92 V112 M44,92 V112 M84,92 V112 M92,92 V112" stroke="${P.line}" stroke-width="1.4"/>`);
    g.push(`<rect x="30" y="112" width="20" height="5" fill="${P.sheet}" stroke="${P.line}" stroke-width="1.4"/>`);
    g.push(`<rect x="78" y="112" width="20" height="5" fill="${P.sheet}" stroke="${P.line}" stroke-width="1.4"/>`);
  }

  // hopper
  g.push(`<path d="M48,6 L80,6 L80,12 L88,28 L40,28 L48,12 Z" fill="${P.sheet}" stroke="${P.line}" stroke-width="2.2" stroke-linejoin="round"/>`);
  // body, with 45° hatching down its left edge
  g.push(`<rect x="28" y="28" width="72" height="${n(bodyH)}" rx="3" fill="${P.sheet}"/>`);
  // 45° hatching, clipped to the 15-wide band down the body's left edge.
  // Clipped by arithmetic rather than a clipPath so the drawing carries no
  // dependency on how a viewer resolves a clip inside a scaled group.
  const lines = [];
  for (let hx = 28 - bodyH; hx <= 28 + 15; hx += 10) {
    const t0 = Math.max(0, 28 - hx);
    const t1 = Math.min(bodyH, 43 - hx);
    if (t1 <= t0) continue;
    lines.push(`M${n(hx + t0)},${n(28 + t0)} L${n(hx + t1)},${n(28 + t1)}`);
  }
  g.push(`<path d="${lines.join(' ')}" stroke="${P.line}" stroke-width="0.9" opacity="0.5" fill="none"/>`);
  g.push(`<rect x="28" y="28" width="72" height="${n(bodyH)}" rx="3" fill="none" stroke="${P.line}" stroke-width="2.2"/>`);
  // operator plate — blank on a spent machine
  g.push(`<rect x="44" y="44" width="37" height="28" rx="2" fill="${P.sheet}" stroke="${P.line}" stroke-width="1.4"/>`);
  g.push(`</g>`);

  if (operator) {
    g.push(`<text x="${n(x + 62.5 * s)}" y="${n(y + 58 * s + 7)}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="19" fill="${P.line}">${operator}</text>`);
  }
  // the operand: what the machine is holding, in hollow boxes above the hopper
  if (operand) {
    const BOX = 12, GAP = 3;
    const w = operand * BOX + (operand - 1) * GAP;
    const cx = x + 64 * s, base = y + 6 * s - 4;
    for (let i = 0; i < operand; i++) {
      g.push(`<rect x="${n(cx - w / 2 + i * (BOX + GAP))}" y="${n(base - BOX)}" width="${BOX}" height="${BOX}" fill="none" stroke="${P.line}" stroke-width="1.4"/>`);
    }
  }
  return g.join('');
}

// ---------------------------------------------------------------- the station
function dropzone(x, y, w, h, portY) {
  const I = 9;
  const g = [];
  g.push(`<rect x="${x + I}" y="${y + I}" width="${w - I * 2}" height="${h - I}" fill="${P.line}" opacity="0.05"/>`);
  // three sides — the bottom edge is left open, because everything below it is
  // inside the belt and a closed box would read as buried in the run
  g.push(`<path d="M${x + I},${y + h} V${y + I} H${x + w - I} V${y + h}" fill="none" stroke="${P.line}" stroke-width="2" opacity="0.62" stroke-dasharray="9 5"/>`);
  g.push(`<path d="M${x + I - 9},${y + portY} h9 M${x + w - I},${y + portY} h9" stroke="${P.line}" stroke-width="2" opacity="0.62"/>`);
  return g.join('');
}

push(`<g>`);
push(dropzone(stationX(5), MACHINE_TOP, RUN_SIZE, BELT.deckY - MACHINE_TOP, (PORT_Y * RUN_SIZE) / NOMINAL));
push(machine({ x: stationX(1), y: MACHINE_TOP, mounted: true }));
push(machine({ x: stationX(3), y: MACHINE_TOP, mounted: true }));
push(`</g>`);

// ------------------------------------------------------------------ the wall
const unit = (x, baseY) =>
  `<rect x="${n(x)}" y="${n(baseY - UNIT)}" width="${UNIT}" height="${UNIT}" fill="${P.carrier}" stroke="${P.tileStroke}" stroke-width="2"/>`;

// the zone rule, broken at the bore
push(`<path d="M${TALLY.x},${DRAW.top} V${BORE_TOP} M${TALLY.x},${BORE_BOTTOM} V${DRAW.bottom}" stroke="${P.line}" stroke-width="1.3" opacity="0.55"/>`);
// the pipe: two strokes and nothing else. The lower one is the deck datum
// continued through the wall; the upper one is a crate's clearance above it.
const PIPE_WEIGHT = Number(process.argv[3] ?? 2.2);
push(`<path d="M${TALLY.x - PIPE_REACH},${BORE_TOP} h${PIPE_REACH * 2} M${TALLY.x - PIPE_REACH},${BORE_BOTTOM} h${PIPE_REACH * 2}" stroke="${P.line}" stroke-width="${PIPE_WEIGHT}" fill="none"/>`);

// ------------------------------------------------------------------ the cargo
// Three still on the deck — exactly filling the last cell — and one crossing.
for (let i = 0; i < 3; i++) push(unit(cellX(6) - (3 * UNIT) / 2 + i * UNIT, BELT.deckY));
push(unit(TALLY.x - UNIT / 2, BELT.deckY));

// ------------------------------------------------------------------ the scale
// Eleven boxes: two full courses under the fill line, one standing on it — so
// the plate has taken two drops and its edge sits on the second major tick.
const stacked = 11;
const drops = Math.min(DROPS, Math.floor((stacked - 1) / PER_COURSE));
const plateTop = BELT.deckY + drops * UNIT;

// The post, shortening as the plate descends. No spring and no ram: those are
// mechanisms, and the sheet already asks the reader to take in a conveyor, two
// machines and a lever. This is the distance between the plate and its base.
const postTop = plateTop + PLATE.thickness;
const postX = PLATE_CX - POST.width / 2;
const postH = FOOT_Y - postTop;
push(`<rect x="${postX}" y="${postTop}" width="${POST.width}" height="${n(postH)}" fill="${P.sheet}" stroke="${P.line}" stroke-width="2.2"/>`);
const postHatch = [];
for (let d = -postH; d <= POST.width; d += 10) {
  const t0 = Math.max(0, -d), t1 = Math.min(postH, POST.width - d);
  if (t1 > t0) postHatch.push(`M${n(postX + d + t0)},${n(postTop + t0)} L${n(postX + d + t1)},${n(postTop + t1)}`);
}
push(`<path d="${postHatch.join(' ')}" stroke="${P.line}" stroke-width="0.9" opacity="0.5" fill="none"/>`);
push(`<rect x="${PLATE_CX - FOOT.width / 2}" y="${FOOT_Y}" width="${FOOT.width}" height="${FOOT.thickness}" fill="${P.sheet}" stroke="${P.line}" stroke-width="2.2"/>`);

// the plate
push(`<rect x="${DECK_X - PLATE.lip}" y="${plateTop}" width="${PLATE_W + PLATE.lip * 2}" height="${PLATE.thickness}" fill="${P.sheet}" stroke="${P.line}" stroke-width="2.2"/>`);

// what is standing on it — courses fill upward from the plate, the newest always
// at the fill line, which is the deck and never moves
for (let i = 0; i < stacked; i++) {
  const course = Math.floor(i / PER_COURSE);
  const slot = i % PER_COURSE;
  push(unit(DECK_X + slot * UNIT, plateTop - course * UNIT));
}

// ------------------------------------------------------------------ the lever
const LEVER = { x: 70, y: 470 };
const pivotY = LEVER.y - 9 - 16;
const qr = 54;
const qx0 = LEVER.x + qr * Math.sin(-0.44), qy0 = pivotY - qr * Math.cos(-0.44);
const qx1 = LEVER.x + qr * Math.sin(0.44), qy1 = pivotY - qr * Math.cos(0.44);
push(`<path d="M${n(qx0)},${n(qy0)} A${qr},${qr} 0 0 1 ${n(qx1)},${n(qy1)}" fill="none" stroke="${P.line}" stroke-width="0.9" opacity="0.8"/>`);
for (const t of [-0.44, 0.44]) {
  const x0 = LEVER.x + 49 * Math.sin(t), y0 = pivotY - 49 * Math.cos(t);
  const x1 = LEVER.x + 59 * Math.sin(t), y1 = pivotY - 59 * Math.cos(t);
  push(`<path d="M${n(x0)},${n(y0)} L${n(x1)},${n(y1)}" stroke="${P.line}" stroke-width="1.3"/>`);
}
const thrown = 0.44;
const hx = LEVER.x + 42 * Math.sin(thrown), hy = pivotY - 42 * Math.cos(thrown);
push(`<path d="M${LEVER.x},${pivotY} L${n(hx)},${n(hy)}" stroke="${P.line}" stroke-width="2.2" stroke-linecap="round"/>`);
push(`<circle cx="${n(hx)}" cy="${n(hy)}" r="6" fill="${P.sheet}" stroke="${P.line}" stroke-width="2.2"/>`);
push(`<circle cx="${LEVER.x}" cy="${pivotY}" r="5" fill="${P.sheet}" stroke="${P.line}" stroke-width="2.2"/>`);
push(`<circle cx="${LEVER.x}" cy="${pivotY}" r="2" fill="${P.line}"/>`);
push(`<rect x="${LEVER.x - 23}" y="${LEVER.y - 9}" width="46" height="9" fill="${P.sheet}" stroke="${P.line}" stroke-width="2.2"/>`);

push(`</g>`); // sheet

// a machine still on its card, in tray coordinates (board space)
const trayCardX = trayX + 2 * (CARD.w + CARD.gap);
// A tray machine is square — RUN_HEIGHT is the mounted variant's box, not this one.
push(machine({ x: trayCardX + (CARD.w - RUN_SIZE) / 2, y: CARD.y + (CARD.h - RUN_SIZE) / 2, mounted: false, operator: '×2', operand: 2 }));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOARD.width} ${BOARD.height}" width="${BOARD.width}" height="${BOARD.height}">
${out.join('\n')}
</svg>
`;

writeFileSync(process.argv[2], svg);
console.log('wrote', process.argv[2], svg.length, 'bytes');
