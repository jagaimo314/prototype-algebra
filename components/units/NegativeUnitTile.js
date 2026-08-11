import { Rectangle } from 'pixi.js';
import { UnitTile } from './UnitTile.js';
import { theme } from '../../theme.js';

// A carrier worth **minus one**. Exactly a `UnitTile` in every way but its
// drawing — same size, same drag behaviour, same place in a row — because the
// sign is not a different *kind* of thing on the belt, it is the same box owed
// rather than held.
//
// That is the same argument `UnitTile` makes against `Crate`: the two are told
// apart by what is drawn on them and never by how big they are, so the Tally can
// weigh a course of five whatever the five are.
//
// ------------------------------------------------------------------ the frame
//
// **It is the same box as a positive, hatched the other way.** This used to be a
// bare red outline with hatching running edge to edge, against a positive that
// was a solid block of ink — solid against hollow, which is the distinction
// `Operand`'s outline boxes make between a thing delivered and a thing pending.
// That reading was doing two jobs at once and getting one of them wrong: on this
// board *hollow* means **pending**, and a minus-one on the deck has been
// delivered. It is owed, not promised.
//
// So both boxes wear the chamfer — a band ground off round the edge, mitred into
// the corners, with the material hatched inside it — and **the sign is the
// direction the hatching leans**: a positive rises, a negative falls. That is the
// drafting convention for two parts in section that are not the same part, and it
// means the sign survives a screenshot, a palette switch and a player who cannot
// tell the two reds apart. The drawing is `UnitTile.paintBox`, which this
// delegates to; there is one set of marks and two leans.
//
// **The lean is the whole of the difference, and deliberately.** The hatching was
// briefly coarser here than on a positive — a unit owed being less material than
// a unit held — and a box that is both sparser *and* leaning the other way says
// the same thing twice, which leaves the reader unsure which half is carrying it.
// Same step, opposite lean: one distinction, stated once.
//
// Everything red is still red — outline, mitres, core edge and hatching alike —
// and that red is `theme.negative` rather than `theme.incorrect`. See the
// theming note in the root CLAUDE.md for why those are two keys.
export class NegativeUnitTile extends UnitTile {
  static DEFAULT_COLOR = theme.negative;

  constructor(stage, { color = NegativeUnitTile.DEFAULT_COLOR } = {}) {
    super(stage, { color });

    // **No fill means no interior to hit.** Pixi hit-tests a `Graphics` against
    // its own geometry, so a box that is only marks is grabbable *on its lines*
    // — the tile would look draggable and mostly refuse. An explicit hitArea is
    // how `MachineTile.attachCard` states its own reach, and it is the honest fix
    // here: the box is the whole box whether or not anything is painted inside
    // it. Set after `super`, because `_createVisual` runs from `Tile`'s
    // constructor before this line could exist.
    this.hitArea = new Rectangle(0, 0, this.unitSize, this.unitSize);
  }

  // **The drawing, on its own** — kept as a static of this class even though the
  // marks now live on `UnitTile`, because callers ask for a *negative box* and
  // should not have to know which lean and which red that is. `HopperLoad` needs
  // one to stand in a machine's throat and asks for it by name.
  //
  // Everything the base painter scales — line weights, the hatch step, the band —
  // it scales here too, so a small box is a true miniature. A caller's own
  // `marks` still win: they are spread last.
  static paintBox(graphics, size, color = NegativeUnitTile.DEFAULT_COLOR, marks = {}) {
    UnitTile.paintBox(graphics, size, color, { lean: UnitTile.LEAN.FALLING, ...marks });
  }

  // Overrides `UnitTile`'s in exactly two ways: the other lean, and **no paper
  // behind it**. A positive lays the sheet's own stock down first so it occludes
  // what it stands over; a box that is owed rather than held stays hollow, which
  // is what the `hitArea` above is paying for.
  //
  // Called from `Tile`'s constructor (via `_createVisual`) and again by
  // `setColor`, so it has to be a pure painter — everything it draws goes into
  // the one `Graphics` it is handed, and nothing here is a child that a `clear()`
  // would leave behind.
  _paintVisual(graphics, color) {
    NegativeUnitTile.paintBox(graphics, this.unitSize, color);
  }
}
