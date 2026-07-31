// Every position in the game is expressed against a fixed logical board of this
// size. main.js scales the whole stage to fit the window rather than reflowing,
// so these numbers never change at runtime.
export const BOARD = { width: 1280, height: 800 };

export const GRID_UNIT_SIZE = 32;

// The drawing sheet. `margin` is the paper border on the left/right/bottom;
// `topMargin` is deeper to leave a band for the legend, the way a drafting
// sheet carries its key above the drawing.
//
// height = topMargin + rows * GRID_UNIT_SIZE + margin, so the drawing area
// works out to 928 x 448 — 29 x 14 cells.
export const SHEET = {
  x: 92,
  y: 40,
  width: 992,
  height: 528,
  margin: 32,
  topMargin: 48,
};

export const GRID_MAJOR_EVERY = 5;

// Top-left grid cell of the machine station. A machine is 128px — four cells —
// so this puts the station near the middle of the sheet.
export const DROPZONE_CELL = { col: 12, row: 5 };

// The row of machine cards laid on the table below the sheet. The row is
// centred on the sheet, so it stays balanced whatever the machine count is.
export const CARD = { y: 596, width: 168, height: 168, gap: 32 };

// Gap between the sheet's right edge and the output panel.
export const PANEL_GAP = 40;
