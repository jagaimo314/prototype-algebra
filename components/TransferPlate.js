import { Container, Graphics } from 'pixi.js';
import { theme } from '../theme.js';
import { ConveyorBelt } from './ConveyorBelt.js';

// The dead plate bridging two conveyors that meet end to end.
//
// Two belts parted by `ConveyorBelt.SEAM_GAP` keep one continuous cell rhythm,
// but their decks still fall away around the end barrels — a crate crossing the
// join would drop into the dip. The plate spans **barrel axis to barrel axis**,
// which with that gap works out to exactly one cell pitch, so the transfer is a
// whole cell like every other and nothing has to be drawn as a special case.
//
// It is the same thickness as the chain band, so the carrying surface reads as
// one unbroken line from one belt to the next. That is the whole job.
//
// Local origin is the **left belt's head barrel axis at deck level**, so
// `plate.position.set(left.x + left.headX, left.y)` is the whole placement.
// Drawn after both belts, since it lies over the barrels it bridges.
export class TransferPlate extends Container {
  static DETAIL_WIDTH = 1.3;
  static HAIRLINE_WIDTH = 0.9;
  static HAIRLINE_ALPHA = 0.8;

  constructor({
    width = ConveyorBelt.CELL_PITCH,
    thickness = ConveyorBelt.BAND,
    bracketDepth = 0,
  } = {}) {
    super();

    this.plateWidth = width;
    this.thickness = thickness;

    // A hairline bracket down to the frame, so the plate is visibly carried
    // rather than floating between the two belts.
    if (bracketDepth > 0) {
      const bracket = new Graphics()
        .moveTo(width / 2, thickness)
        .lineTo(width / 2, bracketDepth)
        .stroke({
          width: TransferPlate.HAIRLINE_WIDTH,
          color: theme.line,
          alpha: TransferPlate.HAIRLINE_ALPHA,
        });
      this.addChild(bracket);
    }

    const plate = new Graphics().rect(0, 0, width, thickness).fill(theme.sheet);
    plate.rect(0, 0, width, thickness).stroke({ width: TransferPlate.DETAIL_WIDTH, color: theme.line });
    this.addChild(plate);
  }
}
