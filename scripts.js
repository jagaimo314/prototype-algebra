// What the customer *says*. A request may name a script; the room plays it.
//
// **This is the one file in the project that is allowed to be words**, and it is
// worth being explicit about why, because the design direction is *almost no
// words* and this is a whole module of them.
//
// The rule the board keeps is that **the learning is wordless**: nothing here says
// what a machine does, what order operations happen in, what a crate is worth, or
// why an answer was wrong. The sheet still teaches itself by experiment, and every
// line below would be exactly as true if the arithmetic behind it changed
// tomorrow. What speech buys is the **game around the learning** — somebody to be
// working for, a reason the first job is an easy one, and a person who is
// disappointed rather than a tray that merely turns red.
//
// So the test for a new line is not "is this useful" — a caption explaining
// precedence would be useful, and it is exactly what the rule refuses. It is
// **"is somebody saying it, and would the board still be playable with the sound
// off?"** Every line here is chatter over a gesture the room already teaches with
// a ring and an arrow; take the bubble away and nothing about the first request
// becomes unlearnable. See `components/booth/DialogBubble.js` for the same
// argument stated against the two exceptions that came before it.
//
// **A script is largely non-consequential**, and that is deliberate rather than a
// stage it will grow out of. It puts a line up; it does not gate, branch, grade or
// unlock. The one thing it *does* hold up is the greeting — a customer who slid
// the goods across while still saying hello would be two moments at once — and
// that is a single awaited line in `CounterScene.present`, not a mechanism.
//
// ---------------------------------------------------------------- the cues
//
// A script is a map from **cue** to line. A cue is a moment in the room's own
// loop, and the room fires it whether or not anybody wrote for it — so a script is
// written by filling in the moments that want a line and leaving the rest out.
//
//   arrive     the customer has walked up and is holding what they brought.
//              **The only cue the room waits on**: the handover happens after
//              this line has been read, so a greeting comes before the goods
//              land rather than over the top of them.
//   handover   the goods and the work order are on the desk.
//   loaded     the goods have gone into the press's hopper.
//   printed    the tray has come out of the slot.
//   returned   the case has shut on plans worth running — the player has been to
//              the drawing and come back with something the plunger will print.
//              **Not fired when the press comes back dark**: "press the button"
//              said over a control that is not lit would be the room lying, and
//              the dark plunger already says what happened.
//   accepted   the delivery was right; they are about to leave.
//   refused    the delivery was wrong; they are staying.
//
// Every cue but `arrive` is spoken over an action the player is already free to
// take, so the line simply stands until something replaces it or the customer
// leaves with it.
export const CUES = ['arrive', 'handover', 'loaded', 'printed', 'returned', 'accepted', 'refused'];

// ------------------------------------------------------- pointing at things
//
// **`{crate}` and `{unit}` in a line are replaced by the real carrier** — an
// actual `Crate` or `UnitTile`, the same boxes the belt runs on, standing in the
// sentence at the size of the type. The crate wears the request's own face, so
// what is held up at the window is what is standing in the tray beside it.
//
// **This is the wordless rule doing work rather than being bent.** "I have this
// thing {crate}" says *less* than "I have an unknown" and shows more: the customer
// names nothing, they hold something up. Pointing is the one kind of specificity a
// script is allowed, because it does not explain — and it is said in the board's
// own vocabulary, which is the argument `RequestBubble` has always made about
// stating a request in carriers rather than in numerals.
//
// The marker is braced rather than parenthesised so it can never collide with
// ordinary prose; see `DialogBubble.ICON_PATTERN`, which is the only thing that
// reads it.

// **The shorthand is a bare string, and it is the common case.** Most requests
// that want anything want one line — a customer with something to say when they
// walk up and nothing to add after that — so a script written as a string is read
// as `{ arrive: it }`. Only a script that wants to follow the whole loop is
// written out as a map.
//
// The key is what a request's `script` field names. It is always a key into this
// table and never a line of dialogue itself, so there is nothing to disambiguate:
// an unrecognised key is silence, which is also what no key at all is.
export const SCRIPTS = {
  // The first job, and the only script in the project that follows the loop the
  // whole way round. It is here because the first request is the one moment where
  // none of the five gestures has been learned yet — the room already teaches them
  // with a ring and an arrow, and this is the voice over the top of that.
  //
  // The refusal is the line that matters most and it is deliberately soft: a first
  // day is exactly when a wrong answer must not read as a verdict on the player.
  // It also says where to go next, which the room does not otherwise — the press
  // keeps the goods it was fed, so "try the printer again" is a true description
  // of a machine that is still loaded and whose case will open.
  orientation: {
    arrive:
      "Hi there! Welcome to Unknown Works. It's your first day right? " +
      "Well I'll keep this easy for you.",
    // **`Work Order` is the one proper noun a script may use**, and it is not the
    // game explaining itself: it is the customer naming a thing by the name
    // printed on it. `RequestNote.HEADING` puts `WORK ORDER:` on the paper lying
    // on the desk, so the line points at an object the player is looking at — the
    // same move `{unit}` makes, in words instead of a carrier.
    handover: 'Put that {unit} into the Printer and transform it to match the Work Order.',
    loaded: 'Now open the printer and work your magic.',
    returned: 'Okay, now, press that button in the middle and give me the card that comes out.',
    accepted: "Thanks buddy, I'll see you around.",
    refused:
      "Ah, not quite, buddy, don't worry about it. It's your first day. " +
      'Try the printer again.',
  },

  // **The shorthand, and the shape most scripts will be.** One line, said on
  // arrival, from somebody with nothing to add afterwards — so it is written as a
  // bare string and `scriptFor` reads it as `{ arrive: it }`. What it buys is that
  // the second customer is a *different person* from the first: they do not know
  // your name, they are not running the tutorial, and the room stops being one
  // voice repeating itself.
  newPerson: "Hey it's the new ... person ...um, can you make this for me? Thanks",

  // The first job with a crate in it. **It says nothing about what a crate is**,
  // which is the whole of the exception this file is written under: the customer
  // has noticed the goods are odd and has no more idea than the player does. The
  // `{crate}` is them holding it up — a pointer, not a name.
  oddGoods: "I have this thing {crate}...it doesn't look like the others. Anyway this is what I need.",

  // The first job that asks what the unknown is *worth* — a crate in, a single
  // unit out. **The line is the customer being stuck, not the game hinting**:
  // "turn this {crate} into one of these {unit}" is a restatement of the work
  // order in their own words, and "maybe you can figure it out" is explicitly
  // *not* telling anybody how. That distinction is the whole licence this file
  // operates under, and the two carriers are what let the sentence be that
  // specific without naming anything.
  figureItOut:
    "I'm not sure how I'm supposed to turn this thing {crate} into one of these {unit}. " +
    'Maybe you can figure it out?',
};

// **The cues that fire after the case has been opened.** A script that writes for
// none of them has said everything it is going to say, so the line standing on
// screen will never be replaced — and a sentence left hanging over the desk for
// the rest of the job becomes wallpaper. `CounterScene` takes such a line down
// when the player opens the press, which is the moment they stop listening and
// start working.
//
// **A script that does write for one of them keeps its line**, because something
// later will replace it — `orientation`'s "open the printer and get to work" is
// answered by "now press that button" on the way back out, and taking the first
// down early would leave the room silent through the one transition it has
// something to say about.
const AFTER_CASE = ['returned', 'printed', 'accepted', 'refused'];

export function fallsSilentAtCase(script) {
  if (!script) return false;

  return !AFTER_CASE.some((cue) => script[cue]);
}

// The script a request asks for, normalised to a cue map — or `null`, which is
// what most requests get and what the room reads as "say nothing at all".
//
// An unknown key is silence rather than a throw, for the reason `loadRequests`
// falls back rather than throwing: a stale name in a data file should cost a line
// of chatter, not the page.
export function scriptFor(request) {
  const key = request?.script;
  if (!key) return null;

  const script = SCRIPTS[key];
  if (!script) return null;

  return typeof script === 'string' ? { arrive: script } : script;
}

// **A cue nobody fires is a line nobody hears**, and the failure is silent — the
// room simply never asks for `retruned`. One pass at module load is what catches
// that, and it costs a walk over a handful of objects once.
for (const [key, script] of Object.entries(SCRIPTS)) {
  if (typeof script === 'string') continue;

  for (const cue of Object.keys(script)) {
    if (!CUES.includes(cue)) {
      console.warn(`scripts.js: "${key}" writes for "${cue}", which is not a cue the room fires`);
    }
  }
}
