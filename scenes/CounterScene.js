import { Container } from 'pixi.js';
import { Background } from '../components/booth/Background.js';
import { Booth } from '../components/booth/Booth.js';
import { Desk } from '../components/booth/Desk.js';
import { Customer } from '../components/booth/Customer.js';
import { DeliveryHint } from '../components/booth/DeliveryHint.js';
import { Docket } from '../components/booth/Docket.js';
import { RequestNote } from '../components/RequestNote.js';
import { tween } from '../utils/animate.js';
import { theme } from '../theme.js';
import { BOARD, BOOTH, DESK, DOCKET, CUSTOMER, DESK_NOTE, DELIVERY_HINT } from '../layout.js';

// The room: a service window with somebody at it, a desk, and two pieces of
// paper lying on it — the blank work order, and the note saying what is wanted.
//
// The scene owns the docket's whole life — it is destroyed and remade for every
// attempt — and it owns the delivery test, because it owns the customer. What it
// does **not** own is whether a delivery was right: it reports that one was made
// and booth.js grades it. A room does not know arithmetic.
//
// Events:
//   docketopened     — the docket was clicked; the drawing should be lifted
//   docketdelivered  — the docket was released on the customer
export class CounterScene extends Container {
  static RETURN_MS = 240;
  static VERDICT_HOLD_MS = 620;
  static HANDOVER_MS = 300;

  // Handing the note across the counter. Longer than a fade because it is a
  // **move** and not an appearance: something crosses the sill, comes down onto
  // the desk and settles, and `EASE.out` is what makes the last of that read as
  // being placed by a hand rather than stopping dead.
  static NOTE_MS = 520;

  // **Half size in the room, full size on the drawing.** A `RequestNote` is
  // authored at 200 × 150, which is right pinned to the table beside a 1088-wide
  // sheet and much too big lying on a desk beside a 128px docket — it read as the
  // subject of the room rather than as a slip that came with the order. Halved,
  // it is a note; the docket is still the thing on that desk.
  //
  // It is a **scale on the container**, not a second size on the class: one
  // drawing, one set of proportions, and the two notes stay the same object seen
  // at two distances — which is the whole argument for there being one class of
  // them. Everything scales with it, the shadow and the heading included.
  static NOTE_SCALE = 0.5;

  // Where it starts from, **relative to where it ends**. It comes in a little
  // small and turned further off true than it lands — nearer the person, not yet
  // put down — so the travel carries a scale and a rotation as well as a
  // position. `scale` is a fraction of `NOTE_SCALE` rather than an absolute one,
  // so resizing the note in the room does not silently change how far it grows on
  // the way in.
  static NOTE_ARRIVAL = { scale: 0.78, tilt: 0.14 };

  constructor(stage) {
    super();

    this._stage = stage;
    this._request = null;

    // First, so it is behind everything: the wall crops it, the figure stands in
    // front of it, and the glass is drawn over both. `Booth` deliberately does
    // not paint the opening any more — see the note at the top of that file.
    this.background = new Background({
      window: {
        x: BOOTH.windowX,
        y: BOOTH.windowY,
        width: BOOTH.windowWidth,
        height: BOOTH.windowHeight,
      },
    });
    this.addChild(this.background);

    this.booth = new Booth({
      width: BOARD.width,
      height: BOARD.height,
      window: {
        x: BOOTH.windowX,
        y: BOOTH.windowY,
        width: BOOTH.windowWidth,
        height: BOOTH.windowHeight,
      },
    });
    this.addChild(this.booth);

    // Into the opening, so the wall in front crops them. Nothing is masked.
    this.customer = new Customer();
    this.customer.position.set(CUSTOMER.x, CUSTOMER.floorY);
    this.booth.opening.addChild(this.customer);

    this.desk = new Desk({
      width: BOARD.width,
      height: BOARD.height - DESK.y,
      surfaceDepth: DESK.surfaceDepth,
    });
    this.desk.position.set(0, DESK.y);
    this.addChild(this.desk);

    // **Under the docket**, so a docket being dragged passes over the arrow that
    // asked for the drag rather than under it. Built once and kept for the
    // scene's life — unlike the docket, which is thrown away every attempt —
    // because it is about the *gesture* and not about any one sheet of paper.
    this.deliveryHint = new DeliveryHint(DELIVERY_HINT);
    this.addChild(this.deliveryHint);

    // The docket lives above the desk, and is replaced often enough to deserve a
    // layer of its own.
    this._docketLayer = new Container();
    this.addChild(this._docketLayer);

    // **The request is a note the customer hands over**, not a typed-up order on
    // a terminal. It is the same `RequestNote` the schematic pins in the sheet's
    // bottom-right corner, at the same size and on the same paper — so the note
    // lying beside the docket and the note that comes up with the drawing are one
    // object, and the player never has to be told they are the same request.
    //
    // **Last, so it lies over the docket's corner** — it was put on top of the
    // paperwork. `eventMode: 'none'` is what keeps that free: the note takes no
    // hits, so the docket underneath keeps its whole reach, and the request stays
    // a statement rather than something the player can pick up and lose.
    this.note = new RequestNote(stage);
    this.note.eventMode = 'none';
    this.note.visible = false;
    this.addChild(this.note);
  }

  get docket() {
    return this._docket;
  }

  // A new customer walks up and asks for something. The docket arrives with
  // them, because there is nothing to fill in until there is a request.
  async present(request) {
    this._request = request;

    // **Whether this request teaches.** Read here rather than passed separately,
    // because a request is already the thing that says what this attempt is, and
    // a room that had to be told twice could be told two different things. Only
    // the first request sets it; see `requests.js`.
    this._tutorial = Boolean(request.showTutorial);

    // Written and put in their hand before they get to the glass — at the sill,
    // at nothing, so none of it is watched happening.
    this._readyNote(request);

    await this.customer.enter(CUSTOMER.x);

    // In parallel: the work order comes out and the note comes across. They are
    // one moment — the order being taken — and the note lands on the docket's
    // corner, so a docket that arrived after it would be drawn over the thing
    // that is supposed to be lying on top of it.
    this.newDocket();
    await this._handOverNote();
  }

  // Puts the note where the travel starts and states the request on it.
  //
  // **`visible` first, then `setRequest`** — the same trap the retired
  // `Monitor.fit()` carried, and for the same reason: a fit measures the row's
  // own bounds, bounds skip a subtree that is not visible, and a note measured
  // while hidden would come back as nothing and keep whatever scale it had. The
  // alpha is what keeps it out of sight, not the flag.
  _readyNote(request) {
    const { from } = DESK_NOTE;
    const { scale, tilt } = CounterScene.NOTE_ARRIVAL;

    this.note.visible = true;
    this.note.alpha = 0;
    this.note.position.set(from.x, from.y);
    this.note.rotation = RequestNote.ROTATION + tilt;
    this.note.scale.set(CounterScene.NOTE_SCALE * scale);

    this.note.setRequest(request);
  }

  // **Handed through the window, not faded up on the desk.** It travels from the
  // customer's centreline at the sill down to its rest over the docket's
  // bottom-right corner, growing to full size and turning square-ish as it lands.
  // The note is drawn after the desk, so on the way it passes in front of the
  // wall the way a thing crossing a counter does.
  _handOverNote() {
    const { rest } = DESK_NOTE;
    const { NOTE_SCALE: to, NOTE_MS: ms } = CounterScene;

    return Promise.all([
      tween(this.note.position, { x: rest.x, y: rest.y }, ms),
      tween(this.note, { alpha: 1, rotation: RequestNote.ROTATION }, ms),
      tween(this.note.scale, { x: to, y: to }, ms),
    ]);
  }

  // A fresh docket on the desk. Called for the first attempt and for every retry
  // — a refused docket is gone, and the next one is a new sheet of paper.
  //
  // **It is handed the request's own `in`**, which is what the drawing on it is of: the
  // docket stands that cargo on its little belt, so the thing lying on the desk is already
  // a picture of the board it opens onto rather than a generic sheet. Read off
  // `this._request` rather than taken as an argument, because `present` has already set it
  // and a retry has no new one to give — the same reason `_tutorial` is read there.
  newDocket() {
    this._clearDocket();

    this._docket = new Docket(this._stage, { cargo: this._request?.in });
    this._docket.position.set(DOCKET.x, DOCKET.y);
    this._docket.alpha = 0;
    this._docketLayer.addChild(this._docket);

    // **The pulse has done its job the moment the docket is opened**, so it stops
    // here rather than waiting to be told. A hint that outlived the action it
    // asked for would be asking for it again.
    this._docket.on('dockettapped', () => {
      this._docket?.stopPulse();
      this.emit('docketopened', this._docket);
    });

    // Picking the docket up is the delivery gesture beginning, so the arrow has
    // said everything it has to say — on `pointerdown` rather than on the drop,
    // because a hint still lying there under a docket in flight is a hint the
    // player has already acted on.
    this._docket.on('pointerdown', () => this.deliveryHint.stop());

    this._docket.on('tiledragend', this._onDocketDropped, this);

    const arriving = tween(this._docket, { alpha: 1 }, CounterScene.HANDOVER_MS);

    // **A retry gets the ring back.** The player still has to open the docket,
    // and this is the request that says they may not know that yet. The delivery
    // arrow is not restarted with it — `booth.js` shows that one exactly once, on
    // the first return from the drawing.
    if (this._tutorial) arriving.then(() => this._docket?.pulse());

    return arriving;
  }

  // **The drag the room does not otherwise teach.** Called by `booth.js` the first
  // time the player comes back from the schematic, and only for a request that
  // asked to teach — the scene cannot decide this itself, because it does not know
  // the drawing exists, let alone that somebody has just returned from it.
  hintDelivery() {
    if (!this._tutorial) return;
    this.deliveryHint.drift();
  }

  _clearHints() {
    this._docket?.stopPulse();
    this.deliveryHint.stop();
  }

  _clearDocket() {
    if (!this._docket || this._docket.destroyed) return;

    // Before the destroy, not after: the ring's loop breaks on `destroyed` at its
    // next beat, but a tween already in flight would go on writing to a destroyed
    // Graphics for the rest of that beat.
    this._docket.stopPulse();

    this._docket.removeFromParent();
    this._docket.destroy({ children: true });
    this._docket = null;
  }

  _onDocketDropped(docket) {
    if (this.customer.accepts(docket)) {
      this.emit('docketdelivered', docket);
      return;
    }

    tween(docket, { x: DOCKET.x, y: DOCKET.y }, CounterScene.RETURN_MS);
  }

  // ------------------------------------------------------------- the verdict
  //
  // The wash is the whole feedback channel, in keeping with a board that carries
  // no words. Green and red are already what the palette means by right and
  // wrong; nothing here says why.

  async accept() {
    this._clearHints();
    this._docket.eventMode = 'none';
    this._docket.setColor(theme.correct);

    await pause(CounterScene.VERDICT_HOLD_MS);

    // They take it with them. The docket goes when they do, and so does the note
    // — the request has been met, and a note still lying on the desk would be
    // asking for something nobody is waiting for any more.
    await Promise.all([
      tween(this.note, { alpha: 0 }, CounterScene.HANDOVER_MS),
      tween(this._docket, { alpha: 0 }, CounterScene.HANDOVER_MS),
      this.customer.leave(),
    ]);

    this._clearDocket();
    this.note.visible = false;
  }

  // Refused. **The customer stays** — they still want what they asked for — and a
  // clean docket comes back out. **The note stays too, and is not handed over
  // again**: it is the same request, and re-issuing it would say the customer had
  // changed their mind. Nothing explains the refusal, so the only place to look
  // for the reason is the drawing.
  async refuse() {
    this._clearHints();
    this._docket.eventMode = 'none';
    this._docket.setColor(theme.incorrect);

    await pause(CounterScene.VERDICT_HOLD_MS);
    await tween(this._docket, { alpha: 0 }, CounterScene.HANDOVER_MS);

    await this.newDocket();
  }
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
