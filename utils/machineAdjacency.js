import { tween } from './animate.js';
import { applyMachine } from './applyMachine.js';

const ADJACENCY_WAIT_MS = 300;
const ENTER_DURATION_MS = 2000;

// **DEPRECATED — from an earlier iteration of the game.** It answers a question
// the board stopped asking: *has the player parked a loose carrier against a
// machine?* Nothing works that way any more. A machine is dropped into a cell of a
// run, the cargo is a `Consist` rather than a tile, and `SchematicScene` walks it
// in itself (`_slideConsistTo` / `_feedInto`) with a mask, a stop line and a
// precedence order none of which exist here.
//
// Two things it cannot do, and both are load-bearing now:
//
//   - **It only handles a single `Tile`.** It reads `unitSize` and reparents into
//     `contentLayer`; a `Consist` has no `unitSize` and stands on its deck at the
//     row's centre rather than hanging from a top-left corner.
//   - **It tests flush contact with `===`.** That is the rounding trap (see
//     CLAUDE.md) and it only ever held because the caller placed the tile itself.
//
// `test/animation-test.js` is the only remaining caller. `test/negative-unit.js`
// drives its own carriers in for exactly these reasons — see the note there. Don't
// reach for this in anything new; if a harness needs a carrier walked into a
// machine, write the three lines locally where the shape of the cargo is known.
//
// Checks a UnitTile against every MachineTile in `machineTiles`. If the
// UnitTile sits directly against the left edge of a MachineTile, waits,
// animates the UnitTile through the MachineTile's doorway, then calls
// applyMachine. Returns a Promise resolving with the produced output tiles,
// or null if no machine was adjacent.
export function checkMachineAdjacency(unitTile, machineTiles) {
  for (const machineTile of machineTiles) {
    if (isAdjacentToLeft(unitTile, machineTile)) {
      return scheduleMachineApplication(unitTile, machineTile);
    }
  }
  return Promise.resolve(null);
}

function isAdjacentToLeft(unitTile, machineTile) {
  const touchesLeftEdge = unitTile.x + unitTile.unitSize === machineTile.x;
  const overlapsVertically =
    unitTile.y < machineTile.y + machineTile.unitSize &&
    unitTile.y + unitTile.unitSize > machineTile.y;
  return touchesLeftEdge && overlapsVertically;
}

function scheduleMachineApplication(unitTile, machineTile) {
  return new Promise((resolve) => {
    setTimeout(() => {
      // Reparent into the machine's content layer — sandwiched between its
      // back and front art — so the tile visually passes through the doorway
      // instead of sliding on top of the whole sprite. Preserve its current
      // on-screen position across the reparent so there's no visual jump.
      const contentLayer = machineTile.contentLayer;
      const globalPos = unitTile.parent.toGlobal(unitTile.position);
      contentLayer.addChild(unitTile);
      unitTile.position.copyFrom(contentLayer.toLocal(globalPos));

      // Targets are now local to the machine tile itself (contentLayer has no
      // offset of its own), not the machine's position on the stage. Centred on
      // both axes so the carrier travels straight along the machine's port line
      // into its body, where the drawing's opaque fills conceal it.
      const targetX = (machineTile.unitSize - unitTile.unitSize) / 2;
      const targetY = (machineTile.unitSize - unitTile.unitSize) / 2;

      tween(unitTile, { x: targetX, y: targetY }, ENTER_DURATION_MS).then(() => {
        resolve(applyMachine(unitTile, machineTile));
      });
    }, ADJACENCY_WAIT_MS);
  });
}
