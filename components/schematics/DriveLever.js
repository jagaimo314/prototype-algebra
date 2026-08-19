import { Container } from 'pixi.js';
import { DebugButton } from '../DebugButton.js';

// The control that starts the run.
//
// **This is currently a debug button, and deliberately so.** It draws a `RUN`
// button on the table's own tooling register — the same rectangle-with-a-word
// `DebugButton` puts on the RETURN control — because while the chain is being
// built and rebuilt the thing that matters is being able to drive the belt
// cheaply and see what it does.
//
// **The lever it replaced was not a worse drawing, and the argument for it is
// kept here rather than deleted**, because putting it back is a drawing change
// and nothing more — every caller talks to this class through `thrown`,
// `enabled`, `throwLever()`, `reset()` and `driverthrown`, and none of that
// changed. What was lost:
//
// - **The board carries no words**, and a lever says what it does by its shape.
//   A word is allowed here on exactly the terms `DebugButton`'s own header sets
//   out — this is *tooling*, and tooling is allowed a word — but a lever was the
//   version that needed no exception.
// - **A thrown lever stays visibly thrown**, which a button cannot do. That is
//   why `thrown` still dims this one: it is the weakest possible stand-in for a
//   handle resting in its forward detent, and it is the part of the lever most
//   worth getting back.
// - **The reverse position came free** — the same part, moved the other way, is
//   what a reverse run would have needed.
//
// Local origin is the **base of the control at its centreline**, unchanged, so
// it still stands on `LEVER` the way a Crate stands in a cell and `layout.js`
// needed no edit.
//
// Emits `driverthrown` once, when it is pressed.
export class DriveLever extends Container {
  static LABEL = 'RUN';
  static WIDTH = 96;
  static HEIGHT = 34;

  // What "thrown" and "not yet" look like now that there is no handle to rest in
  // a detent. Dimming is doing two jobs at once here — spent, and unavailable —
  // which a lever told apart by position and a drawn state eventually should.
  static SPENT_ALPHA = 0.35;

  constructor() {
    super();

    this.thrown = false;
    this._enabled = true;

    this._button = new DebugButton({
      label: DriveLever.LABEL,
      width: DriveLever.WIDTH,
      height: DriveLever.HEIGHT,
    });

    // Base at the centreline, so the origin means what it always meant.
    this._button.position.set(-DriveLever.WIDTH / 2, -DriveLever.HEIGHT);
    this.addChild(this._button);

    this._button.on('pressed', () => this._onTap());
  }

  // **`enabled` and `cursor` are forwarded, not stored on the container.** The
  // interactive object is the button *inside* this one, so `SchematicScene._syncLever`
  // setting them on the lever would otherwise change nothing at all — a disabled
  // drive would still light up on hover and still fire. Accessors keep that call
  // site exactly as it was written for the lever.
  get enabled() {
    return this._enabled;
  }

  set enabled(value) {
    this._enabled = value;

    this._button.eventMode = value ? 'static' : 'none';
    this.alpha = value ? 1 : DriveLever.SPENT_ALPHA;
  }

  get cursor() {
    return this._button.cursor;
  }

  set cursor(value) {
    this._button.cursor = value;
  }

  _onTap() {
    if (!this._enabled || this.thrown) return;
    this.throwLever();
    this.emit('driverthrown', this);
  }

  // Spends the control. Still returns a promise, because callers were written to
  // be able to start the run on the lever *landing* rather than on the click —
  // there is simply nothing to travel now, so it resolves immediately.
  throwLever() {
    this.thrown = true;
    this.enabled = false;
    this.cursor = 'default';

    return Promise.resolve();
  }

  // Ready to be driven again.
  reset() {
    this.thrown = false;
    this.enabled = true;
    this.cursor = 'pointer';

    return Promise.resolve();
  }
}
