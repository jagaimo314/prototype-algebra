import { Container, Graphics } from 'pixi.js';
import { MachineDrawing } from './MachineDrawing.js';
import { tween } from '../../utils/animate.js';
import { theme } from '../../theme.js';

// **A machine announcing that its turn has come** — a mast that telescopes up out
// of the body's right shoulder, and concentric rings pulsing off its tip while the
// machine works.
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
//   activate()  the one-shot claim — "this one, now". Resolves when it is up.
//   run()       the sustained loop while the machine is actually working.
//   stop()      stand down. Resolves when it is stowed again.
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
// against this and removed — see `test/animate_machine.js` for what it cost.
//
// Authored in the machine's own **NOMINAL 128 units** and scaled by the caller's
// size, the way `MachineDrawing` authors everything, so the mast keeps its
// proportions at any tile size. It stands at the body's right shoulder because
// that is the only clear ground on top of a machine: the hopper's flare takes the
// centre out to x = 93.3, and the body ends at 100.
export class SignalMast extends Container {
  // Clear of the hopper flare, inside the body's right edge.
  static MAST_X = MachineDrawing.BODY.x + MachineDrawing.BODY.width - 4;

  // The mast rises **from the body's top edge**, which is also the line it is
  // clipped at — so it is seen to come out of the machine rather than to appear
  // above it.
  static BASE_Y = MachineDrawing.BODY.y;
  static MAST_HEIGHT = 56;

  static TIP_RADIUS = 5;

  // How far a ring gets before it is spent. Close to the tip on purpose: the
  // signal has to read as coming *off the mast* rather than as a disturbance the
  // machine happens to be standing in, and a wave that reaches across a cell
  // starts competing with the machine beside it for whose signal it is.
  static RING_RADIUS = 31;

  // **Three pulses, one at a time, and then it has said its piece.**
  //
  // Two things here and they are separate. `RING_COUNT` is how many rings a run
  // emits **in total** — not how many are in flight, and not per burst. And
  // `RING_INTERVAL_MS` is the whole of the life, so the next ring leaves the tip
  // exactly as the last one dies: **one circle on the wave at any instant**, three
  // of them in sequence, which is what makes them read as three *pulses* rather
  // than as a standing wave you have to count.
  //
  // Three concentric rings expanding together was the previous drawing and it was
  // one thing too many going on — the eye reads a texture rather than an event, and
  // an event is what a machine taking its turn is.
  //
  // **What sustains the running state is the mast being up**, not the rings. The
  // pulses are the announcement; standing extended is the machine saying it is
  // still the one working, and `stop()` — the machine turning off — is what takes
  // it down.
  // **The whole announcement fits in one second**, and that is a budget rather
  // than a set of tastes: `SchematicScene._announce` awaits the extend and then
  // the burst, so what the run pays before any cargo moves is exactly
  // `EXTEND_MS + RING_COUNT × RING_INTERVAL_MS` — 160 + 3 × 280 = **1000ms**.
  // Move any of the three and check that sum, because it is the one number the
  // player feels: it is spent once per machine, into a completely still drawing,
  // and a four-machine chain pays it four times before the answer is out.
  //
  // It was 420 + 3 × 900 = 3120ms, which is the right *shape* played far too
  // slowly — the claim reads as a wait rather than as an event.
  //
  // **`RING_INTERVAL_MS` stays equal to `RING_LIFE_MS`** whatever they are set to.
  // That is what keeps one circle on the wave at any instant: the next ring leaves
  // the tip exactly as the last one dies. Shortening the life alone would overlap
  // them into the standing wave this drawing was chosen against.
  static RING_COUNT = 3;
  static RING_LIFE_MS = 280;
  static RING_INTERVAL_MS = this.RING_LIFE_MS;
  static RING_ALPHA = 0.85;

  // How far the roof clip reaches on the three edges that are **not** the roof.
  // Only the bottom edge means anything — it is the line the mast comes out of —
  // so the other three are pushed far enough out to be irrelevant, the same way
  // `SchematicScene._clip` states its own rectangles.
  //
  // **It must not be derived from anything that gets tuned.** It was
  // `RING_RADIUS * 3`, which was fine at a radius of 62 and cut the mast in half
  // the moment the radius was halved: `MAST_X` is 96 and the clip's right edge had
  // come in to 93. A clip whose *irrelevant* edges move when a drawing constant
  // changes is a trap, so this is a flat multiple of the machine's own box.
  static CLIP_SPAN = MachineDrawing.NOMINAL * 3;

  // Part of the 1000ms budget above. The stow is **not** — it runs against
  // `_bringInTo` in the same `Promise.all`, so it costs the run nothing — but it
  // is kept shorter than the extend for the reason it always was: it is the
  // claim being withdrawn, not the work.
  static EXTEND_MS = 160;
  static STOW_MS = 140;

  static MAST_WIDTH = 2;
  static RING_WIDTH = 1.6;

  constructor({ size = MachineDrawing.NOMINAL } = {}) {
    super();

    this.scale.set(size / MachineDrawing.NOMINAL);

    this._running = false;

    this._rings = new Container();
    this.addChild(this._rings);

    this._boom = this._buildBoom();

    // **Two clips on the same line, because a mask has exactly one owner.** The
    // roof is the body's top edge, and both halves of this drawing are cut on it
    // for the same reason: everything here happens *above* the machine, and
    // anything that strays below it is either a mast that has not come out yet or
    // a wave washing over the drawing it is supposed to be pointing at.
    this._boom.mask = this._roofClip();
    this._rings.mask = this._roofClip();

    this._stow();
  }

  // Mast and tip in one container so a single `y` telescopes both. Its own origin
  // is the base, and it is authored **pointing up** — the same choice `DriveLever`
  // makes for its arm, so a position is one number and nothing is redrawn to move.
  _buildBoom() {
    const { MAST_X, BASE_Y, MAST_HEIGHT, TIP_RADIUS, MAST_WIDTH } = SignalMast;

    const boom = new Container();
    boom.position.set(MAST_X, BASE_Y);

    const mast = new Graphics()
      .moveTo(0, 0)
      .lineTo(0, -MAST_HEIGHT)
      .stroke({ width: MAST_WIDTH, color: theme.line });

    // Paper-filled, not hollow: the tip is a solid part of the drawing and rings
    // leaving it must not be seen passing through it.
    const tip = new Graphics()
      .circle(0, -MAST_HEIGHT, TIP_RADIUS)
      .fill(theme.sheet)
      .circle(0, -MAST_HEIGHT, TIP_RADIUS)
      .stroke({ width: MAST_WIDTH, color: theme.line });

    boom.addChild(mast, tip);
    this.addChild(boom);

    return boom;
  }

  // Everything above the body's top edge. A **sibling** of what it masks, standing
  // still while the boom slides through it — the same arrangement `_clipAbove`
  // makes for a fold going down a hopper, and for the same reason: the mast has to
  // be cut off at the line it emerges from rather than sliding over the machine.
  //
  // **The ring's copy is currently slack, and it is kept for the radius rather than
  // for today's drawing.** At `RING_RADIUS` 31 the outermost wave stops at y = 3,
  // well clear of the roof at 28, so nothing is ever cut — but the radius is the one
  // number here anybody will reach for, and without this a bigger one would silently
  // start washing circles across the machine's own hopper and body. What it would do
  // if it ever bit is the good part: a circle cut at the roof is an arc, which is
  // what a patent drawing would have used for a signal anyway.
  _roofClip() {
    const { BASE_Y, CLIP_SPAN } = SignalMast;

    const clip = new Graphics()
      .rect(-CLIP_SPAN, BASE_Y - CLIP_SPAN, CLIP_SPAN * 2, CLIP_SPAN)
      .fill(0xffffff);

    this.addChild(clip);
    return clip;
  }

  // Fully inside the body — the boom is pushed down by its own length **and the
  // tip's radius**, so an idle machine carries no extra mark at all. A box short of
  // that leaves a half-dome sitting on the shoulder, which is a housing this
  // drawing does not have.
  _stow() {
    const { BASE_Y, MAST_HEIGHT, TIP_RADIUS } = SignalMast;
    this._boom.y = BASE_Y + MAST_HEIGHT + TIP_RADIUS;
  }

  get isRunning() {
    return this._running;
  }

  // Up it comes. Resolves when the mast is standing, so a caller can hold the beat
  // before the work starts.
  activate() {
    return tween(this._boom, { y: SignalMast.BASE_Y }, SignalMast.EXTEND_MS);
  }

  // **Three pulses, and then the mast just stands there.** Extending says "my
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

  // One ring, drawn at the size it will finish at and scaled up into it, so the
  // circle it grows out of is the tip's own. The stroke thickens as it goes, which
  // the fade more than covers — drawing each ring at its true radius per frame
  // would be the alternative and it buys nothing at this size.
  _ring() {
    const { MAST_X, BASE_Y, MAST_HEIGHT, TIP_RADIUS, RING_RADIUS } = SignalMast;

    const ring = new Graphics()
      .circle(0, 0, RING_RADIUS)
      .stroke({ width: SignalMast.RING_WIDTH, color: theme.line });

    ring.position.set(MAST_X, BASE_Y - MAST_HEIGHT);
    ring.scale.set(TIP_RADIUS / RING_RADIUS);
    ring.alpha = SignalMast.RING_ALPHA;

    this._rings.addChild(ring);

    Promise.all([
      tween(ring.scale, { x: 1, y: 1 }, SignalMast.RING_LIFE_MS),
      tween(ring, { alpha: 0 }, SignalMast.RING_LIFE_MS),
    ]).then(() => {
      if (!ring.destroyed) ring.destroy();
    });
  }

  // Stand down. Rings already in flight are left to finish on their own — cutting
  // them short would read as the signal being switched off rather than as the
  // machine having finished.
  stop() {
    const { BASE_Y, MAST_HEIGHT, TIP_RADIUS, STOW_MS } = SignalMast;

    this._running = false;
    return tween(this._boom, { y: BASE_Y + MAST_HEIGHT + TIP_RADIUS }, STOW_MS);
  }
}

// A bare wait. `utils/animate.js` has no equivalent and one line here is cheaper
// than a second export nothing else asks for.
function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
