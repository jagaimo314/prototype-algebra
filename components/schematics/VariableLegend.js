import { Container, Graphics, Text } from 'pixi.js';
import { UnitTile } from '../units/UnitTile.js';
import { VariableTile } from '../units/VariableTile.js';
import { tween } from '../../utils/animate.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

// What an unknown is worth, said once, in the terms the board already uses: a
// variable carrier, an equals sign, and the collection it stands for — so the
// claim is made in carriers rather than in a sentence about carriers. The units
// are packed flush the way a `Consist` packs a row, because five boxes touching
// *are* five; a gap between them would read as spacing rather than as quantity.
//
// **This is not the `Legend` component.** That one is the sheet's own key — a
// swatch worth one, in the top margin, true of every carrier on the paper. This
// is a statement about a *particular* value, and it is spent: it says its piece,
// hands its units over to the crate that was standing for them, and stops being
// a claim about anything. `hasCompacted` is that difference made checkable.
//
// It draws its own attention (the ring) and its own spending (`compact`), but it
// knows nothing about the tile it is a legend *for* — joining the two is
// `utils/convertVariable.js`, so a legend can be pulsed, or read, or left alone
// without any of that machinery coming with it.
//
// Local origin is the row's top-left, like a `Tile`'s, so a caller places it the
// same way it places anything else on the sheet.
export class VariableLegend extends Container {
  static UNITS = 5;
  static GAP = 12;
  static FONT_SIZE = 20;

  // The ring is a highlight, so it has no fill — a filled one would be a panel,
  // and the drawing has no panels.
  static RING_PAD = 10;
  static RING_RADIUS = 10;
  static RING_WIDTH = 2;

  // **Scale only, struck on at full strength.** The beats are one number
  // breathing and nothing else; the only opacity in the whole gesture is the
  // fade at the end, which is the ring leaving rather than part of the beat.
  static PULSE = { scale: 1.06, ms: 300, times: 2, fadeOutMs: 380 };

  // The units file left rather than converging as a block, and the sign goes
  // only once there is nothing on the right of it to relate the crate to.
  static COMPACT = { ms: 420, stagger: 70, fadeMs: 300 };

  constructor(stage, {
    units = VariableLegend.UNITS,
    displayMode = VariableTile.DISPLAY.VISUAL,
    symbol,
    compacted = false,
  } = {}) {
    super();

    this._stage = stage;
    this.unitCount = units;
    this._hasCompacted = compacted;

    // Nothing in a legend takes the pointer — it is a reference, not something
    // to pick up, the way `Consist` refuses it for units standing on the belt.
    this.key = new VariableTile(stage, {
      displayMode,
      ...(symbol === undefined ? {} : { value: symbol }),
    });
    this.key.eventMode = 'none';

    // Centred on the row's own height rather than on a number, so it keeps its
    // place if a carrier is ever resized.
    this.equals = new Text({
      text: '=',
      style: {
        fontFamily: 'Arial',
        fontSize: VariableLegend.FONT_SIZE,
        fontWeight: 'bold',
        fill: theme.line,
      },
      resolution: textResolution(),
    });
    this.equals.anchor.set(0, 0.5);
    this.equals.position.set(this.key.unitSize + VariableLegend.GAP, this.key.unitSize / 2);

    // Added before the units and the key, so both pass in front of it on their
    // way left. A unit sliding *under* the sign would read as going behind the
    // legend rather than into the crate.
    this.addChild(this.equals);

    let x = this.equals.x + this.equals.width + VariableLegend.GAP;
    this.units = [];

    for (let i = 0; i < units; i++) {
      const unit = new UnitTile(stage);
      unit.eventMode = 'none';
      unit.position.set(x, 0);
      this.addChild(unit);
      this.units.push(unit);
      x += unit.unitSize;
    }

    // The key goes on **last**, so it is the topmost thing in the row: that is
    // the whole mechanism by which the units disappear when they arrive
    // underneath it. They are the same size as the crate and land exactly on it,
    // so nothing has to fade or shrink — five boxes go in and the drawing shows
    // one.
    this.addChild(this.key);

    // Not `width`/`height`: those are Pixi's bounds-derived accessors, and
    // assigning to them rescales the container.
    this.legendWidth = x;
    this.legendHeight = this.key.unitSize;

    this.ring = this._createRing();
    this.addChild(this.ring);

    if (compacted) this._settleCompacted();
  }

  // Whether this legend has already spent itself. A second conversion against
  // the same legend skips straight to the crate — the claim has been made, and
  // making it again would say the two unknowns were separately argued for.
  get hasCompacted() {
    return this._hasCompacted;
  }

  // Authored about its own origin so `scale` pulses it from the middle, then
  // stood at the centre of what it encloses. Invisible until it is called for:
  // an idle legend is a statement, not something being pointed at.
  _createRing() {
    const { RING_PAD, RING_RADIUS, RING_WIDTH } = VariableLegend;

    const ring = new Graphics()
      .roundRect(
        -this.legendWidth / 2 - RING_PAD,
        -this.legendHeight / 2 - RING_PAD,
        this.legendWidth + RING_PAD * 2,
        this.legendHeight + RING_PAD * 2,
        RING_RADIUS,
      )
      .stroke({ width: RING_WIDTH, color: theme.line });

    ring.position.set(this.legendWidth / 2, this.legendHeight / 2);
    ring.alpha = 0;

    return ring;
  }

  // Grows a few percent and goes back — twice — then leaves. The ring is drawn
  // once and never redrawn; a pulse is one number on a container.
  async pulse() {
    const { PULSE } = VariableLegend;
    this.ring.alpha = 1;

    for (let i = 0; i < PULSE.times; i++) {
      await tween(this.ring.scale, { x: PULSE.scale, y: PULSE.scale }, PULSE.ms);
      await tween(this.ring.scale, { x: 1, y: 1 }, PULSE.ms);
    }

    await tween(this.ring, { alpha: 0 }, PULSE.fadeOutMs);
  }

  // The legend spends itself: the units file left into the crate that has been
  // standing for them, and the sign follows once there is nothing on its right.
  // Calling it twice is a no-op, which is what lets a caller ask without first
  // asking whether it has to.
  async compact() {
    if (this._hasCompacted) return;
    this._hasCompacted = true;

    const { COMPACT } = VariableLegend;

    await Promise.all(
      this.units.map(async (unit, i) => {
        await new Promise((resolve) => setTimeout(resolve, i * COMPACT.stagger));
        await tween(unit, { x: this.key.x }, COMPACT.ms);
      }),
    );

    await tween(this.equals, { alpha: 0 }, COMPACT.fadeMs);
  }

  // The end state without the motion, for a legend built after the claim has
  // already been made somewhere else.
  _settleCompacted() {
    for (const unit of this.units) unit.x = this.key.x;
    this.equals.alpha = 0;
  }
}
