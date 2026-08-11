import { Assets } from 'pixi.js';

// Loading the room's images.
//
// **The booth is the only part of the board drawn from artwork rather than from
// `theme.js`.** Everything on the sheet is line art a Graphics writes out; the
// room behind the glass and the person standing in it are painted, and painted
// images have to be fetched. This is the one module that knows how.
//
// Two classes need it (`Background` and `Customer`) and the dance is identical
// and easy to get subtly wrong — memoise the request so two instances don't
// fetch twice, draw immediately if it is already in the cache, and don't draw
// into a container that was destroyed while the fetch was in flight. So it is
// stated once.

const requests = new Map();

// **Mipmaps.** The sources are two to four times the size they are drawn at, on
// a stage that is then scaled again to fit the window — minifying that far
// without them is where the aliasing on a collar or a hairline comes from.
// **It resolves to `null` rather than rejecting.** A missing or broken image is a
// hole in the room, and a hole in the room should not be a blank page — an entry
// script awaits these at module scope, so one rejection would take the whole
// board down with it. The warning is loud and the drawing is simply skipped.
export function loadArtwork(url) {
  if (!requests.has(url)) {
    requests.set(
      url,
      Assets.load({ src: url, data: { autoGenerateMipmaps: true } }).catch((error) => {
        console.warn(`[artwork] could not load ${url}`, error);
        return null;
      }),
    );
  }

  return requests.get(url);
}

// Draw now if the texture is already loaded, and as soon as it is if not.
//
// The scenes are built synchronously — an entry script composes the whole board
// at module scope — so a drawing that needs a texture either finds one waiting
// or arrives a frame or two late. `booth.js` preloads, so on that page it is
// always the first branch; the second is what keeps either class usable without
// a page having remembered to.
export function withArtwork(target, url, draw) {
  const ready = Assets.get(url);

  if (ready) {
    draw.call(target, ready);
    return;
  }

  loadArtwork(url).then((texture) => {
    if (texture && !target.destroyed) draw.call(target, texture);
  });
}
