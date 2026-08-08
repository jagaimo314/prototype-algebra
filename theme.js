// Every colour the board draws with lives here. Two palettes share one shape,
// so switching the sheet from schematic to blueprint is a single assignment
// rather than a hunt through the drawing code.

// ------------------------------------------------------------------ the room
//
// The booth the drawing is looked at *in*: a wall with a service window, a desk,
// and whoever is standing at the glass. It is deliberately a different register
// from everything else in this file — flat blocked colour and light, no paper,
// no ink, none of the sheet's drawing conventions. That difference is the
// mechanic: the docket is the only line-art object in the room, so picking it up
// reads as picking up a drawing rather than as a menu opening.
//
// These are spread into **both** palettes, with the same values in each. The
// sheet changes stock when the palette switches; the room the sheet is lying in
// does not. Same keys, same numbers, on purpose — the palettes have to share one
// shape or the one-line switch at the bottom of this file stops working.
const ROOM = {
  room: 0x3b4149, // the wall you are inside
  roomShadow: 0x272c32, // the reveal of the window opening
  roomLight: 0x565d67, // the lit face of the sill and the desk
  roomDeep: 0x22262c, // the desk's front, out of the light

  outside: 0x0f1216, // whatever is beyond the glass
  glass: 0x2b333b,

  // The customer, until the art pass. **Lighter than `outside`, not darker.**
  // The obvious reading of a figure at a window is a silhouette against the
  // night, and it does not work: at the same value as what is behind them, and
  // with the glass muting both, they disappear. The booth's own light falls on
  // whoever is at the glass, so they are lit and the night is not.
  figure: 0x333a43,
  figureEdge: 0x848e99, // the rim that light leaves on them
};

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

  // the value moving through a machine, and the glyph drawn on it
  carrier: 0x1a1a1a,
  carrierLabel: 0xf4f1e8,

  // a carrier worth *minus* one. Deliberately **not** `incorrect`: a board full
  // of negative units is not a board full of wrong answers, and the verdict wash
  // has to keep meaning only that. This is a drawing red — an ink a draftsman
  // would have in the drawer next to the black one, dark enough to read as line
  // work on paper rather than as a highlight laid over it.
  negative: 0xa8322a,

  // the card a machine sits on while it's still in the tray
  stock: 0xf4f1e8,
  stockEdge: 0xe0dbc9,

  // the verdict a finished run is washed in before the level advances or
  // resets — the only feedback the board gives, so it has to read at a glance
  correct: 0x2f7d4f,
  incorrect: 0xb03a2e,

  ...ROOM,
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

  // The same ink one stop the other way: on navy the negative has to be *lighter*
  // than the stock to read at all, the way `line` is. Distinct from `incorrect`
  // for the same reason it is in SCHEMATIC, and close to it for the same reason
  // both are red — the two just aren't allowed to be the same key.
  negative: 0xf2938a,

  stock: 0xe6dbc2,
  stockEdge: 0xc9b995,

  correct: 0x7fd6a0,
  incorrect: 0xf08a7d,

  ...ROOM,
};

// The active palette. Swap this to BLUEPRINT to render the whole board on
// blueprint stock — nothing else needs to change.
export const theme = SCHEMATIC;
