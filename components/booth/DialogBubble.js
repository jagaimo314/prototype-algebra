import { CanvasTextMetrics, Container, Graphics, Text, TextStyle } from 'pixi.js';
import { Crate } from '../units/Crate.js';
import { UnitTile } from '../units/UnitTile.js';
import { VariableTile } from '../units/VariableTile.js';
import { tween } from '../../utils/animate.js';
import { textResolution } from '../../utils/resolution.js';
import { theme } from '../../theme.js';

// **What the customer says.** A bubble over their shoulder holding one line at a
// time, put up by whatever script the request named and taken down when they
// leave.
//
// **It is words, on a board whose whole design direction is almost none of them,
// and that is a deliberate third exception rather than a hole in the rule.** The
// two standing ones are a *label on a control* (`DriveLever`'s RUN) and *printing
// on a thing* (`RequestNote`'s WORK ORDER:) — and the rule's real teeth are in the
// third option it refuses: the board telling the player what something means. This
// is a fourth kind and it clears that bar for one reason: **the learning is still
// wordless.** Nothing in here says what a machine does, what the order of
// operations is, or why an answer was wrong — the sheet still teaches itself by
// experiment, and every line here would be as true if the arithmetic behind it
// changed. What speech buys is the *game* around the learning: somebody to be
// working for, a reason the first job is easy, and a person who is disappointed
// rather than a tray that turns red.
//
// The test for a new line is the same one the other two exceptions pass: is
// somebody **saying** it? A bubble with a tail on it is a person talking, which is
// why the tail is not decoration — it is the whole of what keeps this from being a
// HUD. Anything that would be equally at home in a caption box at the top of the
// screen does not belong in here.
//
// **Stock and ink, in a room made of neither.** The room is flat blocked colour on
// purpose and the only paper in it is the work order and the platen. This borrows
// the paper's own stock rather than inventing a value, for the reason
// `DeliveryHint` borrows `theme.sheet`: nothing in this room introduces a colour
// the palette does not already have. It does not read as a third sheet of paper
// because it is up in the air with a tail pointing at a person, and because —
// unlike the note and the tray — it casts no shadow. It is not lying on anything.
//
// **Local origin is the tail's tip**, the point the speech comes *from*, so the
// bubble is placed by who is talking and the body lays itself out up and to the
// left of that. It also means the grow-in scales about the speaker, so the line
// comes out of them rather than appearing beside them.
export class DialogBubble extends Container {
  static WIDTH = 306;
  static PADDING = 16;
  static CORNER = 14;
  static OUTLINE_WIDTH = 2;

  // The body's own corner, measured back from the tail's tip: `GAP` in from the
  // right edge, `DROP` up from the bottom. Enough that the tail is a tail rather
  // than a bevel on the corner.
  static GAP = 16;
  static DROP = 30;

  // The tail, as two numbers on the body's bottom edge: how far in from the right
  // corner it starts, and how wide its base is.
  static TAIL_INSET = 26;
  static TAIL_BASE = 26;

  static FONT_SIZE = 15;

  // Airier than the type needs, because a line may have a carrier standing in it
  // and a box is taller than a lower-case letter. See `ICON`.
  static LINE_HEIGHT = 25;

  // ---------------------------------------------------------------- the icons
  //
  // **A customer can point at a carrier mid-sentence.** `{crate}` and `{unit}` in
  // a script's line are replaced by the real drawing — an actual `Crate` or
  // `UnitTile`, the same boxes the belt runs on and the tray holds, not a glyph
  // invented for prose.
  //
  // **This is the wordless rule doing work rather than being bent.** "I have this
  // thing {crate}" says less than "I have an unknown" and shows more: the customer
  // names nothing, they hold something up. A carrier in a sentence is the one kind
  // of specificity a script is allowed, because it points instead of explaining —
  // and it is stated in the board's own vocabulary, which is the argument
  // `RequestBubble` has always made about saying a request in carriers.
  //
  // The crate wears the **request's own face** (`setFace`), so the thing held up at
  // the window is the thing standing in the tray beside it.
  static ICON_SIZE = 20;

  // Breathing room either side, folded into the icon's measured width so it never
  // touches the punctuation that follows it — `{unit}.` is a common shape.
  static ICON_GAP = 3;

  // How far the box's foot sits above the line box's bottom edge, which is roughly
  // the type's baseline. Tune this and `ICON_SIZE` together if the boxes ever look
  // like they are floating.
  static ICON_DROP = 5;

  static ICON_PATTERN = /\{(crate|unit)\}/;

  // How long a line stands before the promise `say` returns resolves. **A rate,
  // not a duration** — a long line is not a slow line, it is more words — and a
  // tap on the bubble beats it either way, so this is the ceiling on waiting
  // rather than the cost of reading.
  //
  // Only the callers that *gate* something on a line await it (the greeting, which
  // the handover waits behind). A line spoken over an action the player is already
  // free to take is not awaited at all, and simply stands until it is replaced.
  //
  // **A line may override it** — see `say`'s `dwellMs`, which a script sets per
  // line. The rate is what a line costs when nobody has said otherwise.
  //
  // **It is deliberately faster than anybody reads, and that is not a mistake.**
  // The dwell does not take the line down — nothing does until another line
  // replaces it — so what it actually decides is *when the goods move*, not how
  // long the player has to read. The rule it is protecting is only that a
  // greeting and a handover are two moments rather than one; a beat is enough to
  // say that, and the sentence stays up to be read over the top of the parcel
  // sliding across. It was 900 + 36/char, which made the room wait between three
  // and five seconds before anything happened and turned the one gated line in
  // the game into the slowest thing in it.
  static READ = { baseMs: 150, perCharMs: 12 };

  static SHOW_MS = 200;
  static HIDE_MS = 180;
  static ENTER_SCALE = 0.92;

  // `stage` is here for the reason `RequestBubble` takes one: a `UnitTile` is a
  // `Tile`, and a Tile wants the stage it would follow a drag on. Nothing in a
  // bubble is draggable — these are struck to `eventMode: 'none'` — but the
  // constructor asks, so the room hands its own down.
  constructor(stage) {
    super();

    this._stage = stage;
    this._text = '';
    this._face = VariableTile.cargoFace(VariableTile.DEFAULT_DISPLAY_MODE);

    this._body = new Graphics();
    this.addChild(this._body);

    // **Wrapping is done here, not by the style.** A line can have a box standing
    // in it, and Pixi's word wrap only knows about glyphs — so the style measures
    // and never wraps, and `_wrap` breaks the token list itself. That is the whole
    // cost of inline carriers, and it is why the style is kept as an object rather
    // than passed inline: `CanvasTextMetrics` needs the same one the `Text`s use,
    // or the measurements it returns are about a different font.
    this._style = new TextStyle({
      fontFamily: 'Arial',
      fontSize: DialogBubble.FONT_SIZE,
      lineHeight: DialogBubble.LINE_HEIGHT,
      fill: theme.line,
      wordWrap: false,
    });

    this._content = new Container();
    this._content.eventMode = 'none';
    this.addChild(this._content);

    this.visible = false;
    this.alpha = 0;

    // **Tap to move on.** The dwell below is a ceiling on how long a gated line
    // holds the room up, and this is how a player who reads faster than the rate
    // gets past it. It is the only thing in this room that is interactive and is
    // not an object being moved.
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointertap', () => this._finishRead());

    this._pending = null;

    // Bumped by every `say`, so the fade-out below can tell whether the bubble it
    // started hiding is still the bubble on screen when it lands. Without it a
    // line spoken during a fade would be hidden by the fade that was already in
    // flight — the ordinary shape of a tween with no cancel.
    this._epoch = 0;
  }

  get speaking() {
    return this.visible && Boolean(this._text);
  }

  // **Whose crate the customer is holding up.** A `{crate}` in a line is drawn
  // with the request's own face, so what is pointed at across the counter is what
  // is standing in the tray beside them rather than a generic box. Set once per
  // request; `RequestBubble` derives the same thing the same way.
  setFace(request) {
    this._face = VariableTile.cargoFace(
      request?.displayMode ?? VariableTile.DEFAULT_DISPLAY_MODE,
      request?.label ?? 'x',
    );
  }

  // Puts one line up. Resolves once it has been read — after its own dwell, or as
  // soon as the bubble is tapped, whichever comes first.
  //
  // **`dwellMs` overrides the rate for this one line.** `READ` is tuned for a
  // line the player is already up to speed on, and a script can say that one of
  // its lines is not that — the first sentence of the first job is read by
  // somebody who has never seen this room, and rushing the goods across while
  // they are still working out what they are looking at is the thing the gate
  // exists to prevent. It is a **ceiling like the rate is**, not a floor: a tap
  // still beats it, so a long dwell costs a fast reader nothing.
  //
  // It is honoured wherever it is set, but it only *shows* on a line something
  // waits behind — which today is `arrive` alone. On any other cue the room
  // carries on regardless and the number is inert.
  //
  // **A new line resolves the one before it** rather than leaving its promise
  // dangling: speech is one channel, and a caller waiting on a line that has
  // already been replaced is waiting on nothing.
  say(text, dwellMs = null) {
    this._finishRead();
    this._epoch += 1;

    this._text = text;
    this._layout();

    if (!this.visible) {
      this.visible = true;
      this.alpha = 0;
      this.scale.set(DialogBubble.ENTER_SCALE);

      tween(this, { alpha: 1 }, DialogBubble.SHOW_MS);
      tween(this.scale, { x: 1, y: 1 }, DialogBubble.SHOW_MS);
    }

    return this._read(text, dwellMs);
  }

  async hide() {
    this._finishRead();

    if (!this.visible) return;

    const epoch = this._epoch;

    await tween(this, { alpha: 0 }, DialogBubble.HIDE_MS);

    if (this.destroyed || this._epoch !== epoch) return;

    this.visible = false;
    this._text = '';
  }

  _read(text, dwellMs = null) {
    const { baseMs, perCharMs } = DialogBubble.READ;
    const ms = dwellMs ?? baseMs + text.length * perCharMs;

    return new Promise((resolve) => {
      const timer = setTimeout(() => this._finishRead(), ms);
      this._pending = { timer, resolve };
    });
  }

  _finishRead() {
    if (!this._pending) return;

    const { timer, resolve } = this._pending;
    this._pending = null;

    clearTimeout(timer);
    resolve();
  }

  // The body grows **upward from a fixed bottom**, because the tail is what is
  // pinned: a bubble that grew downward would drag its own tail off the person
  // speaking every time the line got longer.
  //
  // Three steps, and they are separate because only the middle one is hard:
  // tokenise the line into words and carriers, break the token list into visual
  // lines, then draw a body round however many that came to.
  _layout() {
    const { WIDTH: width, PADDING, LINE_HEIGHT, GAP, DROP } = DialogBubble;

    const lines = this._wrap(this._tokenise(this._text), width - PADDING * 2);

    const height = lines.length * LINE_HEIGHT + PADDING * 2;
    const right = -GAP;
    const bottom = -DROP;
    const left = right - width;
    const top = bottom - height;

    this._content.position.set(left + PADDING, top + PADDING);
    this._render(lines);
    this._draw(left, top, width, height);
  }

  // The line as a flat list of `{ kind, value, spaceBefore }`. `spaceBefore` is
  // carried per token rather than inferred at render time, because it is the one
  // thing the split throws away and the one thing punctuation needs: `{unit}.` has
  // no space in it and `thing {crate} into` has two, and both have to survive.
  _tokenise(text) {
    const parts = text.split(new RegExp(DialogBubble.ICON_PATTERN.source, 'g'));
    const tokens = [];

    // Whether the *next* token should be preceded by a space, carried across the
    // seam between one part and the next.
    let space = false;

    parts.forEach((part, i) => {
      // Odd indices are the pattern's capture group — the icon's name.
      if (i % 2 === 1) {
        tokens.push({ kind: 'icon', value: part, spaceBefore: space });
        space = false;
        return;
      }

      if (!part) return;

      const leading = /^\s/.test(part);
      const words = part.split(/\s+/).filter(Boolean);

      words.forEach((word, w) => {
        tokens.push({ kind: 'word', value: word, spaceBefore: w > 0 || space || leading });
      });

      space = /\s$/.test(part);
    });

    return tokens;
  }

  // Greedy wrap, the same algorithm any renderer uses: put the token on this line
  // if it fits, start a new one if it does not. A token never breaks — a word too
  // wide for the bubble overhangs rather than being hyphenated, which no line here
  // is anywhere near.
  _wrap(tokens, maxWidth) {
    const spaceWidth = this._spaceWidth;

    const lines = [];
    let line = [];
    let used = 0;

    for (const token of tokens) {
      const gap = line.length && token.spaceBefore ? spaceWidth : 0;
      const room = this._widthOf(token);

      if (line.length && used + gap + room > maxWidth) {
        lines.push(line);
        line = [{ ...token, spaceBefore: false }];
        used = room;
        continue;
      }

      line.push(token);
      used += gap + room;
    }

    if (line.length) lines.push(line);

    return lines;
  }

  _widthOf(token) {
    if (token.kind === 'icon') return DialogBubble.ICON_SIZE + DialogBubble.ICON_GAP * 2;

    return this._measure(token.value);
  }

  _measure(text) {
    return CanvasTextMetrics.measureText(text, this._style).width;
  }

  // **A space cannot be measured on its own**, because `measureText` trims the
  // ends of what it is given and a lone space is nothing but ends — it comes back
  // zero, and every line runs its words together. The difference between two
  // strings that differ by one *interior* space is the advance, exactly, and
  // interior spaces survive the trim. Computed once: the style never changes.
  get _spaceWidth() {
    if (this._space === undefined) {
      this._space = this._measure('m m') - this._measure('mm');
    }

    return this._space;
  }

  // **Words go out in runs, not one `Text` each.** A run is every word between two
  // carriers on the same line, drawn as a single `Text` with the spaces it was
  // measured with — so a three-line sentence with two boxes in it costs four text
  // objects rather than twenty.
  _render(lines) {
    const { LINE_HEIGHT, ICON_SIZE, ICON_GAP, ICON_DROP } = DialogBubble;

    this._content.removeChildren().forEach((child) => child.destroy({ children: true }));

    const spaceWidth = this._spaceWidth;

    lines.forEach((line, row) => {
      const top = row * LINE_HEIGHT;
      let x = 0;
      let run = null;

      // Closes the run in progress. Deferred to a helper because it happens at a
      // carrier, at the end of a line, and nowhere else — and forgetting either
      // one loses the words rather than misplacing them.
      const flush = () => {
        if (!run) return;

        const text = new Text({ text: run.text, style: this._style, resolution: textResolution() });
        text.anchor.set(0, 0);
        text.position.set(run.x, top);
        this._content.addChild(text);

        run = null;
      };

      for (const token of line) {
        const gap = x > 0 && token.spaceBefore ? spaceWidth : 0;

        if (token.kind === 'word') {
          if (run) run.text += (token.spaceBefore ? ' ' : '') + token.value;
          else run = { text: token.value, x: x + gap };

          x += gap + this._measure(token.value);
          continue;
        }

        flush();

        const icon = this._icon(token.value);
        const foot = top + LINE_HEIGHT - ICON_DROP;

        // A `Crate` hangs from its base at its centre and a `Tile` from its
        // top-left, so the two only stand on one floor if something says so — the
        // same split `RequestBubble._layGroup` and `Parcel._stand` both pay.
        if (icon instanceof Crate) icon.position.set(x + gap + ICON_GAP + ICON_SIZE / 2, foot);
        else icon.position.set(x + gap + ICON_GAP, foot - ICON_SIZE);

        this._content.addChild(icon);
        x += gap + ICON_SIZE + ICON_GAP * 2;
      }

      flush();
    });
  }

  // A real carrier off `../units/`, shrunk to sit in a line of type. Struck to
  // `none` because nothing in a sentence is draggable; the crate takes the
  // request's face so the box held up at the window is the box in the tray.
  _icon(name) {
    const scale = DialogBubble.ICON_SIZE / UnitTile.SIZE;

    const icon = name === 'crate' ? new Crate({ ...this._face }) : new UnitTile(this._stage);

    icon.eventMode = 'none';
    icon.scale.set(scale);

    return icon;
  }

  // Rect first, then the tail's fill over the seam it would otherwise leave, then
  // the tail's two outer edges. Drawing the silhouette as one path would mean
  // building the rounded corners by hand for the sake of a join nothing sees.
  _draw(left, top, width, height) {
    const { CORNER, OUTLINE_WIDTH, GAP, DROP, TAIL_INSET, TAIL_BASE } = DialogBubble;

    const stroke = { width: OUTLINE_WIDTH, color: theme.line, join: 'round' };

    this._body
      .clear()
      .roundRect(left, top, width, height, CORNER)
      .fill(theme.stock)
      .stroke(stroke);

    // The base sits a stroke's width up inside the body, so the fill covers the
    // rect's own outline across the span the tail opens into it.
    const baseY = -DROP - OUTLINE_WIDTH;
    const nearX = -GAP - TAIL_INSET;
    const farX = nearX - TAIL_BASE;

    this._body.poly([farX, baseY, nearX, baseY, 0, 0]).fill(theme.stock);

    this._body
      .moveTo(farX, -DROP)
      .lineTo(0, 0)
      .lineTo(nearX, -DROP)
      .stroke(stroke);
  }
}
