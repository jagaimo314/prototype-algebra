import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';

// The counter in front of you: a lit top surface and the front face falling away
// below it, running off the bottom of the board.
//
// There is no ground line and no legs — nothing on this board stands on a floor,
// the same rule the conveyor follows. The desk is where it is because it is the
// near edge of the view, not because it is resting on anything.
//
// Local origin is the **top surface at the left edge of the board**, so the desk
// takes `DESK.y` unmodified and fills everything under it.
export class Desk extends Container {
  static EDGE_ALPHA = 0.35;

  constructor({ width, height, lipDepth }) {
    super();

    this.deskWidth = width;
    this.lipDepth = lipDepth;

    // The top, catching the window's light.
    const top = new Graphics().rect(0, 0, width, lipDepth).fill(theme.roomLight);
    this.addChild(top);

    // The front, out of it. Runs to the bottom of the board rather than to a
    // measured depth, so the desk has no far side and no floor under it.
    const front = new Graphics()
      .rect(0, lipDepth, width, height - lipDepth)
      .fill(theme.roomDeep);
    this.addChild(front);

    // One line where the two faces meet. The only edge the room draws, and it is
    // what the docket reads as lying on.
    const edge = new Graphics()
      .moveTo(0, lipDepth)
      .lineTo(width, lipDepth)
      .stroke({ width: 1.5, color: theme.roomShadow, alpha: Desk.EDGE_ALPHA });
    this.addChild(edge);
  }
}
