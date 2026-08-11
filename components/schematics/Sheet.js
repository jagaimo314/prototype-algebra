import { Container, Graphics } from 'pixi.js';
import { Grid } from './Grid.js';
import { theme } from '../../theme.js';

// The drawing sheet pinned to the table: paper, a ruled border with zone ticks,
// and the play grid inside its margins. Owns the Grid so callers get one object
// to position, and exposes it as `.grid`.
//
// Nothing here is blueprint- or schematic-specific — the look comes entirely
// from the active palette in theme.js.
export class Sheet extends Container {
  // How the paper is *ruled*, as opposed to drawn on: the border, the frame
  // around the drawing area, and any division of the sheet into zones. Anything
  // that divides the paper should read at this weight rather than inventing its
  // own — see Tally, which rules the sheet in two.
  static RULE_WIDTH = 1;

  static BORDER_INSET = 10;
  static ZONE_TICK_LENGTH = 5;
  static ZONE_TICK_SPACING = 116;

  static SHADE_DEPTH = 120;
  static SHADE_STEPS = 24;
  static SHADE_ALPHA = 0.06;

  constructor({ width, height, margin, topMargin, unitSize, majorEvery }) {
    super();
    this.sheetWidth = width;
    this.sheetHeight = height;
    this.margin = margin;
    this.topMargin = topMargin;

    this._drawPaper();
    this._drawBorder();

    this.grid = new Grid({
      unitSize,
      width: width - margin * 2,
      height: height - topMargin - margin,
      style: 'dots',
      lineColor: theme.line,
      lineAlpha: theme.gridDotAlpha,
      majorEvery,
      majorColor: theme.line,
      majorAlpha: theme.gridMajorAlpha,
    });
    this.grid.position.set(margin, topMargin);
    this.addChild(this.grid);

    // Hairline around the drawing area, the way a sheet frames its drawing
    // inside the paper margin. Drawn after the grid so it sits on top.
    const frame = new Graphics()
      .rect(margin, topMargin, this.grid.getPixelWidth(), this.grid.getPixelHeight())
      .stroke({ width: Sheet.RULE_WIDTH, color: theme.line, alpha: theme.frameAlpha });
    this.addChild(frame);
  }

  _drawPaper() {
    const paper = new Graphics().rect(0, 0, this.sheetWidth, this.sheetHeight).fill(theme.sheet);
    this.addChild(paper);

    // Paper falls off toward the bottom and right, away from the light. Pixi
    // has no radial fill, so the falloff is stepped into thin bands of rising
    // alpha — a single rect would leave a visible hard seam.
    const { SHADE_DEPTH, SHADE_STEPS, SHADE_ALPHA } = Sheet;
    const band = SHADE_DEPTH / SHADE_STEPS;
    const shading = new Graphics();

    for (let i = 0; i < SHADE_STEPS; i++) {
      const alpha = (SHADE_ALPHA * (i + 1)) / SHADE_STEPS;
      const offset = i * band;

      shading
        .rect(0, this.sheetHeight - SHADE_DEPTH + offset, this.sheetWidth, band)
        .fill({ color: theme.sheetEdge, alpha });
      shading
        .rect(this.sheetWidth - SHADE_DEPTH + offset, 0, band, this.sheetHeight)
        .fill({ color: theme.sheetEdge, alpha });
    }

    this.addChild(shading);
  }

  // A ruled border with tick marks along it — the coordinate ruler a drawing
  // sheet carries, minus the letters, since the board stays wordless.
  _drawBorder() {
    const { BORDER_INSET: inset, ZONE_TICK_LENGTH: tick, ZONE_TICK_SPACING: spacing } = Sheet;
    const right = this.sheetWidth - inset;
    const bottom = this.sheetHeight - inset;

    const border = new Graphics().rect(inset, inset, right - inset, bottom - inset);

    for (let x = inset + spacing; x < right; x += spacing) {
      border.moveTo(x, inset).lineTo(x, inset + tick);
      border.moveTo(x, bottom).lineTo(x, bottom - tick);
    }
    for (let y = inset + spacing; y < bottom; y += spacing) {
      border.moveTo(inset, y).lineTo(inset + tick, y);
      border.moveTo(right, y).lineTo(right - tick, y);
    }

    border.stroke({ width: Sheet.RULE_WIDTH, color: theme.line, alpha: theme.frameAlpha });
    this.addChild(border);
  }

  // Top-left of the grid in this sheet's own coordinates.
  getGridOrigin() {
    return { x: this.margin, y: this.topMargin };
  }
}
