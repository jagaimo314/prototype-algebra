import { Container, Graphics } from 'pixi.js';
import { theme } from '../../theme.js';

// **DEPRECATED: nothing builds a DraftingTable any more.** `CaseInterior` replaced
// it. The board used to be a drawing pinned to a drafting table; it is now the
// plans inside the press's case, and a plank of oak inside a printer is a picture
// of two unrelated things. `theme.table` and the three keys around it are marked
// the same way in `theme.js`.
//
// Kept for the same reason `Monitor` and `Docket` are: the thing worth keeping is
// the **trick**, not the drawing. Grain from a seeded LCG is how you get a surface
// with life in it and no texture file, it is stable across reloads because the seed
// is fixed rather than because anything is cached, and it costs one function. If
// any surface on this board ever needs to stop being flat, it starts here.
//
// Everything below is as it was.
//
// The wooden surface the whole board sits on. The grain is a run of slightly
// slanted translucent streaks over a flat base — cheap, and enough to read as
// wood without needing a texture. The streaks come from a seeded generator so
// the same table is drawn every run.
export class DraftingTable extends Container {
  static DARK_COLOR = 0x000000;
  static LIGHT_COLOR = 0xffffff;

  static SLANT = 7;
  static MIN_STEP = 9;
  static MAX_STEP = 27;
  static MIN_WIDTH = 2;
  static MAX_WIDTH = 9;
  static SEED = 20260731;

  constructor({ width, height }) {
    super();
    this.boardWidth = width;
    this.boardHeight = height;
    this._draw();
  }

  _draw() {
    const { DARK_COLOR, LIGHT_COLOR, SLANT, MIN_STEP, MAX_STEP, MIN_WIDTH, MAX_WIDTH, SEED } = DraftingTable;

    const surface = new Graphics().rect(0, 0, this.boardWidth, this.boardHeight).fill(theme.table);
    this.addChild(surface);

    const random = createRandom(SEED);
    const grain = new Graphics();

    // Start off the left edge so the first streak isn't clipped mid-slant.
    for (let x = -SLANT; x < this.boardWidth; x += MIN_STEP + random() * (MAX_STEP - MIN_STEP)) {
      const streakWidth = MIN_WIDTH + random() * (MAX_WIDTH - MIN_WIDTH);
      const isLight = random() > 0.62;

      grain
        .poly([x, 0, x + streakWidth, 0, x + streakWidth + SLANT, this.boardHeight, x + SLANT, this.boardHeight])
        .fill({
          color: isLight ? LIGHT_COLOR : DARK_COLOR,
          alpha: isLight ? 0.012 + random() * 0.014 : 0.018 + random() * 0.032,
        });
    }

    this.addChild(grain);

    // A dark lip around the outside, so the table reads as a surface with an
    // edge rather than a flat fill running off the screen.
    const edge = new Graphics()
      .rect(1, 1, this.boardWidth - 2, this.boardHeight - 2)
      .stroke({ width: 2, color: theme.tableEdge, alpha: 0.5 });
    this.addChild(edge);
  }
}

// Small deterministic LCG — enough for grain, and keeps the table stable
// across reloads without pulling in a dependency.
function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
