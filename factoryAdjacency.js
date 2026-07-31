import { tween } from './animate.js';
import { applyFactory } from './applyFactory.js';

const ADJACENCY_WAIT_MS = 300;
const ENTER_DURATION_MS = 2000;

// Checks a UnitTile against every FactoryTile in `factoryTiles`. If the
// UnitTile sits directly against the left edge of a FactoryTile, waits,
// animates the UnitTile through the FactoryTile's doorway, then calls
// applyFactory. Returns a Promise resolving with the produced output tiles,
// or null if no factory was adjacent.
export function checkFactoryAdjacency(unitTile, factoryTiles) {
  for (const factoryTile of factoryTiles) {
    if (isAdjacentToLeft(unitTile, factoryTile)) {
      return scheduleFactoryApplication(unitTile, factoryTile);
    }
  }
  return Promise.resolve(null);
}

function isAdjacentToLeft(unitTile, factoryTile) {
  const touchesLeftEdge = unitTile.x + unitTile.unitSize === factoryTile.x;
  const overlapsVertically =
    unitTile.y < factoryTile.y + factoryTile.unitSize &&
    unitTile.y + unitTile.unitSize > factoryTile.y;
  return touchesLeftEdge && overlapsVertically;
}

function scheduleFactoryApplication(unitTile, factoryTile) {
  return new Promise((resolve) => {
    setTimeout(() => {
      // Reparent into the factory's content layer — sandwiched between its
      // back and front art — so the tile visually passes through the doorway
      // instead of sliding on top of the whole sprite. Preserve its current
      // on-screen position across the reparent so there's no visual jump.
      const contentLayer = factoryTile.contentLayer;
      const globalPos = unitTile.parent.toGlobal(unitTile.position);
      contentLayer.addChild(unitTile);
      unitTile.position.copyFrom(contentLayer.toLocal(globalPos));

      // Targets are now local to the factory tile itself (contentLayer has no
      // offset of its own), not the factory's position on the stage. Centred on
      // both axes so the carrier travels straight along the machine's port line
      // into its body, where the drawing's opaque fills conceal it.
      const targetX = (factoryTile.unitSize - unitTile.unitSize) / 2;
      const targetY = (factoryTile.unitSize - unitTile.unitSize) / 2;

      tween(unitTile, { x: targetX, y: targetY }, ENTER_DURATION_MS).then(() => {
        resolve(applyFactory(unitTile, factoryTile));
      });
    }, ADJACENCY_WAIT_MS);
  });
}
