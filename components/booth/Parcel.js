import { Container } from 'pixi.js';
import { Crate } from '../units/Crate.js';
import { NegativeUnitTile } from '../units/NegativeUnitTile.js';
import { Tile } from '../Tile.js';
import { UnitTile } from '../units/UnitTile.js';
import { VariableTile } from '../units/VariableTile.js';
import { tween } from '../../utils/animate.js';
import { theme } from '../../theme.js';

// **The goods.** A shallow open tray with carriers standing in it — what the
// customer hands through the window, and what the printer hands back.
//
// It is the one object in this room that is a *thing* rather than a statement.
// The note says what is wanted; the parcel **is** what was given, and later what
// was made. That distinction is the whole reason the request now arrives as two
// items instead of one: a work order is paper and a unit is cargo, and asking the
// player to feed the paper into the machine would have been asking them to print
// the question.
//
// **What is in it is stated in carriers** — the same boxes the belt runs on — for
// the reason `RequestBubble` states a request in them: a value is a collection,
// not a number written on a label. So the tray the customer pushes across holds
// exactly what will be standing in the run's first cell when the case comes open,
// and the tray the printer ejects holds exactly what came off the end of it.
//
// **A tray and not a sealed carton**, because a closed box would have to carry a
// printed count and that is the one thing this board never does. Open, the goods
// are simply visible.
//
// It is a `Tile` for the stage-level drag-follow the scaled board needs — the
// same reason the retired `Docket` was one — and it is the only draggable object
// in the room. `unitSize` is its width and `tileHeight` its height, the split
// `MachineTile` makes for the other non-square tile on this board.
//
// Emits `tiledragend` when it is dropped, like any tile.
export class Parcel extends Tile {
  // Wide enough for three carriers across at full size and two courses deep, and
  // small enough that two of them (the one that came in and the one going out)
  // can lie on the desk at once without the room becoming a shelf. The contents
  // are scaled to fit rather than the tray to the contents — a parcel that
  // changed size with its cargo would make the intake a moving target.
  static WIDTH = 116;
  static HEIGHT = 80;

  static CORNER = 4;
  static OUTLINE_WIDTH = 2;

  // The tray's own walls: a lip drawn inside the silhouette, so the box reads as
  // having a floor you are looking down into rather than as a flat card.
  static LIP = 7;
  static LIP_WIDTH = 1.2;

  static SHADOW_OFFSET = 4;
  static SHADOW_ALPHA = 0.3;

  // Room left around the cargo inside the lip. The contents are shrunk to fit
  // this box and **never grown** into it, the same rule `RequestNote` follows —
  // one unit blown up to fill the tray would be a different drawing of the same
  // thing.
  static PADDING = 9;

  // How many boxes stand in a course before the next course starts behind it.
  // Three is what fits at a legible scale; past that the cargo shrinks instead of
  // spilling, which is what keeps a ten-unit answer inside the same tray a
  // one-unit gift arrived in.
  static PER_COURSE = 3;

  // The travel a parcel makes going into the intake, and the reverse coming out
  // of the slot. The way out is slower because it is the moment the answer
  // exists.
  static SINK_MS = 340;
  static EJECT_MS = 460;

  // How far into the machine it goes before it is gone. The scale is the whole of
  // the perspective — a tray going into a slot gets smaller because it is going
  // *away*, which is the same trick the lift plays with the drawing.
  static SINK_SCALE = 0.55;

  // `contents` is a `{ crates, units }` collection — a request's `in` on the way
  // over, the run's own output on the way back. `displayMode` and `label` are
  // what a crate's panel shows, taken from the request the way `RequestBubble`
  // takes them, so the unknown wears the same face here as it does on the deck.
  constructor(stage, { contents = null, displayMode, label } = {}) {
    super(stage, {
      unitSize: Parcel.WIDTH,
      color: theme.stock,
      contents,
      displayMode,
      label,
    });

    this.tileHeight = Parcel.HEIGHT;

    // The carriers stand in a layer of their own rather than being painted into
    // the visual, because they are real `Crate` and `UnitTile` drawings and not a
    // simplification of them — this is the room's one honest sight of the parts
    // the board is made of, and `Tile.setColor` clearing the visual for a verdict
    // wash must not take them with it.
    this._cargoLayer = new Container();
    this._cargoLayer.eventMode = 'none';
    this.addChild(this._cargoLayer);

    this._layCargo();
  }

  // Captured before the paint: `Tile`'s constructor paints the visual before any
  // field of this class could be assigned. The same door `MachineTile` takes
  // `legs` through, and the reason `Tile` hands its whole option bag down.
  _createVisual(options) {
    this._contents = options.contents ?? null;
    this._displayMode = options.displayMode ?? VariableTile.DEFAULT_DISPLAY_MODE;
    this._label = options.label ?? 'x';
    return super._createVisual(options);
  }

  get contents() {
    return this._contents ? { ...this._contents } : null;
  }

  // Stock and ink, with the tray's lip inside it. Painted through the channel
  // `Tile.setColor` uses, so a verdict wash reaches the tray and leaves the
  // carriers standing in it untouched: the goods do not turn red, the box they
  // were refused in does.
  _paintVisual(graphics, color) {
    const { WIDTH: w, HEIGHT: h, CORNER, OUTLINE_WIDTH, LIP, LIP_WIDTH, SHADOW_OFFSET, SHADOW_ALPHA } = Parcel;

    graphics
      .roundRect(SHADOW_OFFSET, SHADOW_OFFSET, w, h, CORNER)
      .fill({ color: 0x000000, alpha: SHADOW_ALPHA });

    graphics.roundRect(0, 0, w, h, CORNER).fill(color);
    graphics.roundRect(0, 0, w, h, CORNER).stroke({ width: OUTLINE_WIDTH, color: theme.line });

    // The inside of the walls. Quieter than the silhouette — it is a fold in the
    // same piece of card, not a second object.
    graphics
      .roundRect(LIP, LIP, w - LIP * 2, h - LIP * 2, CORNER * 0.6)
      .stroke({ width: LIP_WIDTH, color: theme.line, alpha: 0.5 });
  }

  // Crates first, then units — a `Consist`'s own order, so the tray reads the way
  // the row will. Both counts are signed, read the way `RequestBubble` reads
  // them: the magnitude is how many boxes, the sign is which kind.
  _layCargo() {
    this._cargoLayer.removeChildren().forEach((child) => child.destroy({ children: true }));

    const { crates = 0, units = 0 } = this._contents ?? {};
    if (!crates && !units) return;

    const face = VariableTile.cargoFace(this._displayMode, this._label);
    const boxes = [];

    for (let i = 0; i < Math.abs(crates); i++) {
      boxes.push(new Crate({ ...face, negative: crates < 0 }));
    }

    const Carrier = units < 0 ? NegativeUnitTile : UnitTile;
    for (let i = 0; i < Math.abs(units); i++) {
      const unit = new Carrier(this._stage);
      // Nothing in the tray is grabbed on its own. The parcel is the handle.
      unit.eventMode = 'none';
      boxes.push(unit);
    }

    this._stand(boxes);
  }

  // Lays the boxes out in courses and shrinks the whole block to fit the tray.
  //
  // A `Crate` hangs from its **base at its centre** and a `Tile` from its
  // top-left, so the two only line up if something stands them on a common floor
  // — the same baseline arithmetic `RequestBubble._layGroup` does, and for the
  // same reason.
  _stand(boxes) {
    const { PER_COURSE, WIDTH, HEIGHT, LIP, PADDING } = Parcel;

    // `UnitTile.SIZE === Crate.HEIGHT` is the invariant the `Tally` asserts, so
    // one pitch serves both kinds and a mixed course still stands square.
    const size = UnitTile.SIZE;

    const courses = Math.ceil(boxes.length / PER_COURSE);
    const across = Math.min(boxes.length, PER_COURSE);

    boxes.forEach((box, i) => {
      const col = i % PER_COURSE;
      const row = Math.floor(i / PER_COURSE);
      const x = col * size;
      const floor = (row + 1) * size;

      if (box instanceof Crate) box.position.set(x + size / 2, floor);
      else box.position.set(x, floor - size);

      this._cargoLayer.addChild(box);
    });

    const room = Math.min(
      (WIDTH - (LIP + PADDING) * 2) / (across * size),
      (HEIGHT - (LIP + PADDING) * 2) / (courses * size),
      1,
    );
    this._cargoLayer.scale.set(room);

    // Centred on the tray's own middle, measured off the **block** rather than
    // off the container's bounds: a crate's stencil reaches past its own frame,
    // so bounds would centre the drawing's overhang instead of the cargo.
    this._cargoLayer.position.set(
      (WIDTH - across * size * room) / 2,
      (HEIGHT - courses * size * room) / 2,
    );
  }

  // The tray's centre in its parent's coordinates. What the delivery test and
  // every travel tween are aimed at, and the convention `Docket.centre` had.
  centre() {
    return { x: this.x + Parcel.WIDTH / 2, y: this.y + Parcel.HEIGHT / 2 };
  }

  // Where the tray's top-left has to be for its centre to land on `point`. The
  // inverse of `centre`, and the arithmetic every caller placing a parcel by
  // where it should *appear* would otherwise write out again.
  static originFor(point) {
    return { x: point.x - Parcel.WIDTH / 2, y: point.y - Parcel.HEIGHT / 2 };
  }

  // Into the machine: it slides to the well's mouth, shrinks into it and is gone.
  async sink(mouth) {
    this.eventMode = 'none';

    const { x, y } = Parcel.originFor(mouth);
    const { SINK_MS: ms, SINK_SCALE: to } = Parcel;

    await Promise.all([
      tween(this.position, { x, y }, ms),
      tween(this.scale, { x: to, y: to }, ms),
      tween(this, { alpha: 0 }, ms),
    ]);
  }

  // Out of the machine: the reverse. It comes out small at the slot's mouth and
  // grows to size as it clears it, landing top-left on `rest`.
  async eject(mouth, rest) {
    const from = Parcel.originFor(mouth);
    const { EJECT_MS: ms, SINK_SCALE: small } = Parcel;

    this.position.set(from.x, from.y);
    this.scale.set(small);
    this.alpha = 0;

    await Promise.all([
      tween(this.position, { x: rest.x, y: rest.y }, ms),
      tween(this.scale, { x: 1, y: 1 }, ms),
      tween(this, { alpha: 1 }, ms),
    ]);
  }
}
