# CLAUDE.md — `components/booth/`

**The room the drawing is looked at from.** A service window at night, somebody on
the other side of the glass asking for something, a desk, and the docket on it that
opens the board.

Read `../../CLAUDE.md` first. In particular: the room is drawn from `ROOM` in
`theme.js`, a third colour group spread into **both** palettes with identical
values — the sheet changes stock when the palette switches, the room the sheet is
lying in does not.

## The register is the point

Everything else in `components/` is **patent-style line art on paper**: outlines,
hatching, no fills. This folder is **flat blocked colour** and deliberately not
paper and ink. That contrast is doing work rather than decorating: it is what makes
the schematic read as *a drawing you pick up* rather than as another screen.

Two consequences that look like mistakes and are not:

- **`figure` is lighter than `outside`.** A silhouette against the night is the
  obvious reading and it does not work — at the same value as what is behind them,
  with the glass muting both, the customer disappears. The booth's own light falls
  on whoever is at the glass; the night is not lit.
- **Every mark inside the `Customer`'s silhouette is a rim line, never a gap.** The
  badge icon the figure is built from states hair, collar and tie as negative space,
  its own ground showing through — and the only ground behind this figure is
  `theme.outside`. Cut as holes, those shapes read as holes punched in the person.

## What is in here, and what is not

| | |
| --- | --- |
| `Booth` | wall, window, glass, sill, and the night beyond |
| `Customer` | the figure at the glass |
| `Desk` | the surface the docket lies on |
| `Docket` | the docket — a miniature of the schematic sheet |
| `RequestBubble` | what the customer is asking for, in glyphs |

- **`CounterScene`** (`../../scenes/CounterScene.js`) — composition, not drawing.
  It owns the docket's whole life (destroyed and remade for every attempt) and the
  delivery test, because it owns the customer. It does **not** own whether a
  delivery was right. Everything about the loop — the transition, the grading, the
  request list — is the root file's.
- **`Tile`** (`../Tile.js`) — `Docket` extends it. The drag base sits outside every
  folder because three of them extend it.
- **The carriers** (`../units/`) — `RequestBubble` builds its row from real
  `UnitTile`s and `Crate`s rather than from marks invented for it, which is what
  asserts the collection model before the player has built anything.

**Imports reach out with `../` for a sibling component, `../units/` for a carrier,
and `../../` for `theme.js` or a util.**

### The four drawings

- **`Booth`** — wall, window, glass, sill, and the night beyond. The wall is drawn as **four rects around the opening** — a genuine hole, not a frame laid over a picture — so whoever stands in `booth.opening` is cropped by the wall in front of them and nothing has to be masked.
- **`Customer`** — a blocked figure at the glass: hair, a collar and a tie, and no face. **All the drawing is in `_draw()`**, so the art pass is a rewrite of one method and no other file learns the figure's proportions. **Every mark inside the silhouette is a rim line, never a gap** — the badge icon the figure is built from states hair, collar and tie as negative space, its own ground showing through, and the only ground behind this figure is `theme.outside`. Cut as holes, those shapes read as holes punched in the person. `accepts(item)` is a plain overlap test and deliberately *not* `Dropzone`'s rounded origin: rounding exists because `machineAdjacency.js` compares edges with `===`, and nothing on the delivery path does an equality test.
- **`RequestBubble`** — the request in glyphs, built from `UnitTile` and `Crate` rather than from marks invented for it. A request stated in the parts the run is made of asserts the collection model before the player builds anything, and it needs no key of its own — though nothing on the board says what a carrier is worth either, now that no page draws a `Legend`. `bubble: false` draws the row bare — that is the work-order copy in the sheet's top margin.
- **`Docket`** — a `Tile` at 128px (authored against a 64-unit box) drawn as a **miniature of the schematic sheet**, and the only line-art object in a blocked-colour room. Tapping it lifts the drawing; dragging it to the customer delivers.

### The docket is the hinge

- **Tap and drag are told apart in `Docket`, not in `Tile`.** `Tile` emits `tiledragend` on every `pointerup`, so a click is a zero-distance drag. `Docket._onDragEnd` measures travel against `TAP_SLOP` (screen pixels — `event.global` is renderer space) and emits `dockettapped` *or* `tiledragend`, never both. It repeats Tile's three lines of cleanup rather than calling `super`, because super would emit `tiledragend` before this could decide it was a tap — and a tap that also read as a drop would grade as handing over an untouched docket.
- **The docket has to look like what it becomes**, or the lift reads as substitution rather than approach. That is why it is a small drawing sheet and not a folded page, and it is what makes the room's different visual register pay for itself.

## Known rough edges

Deliberate prototype-stage gaps in the room and the loop, listed so they are not mistaken for bugs
to fix incidentally. The whole-board ones are in the root [`CLAUDE.md`](../../CLAUDE.md).
- **The identity request cannot be gotten wrong.** The tray is one `+2` and one `−2`, both cells must be filled, and both orders give `x` — so once the machines are down the verdict is decided. That is deliberate for a first lesson (the thing being taught is that they cancel, and seeing it twice is the lesson) but it means the request carries no risk of any kind, which is a different thing from the board carrying none. See "nothing is at stake".
- **The run itself still has no verdict.** Reaching the exit cell does nothing; grading happens only when the docket is handed over, and only on the booth page. `game.html` runs the belt and stops.
- **Nothing is at stake.** A refused delivery costs a retry and nothing else — the customer waits indefinitely and a fresh docket appears. Whatever pressure the loop eventually carries (a queue, a clock, a consequence) is an open design question, and the reference game's answer to it is not automatically this game's.
