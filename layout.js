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
// That is what makes a cell one operation: at 64 a 128px machine straddles two
// cells and a flight runs straight through its operator plate. The cost is
// length — 5 * 128 + 44 = 684 wide — which is why there is one belt here and not
// two, and why the transfer plate is off this board.
export const BELT = {
  x: 40,
  deckY: 288,
  cells: 5,
  cellPitch: 128,
};

// Which cell the crate stands in, and which are open for a machine. The run
// reads left to right: the input, three operations, and an exit the output
// leaves by.
export const CRATE_CELL = 0;
export const STATION_CELLS = [1, 2, 3];

export const LEDGER = { x: 790, y: 200 };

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

// Where the docket lies when nobody is holding it. Top-left, since a Docket is
// a Tile and a Tile hangs from its top-left corner.
export const DOCKET = { x: 268, y: 556 };

// The customer, standing at the glass. `floorY` is below the window's lower
// edge, so the frame crops them at the waist the way a service window does.
export const CUSTOMER = { x: 700, floorY: 470 };

// The request bubble's centre. Left of the figure and over the opening, with
// its tail pointing back at whoever is talking.
export const BUBBLE = { x: 448, y: 158 };
