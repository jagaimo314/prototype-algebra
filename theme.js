// Every colour the board draws with lives here. Two palettes share one shape,
// so switching the sheet from schematic to blueprint is a single assignment
// rather than a hunt through the drawing code.

export const SCHEMATIC = {
  // area outside the fixed board once the window doesn't match its ratio
  backdrop: '#241a10',

  table: 0x6f5133,
  tableLight: 0x83603d,
  tableDark: 0x543c24,
  tableEdge: 0x3f2c19,

  sheet: 0xf4f1e8,
  sheetEdge: 0xe0dbc9,

  // the ink everything on the sheet is drawn in
  line: 0x1a1a1a,

  gridDotAlpha: 0.17,
  gridMajorAlpha: 0.09,
  frameAlpha: 0.55,

  // the value moving through the factory, and the glyph drawn on it
  carrier: 0x1a1a1a,
  carrierLabel: 0xf4f1e8,

  // the card a machine sits on while it's still in the tray
  stock: 0xf4f1e8,
  stockEdge: 0xe0dbc9,

  // the verdict a finished run is washed in before the level advances or
  // resets — the only feedback the board gives, so it has to read at a glance
  correct: 0x2f7d4f,
  incorrect: 0xb03a2e,
};

export const BLUEPRINT = {
  backdrop: '#0a1b2e',

  table: 0x6f5133,
  tableLight: 0x83603d,
  tableDark: 0x543c24,
  tableEdge: 0x3f2c19,

  sheet: 0x123a63,
  sheetEdge: 0x0d2c4d,

  line: 0xdfeaf6,

  gridDotAlpha: 0.24,
  gridMajorAlpha: 0.14,
  frameAlpha: 0.55,

  carrier: 0xdfeaf6,
  carrierLabel: 0x123a63,

  stock: 0xe6dbc2,
  stockEdge: 0xc9b995,

  correct: 0x7fd6a0,
  incorrect: 0xf08a7d,
};

// The active palette. Swap this to BLUEPRINT to render the whole board on
// blueprint stock — nothing else needs to change.
export const theme = SCHEMATIC;
