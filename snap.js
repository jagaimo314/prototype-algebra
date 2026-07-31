// Computes where a Tile should land so its top-left corner sits on the
// nearest vertex of a Grid, in the Tile's own parent's coordinate space.
export function getSnapPosition(tile, grid) {
  const globalTilePos = tile.parent.toGlobal(tile.position);
  const localToGrid = grid.toLocal(globalTilePos);

  const maxX = grid.getPixelWidth();
  const maxY = grid.getPixelHeight();

  const snappedX = clamp(Math.round(localToGrid.x / grid.unitSize) * grid.unitSize, 0, maxX);
  const snappedY = clamp(Math.round(localToGrid.y / grid.unitSize) * grid.unitSize, 0, maxY);

  const globalSnapped = grid.toGlobal({ x: snappedX, y: snappedY });
  return tile.parent.toLocal(globalSnapped);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
