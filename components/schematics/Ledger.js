import { Container, Graphics, Text } from 'pixi.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

// A ruled table on the sheet: the record of what has been done to the crate.
//
// It borrows a convention the drawing already has rather than inventing one —
// an engineering sheet keeps an ordered record of changes in a revision block,
// ruled the same way as the title block and stacked against the right border.
// So the ledger needs no new drawing vocabulary: rules, the sheet's own fill,
// and the ink everything else is drawn in.
//
// The class knows nothing about operations or arithmetic. It manages columns,
// rows and what sits in each cell; what those rows *mean* belongs to the caller.
//
// Two structural options carry meaning the caller can't add afterwards:
//
// - `header` reserves a band above the first row, for marks that describe the
//   columns rather than belonging to one — the direction arrows, in the game's
//   use, which say that the left column is read down and the middle one up.
// - `footing` rules the last row off with a double line, the way an account
//   separates its total from its entries. That is where a target value lives.
export class Ledger extends Container {
  static ROW_HEIGHT = 26;
  static HEADER_HEIGHT = 18;

  static FONT_SIZE = 12;
  static SMALL_FONT_SIZE = 11;

  static FRAME_WIDTH = 1.3;
  static RULE_WIDTH = 1.3; // header rule and footing rule: heavier than a row
  static ROW_RULE_WIDTH = 0.8;
  static ROW_RULE_ALPHA = 0.8;
  static DOUBLE_RULE_GAP = 3;

  constructor({
    columns,
    rows,
    rowHeight = Ledger.ROW_HEIGHT,
    header = 0,
    footing = false,
  } = {}) {
    super();

    if (!Array.isArray(columns) || columns.length === 0) {
      throw new Error('Ledger needs at least one column width');
    }
    if (!Number.isInteger(rows) || rows < 1) {
      throw new Error(`Ledger needs a whole number of rows, got ${rows}`);
    }

    this.columns = columns;
    this.rows = rows;
    this.rowHeight = rowHeight;
    this.headerHeight = header;
    this.hasFooting = footing;

    this.tableWidth = columns.reduce((total, width) => total + width, 0);
    this.tableHeight = this.headerHeight + rows * rowHeight;

    // What is currently in each cell, keyed `row,col`, so setting a cell twice
    // replaces rather than stacks.
    this._contents = new Map();

    this._drawRules();

    // Everything placed in a cell goes here, above the rules.
    this._cellLayer = new Container();
    this.addChild(this._cellLayer);
  }

  // A mark for the header band saying which way a column is read. The forward
  // record runs down the table and the undo runs back up it, and that is the
  // whole lesson the ledger has to carry — so it is stated as a direction
  // rather than as a word.
  static directionMark({ down = true, length = 10, head = 4 } = {}) {
    const half = length / 2;
    const tip = down ? half : -half;
    const tail = -tip;

    const mark = new Graphics()
      .moveTo(0, tail)
      .lineTo(0, tip)
      .stroke({ width: Ledger.ROW_RULE_WIDTH, color: theme.line, alpha: Ledger.ROW_RULE_ALPHA });

    const back = down ? tip - head : tip + head;
    mark.poly([0, tip, -head / 2, back, head / 2, back]).fill(theme.line);

    return mark;
  }

  // Left edge of column `col`, in local units.
  columnX(col) {
    let x = 0;
    for (let i = 0; i < col; i++) x += this.columns[i];
    return x;
  }

  // Top edge of row `row`, in local units. Rows are numbered from the first
  // entry row; the header band is not a row and has no index.
  rowY(row) {
    return this.headerHeight + row * this.rowHeight;
  }

  cellCentre(row, col) {
    return {
      x: this.columnX(col) + this.columns[col] / 2,
      y: this.rowY(row) + this.rowHeight / 2,
    };
  }

  headerCentre(col) {
    return { x: this.columnX(col) + this.columns[col] / 2, y: this.headerHeight / 2 };
  }

  _drawRules() {
    const { FRAME_WIDTH, RULE_WIDTH, ROW_RULE_WIDTH, ROW_RULE_ALPHA, DOUBLE_RULE_GAP } = Ledger;
    const w = this.tableWidth;
    const h = this.tableHeight;

    const paper = new Graphics().rect(0, 0, w, h).fill(theme.sheet);
    this.addChild(paper);

    // Row rules are the lightest thing in the table: they separate entries
    // without competing with what is written between them.
    const rowRules = new Graphics();
    const firstRow = this.hasFooting ? this.rows - 1 : this.rows;
    for (let row = 1; row < firstRow; row++) {
      rowRules.moveTo(0, this.rowY(row)).lineTo(w, this.rowY(row));
    }
    for (let col = 1; col < this.columns.length; col++) {
      rowRules.moveTo(this.columnX(col), 0).lineTo(this.columnX(col), h);
    }
    rowRules.stroke({ width: ROW_RULE_WIDTH, color: theme.line, alpha: ROW_RULE_ALPHA });
    this.addChild(rowRules);

    const rules = new Graphics();

    if (this.headerHeight > 0) {
      rules.moveTo(0, this.headerHeight).lineTo(w, this.headerHeight);
    }

    // The first entry row is the opening balance, so it is ruled off from the
    // entries below it the same way the footing is ruled off from above.
    if (this.rows > 1) rules.moveTo(0, this.rowY(1)).lineTo(w, this.rowY(1));

    if (this.hasFooting) {
      const footingY = this.rowY(this.rows - 1);
      rules.moveTo(0, footingY).lineTo(w, footingY);
      rules.moveTo(0, footingY - DOUBLE_RULE_GAP).lineTo(w, footingY - DOUBLE_RULE_GAP);
    }

    rules.stroke({ width: RULE_WIDTH, color: theme.line });
    this.addChild(rules);

    const frame = new Graphics()
      .rect(0, 0, w, h)
      .stroke({ width: FRAME_WIDTH, color: theme.line });
    this.addChild(frame);
  }

  // Writes `text` into a cell, replacing whatever was there. Passing null or an
  // empty string empties the cell — which is how an unfilled row is drawn: as
  // ruled space, not as a placeholder.
  setCell(row, col, text, { bold = false, italic = false, size = Ledger.FONT_SIZE } = {}) {
    if (text === null || text === undefined || text === '') return this.clearCell(row, col);

    const label = new Text({
      text: `${text}`,
      style: {
        fontFamily: 'Arial',
        fontSize: size,
        fontWeight: bold ? 'bold' : 'normal',
        fontStyle: italic ? 'italic' : 'normal',
        fill: theme.line,
      },
      resolution: textResolution(),
    });
    label.anchor.set(0.5);

    return this.place(row, col, label);
  }

  // Centres any display object in a cell — a glyph, a mark, a small drawing of
  // whatever the row is about. Takes ownership: the previous occupant is
  // destroyed.
  place(row, col, displayObject) {
    this.clearCell(row, col);

    const centre = this.cellCentre(row, col);
    displayObject.position.set(centre.x, centre.y);
    this._cellLayer.addChild(displayObject);
    this._contents.set(`${row},${col}`, displayObject);

    return displayObject;
  }

  // Same, in the header band above the columns.
  placeInHeader(col, displayObject) {
    const centre = this.headerCentre(col);
    displayObject.position.set(centre.x, centre.y);
    this._cellLayer.addChild(displayObject);

    return displayObject;
  }

  clearCell(row, col) {
    const key = `${row},${col}`;
    const existing = this._contents.get(key);

    if (existing && !existing.destroyed) {
      existing.removeFromParent();
      existing.destroy({ children: true });
    }
    this._contents.delete(key);

    return null;
  }
}
