import { Graphics } from 'pixi.js';
import { Crate } from '../components/units/Crate.js';
import { PartBox } from '../components/units/PartBox.js';
import { UnitTile } from '../components/units/UnitTile.js';
import { tween } from './animate.js';
import { splitBoxes } from './rational.js';
import { theme } from '../theme.js';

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
//
// **How the units leave is a choice, and the two ways say different things.**
// Everything up to that point is shared — the legend's half, the pulse, the
// units staged behind the crate — and everything after it is too. Only the
// motion between differs, which is why the modes are two functions taking the
// same staged row rather than two conversions.
export const CONVERT_MODE = {
  // All at once, up and over into a row above: the value comes apart.
  BURST: 'burst',
  // One at a time, out of the crate's right side into a row beside it: the value
  // is drawn off. The side **opens** first — see `dropWall`.
  EXTRACT: 'extract',
};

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

  // **A constant rate, not a constant duration.** `stepMs` is how long one box
  // width takes, so every unit leaves the crate at the same speed and the ones
  // going furthest simply take longer — which is what makes the row read as
  // being pushed out of the crate rather than as boxes flung to their places.
  // `betweenMs` is the gap between one leaving and the next.
  extract: { stepMs: 90, betweenMs: 140, gap: 24 },

  // The crate's right wall dropping open before anything is drawn off through it. `holdMs` is
  // the beat between the wall landing and the first box moving — without it the two read as
  // one event, and the whole point is that the door opens *and then* the value comes out.
  //
  // The line is the crate's own outline weight, because it **is** the crate's outline: what
  // falls has to be the same mark that was standing there.
  wall: { fallMs: 340, holdMs: 140, lineWidth: Crate.OUTLINE_WIDTH, coverWidth: Crate.OUTLINE_WIDTH * 2 },

  // What is left once the crate has been spent.
  spent: { holdMs: 200, fadeMs: 420 },
};

// Returns the units it produced. **The caller owns them** — they are left
// standing on the carrier's own parent, which is what makes the result a value
// on the board rather than something this function is still holding.
//
// **The carrier is a `VariableTile` or a bare `Crate`.** Both are drawings of
// the unknown — that is the whole point of `VariableTile` composing one — so
// both have to be able to open, and the run's own unknowns are the bare kind: a
// `Consist` builds `Crate`s, not tiles. They differ in exactly two ways.
// `measure` is the first and the only place a shape is known about; `stage` is
// the second — a `UnitTile` wants the stage it would drag against, a tile
// carries one and a crate does not, so a caller holding a crate has to say.
export async function convertVariable(
  carrier,
  legend,
  { count = legend?.unitCount, mode = CONVERT_MODE.BURST, stage = carrier.stage } = {},
) {
  const units = count ?? 1;

  await spendLegend(legend);

  const { centre, box, units: produced } = await openCarrier(carrier, { count: units, stage });

  // **Only the extract opens a wall.** A burst goes up and over the top, and a crate whose
  // side had dropped would be saying the boxes left by a door they never used.
  if (mode === CONVERT_MODE.EXTRACT) {
    await dropWall(carrier, box);
    await extract(centre, box, produced);
  } else {
    await burst(centre, box, produced);
  }

  await retireCarrier(carrier);

  return produced;
}

// The legend's claim, spent once. Pulls the ring, files the units into the key,
// and holds the beat that lets the claim land before anything opens — the same
// three steps every conversion has always run before touching its carrier.
// Calling it again is a no-op, guarded the same way `compact()` guards itself,
// which is what lets a second or third carrier ask without first asking whether
// it has to.
//
// Exported so a caller with more than one carrier to open — the board's own
// discharge, opening a crate at a time — can call it once up front rather than
// through a single conversion, and get the same idempotence for free.
export async function spendLegend(legend) {
  if (!legend || legend.hasCompacted) return;
  await legend.pulse();
  await legend.compact();
  await wait(CONVERT.beatMs);
}

// **The two halves a conversion is made of, for a caller that has to put its own
// motion between them.**
//
// `convertVariable` is these two with a burst or an extract in the middle. The
// run's discharge is the same two with the wall's own feed in the middle,
// because a crate standing at the entrance has no deck in front of it to lay a
// row out on — see `SchematicScene._openAtWall`. Splitting them here is what
// stops that being a third way of opening an unknown: the pulse and the staging
// are the same ones, and so is the going.
//
// Returns the units **and** the measurements the motion needs, so a caller does
// not have to take a centre off a carrier whose pivot has just been swapped
// twice. It does **not** spend the legend — a caller opening several carriers in
// one sitting calls `spendLegend` itself, once, rather than paying for the
// no-op guard on every one of them.
export async function openCarrier(carrier, { count = 1, stage = carrier.stage } = {}) {
  const box = measure(carrier);

  // Read before anything moves: swapping the pivot below changes x and y without
  // moving the drawing, so a centre taken afterwards would still be right — but
  // taking it first means the row is measured against where the carrier was
  // standing when it was asked, which is the thing that must not drift.
  const centre = centreOf(carrier, box);

  await pulse(carrier, box);

  return { centre, box, units: stageUnits(carrier, centre, count, stage) };
}

// **The crate's right wall falling open**, before anything is drawn off through it.
//
// A single line, hinged at the bottom-right corner and swung down a quarter turn until it
// lies flat pointing away from the crate — a tailgate dropping. It is what makes the extract
// read as the value being *let out* rather than as boxes appearing beside a sealed box, and
// it is the one thing that says which way this carrier is about to be opened before it opens.
//
// **Two marks, and both are needed.** The crate's own right edge is *covered* in the paper's
// own stock, because an edge cannot both still be there and be falling; and the line that
// falls is drawn exactly where that edge was. At rest the two together look precisely like
// the crate did, so nothing changes until it starts to move.
//
// The fallen wall reaches a crate's height past the mouth, which lands it under the near end
// of the row the extract lays out — so it reads as a ramp the boxes come down rather than as
// a flap that happens to be lying there. It is a child of the carrier, so it fades with it in
// `retireCarrier` without anything having to remember it.
//
// Exported alongside `openCarrier` and `retireCarrier`, for the same reason: a caller putting
// its own motion between the halves — the board's discharge — may want the door too.
export async function dropWall(carrier, box) {
  const { fallMs, holdMs, lineWidth, coverWidth } = CONVERT.wall;

  const rightX = box.localCentre.x + box.width / 2;
  const baseY = box.localCentre.y + box.height / 2;

  const cover = new Graphics()
    .moveTo(rightX, baseY - box.height)
    .lineTo(rightX, baseY)
    .stroke({ width: coverWidth, color: theme.sheet });
  carrier.addChild(cover);

  // Drawn in its own space from the hinge upward, so the swing is one rotation about (0, 0)
  // rather than a line rebuilt every frame.
  const wall = new Graphics()
    .moveTo(0, 0)
    .lineTo(0, -box.height)
    .stroke({ width: lineWidth, color: theme.line, cap: 'round' });
  wall.position.set(rightX, baseY);
  carrier.addChild(wall);

  await tween(wall, { rotation: Math.PI / 2 }, fallMs);
  await wait(holdMs);

  return wall;
}

// **The wall coming back up**, once there is nothing left to come out through it.
//
// The exact inverse of `dropWall`, and it needs no marks of its own: the cover is still
// standing in for the crate's own right edge and the line that fell is still the line that was
// there, so swinging it back to vertical puts the two of them back on top of each other and
// the drawing is a closed crate again — which is what they looked like before anything moved.
// Nothing is destroyed, for that reason: what is standing there *is* the edge.
//
// **Only a carrier that is going to go on existing wants this.** A conversion the board's own
// way round ends in `retireCarrier`, and a crate that shut its door and then faded would be
// closing up for nobody. It is for the other direction — see `test/inverse.js`, where a legend
// that has just had its value written into it has to read as a crate holding it.
//
// The hold is `dropWall`'s own beat, run the other way: there the door opens and *then* the
// value comes out, here the last box lands and *then* the door closes. Without it the two read
// as one event in both directions.
export async function raiseWall(wall) {
  if (!wall) return;

  await wait(CONVERT.wall.holdMs);
  await tween(wall, { rotation: 0 }, CONVERT.wall.fallMs);
}

// What is left of a carrier once it has given up what it is worth. It is not
// destroyed here — the caller owns it, the same way it owns the units.
export async function retireCarrier(carrier) {
  await wait(CONVERT.spent.holdMs);
  await tween(carrier, { alpha: 0 }, CONVERT.spent.fadeMs);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// The one place the two kinds of carrier differ in shape. A `Tile` hangs from
// its **top-left** and is square, so its middle is half a size in on both axes;
// a `Crate` stands on its **own base** at the centre of its width, so its middle
// is half its height straight up. Everything below is written in centres and
// widths and never asks which it got.
function measure(carrier) {
  if (carrier instanceof Crate) {
    const { crateWidth: width, crateHeight: height } = carrier;
    return { width, height, localCentre: { x: 0, y: -height / 2 } };
  }

  const size = carrier.unitSize;
  return { width: size, height: size, localCentre: { x: size / 2, y: size / 2 } };
}

function centreOf(carrier, box) {
  return {
    x: carrier.x - carrier.pivot.x + box.localCentre.x,
    y: carrier.y - carrier.pivot.y + box.localCentre.y,
  };
}

// Scale grows a container about its **pivot**, and neither carrier's origin is
// its middle — a tile hangs from its top-left and a crate stands on its base —
// so a pulse left alone would swell out of the corner or up off the deck instead
// of breathing about the centre. The swap moves the pivot to the middle of the
// drawing and puts the same offset back into the position, which leaves it
// exactly where it was; it is undone afterwards so the carrier goes back to the
// origin every other coordinate on the board assumes.
async function pulse(carrier, box) {
  const { scale, upMs, holdMs, downMs } = CONVERT.pulse;
  const { x: cx, y: cy } = box.localCentre;

  // True when the pivot is *not* yet at the centre, which is every carrier
  // standing on the board: the swap has to happen, and has to be undone.
  const needsPivot = carrier.pivot.x !== cx || carrier.pivot.y !== cy;
  if (needsPivot) {
    carrier.pivot.set(cx, cy);
    carrier.position.set(carrier.x + cx, carrier.y + cy);
  }

  await tween(carrier.scale, { x: scale, y: scale }, upMs);
  await wait(holdMs);
  await tween(carrier.scale, { x: 1, y: 1 }, downMs);

  if (needsPivot) {
    carrier.pivot.set(0);
    carrier.position.set(carrier.x - cx, carrier.y - cy);
  }
}

// Every unit starts stacked on the carrier's own centre and **behind** it, so
// whichever way they leave, the sequence begins with nothing visible: they come
// out of the crate rather than appearing beside it. A unit is exactly the
// crate's size and lands exactly on it, so nothing has to be faded or masked —
// the same mechanism `VariableLegend` hides its units with. Inserting at the
// carrier's own index in its own parent is what puts them there, whatever
// container it happens to be standing in.
// **`count` may be fractional**, and what comes out is then whole units plus one part.
//
// That happens when a *part* of a carrier is opened: half a crate at an unknown worth
// three is worth one and a half, and the row it lays out has to say so. Every rational is
// a whole number plus at most one proper fraction (see `splitBoxes`), so this is one
// extra box at the end and no change to the layout — a `PartBox` reports a whole box's
// `unitSize`, so `burst` measures the row exactly as it did.
//
// The part carries the **denominator** the split recovered, which is what its cut marks
// are drawn to. A float would have thrown that away.
function stageUnits(carrier, centre, count, stage) {
  const parent = carrier.parent;
  const units = [];

  const { whole, numerator, parts, fraction, negative } = splitBoxes(count);

  const stand = (unit) => {
    unit.eventMode = 'none';
    unit.position.set(centre.x - UnitTile.SIZE / 2, centre.y - UnitTile.SIZE / 2);
    parent.addChildAt(unit, parent.getChildIndex(carrier));
    units.push(unit);
  };

  for (let i = 0; i < whole; i++) stand(new UnitTile(stage));

  if (numerator > 0) {
    stand(new PartBox({ kind: PartBox.KIND.UNIT, fraction, parts, negative }));
  }

  return units;
}

// All of them at once, up and over into a row above the carrier.
async function burst(centre, box, units) {
  const { rise, riseMs, arcMs, apex, rowGap } = CONVERT.burst;

  // Cleared off the carrier's own top edge, not a unit's — the gap is between
  // the row and the thing it came out of.
  const rowLeft = centre.x - (units.length * UnitTile.SIZE) / 2;
  const rowTop = centre.y - box.height / 2 - rowGap - UnitTile.SIZE;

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
}

// One at a time, out of the crate's right side and along its own line — the
// value drawn off rather than coming apart.
//
// **The first one out travels furthest.** The row grows away from the crate, so
// the newest box is always the one nearest the mouth it came from and nothing
// ever passes through anything: box j stops one width short of box j-1, which is
// already standing. Sending the first one to the near slot would mean every one
// after it had to cross a box to get past.
//
// Two spacings, and they are not the same rule. Within the row the boxes are
// **flush**, because five boxes touching *are* five and a gap between them would
// read as spacing rather than as quantity — the packing `VariableLegend` uses.
// Between the crate and the row there **is** a gap, because those two are the
// same value stated twice and not two terms of a sum: a crate standing flush
// against five units reads as `x + 5`, which is the one thing this animation
// must not say.
async function extract(centre, box, units) {
  const { stepMs, betweenMs, gap } = CONVERT.extract;

  const count = units.length;
  const rowLeft = centre.x + box.width / 2 + gap;
  const startX = centre.x - UnitTile.SIZE / 2;

  await Promise.all(
    units.map(async (unit, i) => {
      // Last out takes the slot nearest the crate.
      const slot = count - 1 - i;
      const x = rowLeft + slot * UnitTile.SIZE;

      await wait(i * betweenMs);
      await tween(unit, { x }, ((x - startX) / UnitTile.SIZE) * stepMs);
    }),
  );
}
