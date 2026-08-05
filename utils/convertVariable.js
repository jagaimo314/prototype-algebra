import { UnitTile } from '../components/UnitTile.js';
import { tween } from './animate.js';

// **An unknown opening into what it is worth.**
//
// The legend states the claim once — this is the claim being *spent* on a
// particular carrier. A variable is pulsed, gives back the collection the legend
// says it stands for, and goes: the row standing there is not a replacement for
// the crate, it is the same value written the other way, which is the whole of
// what the animation has to say.
//
// It joins a `VariableTile` to a `VariableLegend` and neither knows about the
// other, so a legend can be drawn, or pulsed, or read, without any of this. And
// because the legend is spent rather than repeated, the **second** conversion
// against the same legend skips its half entirely: the claim has already been
// made, and making it again would say the two unknowns were argued for
// separately.
export const CONVERT = {
  // The rest between the two statements. Nothing moves while the legend's claim
  // lands; a crate that started opening straight away would read as a
  // consequence of the packing rather than as the same claim made again
  // somewhere else.
  beatMs: 700,

  // The crate about to give something up.
  pulse: { scale: 1.25, upMs: 200, holdMs: 120, downMs: 220 },

  // The rise is straight up and shared by every unit — that is what makes it
  // read as one burst rather than as several departures. Only the arc after it
  // fans out.
  burst: { rise: 20, riseMs: 220, arcMs: 560, apex: 30, rowGap: 40 },

  // What is left once the crate has been spent.
  spent: { holdMs: 200, fadeMs: 420 },
};

// Returns the units it produced. **The caller owns them** — they are left
// standing on the tile's own parent, which is what makes the result a value on
// the board rather than something this function is still holding.
export async function convertVariable(tile, legend, { count = legend?.unitCount } = {}) {
  const units = count ?? 1;

  if (legend && !legend.hasCompacted) {
    await legend.pulse();
    await legend.compact();
    await wait(CONVERT.beatMs);
  }

  // Read before anything moves: swapping the pivot below changes x and y without
  // moving the drawing, so a centre taken afterwards would still be right — but
  // taking it first means the burst is measured against where the crate was
  // standing when it was asked, which is the thing that must not drift.
  const centre = centreOf(tile);

  await pulse(tile);
  const burst = await burstFrom(tile, centre, units);

  await wait(CONVERT.spent.holdMs);
  await tween(tile, { alpha: 0 }, CONVERT.spent.fadeMs);

  return burst;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// A `Tile` hangs from its top-left, so its centre is half a tile in on both axes
// — the square case, which is every carrier. (`MachineTile` is the one tile that
// is taller than it is wide, and it is not something that converts.)
function centreOf(tile) {
  return {
    x: tile.x - tile.pivot.x + tile.unitSize / 2,
    y: tile.y - tile.pivot.y + tile.unitSize / 2,
  };
}

// Scale grows a container about its **pivot**, and a tile's pivot is its
// top-left corner, so a pulse left alone would swell down and to the right out
// of the corner instead of breathing about the middle. The swap moves the pivot
// to the centre and puts the same number back into the position, which leaves
// the drawing exactly where it was; it is undone afterwards so the tile goes
// back to the top-left origin every other coordinate on the board assumes.
async function pulse(tile) {
  const { scale, upMs, holdMs, downMs } = CONVERT.pulse;
  const half = tile.unitSize / 2;

  const pivoted = tile.pivot.x !== half || tile.pivot.y !== half;
  if (pivoted) {
    tile.pivot.set(half);
    tile.position.set(tile.x + half, tile.y + half);
  }

  await tween(tile.scale, { x: scale, y: scale }, upMs);
  await wait(holdMs);
  await tween(tile.scale, { x: 1, y: 1 }, downMs);

  if (pivoted) {
    tile.pivot.set(0);
    tile.position.set(tile.x - half, tile.y - half);
  }
}

// Each unit starts stacked on the crate's own centre and **behind** it, so the
// burst begins with nothing visible: they come out of the crate rather than
// appearing beside it. Inserting at the tile's own index in its own parent is
// what puts them there, whatever container the tile happens to be standing in.
async function burstFrom(tile, centre, count) {
  const { rise, riseMs, arcMs, apex, rowGap } = CONVERT.burst;
  const parent = tile.parent;

  const rowLeft = centre.x - (count * UnitTile.SIZE) / 2;
  const rowTop = centre.y - tile.unitSize / 2 - rowGap - UnitTile.SIZE;

  const units = [];
  for (let i = 0; i < count; i++) {
    const unit = new UnitTile(tile.stage);
    unit.eventMode = 'none';
    unit.position.set(centre.x - UnitTile.SIZE / 2, centre.y - UnitTile.SIZE / 2);
    parent.addChildAt(unit, parent.getChildIndex(tile));
    units.push(unit);
  }

  await Promise.all(units.map((unit) => tween(unit, { y: unit.y - rise }, riseMs)));

  // The arc: x runs the whole way while y goes over an apex and comes back down
  // to the row. Tweening both together would be a straight diagonal — an arc has
  // to be two legs on one axis against one leg on the other.
  await Promise.all(
    units.map((unit, i) =>
      Promise.all([
        tween(unit, { x: rowLeft + i * UnitTile.SIZE }, arcMs),
        (async () => {
          await tween(unit, { y: rowTop - apex }, arcMs * 0.45);
          await tween(unit, { y: rowTop }, arcMs * 0.55);
        })(),
      ]),
    ),
  );

  return units;
}
