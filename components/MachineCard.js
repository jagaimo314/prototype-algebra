import { Container, Graphics } from 'pixi.js';
import { theme } from '../theme.js';

// The card stock a machine rests on while it's still in the tray. Only the
// background — the MachineTile itself stays a sibling on the stage so dragging
// it doesn't have to cross coordinate spaces mid-gesture.
export class MachineCard extends Container {
  static WIDTH = 168;
  static HEIGHT = 168;
  static CORNER_RADIUS = 2;
  static SHADOW_OFFSET = 3;
  static SHADOW_ALPHA = 0.3;

  constructor({ width = MachineCard.WIDTH, height = MachineCard.HEIGHT } = {}) {
    super();
    this.cardWidth = width;
    this.cardHeight = height;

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
