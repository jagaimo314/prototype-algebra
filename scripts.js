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
//
// ------------------------------------------------- answering the delivery
//
// **Every script writes for both `accepted` and `refused`**, and that is a
// standing rule rather than an accident of the current set. The verdict is
// already said without words — the tray washes green or red — so the line is
// never the ruling; what it buys is that the person who asked for the work
// *reacts to what they were handed*. Somebody who takes a wrong tray in silence
// and keeps standing at the window is a vending machine, and the whole reason
// this room has a voice is that it is not one. The pair is also the only place a
// script can differ by outcome at all: without it, a customer is one line on a
// loop no matter what you do.
//
// **Neither line may say why.** "Not quite" is a person being disappointed;
// "that's two too many" is the board explaining itself, which is the one thing
// this file is licensed *not* to do. A refusal may point at most at where to go
// next — the press is still loaded and its case still opens — and never at what
// is wrong with the plans inside it. The check is the same one every other line
// here passes: it would still be true if the arithmetic behind it changed
// tomorrow.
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

// **The shorthand is a bare string**, read as `{ arrive: it }` — a customer with
// something to say when they walk up and nothing to add afterwards. It was the
// common case and is now the empty one: every script below answers a delivery, so
// every script below is a map. It is kept because `scriptFor` normalising one
// shape into the other costs two lines, and because a customer with genuinely
// nothing to say about an outcome is a legitimate thing to want — just not one
// this set has.
//
// The key is what a request's `script` field names. It is always a key into this
// table and never a line of dialogue itself, so there is nothing to disambiguate:
// an unrecognised key is silence, which is also what no key at all is.
//
// ------------------------------------------------------ holding a line longer
//
// **A cue's value is normally the line itself, and may instead be
// `{ line, dwellMs }`.** `dwellMs` overrides how long the bubble holds that one
// line before `say` resolves — `DialogBubble.READ` otherwise works it out from
// the length, at a rate tuned for somebody already up to speed on the room.
//
// **It only *does* anything on a cue something waits behind**, which today is
// `arrive` alone: every other line is spoken over an action the player is already
// free to take, so nothing is counting. Setting it elsewhere is inert rather than
// wrong, and is left legal because which cues gate is the room's business and not
// the script's — a line that says how long it wants to stand should not have to
// be rewritten when that changes.
//
// It is a **ceiling**, exactly as the rate is: a tap on the bubble still beats
// it, so a long dwell never costs a fast reader anything. Both shapes normalise
// to `{ line, dwellMs }` in `scriptFor`, so nothing downstream branches.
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
    // **The one line in the game read by somebody who has never seen this room**,
    // and the only line with a dwell of its own. Everything the rate assumes —
    // that a reader knows where the bubble is, what the window is, what is about
    // to be put on the desk — is false here, and the goods sliding across while
    // the player is still working out what they are looking at is the thing the
    // gate exists to prevent. Roughly what the old, slower rate gave this line
    // before it was retuned for the other five.
    arrive: {
      line:
        "Hi there! Welcome to Unknown Works. It's your first day right? " +
        "Well I'll keep this easy for you.",
      dwellMs: 4200,
    },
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

  // **The second customer is a different person from the first**, which is the
  // whole of what this one buys: they do not know your name, they are not running
  // the tutorial, and the room stops being one voice repeating itself. The
  // arrival line trails off where `orientation`'s is brisk, and the two verdicts
  // keep that up — somebody not quite sure how to talk to you, either way.
  //
  // It was a bare string until answering a delivery became a standing rule.
  newPerson: {
    arrive: "Hey it's the new ... person ...um, can you make this for me? Thanks",
    accepted: "Oh — yeah. That's it. Thanks, um ... you.",
    refused: "Hm. That's not ... no. Sorry. Could you have another go?",
  },

  // The first job with a crate in it. **It says nothing about what a crate is**,
  // which is the whole of the exception this file is written under: the customer
  // has noticed the goods are odd and has no more idea than the player does. The
  // `{crate}` is them holding it up — a pointer, not a name.
  //
  // **Both verdicts stay as ignorant as the arrival line is.** The customer
  // noticed the goods were odd and never found out why, and being pleased or
  // disappointed is not an opportunity to start knowing. The refusal points at
  // the order they are holding — a thing lying on the desk — and not at the tray,
  // which would be a diagnosis.
  oddGoods: {
    arrive: "I have this thing {crate}...it doesn't look like the others. Anyway this is what I need.",
    accepted: "Oh, good — you just did it. I thought that'd be a whole thing.",
    refused: "That's not what my order says. Sorry. Could you take another run at it?",
  },

  // The first job that asks what the unknown is *worth* — a crate in, a single
  // unit out. **The line is the customer being stuck, not the game hinting**:
  // "turn this {crate} into one of these {unit}" is a restatement of the work
  // order in their own words, and "maybe you can figure it out" is explicitly
  // *not* telling anybody how. That distinction is the whole licence this file
  // operates under, and the two carriers are what let the sentence be that
  // specific without naming anything.
  //
  // **The acceptance is the one place a script gets to be impressed**, and it is
  // most of what this request pays out: the answer it wanted is a single unit, so
  // the tray comes back holding almost nothing and the green wash is over a box
  // with one thing in it. The refusal deliberately does not restate the order a
  // third time — they have said it twice already and the note is still lying on
  // the desk.
  figureItOut: {
    arrive:
      "I'm not sure how I'm supposed to turn this thing {crate} into one of these {unit}. " +
      'Maybe you can figure it out?',
    accepted: 'You figured it out! I had no idea that was even possible.',
    refused: "Hmm. Not that one either. I'll wait, if you want another crack at it.",
  },

  // The fifth job, and **the first customer who has been here before**. Nothing
  // in the arrival line is about the work: it is somebody who has stopped
  // explaining themselves, which is what a room with a history sounds like and
  // what four strangers in a row cannot say. The verdicts are the pair every
  // script owes — pleased, and unbothered — and the refusal's "no rush" is a true
  // description of a room where nothing is at stake, rather than a promise the
  // loop does not keep.
  regular: {
    arrive: 'Afternoon. You know the drill by now — here you go.',
    accepted: "Perfect. You're getting quick at this.",
    refused: "Nope, not that one. No rush — I'm here all afternoon.",
  },

  // The last job in the set. **"The tricky one" is as close to the work as this
  // file goes**, and it is deliberately the outside of the job rather than the
  // inside: it says a job is hard, which the player can already see from a tray
  // with three cards in it, and says nothing whatever about what makes it hard.
  // The refusal leans on the same phrase for the same reason — it commiserates
  // without diagnosing, which is the only move a refusal has.
  closingTime: {
    arrive:
      "Last one of the day, and it's the tricky one. Sorry. " +
      '{crate} in, and it has to come out exact.',
    accepted: "Ha — that's the one. Go home, you've earned it.",
    refused: "Not this time. Told you it was the tricky one. Go again, I'll wait.",
  },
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
//
// **It is the cues that fire *soon* after, and the two verdicts are deliberately
// not among them.** They were listed here while answering a delivery was
// something only the tutorial bothered with; now that every script answers one,
// listing them would make `fallsSilentAtCase` false everywhere and this rule
// would never fire again. It would also be wrong on its own terms: `accepted`
// and `refused` are a whole session at the drawing, a print and a walk across
// the desk away, so a greeting held until one of them arrives is exactly the
// wallpaper this exists to prevent. `returned` and `printed` land within a beat
// of the case shutting, which is the only distance short enough for "something
// later will replace it" to mean anything.
//
// The same rule is what takes a **refusal** down on the retry: it stands over the
// desk from the verdict until the player opens the press again, which is the
// moment they stop being talked to and go back to work. `orientation` is the
// exception, and by construction — it writes `returned`, so its refusal is
// replaced rather than hidden.
const AFTER_CASE = ['returned', 'printed'];

export function fallsSilentAtCase(script) {
  if (!script) return false;

  return !AFTER_CASE.some((cue) => script[cue]);
}

// The script a request asks for, normalised to a cue map — or `null`, which is
// what most requests get and what the room reads as "say nothing at all".
//
// **Two shapes collapse here and the room sees neither.** A whole script may be a
// bare string, and a single line may be a bare string; both are the common case
// written short, and `CounterScene._say` gets one shape either way —
// `{ [cue]: { line, dwellMs } }`. Normalising at this boundary rather than at the
// point of use is what keeps the shorthands free: a third one could be added here
// and nothing downstream would learn about it.
//
// An unknown key is silence rather than a throw, for the reason `loadRequests`
// falls back rather than throwing: a stale name in a data file should cost a line
// of chatter, not the page.
export function scriptFor(request) {
  const key = request?.script;
  if (!key) return null;

  const script = SCRIPTS[key];
  if (!script) return null;

  const cues = typeof script === 'string' ? { arrive: script } : script;

  return Object.fromEntries(Object.entries(cues).map(([cue, spoken]) => [cue, spokenLine(spoken)]));
}

// One line, as the room wants it. `dwellMs` is null unless the script said
// otherwise, and null is what `DialogBubble.say` reads as "use the rate".
function spokenLine(spoken) {
  if (typeof spoken === 'string') return { line: spoken, dwellMs: null };

  return { line: spoken.line, dwellMs: spoken.dwellMs ?? null };
}

// **A cue nobody fires is a line nobody hears**, and the failure is silent — the
// room simply never asks for `retruned`. One pass at module load is what catches
// that, and it costs a walk over a handful of objects once.
// **A line written in the long shape with no `line` in it** is the other silent
// failure this pass catches: `{ dwellMs: 4200 }` is a plausible thing to leave
// behind mid-edit, and the room would simply never say it.
for (const [key, script] of Object.entries(SCRIPTS)) {
  if (typeof script === 'string') continue;

  for (const [cue, spoken] of Object.entries(script)) {
    if (!CUES.includes(cue)) {
      console.warn(`scripts.js: "${key}" writes for "${cue}", which is not a cue the room fires`);
    }

    if (typeof spoken !== 'string' && !spoken?.line) {
      console.warn(`scripts.js: "${key}" has no line for "${cue}"`);
    }
  }
}
