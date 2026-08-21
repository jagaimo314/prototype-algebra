import { Container, Graphics, Text } from 'pixi.js';
import { Crate } from '../units/Crate.js';
import { PartBox } from '../units/PartBox.js';
import { UnitTile } from '../units/UnitTile.js';
import { NegativeUnitTile } from '../units/NegativeUnitTile.js';
import { Wall } from './Wall.js';
import { tween } from '../../utils/animate.js';
import { format, snap } from '../../utils/rational.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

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

  // **The pipe is a glyph before it is an aperture, so it is drawn as one.** At
  // the outline weight the two strokes read as the edges of an opening — a mouth
  // cut in the rule — and the whole point of them is that they read as an `=`.
  // Bars carry that; hairlines do not. This is deliberately heavier than
  // everything around it, including the rule it is cut into.
  //
  // It is thick enough to **overlap what passes through**, and that is accepted:
  // a box crossing is `BOX` tall against strokes centred `BOX` apart, so it runs
  // under half a stroke at each edge. The alternative is opening the aperture to
  // clear the ink, which would put the two bars further apart than an `=` sets
  // them and lose the reading this exists for.
  static PIPE_WIDTH = Wall.PIPE_WIDTH;

  // **The division reads at the run's weight, not the sheet's.** It started at
  // `Sheet.RULE_WIDTH`, on the argument that this divides the paper rather than
  // being drawn on it — but a hairline at the sheet's frame alpha is not enough
  // line to hold the two halves of an equation apart.
  //
  // It is **lighter than the pipe on purpose.** The two once matched, so that
  // the rule and its aperture read as one object; the pipe is now the heavier of
  // the two precisely so it does *not* — an `=` set at the same weight as the
  // line it interrupts reads as part of that line rather than as a glyph lying
  // in it.
  static RULE_WIDTH = Wall.RULE_WIDTH;

  static SLIDE_MS = 200;
  static DROP_MS = 220;

  // How long a cancelling pair takes to fade once they overlap. Shorter than the
  // slide that brings them together — the meeting is the thing to watch, the
  // vanishing is the confirmation.
  static CANCEL_FADE_MS = 160;

  // The readout under the foot: how much is on the scale, out of what it is
  // rated for. It sits in the paper's bottom margin, below the drawing frame,
  // which is the one band under the scale that the plate can never travel into.
  //
  // The glyph is a drawn square rather than a real `UnitTile`, the same way
  // `Legend`'s swatch is: it is a mark saying "of these", not a carrier, and at
  // this size a tile's 2px stroke would be most of it.
  static READOUT = { fontSize: 14, gap: 6, glyph: 13, dropBelowFoot: 6 };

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
  //
  // `capacity` **rates the scale below what the paper would allow**, which is a
  // different thing from what the paper allows: `capacityIn(depth)` is a drawing
  // limit and this is a stated one. It is what the readout counts towards and
  // what `admit` refuses past, so the number under the foot is always the number
  // being enforced — a readout quoting a total nothing checks is decoration.
  constructor({ rise, depth, width, reach, capacity }) {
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
    this.capacity = Math.min(Tally.capacityIn(depth), capacity ?? Infinity);

    const deckWidth = Tally.PER_COURSE * Tally.BOX;
    this.deckX = Math.round((width - (deckWidth + Tally.PLATE_LIP * 2)) / 2) + Tally.PLATE_LIP;
    this.deckWidth = deckWidth;
    this.postX = this.deckX + deckWidth / 2;
    this.footY = depth - Tally.FOOT_THICKNESS;

    // **Two numbers, because a part-box separates them.** `count` is how many boxes are
    // physically standing on the plate — it drives the slots, the courses and the drops,
    // all of which are geometry, and a part occupies a **whole** box's footprint (rule 1 of
    // `PartBox`) so it counts as one. `total` is what they come to, which is what the
    // readout quotes and what a request is graded against. They were one number for as long
    // as every box was worth one.
    this.count = 0;
    this.total = 0;
    this._dropped = 0;

    // What this run is asked for, when a caller says. Null means the readout
    // quotes the rating instead — see `setTarget`.
    this.target = null;

    // The mechanism and the scale first — `_buildPan` masks the post, so it has
    // to come after the post exists.
    this._drawMechanism();
    this._buildPan();

    // **Then the wall, over the top of both.** It is the frontmost thing in the
    // component, on the scale's side of the rule as much as on the run's: a box
    // sliding out of the bore onto the plate passes *behind* the pipe's strokes
    // and is read against them, exactly as it was on the way in. Drawn first, as
    // it used to be, the pan stood in front of the aperture — so a box arriving
    // crossed over the very thing it was supposed to be coming out of, and the
    // heaviest line on the sheet was the one thing the cargo could hide.
    //
    // It genuinely overlaps the pile: the pipe reaches `reach` past the rule and
    // the leftmost slot of a course begins inside that, so the last box of each
    // course wears the two strokes across its top and bottom edges until the
    // plate drops it clear. That is the same accepted overlap the aperture makes
    // with anything passing through it — see PIPE_WIDTH.
    this.wall = new Wall({ rise, depth, reach });
    this.addChild(this.wall);

    this._drawReadout();

    // Everything above is drawn; this is what says it is all *for* weighing.
    this.weighing = true;
  }

  // Where a box crosses, in the parent's space. The origin *is* the bore, so
  // this is the container's own x — the scene needs it in sheet coordinates and
  // that is what the container's position already is.
  get boreX() {
    return this.x;
  }

  // **Where the pipe's mouth begins**, in the parent's space — the near end of
  // the two strokes, `reach` back from the rule.
  //
  // This is where a box stands before it enters: its **leading edge on the
  // mouth**, wholly outside the pipe, which is the same relationship a row has
  // with a machine's inlet before it is fed. Stopping a box any closer puts it
  // partly inside the drawing of the pipe while it is still notionally waiting
  // to go in — at `BOX` back its own centre lands almost exactly on the mouth,
  // so half of it is lying in the aperture.
  //
  // It is read off `reach` rather than picked, so it follows the pipe if the
  // drawing changes: the mouth is wherever the strokes start, by definition.
  get mouthX() {
    return this.x - this.reach;
  }

  get full() {
    return this.count >= this.capacity;
  }

  // ------------------------------------------------------------------ drawing

  // The zone division. It runs the full height of the drawing area and is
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
    this._foot = foot;
  }

  // **The scale, off — leaving the rule and the bore standing.**
  //
  // The three parts of this component do different jobs and only two of them
  // are about weighing: the wall is *the equals sign*, with a hole in it for the
  // answer to come through, and the post, plate and readout are the scale behind
  // it. A board that sends what crosses somewhere else — onto a plane, say —
  // still wants the first and has nothing to do with the second.
  //
  // It is a visibility switch and not a second component, because the bore is a
  // place on the *wall* and `boreX` and `mouthX` have to keep meaning the same
  // thing however the answer is being read. `admit` is simply never called.
  get weighing() {
    return this._weighing;
  }

  set weighing(value) {
    this._weighing = value;

    this._post.visible = value;
    this._foot.visible = value;
    this._pan.visible = value;
    this._readout.visible = value;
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

  // How much is standing on the scale, out of what it is rated for, under the
  // foot: `0/15` and the mark for what is being counted.
  //
  // **It is the one place on the sheet that carries a number**, and that is a
  // real departure from "almost no words" — see docs/presentation-log.md. The
  // justification is that a pile five wide and several courses deep stops being
  // countable at a glance long before it is full, which is exactly the problem
  // the scale was built to have.
  //
  // Centred on the post and hung below the foot, in the paper's bottom margin.
  // That band is the only space under the scale the plate can never travel into,
  // so the readout cannot be collided with however full it gets.
  _drawReadout() {
    const { fontSize, gap, glyph, dropBelowFoot } = Tally.READOUT;
    const top = this.footY + Tally.FOOT_THICKNESS + dropBelowFoot;

    this._readout = new Container();
    this.addChild(this._readout);

    this._readoutText = new Text({
      text: '',
      style: { fontFamily: 'Arial', fontSize, fontWeight: 'bold', fill: theme.line },
      resolution: textResolution(),
    });
    this._readoutText.anchor.set(0, 0.5);
    this._readout.addChild(this._readoutText);

    // Drawn, not a UnitTile — see READOUT. Kept to one side so the row can be
    // re-centred whenever the count's width changes.
    this._readoutGlyph = new Graphics()
      .rect(0, -glyph / 2, glyph, glyph)
      .fill(UnitTile.DEFAULT_COLOR);
    this._readout.addChild(this._readoutGlyph);

    this._readout.y = top + glyph / 2;
    this._updateReadout();
  }

  // **What the scale is *asked* for, as against what it is rated to hold.**
  //
  // These were deliberately one number: the readout counted towards `capacity`
  // and `admit` refused past it, so the figure under the foot was always the
  // figure being enforced. A request with a `resolve` on it introduces a second,
  // genuinely different quantity — how many boxes the customer asked for — and
  // that is what the player needs to see the pile filling towards. `0/7` is a
  // goal; `0/15` is a rating, and a rating is not what the run is about.
  //
  // **The two must not be merged by lowering `capacity` to it.** A wrong answer
  // routinely lands *more* than was asked for, and `admit` throws past capacity
  // rather than drawing off the sheet — so a scale rated at the target would
  // crash the run on the first over-answer instead of showing it. Enforcement
  // stays on what the paper can draw; the readout states the goal. A pile past
  // it reads `9/7`, which is the over-answer said plainly.
  //
  // `null` restores the rating, which is what a board with no request-stated
  // target wants.
  setTarget(target) {
    this.target = target;
    this._updateReadout();
  }

  // Re-centred on every change: `0/15` and `10/15` are different widths, and a
  // readout that shifts as it fills reads as the pile moving.
  _updateReadout() {
    if (!this._readout) return;

    const { gap, glyph } = Tally.READOUT;
    // **The pile's value, not its box count**, and set as a mixed number — `1½` rather
    // than `1.5`. The slash already means *out of*, so a second one inside the left-hand
    // number would be unreadable; `format` uses a vulgar glyph and falls back to a decimal
    // for a fraction Unicode has none for, the same trade `MachineFunction.GLYPHS` makes.
    this._readoutText.text = `${format(this.total)}/${format(this.target ?? this.capacity)}`;

    const width = this._readoutText.width + gap + glyph;
    this._readoutText.x = Math.round(this.postX - width / 2);
    this._readoutGlyph.x = Math.round(this._readoutText.x + this._readoutText.width + gap);
  }

  // ------------------------------------------------------------------- state

  // **What one box is worth as it crosses**, and the scale *measures* this now rather
  // than counting boxes. A unit is one, a negative unit is minus one, and a **part-box is
  // as much of one as there is of it** — which is the whole of what a scale had to learn in
  // order to weigh a divided row. Anything else (a `Crate`, which never comes near the
  // bore) reads as 0, and that is also what keeps the cancellation check below from ever
  // pairing a box with something that is not a signed quantity.
  //
  // `NegativeUnitTile` extends `UnitTile`, so the negative check has to come first. A
  // `PartBox` is neither and carries its own signed `value`, so it is asked directly.
  //
  // **Public, because the scale is no longer the only thing weighing what comes through the
  // bore** — see `weighing`, and `SchematicScene._receive`. One rule, one place.
  static valueOf(box) {
    if (box instanceof PartBox) return box.value;
    if (box instanceof NegativeUnitTile) return -1;
    if (box instanceof UnitTile) return 1;
    return 0;
  }

  // Which way a box counts — a different question from how much it is worth, and the one
  // the cancellation check asks.
  static signOf(box) {
    return Math.sign(Tally.valueOf(box));
  }

  // Takes ownership of one box arriving through the pipe. **A unit that meets its
  // opposite here never joins the pile** — see `_cancel` — so this is also where
  // that check has to happen, before the box is given a slot of its own.
  //
  // Otherwise: stand it in the next slot, **horizontal travel only** — the box
  // came through the bore on the deck datum and the fill line is the deck datum,
  // so the round-trip below already lands it at exactly the right height and only
  // x is left to change.
  async admit(box) {
    // **A pair cancels only when it is equal *and* opposite**, which is two tests now that
    // a box can be worth part of one. Opposite signs alone were enough while every box was
    // worth one; a ½ meeting a −1 is opposite but not equal, and what should survive is a
    // −½ — a box neither of them is. Drawing that means a *partial* annihilation, where the
    // survivor is redrawn to what is left of it, and nothing on this board does that yet.
    //
    // So an unequal pair simply both stand, and the pile's **total** is still right — it is
    // measured, not counted. What is wrong is only the drawing: two boxes standing where
    // the answer is one. That is reachable only from a row holding both signs at once,
    // which the machines cancel on contact so the deck never carries. See the rough edges.
    const top = this._boxes.at(-1);
    const value = Tally.valueOf(box);

    if (top && value !== 0 && value === -Tally.valueOf(top)) {
      return this._cancel(box, top);
    }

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

    // One more box standing (geometry) worth whatever it is worth (the reading).
    this.count++;
    this.total = snap(this.total + Tally.valueOf(box));
    this._updateReadout();

    // A course has closed: make room for the next five. The last course has
    // nowhere to go and does not drop, which is what "full" looks like — the
    // pile standing on a post with no travel left in it.
    if (this.count % Tally.PER_COURSE === 0 && this._dropped < this.drops) {
      this._dropped++;
      await tween(this._pan, { y: this._dropped * Tally.BOX }, Tally.DROP_MS);
    }

    return course;
  }

  // **A positive and a negative meeting on the scale, and neither surviving it.**
  // `admit` calls this instead of giving `box` a slot when the pile's own most
  // recent arrival — `top`, still standing wherever it landed — is its opposite:
  // a unit owed and a unit held are the same box, and the scale is not the place
  // that keeps a ledger of which came first. Only the top of the pile is ever
  // asked, so a run of same-signed boxes never pays this check, and a run of
  // opposite signs cancels one pair per arrival, most recent first — the same
  // order they'd unwind in by hand.
  //
  // **Move, then vanish, then the readout catches up** — the three beats the
  // request asked for. `top` never moves: `box` travels to it, because `top` is
  // already standing where it is going to disappear and the arrival is the thing
  // that has to be seen crossing the deck to meet it.
  async _cancel(box, top) {
    // The same reparenting round-trip `admit` does — `box` arrives from the
    // bore, `top` is already a child of the pan.
    const world = box.getGlobalPosition();
    this._pan.addChild(box);
    box.position.copyFrom(this._pan.toLocal(world));

    await tween(box, { x: top.x, y: top.y }, Tally.SLIDE_MS);

    await Promise.all([
      tween(box, { alpha: 0 }, Tally.CANCEL_FADE_MS),
      tween(top, { alpha: 0 }, Tally.CANCEL_FADE_MS),
    ]);

    // `top` was standing in `_boxes`; `box` never joined it. Popping is enough —
    // `top` is guaranteed to be the last element, since it was read off `.at(-1)`
    // and nothing has touched the array since.
    this._boxes.pop();
    box.removeFromParent();
    box.destroy({ children: true });
    top.removeFromParent();
    top.destroy({ children: true });

    this.count--;
    this.total = snap(this.total - Tally.valueOf(top));
    this._updateReadout();

    // **If the box just cleared was the one that closed its course, the plate
    // has a drop it no longer owes.** Recomputed from the new count rather than
    // decremented in place, so this is right whether or not `top` actually
    // triggered a drop when it landed (capacity can cap `_dropped` short of
    // every multiple of five) — `_dropped` is simply set to what `admit` would
    // have left it at for a pile this size, and the plate rises to match.
    const owedDrops = Math.min(Math.floor(this.count / Tally.PER_COURSE), this.drops);
    if (owedDrops < this._dropped) {
      this._dropped = owedDrops;
      await tween(this._pan, { y: this._dropped * Tally.BOX }, Tally.DROP_MS);
    }

    return null;
  }

  // **The inverse of `admit`: what the scale weighed, given back.**
  //
  // A board that solves for an unknown has to be able to run the answer back out
  // again — `15 ÷ 3` is not a thing the scale can do, but handing the fifteen to
  // a run that can is. See `test/inverse.html`.
  //
  // **The pile drains from the top course, and within it from the far side.** A
  // course fills right to left (see `_slotX`), so slot 0 is the box standing
  // furthest from the bore — and therefore the only one in its course with clear
  // paper between it and whatever is waiting on the other side of the plate.
  // Taking slot 0 first means each box that leaves has already been stepped
  // clear of by the one before it, which is the same rule `_slotX` follows on
  // the way in, read the other way round.
  //
  // **The plate rises first, so the box leaves from the fill line.** A box
  // arrives on the deck datum and it has to leave on it too, or the pile would
  // be handing cargo back from wherever the plate happened to have carried it.
  // The rise is recomputed from the pile's own depth rather than counted down,
  // exactly as `_cancel` does it: `_dropped` is simply set to what `admit` would
  // have left it at for the courses that are still standing.
  //
  // `into` is the layer the box is handed to, the way `Consist.detachLeading`
  // takes one — the scale gives up ownership here, and the travel that carries
  // the box away belongs to the run and not to the scale. It keeps the world
  // position it had on the plate, so nothing jumps.
  //
  // `ease` is how the plate's own rise is distributed. A page whose run is drawn at one
  // constant speed needs the mechanism feeding it to move at one too, or the scale is the
  // only thing on the sheet that accelerates.
  //
  // Returns the box, or null if there is nothing left to give back.
  async release(into = this.parent, { ease } = {}) {
    if (!this._boxes.length) return null;

    const course = Math.floor((this._boxes.length - 1) / Tally.PER_COURSE);

    const owed = Math.min(course, this.drops);
    if (owed < this._dropped) {
      this._dropped = owed;
      await tween(this._pan, { y: this._dropped * Tally.BOX }, Tally.DROP_MS, ease);
    }

    const [box] = this._boxes.splice(course * Tally.PER_COURSE, 1);
    this.total = snap(this.total - Tally.valueOf(box));

    this.count--;
    this._updateReadout();

    // The same reparenting round-trip `admit` makes, run backwards.
    const world = box.getGlobalPosition();
    into.addChild(box);
    box.position.copyFrom(into.toLocal(world));

    return box;
  }

  // **A course fills right to left**, so the far slot is taken first and every
  // box after it stops one box short of the one already standing.
  //
  // That is not a preference, it is the only order that does not draw one box
  // through another. Everything that reaches the scale arrives through the bore,
  // and the bore is to the **left** of the pan — so a box always travels
  // rightward to its place. Filling left to right would put the first box in the
  // near slot and then send every box after it straight over the top of it to
  // reach a slot further out. Taking the far slot first means each arrival stops
  // short of the last, and the pile closes up towards the bore.
  //
  // It is the same rule `convertVariable`'s extract follows when it sends the
  // first unit out furthest, and for the same reason.
  //
  // A Crate is drawn up from its base and a Tile hangs from its top-left, so the
  // two land on the same slot from different corners — the same split
  // `Consist._layOut` makes, for the same reason.
  _slotX(box, slot) {
    const left = this.deckX + (Tally.PER_COURSE - 1 - slot) * Tally.BOX;
    return box instanceof Crate ? left + Tally.BOX / 2 : left;
  }

  // **The scale as it would be after a run, without the run.** Stands `boxes` in the slots
  // they would have landed in and drops the plate as many courses as that fills, with nothing
  // animated — for a board that opens on a *finished* factory rather than on an empty one.
  // See `test/inverse.html`, where `3x = 15` has to be standing there before the player is
  // asked what `x` was.
  //
  // Every rule `admit` follows still holds: courses of five, right to left, the plate
  // dropping one box each time a course closes. What is skipped is only the travel.
  preload(boxes) {
    for (const box of boxes) {
      if (this.full) {
        throw new Error(`The scale holds ${this.capacity} and is full`);
      }

      const slot = this.count % Tally.PER_COURSE;

      this._pan.addChild(box);

      // **Height is a function of how far the plate had already dropped when this box
      // arrived**, and getting that wrong stacks every course in the same place.
      //
      // `admit` never sets y at all: a box keeps the world position it had on the deck, and
      // the plate then carries it down when its course closes. So a box admitted while the
      // plate had dropped `d` times ends up `d` boxes *higher* in the pan's own space, which
      // is what leaves the fill line unmoved at the deck while the pile grows under it.
      //
      // A Crate stands on its base and a Tile hangs from its top-left, so each meets that
      // line from its own origin — the same reconciliation `_slotX` makes across x.
      const lift = this._dropped * Tally.BOX;
      const rest = box instanceof Crate ? 0 : -UnitTile.SIZE;
      box.position.set(this._slotX(box, slot), rest - lift);

      this._boxes.push(box);
      this.count++;
      this.total = snap(this.total + Tally.valueOf(box));

      if (this.count % Tally.PER_COURSE === 0 && this._dropped < this.drops) {
        this._dropped++;
      }
    }

    this._pan.y = this._dropped * Tally.BOX;
    this._updateReadout();
  }

  clear() {
    for (const box of this._boxes) {
      box.removeFromParent();
      box.destroy({ children: true });
    }

    this._boxes = [];
    this.count = 0;
    this.total = 0;
    this._dropped = 0;
    this._pan.y = 0;
    this._updateReadout();
  }
}
