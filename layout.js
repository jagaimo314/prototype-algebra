import { MachineTile } from './components/machine/MachineTile.js';
import { Monitor } from './components/booth/Monitor.js';
import { Printer } from './components/booth/Printer.js';

// Every position in the game is expressed against a fixed logical board of this
// size. main.js scales the whole stage to fit the window rather than reflowing,
// so these numbers never change at runtime.
//
// This file is otherwise plain data, and the three imports above are deliberate,
// all for the same reason: a number here would be a copy of a number there, kept
// in step by hand. The conveyor's cell pitch **is** a machine's width; how wide
// the press is, is the press's own business and this file only wants it in order
// to *centre* it; and where the monitor's casing sits inside its own image file is
// a fact only that file knows. None of the three imports this one back, so the
// dependency runs one way only — which is the same rule that keeps components out
// of `layout.js` in the first place.
//
// The `Monitor` import is now the odd one: nothing builds a monitor any more, and
// `MONITOR` below is kept deprecated rather than deleted (see it, and `PIN`). It
// is a static read at module load and costs a parse, which is the price of the
// entry staying honest instead of decaying into four numbers nobody can check.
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
// **`y` clears the vent panel, and that is what fixes it.** `CaseInterior` lays a
// `FRAME`-wide bezel around the sheet and puts the perforated vent below it, so the
// vent's top edge is `SHEET.y + SHEET.height + FRAME` — 598 at a 20px frame. The
// tray used to start at 596, which was fine while the frame was 15 and put two
// pixels of every card on the bezel the moment it widened. Ten clear of 598 is
// where it sits now, and the cards end at 766 with 34 of board left under them.
//
// It is a number that follows the frame rather than one that can be set freely:
// widen the bezel again and this has to come with it.
export const CARD = { y: 608, width: 158, height: 158, gap: 32 };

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
// That is what makes a cell one operation: at a shorter pitch a machine straddles
// two cells, so the cell it was dropped into is not the cell it fills and an idler
// runs up under its operator plate.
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

// Put the board back the way the request handed it over. **Same row as RETURN and
// the same height**, because they are the same kind of thing — tooling standing on
// the table, off the paper, in the strip `SHEET.y` opened above it — and two
// controls of one kind on two different lines would be saying they are not.
//
// **Square, because it carries a mark rather than a word.** RETURN is 120 wide
// because `RETURN` used to be printed on it; a glyph needs no more room than the
// button is tall, and a 120-wide plate with a small circle in the middle would
// read as a word that failed to load.
//
// **Right-aligned to the sheet's right edge, not to the board's.** Everything on
// this board is placed against the paper, and the paper ends at 1180 — so the
// button lines up with the thing it is about, and the 100px of table left beyond
// it is the same margin the drawing keeps. It spans 1140–1180 across and 5–45
// down, five clear of the sheet's own top edge.
const RESET_SIZE = RETURN_HEIGHT;

export const RESET = {
  x: SHEET.x + SHEET.width - RESET_SIZE,
  y: Math.round((SHEET.y - RESET_SIZE) / 2),
  width: RESET_SIZE,
  height: RESET_SIZE,
};

// The request note, bottom-right of the board — table, not paper, the same
// register RETURN stands in. Below the sheet's drawing area (which ends at
// `SHEET.y + SHEET.height` = 578) and clear of the machine tray, which is
// centred on the sheet and reaches at most x = 1000 at four cards wide (see
// `CARD`) — so the note stands right of it with room to spare whatever the
// tray holds. Only a **position** is given: the note's own size is its
// class's to say (`RequestNote.WIDTH`/`HEIGHT`), the way `Docket.WIDTH` is,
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
// 290 the surface runs 470–760 and the front is the last 40px. **The request
// note is the binding constraint now**, not the docket: the note's lower edge
// lands at 703 and its drop shadow at 705, so the near edge is 55px in front of
// it. **Move either piece and this moves with it** — paper hanging over the edge
// is exactly the bug the old 26px lip had.
export const DESK = { y: 470, surfaceDepth: 290 };

// ------------------------------------------------------ the machine and the desk
//
// Three things occupy this desk: the press, the goods, and the note saying what
// is wanted. They are placed as **one composition**, and the composition is a
// sentence read left to right — the machine, then what goes into it, then the
// order it is being filled against.
//
// **The press stands in the middle and the desk reads left to right through it.**
// Goods in on the left, the machine, the print out on the right — which is a
// sentence, and it is the same sentence the belt inside the case is: something
// arrives, something acts on it, something comes out. The machine being *centred*
// rather than set to one side is what lets both ends of that be true at once.
//
// It is 400 × 172 (440–840 across, 528–700 down, contact shadow to 708), and it
// grows *upward* when it opens: the lid is hinged at `PRINTER.y` and swings up
// through its own length, so the open case reaches about 264 above that line and
// lies over the window. That overlap is deliberate and momentary — the drawing is
// lifted out of the case the instant it is open, and the room is not drawn again
// until it closes.
//
// **The note is full size in this room**, the same 200 × 150 the schematic pins in
// its own corner — not a scaled copy but the same sheet of paper, which is what
// there being one `RequestNote` class is for. It was halved while the desk's only
// other object was a 240-wide docket and it read as the subject of the room; the
// press standing in the middle is the subject now, and a slip of paper at the far
// right competes with nothing.
//
// **It is what sizes the desk.** Turned two degrees off true a 200 × 150 note
// occupies about 205 × 157, so at `rest` it reaches 1044–1249 across and 584–741
// down, with its shadow the lowest mark in the room at 745. `DESK.surfaceDepth`
// puts the near edge at 760, which is fifteen clear — the tightest margin on this
// desk, and the one to check first if either the note or the surface moves.

// The press. `x, y` is its **hinge line at the chassis's left** — a `Printer`
// hangs its body below that point and its open lid above it, so one point places
// both and this file never has to know how tall the machine gets when it opens.
//
// `x` centres the chassis on the board — **read off `Printer.WIDTH` rather than
// typed**, so the centring is a fact and not a coincidence that a resize would
// quietly break — and `y` stands it 58 clear of the desk's back edge so it reads as
// standing *on* the surface rather than against the wall.
export const PRINTER = { x: (BOARD.width - Printer.WIDTH) / 2, y: 528 };

// Where the goods lie once the customer has slid them across: left of the machine,
// top-left, because a `Parcel` is a `Tile` and a Tile hangs from its corner. It
// spans 200–340, which is 100 clear of the chassis at 440 and — what actually
// matters — **ninety-six clear of `Printer.accepts`'s left edge at 366**, since
// that test is on the tray's *centre* (270) and not its edge. A tray merely nudged
// towards the machine is still not swallowed by it.
//
// The tray grew from 116 to 140 when a course went from three carriers to five,
// and this end of the desk absorbed it without moving: there was 124 of slack
// against the chassis and only the clearance figures changed.
export const PARCEL = { x: 200, y: 556 };

// Where the print lands: right of the machine, on the way to the customer. Coming
// out of the right-hand notch it is already pointed at the person who asked for
// it, and the drag the player then makes is up and to the left in one move.
//
// **This is the tightest number on the desk, and it is what caps how wide a tray
// may be.** It stands between the chassis's right edge at 840 and the work order's
// left edge at about 1043 — 203 of surface — so a 140-wide tray at 888 spans
// 888–1028, leaving 48 to the machine and 15 to the paper. A tray any wider than
// about 150 has nowhere on this desk to land, which is why `Parcel.WIDTH` is a
// bound the room set rather than a number derived from `PER_COURSE`.
//
// It moved left from 900 when the tray grew: at 900 a 140-wide print would have
// come to rest 3px short of the note, which is touching.
export const PARCEL_OUT = { x: 888, y: 556 };

// Where the customer holds the goods out before they are on the desk: at the
// window's sill (436 + `sillDepth`), so they come into the room *through the
// opening* rather than fading up on the surface. A centre point, not a corner —
// the travel is aimed at the tray's middle.
//
// **Left of the customer's own centreline, and that is not arbitrary.** From here
// the tray slides down and to the left to `PARCEL`, and the whole of that travel
// stays left of x = 402 — clear of the chassis at 440. Handed over from directly
// in front of the person at 700 it would have to cross the machine to reach the
// left of the desk, and a tray sliding over the top of the press is a tray going
// through it.
export const PARCEL_HANDOVER = { x: 430, y: 452 };

// The request note, in the room. Both points are the note's own **centre**,
// since a `RequestNote` is drawn about its middle so its tilt turns it in place.
//
// `from` is where it is handed over — the customer's own centreline, at the same
// moment the goods go the other way. **The two part at the sill**: paperwork to
// the right, goods to the left, machine in the middle. It is drawn after the desk
// and so passes in front of the wall on its way down, which is what a thing being
// handed across a counter does.
//
// `rest` is the far right of the desk, past the print's own place and clear of it
// by twenty-eight. It is not draggable and not interactive — the request is a
// statement, not a part.
//
// **Both coordinates are pinned by something.** `y` is as low as a full-size note
// can sit without its shadow reaching the desk's near edge; `x` is as far right as
// it can sit without leaving the board, and it has to be that far right to clear
// `PARCEL_OUT`. There is no slack in either direction — the far right of this desk
// is now exactly a note wide.
export const DESK_NOTE = {
  from: { x: 700, y: 448 },
  rest: { x: 1146, y: 662 },
};

// **Deprecated: nothing builds a Docket any more.** The work order used to be a
// drawing of the board lying on the desk, tapped to grow into it; `PRINTER` above
// is what replaced it, and the drawing now lives inside the machine's case. Kept
// for the same reason `MONITOR` and `PIN` are: `components/booth/Docket.js` is
// still in the tree and anyone putting it back would want the position.
export const DOCKET = { x: 482, y: 513 };

// The customer, standing at the glass. `floorY` is below the window's lower
// edge, so the frame crops them part-way down the chest the way a service window
// does — and, since the figure is now an image of a bust, that crop is also what
// keeps the artwork's own lower edge out of sight.
export const CUSTOMER = { x: 700, floorY: 470 };

// Where the customer's speech comes from. This is the **tail's tip**, not the
// bubble's corner — a `DialogBubble` is drawn about the point it is spoken from
// and lays its body up and to the left of it, so this one number places the whole
// thing and the body's size stays the bubble's own business the way a note's does.
//
// **It points at the figure and the body sits off them.** The artwork is a bust
// fitted into 360 × 360 bottom-centred on `CUSTOMER`, so it spans 520–880 across
// and 110–470 down; this lands on their left shoulder. The body then runs
// 290–596 across with its lower edge at 222 — over the wall to the left of the
// opening rather than over the person talking, which is the one place in this room
// where a panel that size does not cover something.
//
// **It grows upward**, so the height a line comes to never moves the tail: a
// three-line bubble tops out around 127, well clear of the board's own edge, and
// the two longest lines in `scripts.js` are three lines at that width.
export const DIALOG = { x: 612, y: 252 };

// **Two arrows now, because the loop has two drags in it.** The room teaches
// neither by itself: a tray lying on a desk gives no sign that it belongs in the
// slot, and a tray that has just come *out* of the slot gives no sign that it now
// has somewhere to go. Both are the same `DeliveryHint` — it is an arrow that
// drifts along its own vector, and it never cared what was at either end.
//
// Both ends of each are **clear of what they refer to** rather than touching it:
// a tail starting on the parcel would read as attached to it, and a head landing
// on the customer would be drawing on them.

// Feed the machine. From the right of the goods' rest (200–340 × 556–636) across
// the gap to the left-hand notch, whose mouth is at (506, 615). It runs level and
// short, because the gesture is level and short — the goods are put down beside
// the opening they belong in.
//
// `from` came right with the tray when it widened: a tail starting *on* the thing
// it points away from reads as attached to it, which is the rule both hints keep.
export const LOAD_HINT = {
  from: { x: 356, y: 600 },
  to: { x: 458, y: 612 },
};

// Take it to them. Up and to the left, off the top of the print's own rest at
// (958, 540) to the customer's right shoulder. **It clears the machine without
// having to dodge it**: the run only reaches x < 840 once it is above y = 492, and
// the chassis starts at 528 — so the arrow passes over the desk and then over the
// wall, never over the press.
export const DELIVERY_HINT = {
  from: { x: 958, y: 540 },
  to: { x: 800, y: 476 },
};

// **Deprecated: nothing builds a Monitor any more.** The request is a note the
// customer hands over and leaves on the desk (`DESK_NOTE` above), not a typed-up
// order on a terminal, so the desk is bare but for the paper on it. Kept for the
// same reason `PIN` is: `components/booth/Monitor.js` is still in the tree and
// anyone putting it back would want the position — and the derivation below is
// the part that would be tedious to work out twice.
//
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
