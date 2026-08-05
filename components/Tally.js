import { Container, Graphics } from 'pixi.js';
import { Crate } from './Crate.js';
import { UnitTile } from './UnitTile.js';
import { Sheet } from './Sheet.js';
import { tween } from '../utils/animate.js';
import { theme } from '../theme.js';

// **The far side of the equals sign.**
//
// A vertical rule divides the sheet just past the end of the run, with a pipe
// through it at deck level. The pipe is two horizontal strokes and nothing else,
// so it reads as an `=` lying in the rule. Behind the rule stands a scale: a
// plate five boxes wide on a single post. Cargo that reaches the end of the run
// slides through the pipe and onto the plate, and every fifth box the plate
// drops one box height so the next five can land on top of the last five.
//
// Left of the rule is the expression and the machinery that evaluates it; right
// of it is what that came to. The board has been carrying an unwritten `=` ever
// since the belt became an expression rather than a pipeline, and this draws it.
//
// **The fill line never moves.** It is the deck datum, so a box comes out of the
// pipe and slides straight onto the pile — one axis, no lift, and no arithmetic
// about where the top of the pile currently is. The only thing on this component
// that ever moves vertically is the plate, and it moves by exactly one box.
//
// Like `Ledger` and `Consist`, **it knows nothing about arithmetic.** It is
// handed boxes and it stands them in the next slot; what they mean belongs to
// the caller.
//
// Local origin is the **bore's mouth at deck level**, so the scene positions it
// the way it positions everything else that stands on the deck, and `y = 0` is
// the fill line in its own space.
export class Tally extends Container {
  // One box, and it is the same box the run carries. `Crate.HEIGHT` is already
  // the authority for the machine mouths, so taking the step from it keeps the
  // bore, the mouths and the plate's travel on one number.
  static BOX = Crate.HEIGHT;

  static PER_COURSE = 5;

  // The plate, and the mechanism under it. `POST_MIN` is the shortest the post
  // may be drawn — it is what stops the last drop from leaving a nub.
  static PLATE_LIP = 5;
  static PLATE_THICKNESS = 6;
  static POST_WIDTH = 14;
  static POST_MIN = 20;
  static FOOT_WIDTH = 64;
  static FOOT_THICKNESS = 6;

  static OUTLINE_WIDTH = 2.2;
  static HAIRLINE_WIDTH = 0.9;
  static HATCH_STEP = 10;

  static SLIDE_MS = 200;
  static DROP_MS = 220;

  // How many drops fit in `depth` of paper, and therefore how much the scale
  // holds. **The ceiling is the paper, not a number somebody liked**: the
  // mechanism claims the bottom of the column and what is left over divides into
  // whole boxes. At the board's 208px that is five drops — six courses, thirty
  // boxes — and a seventh course would put the post below the margin.
  static dropsIn(depth) {
    const mechanism = Tally.PLATE_THICKNESS + Tally.POST_MIN + Tally.FOOT_THICKNESS;
    return Math.max(0, Math.floor((depth - mechanism) / Tally.BOX));
  }

  static capacityIn(depth) {
    return (Tally.dropsIn(depth) + 1) * Tally.PER_COURSE;
  }

  // `rise` and `depth` are how far the rule runs above and below the deck;
  // `width` is the paper left of the sheet's margin and right of the rule;
  // `reach` is how far the pipe's strokes run either side of it.
  constructor({ rise, depth, width, reach }) {
    super();

    // A crate and a unit have to be the same box or a course stops being a
    // course and a drop stops being a drop. They are told apart by their
    // drawing, and this is the assertion that keeps it that way.
    if (UnitTile.SIZE !== Tally.BOX) {
      throw new Error(
        `The scale weighs one box: UnitTile.SIZE (${UnitTile.SIZE}) must equal Crate.HEIGHT (${Tally.BOX})`,
      );
    }

    this.rise = rise;
    this.depth = depth;
    this.reach = reach;

    this.drops = Tally.dropsIn(depth);
    this.capacity = Tally.capacityIn(depth);

    const deckWidth = Tally.PER_COURSE * Tally.BOX;
    this.deckX = Math.round((width - (deckWidth + Tally.PLATE_LIP * 2)) / 2) + Tally.PLATE_LIP;
    this.deckWidth = deckWidth;
    this.postX = this.deckX + deckWidth / 2;
    this.footY = depth - Tally.FOOT_THICKNESS;

    this.count = 0;
    this._dropped = 0;

    this._drawRule();
    this._drawPipe();
    this._drawMechanism();
    this._buildPan();
  }

  // Where a box crosses, in the parent's space. The origin *is* the bore, so
  // this is the container's own x — the scene needs it in sheet coordinates and
  // that is what the container's position already is.
  get boreX() {
    return this.x;
  }

  get full() {
    return this.count >= this.capacity;
  }

  // ------------------------------------------------------------------ drawing

  // The zone division. It runs the full height of the drawing area and is
  // **broken at the bore** — a continuous line with two ticks across it is not an
  // equals sign, and the break is what makes the reading.
  //
  // Ruled at the sheet's own weight rather than at the run's. This divides the
  // paper; it is not a thing drawn on it.
  _drawRule() {
    const rule = new Graphics()
      .moveTo(0, -this.rise)
      .lineTo(0, -Tally.BOX)
      .moveTo(0, 0)
      .lineTo(0, this.depth)
      .stroke({ width: Sheet.RULE_WIDTH, color: theme.line, alpha: theme.frameAlpha });

    this.addChild(rule);
  }

  // Two strokes, and **nothing else in the aperture** — no flange, no stub, no
  // barrel. A machine's mouth has all three, and all three are exactly what
  // would stop this reading as a glyph.
  //
  // Neither stroke is placed by eye. The lower one is the run's own deck datum
  // carried through the wall; the upper one is one box above it, which is the
  // same aperture `MachineDrawing.PORT_HEIGHT` cuts, from the same constant.
  _drawPipe() {
    const pipe = new Graphics()
      .moveTo(-this.reach, -Tally.BOX)
      .lineTo(this.reach, -Tally.BOX)
      .moveTo(-this.reach, 0)
      .lineTo(this.reach, 0)
      .stroke({ width: Tally.OUTLINE_WIDTH, color: theme.line });

    this.addChild(pipe);
  }

  // The post and its foot.
  //
  // Anything rigid under the plate runs off the bottom of the sheet — there is
  // far more travel than there is room beneath it — so the support has to
  // visibly shorten. It is drawn as a plain hatched post rather than a spring or
  // a ram because those are *mechanisms*, and the sheet already asks the player
  // to read a conveyor, three machines and a lever. This is the distance between
  // the plate and its base, drawn.
  //
  // **It is drawn once at full length and cut off by a mask that travels with
  // the plate**, so a drop needs no redraw and the post is consumed from the top
  // as the plate presses down.
  _drawMechanism() {
    const { POST_WIDTH, FOOT_WIDTH, FOOT_THICKNESS, PLATE_THICKNESS } = Tally;
    const top = PLATE_THICKNESS;
    const left = this.postX - POST_WIDTH / 2;
    const height = this.footY - top;

    const post = new Graphics()
      .rect(left, top, POST_WIDTH, height)
      .fill(theme.sheet);
    post.rect(left, top, POST_WIDTH, height).stroke({ width: Tally.OUTLINE_WIDTH, color: theme.line });

    // 45° hatching, clipped to the post by arithmetic rather than a second mask
    // — this one already carries the travelling mask and two would fight.
    for (let d = -height; d <= POST_WIDTH; d += Tally.HATCH_STEP) {
      const from = Math.max(0, -d);
      const to = Math.min(height, POST_WIDTH - d);
      if (to <= from) continue;
      post.moveTo(left + d + from, top + from).lineTo(left + d + to, top + to);
    }
    post.stroke({ width: Tally.HAIRLINE_WIDTH, color: theme.line, alpha: 0.5 });

    this.addChild(post);
    this._post = post;

    const foot = new Graphics()
      .rect(this.postX - FOOT_WIDTH / 2, this.footY, FOOT_WIDTH, FOOT_THICKNESS)
      .fill(theme.sheet);
    foot
      .rect(this.postX - FOOT_WIDTH / 2, this.footY, FOOT_WIDTH, FOOT_THICKNESS)
      .stroke({ width: Tally.OUTLINE_WIDTH, color: theme.line });
    this.addChild(foot);
  }

  // The plate and everything standing on it, in one container, so a drop is one
  // tween and the pile goes down as a single thing.
  //
  // `_pan.y` is the plate's travel: 0 with the surface flush with the deck, one
  // box further down per drop. A course therefore always lands at pan-local
  // `-drops * BOX`, which is the fill line — which is why an arriving box needs
  // no vertical move at all.
  _buildPan() {
    const { PLATE_LIP, PLATE_THICKNESS } = Tally;

    this._pan = new Container();
    this.addChild(this._pan);

    const plate = new Graphics()
      .rect(this.deckX - PLATE_LIP, 0, this.deckWidth + PLATE_LIP * 2, PLATE_THICKNESS)
      .fill(theme.sheet);
    plate
      .rect(this.deckX - PLATE_LIP, 0, this.deckWidth + PLATE_LIP * 2, PLATE_THICKNESS)
      .stroke({ width: Tally.OUTLINE_WIDTH, color: theme.line });
    this._pan.addChild(plate);

    // The post's travelling cut. A child of the pan, so it descends with the
    // plate and takes the post's visible top down with it.
    const cut = new Graphics()
      .rect(this.postX - Tally.POST_WIDTH, PLATE_THICKNESS, Tally.POST_WIDTH * 2, this.depth + this.rise)
      .fill(0xffffff);
    this._pan.addChild(cut);
    this._post.mask = cut;

    this._boxes = [];
  }

  // ------------------------------------------------------------------- state

  // Takes ownership of one box arriving through the pipe and stands it in the
  // next slot. **Horizontal travel only** — the box came through the bore on the
  // deck datum and the fill line is the deck datum, so the round-trip below
  // already lands it at exactly the right height and only x is left to change.
  async admit(box) {
    if (this.full) {
      throw new Error(`The scale holds ${this.capacity} and is full`);
    }

    const course = Math.floor(this.count / Tally.PER_COURSE);
    const slot = this.count % Tally.PER_COURSE;

    // The same reparenting round-trip every handover on this board does.
    const world = box.getGlobalPosition();
    this._pan.addChild(box);
    box.position.copyFrom(this._pan.toLocal(world));
    this._boxes.push(box);

    await tween(box, { x: this._slotX(box, slot) }, Tally.SLIDE_MS);

    this.count++;

    // A course has closed: make room for the next five. The last course has
    // nowhere to go and does not drop, which is what "full" looks like — the
    // pile standing on a post with no travel left in it.
    if (this.count % Tally.PER_COURSE === 0 && this._dropped < this.drops) {
      this._dropped++;
      await tween(this._pan, { y: this._dropped * Tally.BOX }, Tally.DROP_MS);
    }

    return course;
  }

  // A Crate is drawn up from its base and a Tile hangs from its top-left, so the
  // two land on the same slot from different corners — the same split
  // `Consist._layOut` makes, for the same reason.
  _slotX(box, slot) {
    const left = this.deckX + slot * Tally.BOX;
    return box instanceof Crate ? left + Tally.BOX / 2 : left;
  }

  clear() {
    for (const box of this._boxes) {
      box.removeFromParent();
      box.destroy({ children: true });
    }

    this._boxes = [];
    this.count = 0;
    this._dropped = 0;
    this._pan.y = 0;
  }
}
