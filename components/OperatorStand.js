import { Container, Graphics, Text } from 'pixi.js';
import { textResolution } from '../utils/resolution.js';
import { theme } from '../theme.js';

// An operation standing beside the run: a two-faced plate on a post, applied to
// whatever passes beneath it.
//
// The plate is the whole idea. An operation and its inverse are not two things
// — they are two faces of one thing, so undoing an operation is turning its
// plate around rather than fetching a different part. `+2` on the front is `−2`
// on the back, and the player's entire move is `turn()`.
//
// Which face is showing is said twice: by the glyph, and by which side the
// hatched edge sits on — hatching is the back of the plate, so it swapping
// sides is the drawing's way of saying a part has been reversed. The glyph is
// what reads at a glance; the hatch is what makes it look turned rather than
// relabelled.
//
// Local origin is the **deck** at the post's centreline, so a stand takes
// `belt.cellCentre(i)` unmodified, exactly like a Crate. The plate is drawn up
// from there and the post down through it.
//
// Draw order matters: a stand goes onto the sheet **before** the belt it stands
// on, so the band passes in front of its post. Everything above the deck is
// clear of the belt and shows regardless.
export class OperatorStand extends Container {
  static PLATE = { width: 28, height: 22 };

  // Underside of the plate above the deck. Has to clear a Crate standing in the
  // cell — 52 tall — with enough left over to read as clearance.
  static PLATE_CLEARANCE = 60;

  static HATCH_WIDTH = 5;
  static HATCH_STEP = 4;

  // Deck down to the frame. Callers pass the belt's own `stringerUnderside`
  // rather than relying on this.
  static POST_DEPTH = 36;

  // The arc above a plate that has still to be turned.
  static TURN_ARROW = { halfChord: 10, radius: 12, gap: 8, head: 4 };

  static FONT_SIZE = 12;

  static OUTLINE_WIDTH = 2.2;
  static DETAIL_WIDTH = 1.3;
  static HAIRLINE_WIDTH = 0.9;
  static HAIRLINE_ALPHA = 0.8;

  constructor({
    forward,
    inverse,
    turned = false,
    offered = !turned,
    postDepth = OperatorStand.POST_DEPTH,
  } = {}) {
    super();

    this.forward = forward;
    this.inverse = inverse;
    this.postDepth = postDepth;

    this._drawPost();
    this._drawPlate();

    this._hatch = new Container();
    this.addChild(this._hatch);

    this._glyph = new Text({
      text: '',
      style: {
        fontFamily: 'Arial',
        fontSize: OperatorStand.FONT_SIZE,
        fontWeight: 'bold',
        fill: theme.line,
      },
      resolution: textResolution(),
    });
    this._glyph.anchor.set(0.5);
    this.addChild(this._glyph);

    this._turnArrow = this._buildTurnArrow();
    this.addChild(this._turnArrow);

    this.setTurned(turned);
    this.setOffered(offered);
  }

  // Top of the plate, in local units — negative, since the plate is above the
  // deck the stand is placed on.
  get plateTop() {
    return -OperatorStand.PLATE_CLEARANCE - OperatorStand.PLATE.height;
  }

  get plateBottom() {
    return -OperatorStand.PLATE_CLEARANCE;
  }

  // Whichever face is pointing at the belt — the operation this stand is
  // currently applying.
  get operator() {
    return this.turned ? this.inverse : this.forward;
  }

  _drawPost() {
    const post = new Graphics()
      .moveTo(0, this.plateBottom)
      .lineTo(0, this.postDepth)
      .stroke({ width: OperatorStand.DETAIL_WIDTH, color: theme.line });

    this.addChild(post);
  }

  _drawPlate() {
    const { PLATE, OUTLINE_WIDTH } = OperatorStand;
    const left = -PLATE.width / 2;

    const plate = new Graphics().rect(left, this.plateTop, PLATE.width, PLATE.height).fill(theme.sheet);
    plate
      .rect(left, this.plateTop, PLATE.width, PLATE.height)
      .stroke({ width: OUTLINE_WIDTH, color: theme.line, join: 'round' });

    this.addChild(plate);
  }

  // The hatched back edge, redrawn on the other side whenever the plate turns.
  // Same technique as MachineDrawing: long 45° lines clipped by a mask, since
  // Pixi has no hatch fill.
  _paintHatch() {
    const { PLATE, HATCH_WIDTH, HATCH_STEP, HAIRLINE_WIDTH } = OperatorStand;

    this._hatch.removeChildren().forEach((child) => child.destroy({ children: true }));

    const x = this.turned ? PLATE.width / 2 - HATCH_WIDTH : -PLATE.width / 2;
    const span = PLATE.height;

    const lines = new Graphics();
    for (let start = x - span; start <= x + HATCH_WIDTH; start += HATCH_STEP) {
      lines.moveTo(start, this.plateTop).lineTo(start + span, this.plateTop + span);
    }
    lines.stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: 0.5 });

    const clip = new Graphics().rect(x, this.plateTop, HATCH_WIDTH, PLATE.height).fill(0xffffff);
    lines.mask = clip;

    this._hatch.addChild(lines, clip);
  }

  // An arc over the plate's top edge, the affordance for the one move a stand
  // offers. Drawn only while the plate still has to be turned.
  _buildTurnArrow() {
    const { TURN_ARROW: arrow, HAIRLINE_WIDTH, HAIRLINE_ALPHA } = OperatorStand;

    const chordY = this.plateTop - arrow.gap;
    const rise = Math.sqrt(arrow.radius * arrow.radius - arrow.halfChord * arrow.halfChord);
    const cy = chordY + rise;

    const start = Math.atan2(chordY - cy, -arrow.halfChord);
    const end = Math.atan2(chordY - cy, arrow.halfChord);

    const graphics = new Graphics();
    graphics.arc(0, cy, arrow.radius, start, end, false);
    graphics.stroke({ width: HAIRLINE_WIDTH, color: theme.line, alpha: HAIRLINE_ALPHA });

    // Head on the finishing end, pointing the way the plate swings over.
    const tip = { x: arrow.halfChord, y: chordY };
    const tx = -Math.sin(end);
    const ty = Math.cos(end);

    graphics
      .poly([
        tip.x + tx * arrow.head,
        tip.y + ty * arrow.head,
        tip.x - ty * arrow.head * 0.5,
        tip.y + tx * arrow.head * 0.5,
        tip.x + ty * arrow.head * 0.5,
        tip.y - tx * arrow.head * 0.5,
      ])
      .fill({ color: theme.line, alpha: HAIRLINE_ALPHA });

    return graphics;
  }

  setTurned(turned) {
    this.turned = Boolean(turned);
    this._paintHatch();

    this._glyph.text = this.operator ?? '';

    // Sit the glyph away from the hatched edge rather than in the middle of the
    // plate, the same offset MachineDrawing gives its operator plate.
    this._glyph.position.set(
      this.turned ? -OperatorStand.HATCH_WIDTH / 2 : OperatorStand.HATCH_WIDTH / 2,
      this.plateTop + OperatorStand.PLATE.height / 2,
    );

    return this.turned;
  }

  // Whether this stand is showing its turn affordance. Kept separate from
  // `turned` on purpose: which plates a player is *allowed* to turn — every
  // untouched one, or only the one the crate has reached — is still an open
  // design question, and this is the switch that answers it.
  setOffered(offered) {
    this.offered = Boolean(offered);
    this._turnArrow.visible = this.offered;

    return this.offered;
  }

  turn() {
    this.setTurned(!this.turned);
    this.setOffered(false);

    return this.turned;
  }
}
