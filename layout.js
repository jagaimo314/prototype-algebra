import { MachineTile } from './components/MachineTile.js';

// Every position in the game is expressed against a fixed logical board of this
// size. main.js scales the whole stage to fit the window rather than reflowing,
// so these numbers never change at runtime.
//
// This file is otherwise plain data, and the one import above is deliberate: the
// conveyor's cell pitch **is** a machine's width, and writing 96 here instead
// would be two literals that have to be kept in step by hand. Nothing it pulls
// in imports this file back, so the dependency runs one way only.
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

// ------------------------------------------------------- the conveyor board
//
// game.js draws the game itself: one conveyor, a crate standing in a cell, open
// cells a machine can be dropped into, and a ledger of what has been placed.
// These positions are **sheet-local** — the belt and the ledger are children of
// the sheet, the way the legend is, so they travel with the paper.
//
// The sheet's drawing area runs from (margin, topMargin) to (width - margin,
// height - margin): 32..960 across and 48..496 down.

// One belt, and the pitch is a machine's own width rather than the class's 64.
// That is what makes a cell one operation: at a shorter pitch a machine
// straddles two cells and a flight runs straight through its operator plate.
// **The pitch is read off MachineTile, not written down here** — the machine
// came down from 128 to 96 to fit more operations on a run, and the belt has to
// follow it or the coupling is a comment rather than a fact.
//
// **The length depends on whether anything is standing in the sheet's
// right-hand column.** A belt is `cells * cellPitch + 44` wide, and from x = 40
// the sheet's drawing area leaves 920 — so at 96 there is room for nine cells
// (908) and not ten. Taking the right-hand column stops the run around x = 780
// and costs it two cells.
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
export const TALLY = { x: 768 };

// The drive lever, bottom-left of the sheet and clear of the run above it. The
// position is the plate's base at the pivot's centreline, so the lever stands on
// this point the way a crate stands in a cell.
export const LEVER = { x: 70, y: 470 };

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
export const BOOTH = {
  windowX: 300,
  windowY: 56,
  windowWidth: 680,
  windowHeight: 330,
  sillDepth: 20, // the ledge below the opening, catching the light
  frameWidth: 14,
};

// The desk, in the foreground. `y` is its top surface; it runs to the bottom of
// the board from there, so there is no ground line — nothing on this board has
// one.
export const DESK = { y: 470, lipDepth: 26 };

// Where the docket lies when nobody is holding it: squarely in the middle of the
// desk, since it is the only thing on it and the only thing to touch. Top-left,
// because a Docket is a Tile and a Tile hangs from its top-left corner — so this
// is the desk's centre (640, (470 + 800) / 2) less half of Docket.SIZE.
export const DOCKET = { x: 576, y: 571 };

// The customer, standing at the glass. `floorY` is below the window's lower
// edge, so the frame crops them at the waist the way a service window does.
export const CUSTOMER = { x: 700, floorY: 470 };

// The request bubble's centre. Left of the figure and over the opening, with
// its tail pointing back at whoever is talking.
export const BUBBLE = { x: 448, y: 158 };
