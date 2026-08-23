import { Container } from 'pixi.js';
import { Background } from '../components/booth/Background.js';
import { Booth } from '../components/booth/Booth.js';
import { Desk } from '../components/booth/Desk.js';
import { Customer } from '../components/booth/Customer.js';
import { DeliveryHint } from '../components/booth/DeliveryHint.js';
import { DialogBubble } from '../components/booth/DialogBubble.js';
import { Parcel } from '../components/booth/Parcel.js';
import { Printer } from '../components/booth/Printer.js';
import { RequestNote } from '../components/RequestNote.js';
import { fallsSilentAtCase, scriptFor } from '../scripts.js';
import { tween } from '../utils/animate.js';
import { theme } from '../theme.js';
import {
  BOARD,
  BOOTH,
  DESK,
  DIALOG,
  PRINTER,
  PARCEL,
  PARCEL_OUT,
  PARCEL_HANDOVER,
  CUSTOMER,
  DESK_NOTE,
  DELIVERY_HINT,
  LOAD_HINT,
} from '../layout.js';

// The room: a service window with somebody at it, a desk with a press standing on
// it, and the two things the customer hands across — the goods, and the work
// order saying what to make of them.
//
// **The loop the room owns is a physical one now**, and that is the change this
// scene exists to carry. It used to be: a docket lies on the desk, you tap it, you
// come back, you hand it over. It is now: something is put *into* a machine, the
// machine is opened and its plans are drawn, it is shut and run, and what comes
// out of it is handed over. Five gestures instead of two, and every one of them is
// a thing done to an object rather than a state change announced.
//
// The scene owns every piece of that except the drawing and the grading. It does
// **not** own whether a delivery was right: it reports that one was made and
// `booth.js` grades it. A room does not know arithmetic.
//
// Events:
//   caseopened       — the press was opened; the drawing should be lifted out of it
//   parceldelivered  — the printed goods were released on the customer
export class CounterScene extends Container {
  static RETURN_MS = 240;
  static VERDICT_HOLD_MS = 620;
  static HANDOVER_MS = 300;

  // Handing something across the counter. Longer than a fade because it is a
  // **move** and not an appearance: something crosses the sill, comes down onto
  // the desk and settles, and `EASE.out` is what makes the last of that read as
  // being placed by a hand rather than stopping dead.
  static NOTE_MS = 520;
  static PARCEL_MS = 560;

  // **Full size, the same as the one pinned to the drawing.** A `RequestNote` is
  // authored at 200 × 150 and both notes are now that: not two sizes, not one
  // drawing at two distances — *the same sheet of paper*, which is the strongest
  // form of the claim the single class exists to make. What the player is handed
  // in the room and what is stuck to the table when they get to the board are
  // indistinguishable, so there is nothing left to explain.
  //
  // It was halved for a while, and the reason it went back is that the reason it
  // was halved stopped being true. At 200 × 150 it *did* read as the subject of a
  // desk whose only other object was a 240-wide docket. The desk now carries a
  // 400-wide press standing in the middle of it, and against that the note is a
  // slip of paper again — it is the machine that is the subject, and the note only
  // had to stop competing with something that no longer exists.
  //
  // Kept as a constant rather than dropped, because `NOTE_ARRIVAL.scale` is a
  // fraction *of* it: the travel grows the note on the way in, and how far it grows
  // should follow how big it lands rather than be typed in twice.
  static NOTE_SCALE = 1;

  // Where the note starts from, **relative to where it ends**. It comes in a
  // little small and turned further off true than it lands — nearer the person,
  // not yet put down — so the travel carries a scale and a rotation as well as a
  // position. `scale` is a fraction of `NOTE_SCALE` rather than an absolute one,
  // so resizing the note does not silently change how far it grows on the way in.
  static NOTE_ARRIVAL = { scale: 0.78, tilt: 0.14 };

  // The goods come in the same way and start the same amount small, for the same
  // reason. They do not tilt: a tray is carried level.
  static PARCEL_ARRIVAL = { scale: 0.72 };

  // Between the press finishing and the tray clearing the slot. Not a pause for
  // its own sake — the machine stops shuddering, and *then* something appears,
  // which is what makes the second thing read as caused by the first.
  static EJECT_DELAY_MS = 160;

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

    // **The press, and it is the furniture of this desk.** It stands back near
    // the wall and opens upward; everything else in the room is laid out around
    // it. Built once and never replaced — a machine is not a sheet of paper, and
    // remaking it every attempt would throw away the one object in this room the
    // player is supposed to learn the shape of.
    this.printer = new Printer();
    this.printer.position.set(PRINTER.x, PRINTER.y);
    this.addChild(this.printer);

    // **Over the press and under the parcels.** Over, because the feed arrow's
    // head lands on the hopper and an arrow pointing at a machine from behind it
    // is pointing at nothing; under, because a tray being dragged should pass
    // over the arrow that asked for the drag rather than beneath it. Both are
    // built once and kept for the scene's life — unlike a parcel, which is thrown
    // away every attempt — because they are about the *gestures* and not about
    // any one tray.
    this.loadHint = new DeliveryHint(LOAD_HINT);
    this.addChild(this.loadHint);

    this.deliveryHint = new DeliveryHint(DELIVERY_HINT);
    this.addChild(this.deliveryHint);

    this.printer.on('caseopened', () => {
      this.loadHint.stop();

      // **A customer with nothing left to say stops talking here.** Opening the
      // press is the moment the player stops listening and starts working, and a
      // line that nothing later in the loop will replace would otherwise stand
      // over the desk for the rest of the job and become wallpaper. A script that
      // *does* write for a later cue keeps its line — see `fallsSilentAtCase`.
      if (fallsSilentAtCase(this._script)) this.dialog.hide();

      this.emit('caseopened', this.printer);
    });

    this.printer.on('printpressed', () => this._runPress());

    // **The request is a note the customer hands over**, not a typed-up order on
    // a terminal. It is the same `RequestNote` the schematic pins in the sheet's
    // bottom-right corner, at the same size and on the same paper — so the note
    // lying on the desk and the note that comes up with the drawing are one
    // object, and the player never has to be told they are the same request.
    //
    // `eventMode: 'none'`: it takes no hits, so a parcel dragged across it keeps
    // its whole reach and the request stays a statement rather than something the
    // player can pick up and lose.
    this.note = new RequestNote(stage);
    this.note.eventMode = 'none';
    this.note.visible = false;
    this.addChild(this.note);

    // **Last, so the goods are over everything.** A tray is being *carried*, and a
    // hand carrying something does not put it behind the machine it is aiming at
    // or the paperwork it passes over. It is a layer of its own because a parcel
    // is thrown away and remade for each leg of the loop while nothing else in
    // this room is.
    this._parcelLayer = new Container();
    this.addChild(this._parcelLayer);

    // **Last of all, because speech is not in the room.** Everything else here is
    // an object with a place — a wall, a surface, a machine, a tray being carried
    // over the top of them — and their order is what they would occlude. A line
    // somebody is saying occludes all of it and is occluded by none of it, which
    // is the same reason it casts no shadow.
    //
    // Built once and kept for the scene's life, like the hints and unlike a
    // parcel: it is the customer's voice, and there is always exactly one of
    // those.
    this.dialog = new DialogBubble(stage);
    this.dialog.position.set(DIALOG.x, DIALOG.y);
    this.addChild(this.dialog);
  }

  // ------------------------------------------------------------- the script
  //
  // **A request may name a script, and the room plays it.** What that buys and
  // what it deliberately does not is argued in [`../scripts.js`](../scripts.js);
  // the short version is that the *learning* stays wordless — nothing a script
  // says explains the drawing — and the words are the job around it.
  //
  // Every cue is fired unconditionally and a request with no script simply says
  // nothing, so this is one call at each moment rather than a branch: the room
  // does not know whether anybody is talking.

  // **A cue resolves to `{ line, dwellMs }`**, not to a bare string — `scriptFor`
  // normalises both shapes a script may be written in, so there is one shape here
  // and no branch. `dwellMs` is null unless the script overrode the bubble's own
  // reading rate for that line, and `say` reads null as "use the rate".
  _say(cue) {
    const spoken = this._script?.[cue];
    if (!spoken) return Promise.resolve();

    return this.dialog.say(spoken.line, spoken.dwellMs);
  }

  // The tray currently on the desk, whichever direction it is going. `booth.js`
  // never needs to know which — it grades what was delivered, and only one parcel
  // is ever loose in the room.
  get parcel() {
    return this._parcel;
  }

  // ------------------------------------------------------------- the customer

  // A new customer walks up and asks for something. **They hand over two
  // things**: the goods, and the order. That is the whole reason the room changed
  // shape — a work order is paper and a unit is cargo, and the press is fed the
  // second one.
  async present(request) {
    this._request = request;

    // **Whether this request teaches.** Read here rather than passed separately,
    // because a request is already the thing that says what this attempt is, and
    // a room that had to be told twice could be told two different things. Only
    // the first request sets it; see `requests.js`.
    this._tutorial = Boolean(request.showTutorial);

    // **Whether this one has anything to say**, read from the request for the same
    // reason `showTutorial` is: a request is already the thing that says what this
    // attempt is. Most requests name no script and this is null, which every cue
    // reads as silence.
    this._script = scriptFor(request);

    // A `{crate}` in a line is drawn with this request's own face, so the thing
    // held up at the window is the thing standing in the tray beside it.
    this.dialog.setFace(request);

    this.printer.reset();

    // A new customer, so whatever the last one was still saying goes. Not awaited:
    // they are walking in over the top of it.
    this.dialog.hide();

    // Written and put in their hand before they get to the glass — at the sill,
    // at nothing, so none of it is watched happening.
    this._readyNote(request);

    await this.customer.enter(CUSTOMER.x);

    // **The one line the room waits on.** Somebody who slid the goods across while
    // still saying hello would be two moments at once, so the greeting is read
    // before anything is put down — by its own dwell, or by a tap on the bubble
    // from a player who reads faster. Every other cue is spoken over an action the
    // player is already free to take, and none of them is awaited.
    await this._say('arrive');

    // In parallel: the goods come across and the order comes with them. They are
    // one moment — the job being handed over — and they land in different places,
    // so neither has to wait on the other.
    await Promise.all([this._handOverParcel(request), this._handOverNote()]);

    // **Two shapes and one sentence: take this, put it there.** The ring says
    // *this one* and the arrow says *over there*, which is a thing that has to be
    // said in the room because a press with an empty hopper looks exactly like a
    // press with a full one — and the case is not asked about until there is
    // something in it to open onto.
    if (this._tutorial) {
      this._parcel.pulse();
      this.loadHint.drift();
    }

    this._say('handover');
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
  // customer's centreline at the sill down to its rest at the right of the desk,
  // growing to full size and turning square-ish as it lands. The note is drawn
  // after the desk, so on the way it passes in front of the wall the way a thing
  // crossing a counter does.
  _handOverNote() {
    const { rest } = DESK_NOTE;
    const { NOTE_SCALE: to, NOTE_MS: ms } = CounterScene;

    return Promise.all([
      tween(this.note.position, { x: rest.x, y: rest.y }, ms),
      tween(this.note, { alpha: 1, rotation: RequestNote.ROTATION }, ms),
      tween(this.note.scale, { x: to, y: to }, ms),
    ]);
  }

  // **The goods, slid across the counter to the left.** A tray holding exactly
  // what the request hands over, standing in the same carriers the run will carry —
  // so what is pushed across the sill is literally what will be in the first cell
  // when the case comes open.
  //
  // The travel is dominantly **leftward**: it comes over the sill at
  // `PARCEL_HANDOVER` and slides down the counter to `PARCEL`, ending on the
  // machine's feed side. That is why the handover point is left of the customer's
  // own centreline — see `layout.js`. Anything else would slide the tray over the
  // top of the press to get where it is going.
  //
  // It is draggable from the moment it lands, and the only thing in the room that
  // is.
  _handOverParcel(request) {
    const parcel = this._newParcel(request.in, PARCEL);

    const { PARCEL_ARRIVAL, PARCEL_MS: ms } = CounterScene;
    const from = Parcel.originFor(PARCEL_HANDOVER);

    parcel.position.set(from.x, from.y);
    parcel.scale.set(PARCEL_ARRIVAL.scale);
    parcel.alpha = 0;

    return Promise.all([
      tween(parcel.position, { x: PARCEL.x, y: PARCEL.y }, ms),
      tween(parcel.scale, { x: 1, y: 1 }, ms),
      tween(parcel, { alpha: 1 }, ms),
    ]);
  }

  // One parcel at a time, and it is always `this._parcel`. Whichever direction it
  // is going, the drop handler is the same one — where it may be released is the
  // parcel's *contents*' business, and that is read off the printer's state rather
  // than off a flag kept here.
  //
  // `rest` is where a released tray goes back to, and it is the one thing that
  // differs between the two directions: the goods lie to the machine's left and
  // the print lands to its right, because that is the order the desk reads in.
  // Held here rather than looked up at drop time, so the parcel and its place are
  // decided together.
  _newParcel(contents, rest) {
    this._clearParcel();

    this._parcelRest = rest;
    this._parcel = new Parcel(this._stage, {
      contents,
      displayMode: this._request?.displayMode,
      label: this._request?.label,
    });
    this._parcelLayer.addChild(this._parcel);
    this._parcel.on('tiledragend', this._onParcelDropped, this);

    return this._parcel;
  }

  _clearParcel() {
    if (!this._parcel || this._parcel.destroyed) return;

    this._parcel.removeFromParent();
    this._parcel.destroy({ children: true });
    this._parcel = null;
  }

  // ---------------------------------------------------------------- the drops
  //
  // **Two destinations and one gesture.** A tray released on the press goes in;
  // a tray released on the customer is handed over; anything else goes back where
  // it was lying. Which of the two is legal at any moment is decided by the
  // machine — `Printer.accepts` refuses unless the hopper is empty — so nothing
  // here has to remember which half of the loop it is in.

  async _onParcelDropped(parcel) {
    if (this.printer.accepts(parcel)) {
      await this._feed(parcel);
      return;
    }

    if (this.printer.state === Printer.STATE.PRINTED && this.customer.accepts(parcel)) {
      this.emit('parceldelivered', parcel);
      return;
    }

    const rest = this._parcelRest ?? PARCEL;
    tween(parcel.position, { x: rest.x, y: rest.y }, CounterScene.RETURN_MS);
  }

  // Into the hopper. The tray sinks and is gone, the machine takes what was in it,
  // and the case becomes something that can be opened.
  async _feed(parcel) {
    this.loadHint.stop();
    parcel.stopPulse();

    const contents = parcel.contents;

    await parcel.sink(this.printer.hopperMouth());
    this._clearParcel();

    this.printer.load(contents);

    // **Now the case is worth asking about**, and not before: a ring around an
    // empty machine would be asking for a thing that does nothing.
    if (this._tutorial) this.printer.pulse(Printer.PART.LID);

    this._say('loaded');
  }

  // ---------------------------------------------------------------- the press

  // The drawing is being lifted out. Called by `booth.js`, which owns the
  // transition — the room knows how its own lid moves and nothing else.
  openCase() {
    return this.printer.openCase();
  }

  // **And where the room finds out the player has been away.** Neither scene can
  // see the lift — `booth.js` owns it — but the case shutting is the room's own
  // half of coming back, so the cue belongs here rather than in the file that
  // drives the transition.
  //
  // **Only when the press comes back armed.** `armPress` has already latched by
  // the time this runs, so `printer.armed` is what the plunger is about to become;
  // a line telling the player to press a button that is not lit would be the room
  // lying, and the dark plunger already says what happened.
  async closeCase() {
    await this.printer.closeCase();

    if (!this.printer.armed) return;

    this._say('returned');

    // **The ring under the line that asks for it.** The plunger is the one gesture
    // in this room that is a *press* — the ring on the parcel and both arrows teach
    // drags — and until now the only things asking for it were a lamp beside it and
    // a sentence over it, which is the room explaining in words what it teaches
    // everywhere else with a shape. Fired here rather than from `armPress`, for the
    // same reason `returned` is: the plunger does not light until the lid is down,
    // and a ring around a dark control would be asking for something that cannot be
    // done yet.
    if (this._tutorial) this.printer.pulse(Printer.PART.PLUNGER);
  }

  // **There are plans in the machine worth running.** Called on the way back from
  // the drawing, by the only file that can tell — `CounterScene` does not know the
  // schematic exists, let alone whether what is on it can be evaluated. It only
  // latches; the plunger lights when the lid comes down, because arming a machine
  // whose case is standing open would put a live control under a drawing.
  //
  // `ready` false leaves the press loaded and dark, which is the room's whole way
  // of saying *the plans are not finished*: the case can be opened again and
  // nothing else can happen.
  armPress(ready = true) {
    if (ready) this.printer.arm();
    else this.printer.disarm();
  }

  // Running it: the machine works, and then the goods clear the slot.
  //
  // **`printing` is the room asking what it is about to make.** It fires before
  // anything moves and it is answered synchronously — whoever knows the arithmetic
  // sets `result` in the handler, and by the time the press has finished shuddering
  // the tray has something to hold. That one event is the whole of the seam: the
  // room runs a machine and has no idea what a machine does.
  //
  // It is asked **at the press**, not stored when the case shut, because pressing
  // the plunger is when the answer is made. Nothing between the two could change
  // it — the board is behind a closed lid — but a result computed at one moment and
  // printed at another is a result that could be stale, and there is no reason to
  // own that.
  async _runPress() {
    this.emit('printing', this.printer);

    await this.printer.print();
    await pause(CounterScene.EJECT_DELAY_MS);

    const parcel = this._newParcel(this._result, PARCEL_OUT);
    await parcel.eject(this.printer.slotMouth(), PARCEL_OUT);

    this.emit('printed', parcel);

    this._say('printed');

    // **The delivery is the one gesture the room does not otherwise teach.** The
    // player has just watched something come out of a machine and is looking at
    // the same desk they were looking at before; nothing about a tray says it now
    // has somewhere to go.
    if (this._tutorial) this.deliveryHint.drift();
  }

  // What the press will produce. Set by `booth.js` off the run's own output, so
  // the tray that comes out of the slot holds exactly what came off the end of the
  // belt — right or wrong, which is the point: the machine prints what the plans
  // make and the customer is the one who decides.
  set result(contents) {
    this._result = contents;
  }

  _clearHints() {
    this.printer.stopPulse();
    this.loadHint.stop();
    this.deliveryHint.stop();
    this._parcel?.stopPulse();
  }

  // ------------------------------------------------------------- the verdict
  //
  // The wash is the whole feedback channel, in keeping with a board that carries
  // no words. Green and red are already what the palette means by right and
  // wrong; nothing here says why.
  //
  // **It washes the tray and not what is standing in it.** `Parcel` paints its
  // carriers into a layer of their own, so `setColor` reaches the box and leaves
  // the goods alone: the crate the player made does not turn red, the tray it was
  // refused in does.

  async accept() {
    this._clearHints();
    this._parcel.eventMode = 'none';
    this._parcel.setColor(theme.correct);

    // Said over the wash rather than before it. The green is the verdict and this
    // is only somebody being pleased about it — a line held first would make the
    // words the ruling and the colour the echo.
    this._say('accepted');

    await pause(CounterScene.VERDICT_HOLD_MS);

    // They take it with them. The tray goes when they do, and so does the note —
    // the request has been met, and an order still lying on the desk would be
    // asking for something nobody is waiting for any more. **And so does whatever
    // they were saying**: speech belongs to the person, and a line left standing
    // over an empty window would be the room talking to itself.
    await Promise.all([
      tween(this.note, { alpha: 0 }, CounterScene.HANDOVER_MS),
      tween(this._parcel, { alpha: 0 }, CounterScene.HANDOVER_MS),
      this.customer.leave(),
      this.dialog.hide(),
    ]);

    this._clearParcel();
    this.note.visible = false;
  }

  // Refused. **The customer stays** — they still want what they asked for — and
  // **the machine keeps what it was given**: the goods went in, they were not
  // wrong, and making the player feed the hopper again would be charging them for
  // somebody else's mistake. What is thrown away is the print, and the plans it
  // came from. **The note stays too, and is not handed over again**: it is the
  // same request, and re-issuing it would say the customer had changed their mind.
  //
  // Nothing explains the refusal, so the only place to look for the reason is the
  // drawing — which is exactly where the player is about to go back to, because
  // the case is loaded and shut and opens on a board that has been cleared.
  async refuse() {
    this._clearHints();
    this._parcel.eventMode = 'none';
    this._parcel.setColor(theme.incorrect);

    // **The one line that stays up.** The customer is not going anywhere and the
    // press is about to be reloaded, so a refusal is left standing over the desk
    // the player is going back to work at — until `returned` replaces it on the
    // way out of the case, which is exactly when it stops being true.
    this._say('refused');

    await pause(CounterScene.VERDICT_HOLD_MS);
    await tween(this._parcel, { alpha: 0 }, CounterScene.HANDOVER_MS);

    this._clearParcel();

    // Back to a machine with goods in it and no plans worth running: the case can
    // be opened again, and the plunger is dark until something is driven in it.
    this.printer.reload();
  }
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
