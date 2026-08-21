import { Container, Graphics } from 'pixi.js';
import { MachineDrawing } from './MachineDrawing.js';
import { tween } from '../../utils/animate.js';
import { theme } from '../../theme.js';

// **A machine announcing that its turn has come** — a small ring at the body's top
// right, open while idle, filled while the machine has the floor, with concentric
// rings pulsing off it the whole time it is working.
//
// The board runs in **precedence order, not belt order**, so at any moment one
// machine out of several is the one about to act and the others are standing
// still. Nothing on the sheet says which. That is the gap this fills: the drive
// lever starts the run and the belt says the deck is moving, but a `×` three cells
// downstream binding before a `+` on its left is currently a thing the player can
// only infer from the result.
//
// **Three states, and they are the whole interface:**
//
//   activate()  the one-shot claim — "this one, now". Resolves when the ring is lit.
//   run()       the sustained loop while the machine is actually working.
//   stop()      stand down. Resolves once the ring has gone dark again.
//
// **The first two are different claims and that is why they are two calls.**
// `activate` is *my turn, and I am taking what is on my left*, made before anything
// moves — it is the one that carries precedence. `run` is only *working now*.
// Collapsing them into one signal keeps the half that fills the time and loses the
// half that teaches the ordering.
//
// ------------------------------------------------------------------ the drawing
//
// A broadcast, deliberately: rings go out in every direction and say *this machine*
// without saying anything about what it will act on. A pointing indicator was drawn
// against this and removed — see `test/animate_machine.js` for what it cost. A
// telescoping mast was drawn against it too, and was itself replaced: it put the
// claim in a place nothing else on the machine ever stands (the air above the
// shoulder), when a fixed light on the casing says the same thing with one drawing
// instead of two states of a moving one.
//
// Authored in the machine's own **NOMINAL 128 units** and scaled by the caller's
// size, the way `MachineDrawing` authors everything, so the ring keeps its
// proportions at any tile size. It sits at the body's top-right corner because that
// is the only clear ground on top of a machine: the hopper's flare takes the centre
// out to x = 93.3, and the body ends at 100.
export class SignalMast extends Container {
  // Inset from the body's top-right corner — clear of the hopper flare on the left,
  // clear of the body's own outline stroke on the other two sides, so the ring's
  // own stroke never collides with either.
  static DOT_X = MachineDrawing.BODY.x + MachineDrawing.BODY.width - 10;
  static DOT_Y = MachineDrawing.BODY.y + 10;

  static DOT_RADIUS = 5;
  static DOT_STROKE_WIDTH = 2;

  // How far a ring gets before it is spent. Close to the light on purpose: the
  // signal has to read as coming *off* the machine rather than as a disturbance it
  // happens to be standing in, and a wave that reaches across a cell starts
  // competing with the machine beside it for whose signal it is.
  static RING_RADIUS = 31;

  // **Three pulses, one at a time, and then it has said its piece.**
  //
  // Two things here and they are separate. `RING_COUNT` is how many rings a run
  // emits **in total** — not how many are in flight, and not per burst. And
  // `RING_INTERVAL_MS` is the whole of the life, so the next ring leaves the light
  // exactly as the last one dies: **one circle on the wave at any instant**, three
  // of them in sequence, which is what makes them read as three *pulses* rather
  // than as a standing wave you have to count.
  //
  // Three concentric rings expanding together was an earlier drawing and it was
  // one thing too many going on — the eye reads a texture rather than an event, and
  // an event is what a machine taking its turn is.
  //
  // **What sustains the running state is the light staying lit**, not the rings.
  // The pulses are the announcement; the filled ring is the machine saying it is
  // still the one working, and `stop()` — the machine turning off — is what dims it.
  // **The whole announcement fits in one second**, and that is a budget rather
  // than a set of tastes: `SchematicScene._announce` awaits the light and then the
  // burst, so what the run pays before any cargo moves is exactly
  // `EXTEND_MS + RING_COUNT × RING_INTERVAL_MS` — 160 + 3 × 280 = **1000ms**.
  // Move any of the three and check that sum, because it is the one number the
  // player feels: it is spent once per machine, into a completely still drawing,
  // and a four-machine chain pays it four times before the answer is out.
  //
  // **`RING_INTERVAL_MS` stays equal to `RING_LIFE_MS`** whatever they are set to.
  // That is what keeps one circle on the wave at any instant: the next ring leaves
  // the light exactly as the last one dies. Shortening the life alone would overlap
  // them into the standing wave this drawing was chosen against.
  static RING_COUNT = 3;
  static RING_LIFE_MS = 280;
  static RING_INTERVAL_MS = this.RING_LIFE_MS;
  static RING_ALPHA = 0.85;

  // The claim going up and coming down. Kept as two separate budgets for the reason
  // they always were: the light going out is the claim being withdrawn, not the
  // work, so it is quicker than the light coming on.
  static EXTEND_MS = 160;
  static STOW_MS = 140;

  static RING_WIDTH = 1.6;

  constructor({ size = MachineDrawing.NOMINAL } = {}) {
    super();

    this.scale.set(size / MachineDrawing.NOMINAL);

    this._running = false;

    this._dot = this._buildDot();

    this._rings = new Container();
    this.addChild(this._rings);
  }

  // **Two circles, not one drawing with two colours.** The ring — paper-filled and
  // stroked in ink — is the idle state and is always there, the same way a hole in
  // the hatching would be; the fill on top of it is `alpha`-only and starts
  // invisible, so activating is a fade rather than a redraw. Only the fill needs a
  // stroke of its own: the ring's own outline already frames it once it is lit.
  _buildDot() {
    const { DOT_X, DOT_Y, DOT_RADIUS, DOT_STROKE_WIDTH } = SignalMast;

    const ring = new Graphics()
      .circle(DOT_X, DOT_Y, DOT_RADIUS)
      .fill(theme.sheet)
      .circle(DOT_X, DOT_Y, DOT_RADIUS)
      .stroke({ width: DOT_STROKE_WIDTH, color: theme.line });

    const fill = new Graphics().circle(DOT_X, DOT_Y, DOT_RADIUS).fill(theme.line);
    fill.alpha = 0;

    this.addChild(ring, fill);
    return fill;
  }

  get isRunning() {
    return this._running;
  }

  // Lit. Resolves once the fill is fully in, so a caller can hold the beat before
  // the work starts.
  activate() {
    return tween(this._dot, { alpha: 1 }, SignalMast.EXTEND_MS);
  }

  // **Three pulses, and then the light just stays lit.** Activating says "my
  // turn"; this says "working now" — two different things a machine has to be able
  // to say, and the reason `activate` and `run` are separate calls rather than one.
  //
  // The burst is finite by design (see `RING_COUNT`), so `_running` goes false when
  // the third pulse is away and calling this again replays it. That is what makes
  // the `Run` button useful for tuning; `stop` cuts a burst short and is what the
  // machine turning off looks like.
  //
  // **It resolves when the last pulse has faded**, so a caller can hold the rest of
  // a sequence behind the announcement rather than guessing at a delay — which is
  // what the bench does: nothing moves on the deck until the machine has finished
  // saying it is the one about to move it.
  run() {
    if (this._running) return Promise.resolve();

    this._running = true;
    return this._emit();
  }

  async _emit() {
    for (let i = 0; i < SignalMast.RING_COUNT; i++) {
      if (!this._running || this.destroyed) return;

      this._ring();
      await pause(SignalMast.RING_INTERVAL_MS);
    }

    this._running = false;
  }

  // One ring, drawn at the size it will finish at and scaled up out of the light,
  // so the circle it grows from is the light's own. The stroke thickens as it goes,
  // which the fade more than covers — drawing each ring at its true radius per
  // frame would be the alternative and it buys nothing at this size.
  _ring() {
    const { DOT_X, DOT_Y, DOT_RADIUS, RING_RADIUS } = SignalMast;

    const ring = new Graphics()
      .circle(0, 0, RING_RADIUS)
      .stroke({ width: SignalMast.RING_WIDTH, color: theme.line });

    ring.position.set(DOT_X, DOT_Y);
    ring.scale.set(DOT_RADIUS / RING_RADIUS);
    ring.alpha = SignalMast.RING_ALPHA;

    this._rings.addChild(ring);

    Promise.all([
      tween(ring.scale, { x: 1, y: 1 }, SignalMast.RING_LIFE_MS),
      tween(ring, { alpha: 0 }, SignalMast.RING_LIFE_MS),
    ]).then(() => {
      if (!ring.destroyed) ring.destroy();
    });
  }

  // Dark. Rings already in flight are left to finish on their own — cutting them
  // short would read as the signal being switched off rather than as the machine
  // having finished.
  stop() {
    this._running = false;
    return tween(this._dot, { alpha: 0 }, SignalMast.STOW_MS);
  }
}

// A bare wait. `utils/animate.js` has no equivalent and one line here is cheaper
// than a second export nothing else asks for.
function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
