import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';

// The counter in front of you: a surface running away from the wall, and the
// front face falling off the bottom of the board below it.
//
// There is no ground line and no legs — nothing on this board stands on a floor,
// the same rule the conveyor follows. The desk is where it is because it is the
// near edge of the view, not because it is resting on anything.
//
// Local origin is the **top surface at the left edge of the board**, so the desk
// takes `DESK.y` unmodified and fills everything under it.
//
// **The surface is nearly all of it, and it did not used to be.** This was a 26px
// lit lip with 304px of front face under it — which put the docket, at 571–699 on
// a board where the desk starts at 470, seventy-five pixels *below* the edge line
// and lying on the part that is supposed to be vertical. It read as a wall
// because it mostly was one. The proportions are swapped: the surface runs from
// the wall down past everything standing on it, and the front face is the last
// forty pixels.
//
// **The room is flat blocked colour and the desk stays flat with it.** A gradient
// down the surface and a soft contact band at the wall were tried and pulled: the
// wash read as a lighting effect laid over the room rather than as a surface, and
// in a room with no other shading anywhere it was the only thing being modelled.
// Depth is stated with an **edge** instead, which is what the rest of this folder
// does — the wall meets the surface at a hard line, and that line is doing the
// whole job the gradient was hired for.
export class Desk extends Container {
  // The near edge, where the surface turns down into the front face. A quiet
  // line: it separates two values that are already far apart.
  static EDGE_ALPHA = 0.45;

  // The back edge, where the surface meets the wall. **Hard, opaque and thicker**
  // — the two planes meeting there are close in value and it is the only mark
  // saying they are two planes at all, so it is the one edge in this room that
  // has to be seen rather than felt.
  static BACK_EDGE_WIDTH = 3;

  constructor({ width, height, surfaceDepth }) {
    super();

    this.deskWidth = width;
    this.surfaceDepth = surfaceDepth;

    // The surface, catching the window's light. One flat value.
    const surface = new Graphics()
      .rect(0, 0, width, surfaceDepth)
      .fill(theme.roomLight);
    this.addChild(surface);

    // The front, out of the light. Runs to the bottom of the board rather than
    // to a measured depth, so the desk has no far side and no floor under it.
    const front = new Graphics()
      .rect(0, surfaceDepth, width, height - surfaceDepth)
      .fill(theme.roomDeep);
    this.addChild(front);

    // Where the wall meets the surface. Stroked on the origin, so half of it
    // falls on the wall's side — a joint belongs to both planes.
    const back = new Graphics()
      .moveTo(0, 0)
      .lineTo(width, 0)
      .stroke({ width: Desk.BACK_EDGE_WIDTH, color: theme.roomDeep });
    this.addChild(back);

    // Where the surface turns down into the front face.
    const edge = new Graphics()
      .moveTo(0, surfaceDepth)
      .lineTo(width, surfaceDepth)
      .stroke({ width: 1.5, color: theme.roomShadow, alpha: Desk.EDGE_ALPHA });
    this.addChild(edge);
  }
}
