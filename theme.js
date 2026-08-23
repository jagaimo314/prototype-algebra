// Every colour the board draws with lives here. Two palettes share one shape,
// so switching the sheet from schematic to blueprint is a single assignment
// rather than a hunt through the drawing code.

// ------------------------------------------------------------------ the room
//
// The booth the drawing is looked at *in*: a wall with a service window, a desk,
// and whoever is standing at the glass. It is deliberately a different register
// from everything else in this file — flat blocked colour and light, no paper,
// no ink, none of the sheet's drawing conventions. That difference is the
// mechanic: the only line-art surface in the room is the platen inside the
// press's lid, so opening the case reads as finding a drawing rather than as a
// menu opening.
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

// ----------------------------------------------------------------- the press
//
// The machine standing on the desk, and **the one thing in this room that is not
// the room**. The wall, the sill and the desk are warm taupe — surfaces, lit from
// a window; the press is cool gray, and the difference is the point: an appliance
// is a *manufactured object* set down in a room, not a piece of it. Put the shell
// in the room's own browns and the machine reads as furniture, which is exactly
// what it must not be — it is the thing the player operates.
//
// **The reference is a large-format office printer**, and the values are borrowed
// from one: a light shell in two steps (the deck catches the window the way the
// desk does, the front face sits a stop below it), hard dark recesses where
// anything goes in or out, and a dark plinth along the bottom. Nothing is shaded —
// this room states depth with edges, and a machine is no exception.
//
// **Two orderings have to survive any retune**, and they are the same two the room
// has. The shell stays clearly *lighter* than the desk it stands on, because it is
// the object and the desk is the ground. And the **platen stays lighter than the
// shell** — `sheet` is 0xf1f3f3 against `pressLight`'s 0xdadedf — because what is
// inside the case is paper, and paper is what the player is here for. A shell that
// creeps up to paper's value takes the case's whole reveal with it.
//
// **The paper and the shell now share a hue**, which they did not when this group
// was written: `sheet` was a cream and has been swung across to gray. A warm sheet
// inside a cool machine read as two pictures, and the fix was the paper's rather
// than the shell's — the machine is what the room is full of.
//
// Spread into **both** palettes with identical values, for the reason `ROOM` is:
// the sheet changes stock when the palette switches, the machine the sheet is
// lying in does not.
const PRESS = {
  press: 0xc9cdce, // the shell's main value — the front face
  pressLight: 0xdadedf, // the deck and the lid, turned up towards the window
  pressEdge: 0x9aa0a2, // a joint: where two panels of the shell meet

  // **The inside of the case**, and it is its own key rather than a reuse of
  // `pressDeep` because the two are different *kinds* of dark. This is a lit
  // surface seen up close — the lid's inner face from across the room, and the
  // whole ground behind the drawing sheet once the board is lifted out of it.
  // `pressDeep` is a **recess**: a place the shell is cut away, which has to stay
  // near-black to read as a hole.
  //
  // They were one key and one value, on the argument that the bezel and the ground
  // ought to be continuous across the lift. That argument survives — both still
  // take *this* — but sharing with the recesses meant the schematic's whole
  // background was pinned to whatever value made a notch read as a hole, and it sat
  // far too dark under a sheet of paper. Splitting them is what let it come up.
  // It is also **the plates**: `CaseInterior` fills the board with it and then
  // seams it into a top rail, two side plates and a vent, which is what makes the
  // ground an assembly rather than a surface. The plates share one value on
  // purpose — what tells them apart is the seams, the way it is on a real shell.
  pressInterior: 0x656d70,

  // **The frame the drawing sits in**, one step up: the 15px bezel `CaseInterior`
  // lays around the sheet, and — the same part at a different distance — the inner
  // face of the `Printer`'s lid. It is the lightest surface inside the case,
  // because it is the one turned squarely towards the light, and it is what the
  // seams' lit edges and the fasteners' heads are drawn in.
  //
  // **This is where the lift's continuity now lives.** It used to be
  // `pressInterior`, on the argument that the lid's bezel and the board's ground
  // should be one surface across the transition. The board has a bezel of its own
  // now, so the honest pairing is bezel to bezel: what frames the platen in the
  // room is what frames the paper on the board.
  pressFrame: 0x7c8589,

  // The perforated panel under the drawing, one step down — a vent, so it is
  // recessed from the plates around it. Where the machine cards stand.
  pressVent: 0x565d60,

  pressDeep: 0x3d4346, // a recess: the control panel's inset, and a notch's wall
  pressShadow: 0x23282b, // inside a notch, and the plinth the machine stands on

  // A panel lamp, lit. Deliberately not `correct`: these say what the machine is
  // doing, not whether an answer was right, and the palette's green means only the
  // second. There are two of them and they share one colour — what tells them apart
  // is *which lights first*, not a hue nobody was given a key to.
  pressLamp: 0xeaf3ee,

  // **A ring asking to be touched**, and the only white on this machine that is
  // not a lamp. It is its own key rather than a reuse of `pressLamp` for the
  // reason the lamps are not `correct`: a lamp says what the machine is *doing*
  // and a ring says *do this*, and one key doing both would pin either to the
  // other's needs the moment one of them is retuned.
  //
  // **It lives in `PRESS` because the thing it is drawn on does.** The rings used
  // to take `sheet`, which is paper — right by accident on `SCHEMATIC`, where
  // paper is nearly white, and wrong on `BLUEPRINT`, where it is navy and a ring
  // in it would vanish into the gray chassis. The press is the same object in both
  // palettes, so what is drawn on it has to be too.
  pressRing: 0xf4f8f8,
};

export const SCHEMATIC = {
  // area outside the fixed board once the window doesn't match its ratio.
  // **Gray now, not a dark brown.** It is the letterbox around the board, so it
  // has to be a value the board can sit in without a warm halo round a cool
  // drawing — it was picked to sit under a wooden table and there is no table.
  backdrop: '#1b1e20',

  // **DEPRECATED: the wood.** The board was a drawing pinned to a drafting table
  // and these four were its surface; it is the plans inside the press's case now,
  // and `CaseInterior` draws that in `pressDeep` — the same value the lid's own
  // bezel takes, so the inside of the case and the ground behind the sheet are one
  // continuous surface across the lift. Nothing reads any of these (`tableLight`
  // and `tableDark` had no reader even before the change). Kept, like `glass`, in
  // case a surface on this board ever wants to be wood again.
  table: 0x6f5133,
  tableLight: 0x83603d,
  tableDark: 0x543c24,
  tableEdge: 0x3f2c19,

  // **The paper, and it leans gray now rather than brown.** It was a cream —
  // `0xf4f1e8`, twelve points of red over blue, with an edge at twenty-three — which
  // was right for a drawing lying on a wooden table and is wrong for one lying
  // inside a machine: a warm sheet against a cool gray shell reads as two pictures,
  // the same mismatch that made the wall take the brown out of itself when
  // `Background` put a lit room behind the glass.
  //
  // Held at the same **luminance** and swung across to the press's own hue, which
  // is the way this file has retuned every colour it has retuned: move one property
  // deliberately and let the others follow. It is still paper — barely two points
  // of blue over red — and not a blue-white; what changed is that it no longer
  // fights the machine it is standing in.
  sheet: 0xf1f3f3,
  sheetEdge: 0xdcdfdf,

  // the ink everything on the sheet is drawn in
  line: 0x1a1a1a,

  gridDotAlpha: 0.17,
  gridMajorAlpha: 0.09,
  frameAlpha: 0.55,

  // the value moving through a machine, and the glyph drawn on it
  carrier: 0x1a1a1a,
  carrierLabel: 0xf1f3f3,

  // a carrier worth *minus* one. Deliberately **not** `incorrect`: a board full
  // of negative units is not a board full of wrong answers, and the verdict wash
  // has to keep meaning only that. This is a drawing red — an ink a draftsman
  // would have in the drawer next to the black one, dark enough to read as line
  // work on paper rather than as a highlight laid over it.
  negative: 0xa8322a,

  // The card a machine sits on while it is still in the tray — and the note, and
  // the face of every . **It follows  across to gray**, and it
  // has to: cards lie on the same board a few pixels from the paper, and one warm
  // stock beside one cool one reads as a mistake rather than as two papers.
  stock: 0xf1f3f3,
  stockEdge: 0xdcdfdf,

  // the verdict a finished run is washed in before the level advances or
  // resets — the only feedback the board gives, so it has to read at a glance
  correct: 0x2f7d4f,
  incorrect: 0xb03a2e,

  ...ROOM,
  ...PRESS,
};

export const BLUEPRINT = {
  backdrop: '#0a1b2e',

  // Deprecated with SCHEMATIC's — see there.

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
  ...PRESS,
};

// The active palette. Swap this to BLUEPRINT to render the whole board on
// blueprint stock — nothing else needs to change.
export const theme = SCHEMATIC;
