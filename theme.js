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
// **Warm and mid-toned, not cool and dark.** These were a blue-grey slate, which
// was the right room to be in while the window was a hole onto one flat value of
// night — the only thing behind the glass was an absence, so the interior carried
// the whole picture and carried it dark. `Background` put a lit beige office back
// there, and a cold near-black wall around a warm lit opening read as two
// unrelated pictures rather than as one room seen from another. So the wall took
// the brown out of what is through the window and came up about a third of a stop
// with it.
//
// **It is still clearly darker than what is through the glass**, and that has to
// stay true: the window is the bright thing in this room, and the docket lying on
// the desk has to be the brightest thing of all — it is paper, and paper is what
// the player picks up.
// **Taupe, and the word is doing work.** The first warm pass was a plain brown
// and read as one — a wooden room rather than a lit one. These are that brown
// with **half the saturation taken out and the luminance held exactly**, which
// is the definition of the colour: grey-brown, committed to neither. Each value
// is the literal midpoint between the brown it was and the neutral grey of the
// same weight, so the room got no lighter and no darker when it lost the wood.
//
// If these are ever retuned, retune them the same way — move the *lightness*
// deliberately and let saturation follow, rather than the other way round. The
// two orderings below are what the room is for; the hue is only how it feels.
const ROOM = {
  room: 0x5f5851, // the wall you are inside
  roomShadow: 0x413c37, // the reveal of the window opening
  roomLight: 0x837a71, // the lit face of the sill and the desk
  roomDeep: 0x383430, // the desk's front, out of the light

  outside: 0x0f1216, // the backstop under `Background`'s image

  // **DEPRECATED (candidate).** The pane's tint, and nothing reads it any more:
  // `Booth.GLASS_ALPHA` is 0. It was a half-opaque wash over the opening, which
  // worked while what was behind it was one flat value of night — it gave the
  // hole a surface. There is a lit room back there now and the wash only muddies
  // it. Kept because the pane is a real thing in this room and something may
  // still want to say so; if nothing does, this goes with `Booth._drawGlass`.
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
