import { Circle, Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';

// The card stock a machine rests on while it's still in the tray. Only the
// background — the MachineTile itself stays a sibling on the stage so dragging
// it doesn't have to cross coordinate spaces mid-gesture.
//
// **`flippable` puts a control on the card**, and the card is the only place it can go: a
// machine standing in the run is committed, so the one moment its operator may change is
// while it is still a card in your hand. See `MachineFunction.INVERSE` for what turning it
// over means, and `test/inverse.html` for why the board needs it.
export class MachineCard extends Container {
  // **Kept equal to `layout.js`'s `CARD.width`/`CARD.height` by hand, not by
  // import** — the two are already read together everywhere a card is actually
  // built (`new MachineCard({ width: CARD.width, height: CARD.height })`), so
  // these only serve as this class's own no-argument default and as the stock
  // `ParenthesisCard.WIDTH`/`HEIGHT` read off directly. Move one, move both.
  static WIDTH = 158;
  static HEIGHT = 158;
  static CORNER_RADIUS = 2;
  static SHADOW_OFFSET = 3;
  static SHADOW_ALPHA = 0.3;

  // The flip control: a rotation arrow in the card's top-right corner. It sits in the
  // margin the card leaves around a 96px machine, so it never overlaps the drawing it
  // belongs to. `GRAB` is bigger than the arrow because a 22px target is not one.
  static FLIP = { inset: 28, radius: 11, grab: 20, width: 2 };

  constructor({ width = MachineCard.WIDTH, height = MachineCard.HEIGHT, flippable = false } = {}) {
    super();
    this.cardWidth = width;
    this.cardHeight = height;
    this.flippable = flippable;

    const { CORNER_RADIUS, SHADOW_OFFSET, SHADOW_ALPHA } = MachineCard;

    const shadow = new Graphics()
      .roundRect(SHADOW_OFFSET, SHADOW_OFFSET, width, height, CORNER_RADIUS)
      .fill({ color: 0x000000, alpha: SHADOW_ALPHA });
    this.addChild(shadow);

    const face = new Graphics()
      .roundRect(0, 0, width, height, CORNER_RADIUS)
      .fill(theme.stock)
      .stroke({ width: 1, color: theme.stockEdge });
    this.addChild(face);

    if (flippable) this._buildFlipControl();
  }

  // A rotation arrow: most of a circle, with a head on the open end so it reads as turning
  // rather than as a ring. Drawn in the sheet's own ink because it is a mark on the card,
  // not a part of the machine.
  //
  // **It stops the pointer reaching the tile.** The card is a *child* of the `MachineTile`,
  // whose `hitArea` covers the whole card and which starts a drag on `pointerdown` — so
  // without `stopPropagation` every tap on this control would also pick the machine up. Same
  // problem `Docket` solves the other way round, by measuring travel; here the control is a
  // distinct target, so stopping the event at it is both simpler and exact.
  _buildFlipControl() {
    const { inset, radius, grab, width } = MachineCard.FLIP;

    const cx = this.cardWidth - inset;
    const cy = inset;

    // Open at the upper left, so the head comes round the top the way a "turn over" mark is
    // usually drawn.
    const from = Math.PI * 0.95;
    const to = Math.PI * 0.55;

    const arrow = new Graphics();
    arrow.arc(cx, cy, radius, from, to);
    arrow.stroke({ width, color: theme.line, cap: 'round' });

    // The head, built off the tangent at the arc's open end rather than at a guessed angle,
    // so it still points the right way if the sweep is ever changed.
    const head = 5;
    const px = cx + radius * Math.cos(to);
    const py = cy + radius * Math.sin(to);
    const tx = -Math.sin(to);
    const ty = Math.cos(to);
    const nx = Math.cos(to);
    const ny = Math.sin(to);

    arrow
      .moveTo(px + nx * head, py + ny * head)
      .lineTo(px + tx * head * 1.5, py + ty * head * 1.5)
      .lineTo(px - nx * head, py - ny * head)
      .stroke({ width, color: theme.line, cap: 'round', join: 'round' });

    arrow.eventMode = 'static';
    arrow.cursor = 'pointer';
    arrow.hitArea = new Circle(cx, cy, grab);

    arrow.on('pointerdown', (event) => event.stopPropagation());
    arrow.on('pointertap', (event) => {
      event.stopPropagation();
      this.emit('fliptapped', this);
    });

    this.addChild(arrow);
    this.flipControl = arrow;
  }

  // How far a tile of this size sits inside the card once centred on it. Used
  // both to hang the card behind a tile and to convert a card's slot in the
  // tray into that tile's resting position, so the two can't drift apart.
  //
  // `height` defaults to `width` because most tiles are square — but a
  // belt-mounted machine is taller than it is wide, and centring it by its width
  // on both axes would hang it low on the card.
  inset(width, height = width) {
    return {
      x: Math.round((this.cardWidth - width) / 2),
      y: Math.round((this.cardHeight - height) / 2),
    };
  }
}
