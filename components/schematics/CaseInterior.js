import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';

// **What the drawing sheet is lying in: the inside of the press's case.**
//
// It replaced `DraftingTable`, and the reason is that the fiction moved out from
// under it. The board used to be a drawing pinned to a *drafting table*, and a
// full-bleed wood grain was the right ground for that. The board is now the plans
// inside a machine — the player opens a clamshell case on the desk and the drawing
// comes out of it — and a sheet of paper lying on a plank of oak inside a printer
// is a picture of two unrelated things.
//
// ------------------------------------------------------------- the composition
//
// **A frame, and plates filling what is left.** The sheet is not lying *on* a
// surface, it is lying *in* an opening:
//
//   - a **15px bezel** (`FRAME`) hugging the paper on all four sides, one step
//     lighter than everything around it because it is the face turned squarely
//     towards the light;
//   - a **top rail** above it, two **side plates** running the full height either
//     side, and a **vent panel** below — four large plates, all one value, told
//     apart by the seams between them the way panels on a real shell are;
//   - the vent **perforated**, because the band below the paper is where the
//     machine cards and the request note stand, and at 200-odd pixels deep and
//     full width it is the only stretch of interior big enough for a fine texture
//     to register at all.
//
// **This is what the wood was really doing.** Its grain was fine, but what carried
// the picture was broad lightness drifting across the board — contrast at a scale
// larger than a line. A flat fill gave that up and the frame is what gets it back,
// without a single mark that reads as *lighting* laid over the surface. Depth is
// stated with edges here, the way it is everywhere else in this room: a seam is a
// dark line with a lit one under it, never a gradient.
//
// **The frame is derived, never typed.** `opening` is where the sheet is, handed
// down by `SchematicScene` — no component reads `layout.js` — so the bezel is
// *about* the paper rather than a set of numbers that happen to surround it, and
// moving the sheet moves the machine around it.
//
// **`theme.pressFrame` is the same value the `Printer`'s open lid takes**, and that
// is deliberate: what frames the platen in the room is what frames the paper on the
// board, so the two are one part at two distances and the lift has no seam in it.
//
// Full-bleed: the backmost thing in `SchematicScene`, covering the whole board.
export class CaseInterior extends Container {
  // The bezel around the drawing. **Wide enough to be a part** — at eight it read
  // as a mount line, at fifteen as a moulding, and at twenty it is wide enough that
  // the four plates it is made of are visibly four plates rather than one mitred
  // ring. That is what the width is for; it is not a margin.
  static FRAME = 20;

  // A seam is **two marks, never one**. A single dark line is a drawn line; a dark
  // line with a lit edge under it is two panels meeting. That is the argument
  // `Desk.BACK_EDGE_WIDTH` makes for its own back edge, and it is the whole reason
  // this reads as hardware rather than as a diagram of hardware.
  static SEAM = { width: 2, alpha: 0.55, lipAlpha: 0.5 };

  // The punched vent field. **Regular, and that is the difference from grain**:
  // wood is random because a tree is, and a punched panel is a machine's output on
  // an exact pitch. Each hole is a dark core with a lit rim offset down-right — an
  // *edge*, not a gradient, so it reads as a hole without shading anything.
  //
  // The pitch is deliberately **not** commensurate with the sheet's own grid (32).
  // Where the dot grid shows through the paper's edge falloff, two rulings sharing
  // a pitch would beat against each other.
  static PERF = { pitch: 18, radius: 2.6, coreAlpha: 0.4, rimAlpha: 0.16 };

  // A dark seat, a lighter head, and one slot across it — three marks, the fewest
  // that reads as a screw rather than as a dot. **Sparse on purpose**: one at every
  // corner of every plate is a parts diagram, and what is wanted is the impression
  // of one. `corner` is how far in from a plate's corner they sit; the bezel's own
  // four sit in the middle of its 15px band and so take no inset at all.
  static FASTENER = { radius: 4, corner: 26, seatAlpha: 0.5, slotAlpha: 0.6 };

  // The case's own rim, just inside the board's edge. It is what stops a full-bleed
  // fill reading as *no background* rather than as a surface, and it is the one
  // mark that survived from the flat version this replaced.
  static EDGE = { width: 2, alpha: 0.6 };

  // `opening` is the sheet's own rectangle in board coordinates. Required: without
  // it there is nothing for the frame to be about, and a default would be a second
  // opinion about where the paper is.
  constructor({ width, height, opening }) {
    super();

    this.boardWidth = width;
    this.boardHeight = height;
    this.opening = opening;

    this._draw();
  }

  // The bezel's own rectangle — the opening grown by `FRAME` on every side. Every
  // plate boundary is measured off this, so the whole assembly moves as one if the
  // sheet does.
  get bezel() {
    const { FRAME } = CaseInterior;
    const { x, y, width, height } = this.opening;

    return {
      x: x - FRAME,
      y: y - FRAME,
      width: width + FRAME * 2,
      height: height + FRAME * 2,
      right: x + width + FRAME,
      bottom: y + height + FRAME,
    };
  }

  _draw() {
    const g = new Graphics();
    this.addChild(g);

    const bezel = this.bezel;

    // The plates, all one value. Laid as a single fill and then cut up by seams —
    // there is nothing to gain from four rects the same colour, and one rect is one
    // fewer place for a gap to open between them.
    g.rect(0, 0, this.boardWidth, this.boardHeight).fill(theme.pressInterior);

    // The vent, below the drawing. It runs the bezel's own width, so the side
    // plates read as continuous from the top of the board to the bottom and the
    // vent sits between them rather than under everything.
    const vent = {
      x: bezel.x,
      y: bezel.bottom,
      width: bezel.width,
      height: this.boardHeight - bezel.bottom,
    };

    g.rect(vent.x, vent.y, vent.width, vent.height).fill(theme.pressVent);
    this._perforate(g, vent);

    // The bezel: **four plates, not a ring.** Same value, butted rather than
    // mitred, and it is the joints that say so — see `_bezelPlates` for which of
    // them takes the corners and why.
    const frame = this._bezelPlates(bezel);
    for (const part of Object.values(frame)) {
      g.rect(part.x, part.y, part.width, part.height).fill(theme.pressFrame);
    }

    this._seams(g, bezel, frame);
    this._fasteners(g, bezel, vent);

    g.rect(1, 1, this.boardWidth - 2, this.boardHeight - 2)
      .stroke({ width: CaseInterior.EDGE.width, color: theme.pressShadow, alpha: CaseInterior.EDGE.alpha });
  }

  // ------------------------------------------------------------------ the seams

  // **The four plates the bezel is made of, and which of them takes the corners.**
  //
  // Top and bottom run the bezel's **full width**; left and right run only the
  // height between them. So the corners belong to the top and the bottom, and the
  // joints are four short butts on the verticals rather than four mitres on the
  // diagonals.
  //
  // That is a choice about what the thing is made of rather than about how it
  // looks. A mitred ring is one moulding cut and folded round; two long plates with
  // two short ones let in between them is four parts bolted to a chassis, which is
  // what the rest of this drawing says the machine is. It is also the ordinary way
  // to build a panel, because the two long pieces are the ones that carry.
  _bezelPlates(bezel) {
    const { x, y, width, height } = this.opening;
    const bottom = y + height;
    const right = x + width;

    return {
      top: { x: bezel.x, y: bezel.y, width: bezel.width, height: y - bezel.y },
      bottom: { x: bezel.x, y: bottom, width: bezel.width, height: bezel.bottom - bottom },
      left: { x: bezel.x, y, width: x - bezel.x, height },
      right: { x: right, y, width: bezel.right - right, height },
    };
  }

  _seams(g, bezel, frame) {
    // **The two long ones run the whole height of the board**, which is what makes
    // the side plates read as continuous and the rail, the bezel and the vent as
    // *let into* them rather than as four neighbours meeting at a cross. They also
    // do the bezel's left and right sides for free — drawing those again would put
    // the same line down twice and double its alpha where it overlapped.
    this._seamV(g, bezel.x, 0, this.boardHeight);
    this._seamV(g, bezel.right, 0, this.boardHeight);

    // The bezel against the rail above it and the vent below.
    this._seamH(g, bezel.x, bezel.y, bezel.width);
    this._seamH(g, bezel.x, bezel.bottom, bezel.width);

    // **The four butt joints, and they are what makes the bezel four plates.**
    // Each is a short seam across a side plate's own width, at the line where the
    // top or the bottom stops carrying and the side takes over. Without them the
    // frame is one ring in one value and there is nothing to see; with them the
    // corners belong visibly to the long plates.
    for (const side of [frame.left, frame.right]) {
      this._seamH(g, side.x, side.y, side.width);
      this._seamH(g, side.x, side.y + side.height, side.width);
    }

    // And the paper's own edge, where the sheet sits down into the opening. Struck
    // *on* the boundary, so half of it falls on the bezel and half is covered by
    // the paper — a joint belongs to both sides, which is the same reason
    // `Desk` strokes its back edge on the origin. No lit edge here: what is on the
    // far side of this line is the drawing, and a highlight there would be a
    // second border around it.
    const { width, alpha } = CaseInterior.SEAM;
    g.rect(this.opening.x, this.opening.y, this.opening.width, this.opening.height)
      .stroke({ width, color: theme.pressShadow, alpha });
  }

  _seamH(g, x, y, length) {
    const { width, alpha, lipAlpha } = CaseInterior.SEAM;

    g.moveTo(x, y).lineTo(x + length, y).stroke({ width, color: theme.pressShadow, alpha });
    g.moveTo(x, y + width).lineTo(x + length, y + width)
      .stroke({ width: 1, color: theme.pressFrame, alpha: lipAlpha });
  }

  _seamV(g, x, y, length) {
    const { width, alpha, lipAlpha } = CaseInterior.SEAM;

    g.moveTo(x, y).lineTo(x, y + length).stroke({ width, color: theme.pressShadow, alpha });
    g.moveTo(x + width, y).lineTo(x + width, y + length)
      .stroke({ width: 1, color: theme.pressFrame, alpha: lipAlpha });
  }

  // -------------------------------------------------------------- the fasteners

  _fasteners(g, bezel, vent) {
    const { FRAME } = CaseInterior;
    const { corner } = CaseInterior.FASTENER;

    // Four holding the bezel down, one in each corner of its band — the middle of
    // a 15px moulding, which is what a 4px head was sized to sit in.
    const half = FRAME / 2;
    for (const x of [bezel.x + half, bezel.right - half]) {
      for (const y of [bezel.y + half, bezel.bottom - half]) {
        this._fastener(g, x, y);
      }
    }

    // Two on each side plate, top and bottom, so the tall panels read as fixed at
    // both ends rather than floating.
    for (const x of [bezel.x / 2, (bezel.right + this.boardWidth) / 2]) {
      this._fastener(g, x, 30);
      this._fastener(g, x, this.boardHeight - 30);
    }

    // Four on the vent. Its top pair clears the machine cards, which stand a few
    // pixels below the bezel; its bottom pair sits on the board's own lower edge
    // inset, where the request note lies over one of them — a screw behind a sheet
    // of paper is what a screw behind a sheet of paper looks like.
    for (const x of [vent.x + corner, vent.x + vent.width - corner]) {
      this._fastener(g, x, vent.y + corner);
      this._fastener(g, x, this.boardHeight - corner);
    }
  }

  _fastener(g, x, y) {
    const { radius, seatAlpha, slotAlpha } = CaseInterior.FASTENER;

    g.circle(x, y, radius + 1).fill({ color: theme.pressShadow, alpha: seatAlpha });
    g.circle(x, y, radius).fill(theme.pressFrame);
    g.moveTo(x - radius * 0.7, y).lineTo(x + radius * 0.7, y)
      .stroke({ width: 1.2, color: theme.pressShadow, alpha: slotAlpha });
  }

  // ------------------------------------------------------------ the perforation

  _perforate(g, { x, y, width, height }) {
    const { pitch, radius, coreAlpha, rimAlpha } = CaseInterior.PERF;

    // Staggered row to row — what a real vent panel punches, and what stops the eye
    // finding columns in it.
    let row = 0;
    for (let cy = y + pitch; cy < y + height; cy += pitch) {
      const offset = row % 2 === 0 ? 0 : pitch / 2;

      for (let cx = x + pitch + offset; cx < x + width; cx += pitch) {
        g.circle(cx + 0.7, cy + 0.7, radius).fill({ color: theme.pressFrame, alpha: rimAlpha });
        g.circle(cx, cy, radius).fill({ color: theme.pressShadow, alpha: coreAlpha });
      }

      row++;
    }
  }
}
