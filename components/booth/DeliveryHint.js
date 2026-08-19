import { Container, Graphics } from 'pixi.js';
import { tween } from '../../utils/animate.js';
import { theme } from '../../theme.js';

// **Take it to them.** A faded arrow lying on the desk between the docket and the
// customer, drifting along its own line and fading out, over and over, until the
// player picks the docket up.
//
// It exists because the delivery is the one gesture in the game the room does not
// otherwise teach. Tapping the docket is discoverable — it is the only line-art
// object in a blocked-colour room, so it is visibly the thing to touch — and the
// board beyond it teaches itself by experiment. But a drawing that has been filled
// in gives no sign that it now has somewhere to *go*, and a player who has just
// come back from the schematic is looking at exactly the same desk they left.
//
// **It is a tutorial affordance, and it is asked for rather than assumed.** Only a
// request carrying `showTutorial` gets one, which today is the first one and
// nothing else. The board's rule is still that new affordances should be shapes and
// states rather than captions — this is a shape, and it is the reason it is an
// arrow drifting rather than a word.
//
// **Why it is neither the docket's nor the customer's.** It spans them: it starts
// at one and points at the other, so it can be a child of neither without one of
// them owning a drawing about the other. `CounterScene` owns both, so it owns this.
//
// Local origin is the **tail**, so the whole hint is placed by where the gesture
// starts and the vector says the rest.
export class DeliveryHint extends Container {
  static SHAFT_WIDTH = 5;
  static HEAD_LENGTH = 22;
  static HEAD_HALF_WIDTH = 13;

  // How far along its own line the arrow travels per beat, as a fraction of the
  // vector, and what it does while travelling. **Drift plus fade, not a pulse in
  // place**: the gesture being asked for is a *drag*, so the hint has to have a
  // direction in it. A shape that grew and shrank where it stood would be saying
  // "look here", which is what the docket's own ring already says.
  static DRIFT = { fraction: 0.22, ms: 900, gapMs: 420, alpha: 0.5 };

  // Faded, and that is the whole of its manners. It lies over the desk while the
  // player is deciding, and an arrow at full strength on a board that carries no
  // words would be the loudest mark in the room — louder than the docket it is
  // pointing away from.
  //
  // Paper stock rather than a colour of its own: it is about the paper, it has to
  // read against the taupe of the desk, and nothing in this room introduces an ink
  // the palette does not already have.
  static COLOR = theme.sheet;

  constructor({ from, to }) {
    super();

    this.position.set(from.x, from.y);

    this._vector = { x: to.x - from.x, y: to.y - from.y };
    this._home = { x: from.x, y: from.y };
    this._drifting = false;

    this._arrow = this._buildArrow();
    this.alpha = 0;
    this.eventMode = 'none';
  }

  // Drawn along its own vector rather than along +X and rotated, because the head
  // has to sit square on the end of the shaft and a rotation would have to be
  // undone to measure anything. The shaft stops short of the head so the two do
  // not overlap into a thicker point.
  _buildArrow() {
    const { SHAFT_WIDTH, HEAD_LENGTH, HEAD_HALF_WIDTH, COLOR } = DeliveryHint;

    const { x: dx, y: dy } = this._vector;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;

    // The shaft's far end, one head back from the tip.
    const shaftEnd = { x: ux * (length - HEAD_LENGTH), y: uy * (length - HEAD_LENGTH) };

    const arrow = new Graphics()
      .moveTo(0, 0)
      .lineTo(shaftEnd.x, shaftEnd.y)
      .stroke({ width: SHAFT_WIDTH, color: COLOR, cap: 'round' });

    // The head, as a triangle on the tip: the two base corners are the shaft's end
    // pushed out along the perpendicular, which is the vector with its components
    // swapped and one negated.
    const px = -uy;
    const py = ux;

    arrow.poly([
      dx, dy,
      shaftEnd.x + px * HEAD_HALF_WIDTH, shaftEnd.y + py * HEAD_HALF_WIDTH,
      shaftEnd.x - px * HEAD_HALF_WIDTH, shaftEnd.y - py * HEAD_HALF_WIDTH,
    ]).fill(COLOR);

    this.addChild(arrow);
    return arrow;
  }

  get drifting() {
    return this._drifting;
  }

  // Runs until something stops it, for the same reason the docket's ring does: it
  // is asking for an action, so it ends when the action happens rather than after
  // a count of beats nobody chose.
  //
  // Idempotent, and it checks `destroyed` on every beat — the hint outlives one
  // docket but not the scene, and a loop tweening a destroyed container is the
  // failure mode every looping animation on this board has to answer for.
  async drift() {
    if (this._drifting) return;
    this._drifting = true;

    const { fraction, ms, gapMs, alpha } = DeliveryHint.DRIFT;
    const travel = { x: this._vector.x * fraction, y: this._vector.y * fraction };

    while (this._drifting && !this.destroyed) {
      this.position.set(this._home.x, this._home.y);
      this.alpha = alpha;

      await Promise.all([
        tween(this.position, {
          x: this._home.x + travel.x,
          y: this._home.y + travel.y,
        }, ms),
        tween(this, { alpha: 0 }, ms),
      ]);

      if (!this._drifting || this.destroyed) break;
      await wait(gapMs);
    }

    if (!this.destroyed) this.alpha = 0;
  }

  stop() {
    this._drifting = false;
    if (!this.destroyed) this.alpha = 0;
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
