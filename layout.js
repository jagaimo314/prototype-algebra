import { MachineTile } from './components/machine/MachineTile.js';
import { Monitor } from './components/booth/Monitor.js';

// Every position in the game is expressed against a fixed logical board of this
// size. main.js scales the whole stage to fit the window rather than reflowing,
// so these numbers never change at runtime.
//
// This file is otherwise plain data, and the two imports above are deliberate,
// both for the same reason: a number here would be a copy of a number there,
// kept in step by hand. The conveyor's cell pitch **is** a machine's width, and
// where the monitor's casing sits inside its own image file is a fact only that
// file knows. Neither module imports this one back, so the dependency runs one
// way only.
export const BOARD = { width: 1280, height: 800 };

export const GRID_UNIT_SIZE = 32;

// The drawing sheet. `margin` is the paper border on the left/right/bottom;
// `topMargin` is deeper to leave a band for the key, the way a drafting sheet
// carries its legend above the drawing.
//
// height = topMargin + rows * GRID_UNIT_SIZE + margin, so the drawing area
// works out to 1024 x 416 — 32 x 13 cells.
//
// **The top margin is sized to the key that stands in it.** At 48 there was a
// 33px gap between the border's zone ticks and the drawing frame, and the
// variable legend is 32 tall — it fitted only by touching both. 80 leaves the
// row clear of each by a comfortable margin, and it stays a whole number of grid
// cells: the drawing loses one row (14 to 13) and nothing else moves, because
// the sheet's *height* is unchanged and everything below is measured from the
// top of the paper rather than from the drawing area.
//
// **`y` stands 10 below where it used to**, and that is not a nicety — it is
// what opens a clear band above the paper for the RETURN control (see below)
// without the button crowding the sheet's own top edge. Nothing sheet-local
// (the belt, the lever, the ledger, the legend) had to move for it: they are
// all children of the sheet and travel with it for free.
//
// **`width` grew to use the table the RETURN button used to reserve.** It sat
// on the table to the sheet's right, deliberately off the paper, in a 196px
// band the sheet never touched; moving it to the top (see RETURN) freed that
// band, and the paper takes almost all of it back — 1088 rather than the 1096
// a perfectly symmetric margin would give, so the drawing area still divides
// into a whole number of grid cells (32, up from 29) instead of leaving a
// fractional one at the edge. The right margin comes out to 100 against the
// left's 92 — 8px off symmetric, which is what that costs.
export const SHEET = {
  x: 92,
  y: 50,
  width: 1088,
  height: 528,
  margin: 32,
  topMargin: 80,
};

export const GRID_MAJOR_EVERY = 5;

// Top-left grid cell of the machine station. A machine is 128px — four cells —
// so this puts the station near the middle of the sheet.
export const DROPZONE_CELL = { col: 12, row: 5 };

// The row of machine cards laid on the table below the sheet. The row is
// centred on the sheet, so it stays balanced whatever the machine count is.
//
// `width`/`height` are 10 smaller than `MachineCard`'s own defaults — see that
// class, which is set to match rather than left to drift, since a
// `ParenthesisCard` half reads its stock off `MachineCard` and the two card
// families have to stay the same paper.
export const CARD = { y: 596, width: 158, height: 158, gap: 32 };

// Gap between the sheet's right edge and the output panel.
export const PANEL_GAP = 40;

// ------------------------------------------------------- the conveyor board
//
// game.js draws the game itself: one conveyor, a crate standing in a cell, open
// cells a machine can be dropped into, and a ledger of what has been placed.
// These positions are **sheet-local** — the belt and the ledger are children of
// the sheet, the way the legend is, so they travel with the paper.
//
// The sheet's drawing area runs from (margin, topMargin) to (width - margin,
// height - margin): 32..1056 across and 80..496 down.

// One belt, and the pitch is a machine's own width rather than the class's 64.
// That is what makes a cell one operation: at a shorter pitch a machine
// straddles two cells and a flight runs straight through its operator plate.
// **The pitch is read off MachineTile, not written down here** — the machine
// came down from 128 to 96 to fit more operations on a run, and the belt has to
// follow it or the coupling is a comment rather than a fact.
//
// **The length depends on whether anything is standing in the sheet's
// right-hand column.** A belt is `cells * cellPitch + 44` wide, and from x = 40
// the sheet's drawing area now leaves 1016 — comfortably past the 908 nine
// cells need, with room to spare since the sheet grew (see SHEET). That slack
// still isn't the run's to spend: the next *legal* length up is eleven (ten is
// an even cell count, and the alternation rule forbids ending on a station),
// and eleven needs 1100 — 84 more than there is. Nine stays the ceiling; see
// the rough edges in `components/schematics/CLAUDE.md` for the fuller case.
// Taking the right-hand column stops the run around x = 780 and costs it two
// cells.
//
// Two features want that column and only one may have it: the ledger, and the
// tally. Hence the name — it is not the ledger's price, it is the column's.
//
// The run alternates belt and station, so stations are the odd cells and k
// operations costs 2k+1 cells: nine cells is four stations, seven is three.
export const BELT = {
  x: 40,
  deckY: 288,
  cellPitch: MachineTile.SIZE,
  cells: 9, //             input + 4 operations + exit
  cellsWithColumn: 7, //   input + 3 operations + exit
};

// Which cell the consist stands in to start. Everything between it and the last
// cell is open for a machine — the run reads left to right as the input, the
// operations, and an exit the output leaves by — so the stations are derived from
// the belt's length rather than listed here.
export const CRATE_CELL = 0;

export const LEDGER = { x: 790, y: 200 };

// The rule that divides the sheet, with the pipe through it and the scale behind
// it. This is the x of the rule itself — the Tally's own origin is the bore's
// mouth on that line, at deck level, so it takes `(TALLY.x, BELT.deckY)`
// unmodified the way a Crate takes a cell centre.
//
// It stands clear of the run's right-hand extremity (756 at seven cells) by
// twelve, which is what the pipe's strokes reach back across — see the Tally,
// which takes that reach from the last barrel's axis rather than guessing it.
// **The wall does not move.** It is one side of an equation and the run is the
// other, so it stands where the paper says and the belt is what reaches it —
// never the reverse. That is also why fewer operations is a cap on how many
// cells are *stations* rather than a shorter run: shortening the run would
// strand the wall past the end of the belt.
// `capacity` is what the scale is **rated** for, which is not the same as what
// it can physically hold: the paper allows thirty (six courses of five) and this
// says fifteen. It is the number the readout under the foot counts towards and
// the number `admit` refuses past, so the two can never disagree.
export const TALLY = { x: 768, capacity: 15 };

// The drive control, bottom-left of the sheet and clear of the run above it. The
// position is its **base at the centreline**, so it stands on this point the way
// a crate stands in a cell — which held for the lever's mounting plate and holds
// for the `RUN` button that currently replaces it (see `DriveLever`), so this
// number survived the drawing changing.
export const LEVER = { x: 100, y: 470 };

// The variable legend, in the sheet's top margin. Only the **right edge** is
// given: the row's length depends on the `=` glyph's metrics, so the scene
// right-aligns it off its own measured row rather than against a typed-in x.
//
// It runs past the drawing frame's right edge (1056) and into the paper margin,
// which is the pin's corner — the pin is hidden, so the space is the key's. It
// stops short of the ruled border's own zone ticks, which reach 5px in from 1078.
export const LEGEND = { right: 1064 };

// The RETURN control, top centre of the board — deliberately off the paper. It
// used to stand on the table to the sheet's right, in the 196px of table the
// sheet left clear there; the sheet has since grown to take that space back
// (see SHEET), so RETURN moved to the band above the paper instead, which
// SHEET.y shifting down 10 opened up for exactly this. It is still tooling
// rather than apparatus, and it still stands where the drawing is not — only
// the drawing's own edges moved, not the rule.
//
// `x` centres it on the board; `y` centres it in the strip above the sheet's
// new top edge, so it sits with equal air above and below rather than crowding
// either the top of the board or the paper underneath it.
const RETURN_WIDTH = 120;
const RETURN_HEIGHT = 40;

export const RETURN = {
  x: Math.round((BOARD.width - RETURN_WIDTH) / 2),
  y: Math.round((SHEET.y - RETURN_HEIGHT) / 2),
  width: RETURN_WIDTH,
  height: RETURN_HEIGHT,
};

// The request note, bottom-right of the board — table, not paper, the same
// register RETURN stands in. Below the sheet's drawing area (which ends at
// `SHEET.y + SHEET.height` = 578) and clear of the machine tray, which is
// centred on the sheet and reaches at most x = 1000 at four cards wide (see
// `CARD`) — so the note stands right of it with room to spare whatever the
// tray holds. Only a **position** is given: the note's own size is its
// class's to say (`RequestNote.WIDTH`/`HEIGHT`), the way `Docket.SIZE` is,
// because nothing else on the board sizes it. `x`/`y` are the note's own
// centre, since a rotated note wants to turn about its middle rather than a
// corner.
export const REQUEST_NOTE = { x: 1160, y: 705 };

// **Deprecated: nothing builds a SheetPin any more.** The pin used to be the way
// out of the schematic, in the sheet's own top-right corner inside the ruled
// border — see RETURN above for what replaced it, and the top margin, which the
// variable legend now occupies. Kept because `components/schematics/SheetPin.js` is still
// in the tree and anyone putting it back would want the position.
//
// The drawing pin that closes the schematic, in the sheet's own top-right
// corner, inside the ruled border. Sheet-local, like the belt and the ledger.
export const PIN = { x: 962, y: 30 };

// ------------------------------------------------------------- the counter
//
// booth.js draws the room the drawing is looked at in: a wall with a service
// window, a customer behind the glass, and a desk with one docket on it. These
// are **board** coordinates like SHEET and CARD, not sheet-local ones — the room
// is not on the paper.

// The service window. The wall runs the full board; this is the hole in it.
//
// **The head is fixed and the sill is what moves.** `Background` hangs its image
// from the window's top centre and everything in the opening stands on a floor
// below the sill, so raising `windowHeight` shows more of the room and more of
// the person without moving anything: it was 330 and the extra 50 is all taken
// off the bottom. There is room for it — the sill lands at 436 and its lip at
// 451, still clear of the desk at 470 — and the wall still crops the customer
// above the cut edge of their own artwork, which is what it is there for.
export const BOOTH = {
  windowX: 300,
  windowY: 56,
  windowWidth: 680,
  windowHeight: 380,
  sillDepth: 20, // the ledge below the opening, catching the light
  frameWidth: 14,
};

// The desk, in the foreground. `y` is where its surface meets the wall; it runs
// to the bottom of the board from there, so there is no ground line — nothing on
// this board has one.
//
// **`surfaceDepth` has to clear everything lying on the desk.** It is the depth
// of the surface itself, and the front face is whatever is left below it — so at
// 290 the surface runs 470–760 and the front is the last 40px. The docket is the
// binding constraint: it sits at 571 and is 128 tall, so it ends at 699 and the
// near edge is 61px in front of it. **Move the docket and this moves with it** —
// a docket hanging over the edge is exactly the bug the old 26px lip had.
export const DESK = { y: 470, surfaceDepth: 290 };

// Where the docket lies when nobody is holding it: squarely in the middle of the
// desk, since it is the only thing on it and the only thing to touch. Top-left,
// because a Docket is a Tile and a Tile hangs from its top-left corner — so this
// is the desk's centre (640, (470 + 800) / 2) less half of Docket.SIZE.
export const DOCKET = { x: 576, y: 571 };

// The customer, standing at the glass. `floorY` is below the window's lower
// edge, so the frame crops them part-way down the chest the way a service window
// does — and, since the figure is now an image of a bust, that crop is also what
// keeps the artwork's own lower edge out of sight.
export const CUSTOMER = { x: 700, floorY: 470 };

// The tutorial arrow, from just above the docket to the person it has to reach.
// Both ends are **clear of what they refer to** rather than touching it: a tail
// starting on the docket would read as attached to it, and a head landing on the
// customer would be drawing on them. It starts 21px above the docket's top edge
// (571) on its centreline (640), and stops in the band of wall between the sill
// (386) and the desk (470), which is the only stretch of the run it can end in
// without lying over either.
export const DELIVERY_HINT = {
  from: { x: 640, y: 550 },
  to: { x: 692, y: 430 },
};

// The monitor the request is displayed on. `baseY` is where it stands, on the
// desk's surface — a Monitor hangs from its base at the casing's centre the way
// the customer and a crate do.
//
// **`x` is derived, not chosen.** What is wanted is the casing's left edge
// `MONITOR_MARGIN` from the left of the board, and the casing is not the image:
// there is transparent margin either side of it, so placing the *file* 20px in
// would leave the monitor sitting about sixty. `Monitor.leftEdgeOffset` is that
// inset, measured off the art, so this stays right if either the drawn width or
// the file changes.
//
// **It stands out on the desk rather than back against the wall.** It began at
// `DESK.y` itself, which read as hung on the wall; 100 forward puts it on the
// surface with room behind it and its own shadow falling in front. Its right
// edge lands around 341, well clear of the customer's artwork at roughly 540.
//
// **It is drawn after the desk**, unlike everything else standing in this room,
// because it stands *on* the surface rather than above the whole thing. See
// `CounterScene`.
//
// This replaced `BUBBLE`, which put a speech bubble at (448, 158) over the
// opening. The request is a typed-up order on a terminal now, not the customer
// talking.
const MONITOR_WIDTH = 400;
const MONITOR_MARGIN = 20;

export const MONITOR = {
  x: MONITOR_MARGIN - Monitor.leftEdgeOffset(MONITOR_WIDTH),
  baseY: DESK.y + 100,
  width: MONITOR_WIDTH,
};
