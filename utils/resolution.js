import { Text } from 'pixi.js';

// How many device pixels the board is drawn at, and who has to be told.
//
// Everything on this board except the labels is vector: a Graphics stroke is
// rasterized in device space at the renderer's own resolution, so scaling the
// stage costs it nothing and antialiasing is the renderer's job. A `Text` is
// not — it bakes itself to a texture at the renderer's resolution and never
// sees the world transform (see Pixi's CanvasTextPipe), so on a board scaled up
// to fill a window bigger than 1280 x 800 every label is a small bitmap
// stretched. The renderer can't know that; only fitStage does.

let current = 1;

// What a `Text` should be built at right now. Components read this when they
// make one — necessary as well as the walk below, because plenty of text is
// created long after the last resize: a machine dropped into a cell, a ledger
// row written mid-run, a crate loaded for the next request.
export function textResolution() {
  return current;
}

// Sets the resolution every `Text` under `root` is baked at. Call it from
// fitStage with `renderer.resolution * scale` — the product is the point, since
// either half alone leaves labels soft.
export function setTextResolution(value, root) {
  // Whole numbers only. A texture baked at 1.35x isn't meaningfully sharper
  // than one at 2x is wasteful, and rounding up means a drag-resize rebakes
  // every label once at a threshold rather than on every frame of the drag.
  const next = Math.max(1, Math.ceil(value));
  if (next === current) return;

  current = next;
  if (root) applyTextResolution(root);
}

function applyTextResolution(node) {
  if (node instanceof Text) node.resolution = current;
  for (const child of node.children) applyTextResolution(child);
}

// Re-resolves the renderer when the window moves to a monitor with a different
// pixel density. `resizeTo: window` only ever re-sizes — it keeps whatever
// resolution the renderer was initialised with — so without this a board
// dragged from a 1x screen to a 2x one stays at 1x until a reload.
//
// The query has to be re-armed after every change, because it is written
// against the ratio that was current when it was made.
export function watchDevicePixelRatio(app) {
  const arm = () => {
    // `resize` rather than assigning `renderer.resolution`, so autoDensity gets
    // its chance to put the canvas's CSS size back to the window's. It emits
    // 'resize', which is what fitStage is already listening for.
    window
      .matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
      .addEventListener('change', () => {
        app.renderer.resize(app.screen.width, app.screen.height, window.devicePixelRatio);
        arm();
      }, { once: true });
  };

  arm();
}
