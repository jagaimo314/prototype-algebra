// **The board's numbers are simple fractions, and a float has lost two things about
// them.** This is the module that gets both back.
//
// A value on this board is built by `+`, `−`, `×` and `÷` out of small integers, so every
// number the run can produce is a rational with a small denominator. Held as a JS float,
// two things go missing:
//
//   **exactness.** `isSatisfied` compares with `===`. Chains that are arithmetically
//   correct come back a hair off — `x ÷49 ×49` is `0.9999999999999999` and
//   `x ÷3 +1 −1 ×3` is `0.9999999999999998` — and grade as **wrong**. That is not a
//   hypothetical: those are two of eight chains tested and both fail.
//
//   **the denominator.** `0.75` is three quarters or six eighths or seventy-five
//   hundredths, and `PartBox` has to know which: `parts` is how many cut marks it draws
//   and `fraction` is where the level line sits. A box halved and halved again should be
//   a **quarter with four marks**, not a box wearing two sets of halving marks — and
//   nothing in `0.25` says so.
//
// **The fix is to snap rather than to carry a rational type.** A `Rational` class would be
// the fuller answer and it would touch every arithmetic site on the board plus the JSON
// request format; recovering the fraction from the float is exact for every value this
// game can produce and costs one call at the end of `applyOperator`. If denominators ever
// get large enough that `MAX_DENOMINATOR` starts lying, that is the signal to do the
// bigger thing.
//
// **`MAX_DENOMINATOR` is a claim about the game, not about arithmetic.** Sixty-four is far
// past anything a tray of `÷2`, `÷3` and `÷4` machines can build up to, and small enough
// that no float's noise can be mistaken for a legitimate fraction. A number that genuinely
// needs a denominator past it comes back approximated, which is the one case this module
// is not exact for.
export const MAX_DENOMINATOR = 64;

// Below this, a difference is float noise rather than a number.
const EPSILON = 1e-9;

// **The fraction a float is standing in for**, as `{ numerator, denominator }` in lowest
// terms, with the sign on the numerator.
//
// Continued fractions, taking convergents until the next one would need a denominator past
// the bound. That is the same algorithm Python's `Fraction.limit_denominator` is built on,
// and it is what makes `0.9999999999999998` come back as `1/1` rather than as itself: the
// noise is past the last convergent the bound allows, so it is never reached.
export function toFraction(value, maxDenominator = MAX_DENOMINATOR) {
  if (!Number.isFinite(value)) return { numerator: 0, denominator: 1 };

  const sign = value < 0 ? -1 : 1;
  let rest = Math.abs(value);

  // The two previous convergents, oldest first. `1/0` is the conventional seed — it is not
  // a number, it is what makes the first step come out as `floor(value) / 1`.
  let [previousNumerator, previousDenominator] = [0, 1];
  let [numerator, denominator] = [1, 0];

  // A bound on the loop rather than on the answer: a value that keeps producing terms is
  // one whose denominator has already run past `maxDenominator`, and the break below is
  // what actually stops it.
  for (let i = 0; i < 64; i++) {
    const whole = Math.floor(rest);

    const nextNumerator = whole * numerator + previousNumerator;
    const nextDenominator = whole * denominator + previousDenominator;
    if (nextDenominator > maxDenominator) break;

    [previousNumerator, previousDenominator] = [numerator, denominator];
    [numerator, denominator] = [nextNumerator, nextDenominator];

    const fraction = rest - whole;
    if (fraction < EPSILON) break;
    rest = 1 / fraction;
  }

  return { numerator: sign * numerator, denominator: denominator || 1 };
}

// The float again, with its noise taken off. **Every arithmetic result on this board goes
// through here**, which is what lets `isSatisfied` keep comparing with `===`.
export function snap(value, maxDenominator = MAX_DENOMINATOR) {
  const { numerator, denominator } = toFraction(value, maxDenominator);
  return numerator / denominator;
}

// Whether a value is a whole number of boxes, asked past the noise — `Number.isInteger`
// says no to `2.9999999999999996`, which is a two-crate row that has been through a
// division and back.
export function isWhole(value, maxDenominator = MAX_DENOMINATOR) {
  return toFraction(value, maxDenominator).denominator === 1;
}

// **A count of boxes, split into the boxes it actually is**: so many whole ones, and at
// most one part.
//
// That "at most one" is not a simplification, it is arithmetic — every rational is a whole
// number plus a proper fraction — and it is what makes a part-box tractable on the deck. A
// row does not need arbitrary fractional layout; it needs an integer count and an optional
// single ragged box at the end of each kind.
//
// `parts` is the denominator, which is exactly what `PartBox` draws cut marks for, and
// `negative` travels separately because a sign is a **kind** of box on this board rather
// than a smaller count of one — the same split `Consist.setContents` already makes for
// whole carriers.
export function splitBoxes(count, maxDenominator = MAX_DENOMINATOR) {
  const { numerator, denominator } = toFraction(count, maxDenominator);
  const magnitude = Math.abs(numerator);

  return {
    negative: numerator < 0,
    whole: Math.floor(magnitude / denominator),
    // In lowest terms already, so this is the remainder over the same denominator.
    numerator: magnitude % denominator,
    parts: denominator,
    get fraction() {
      return this.numerator / this.parts;
    },
  };
}

// The vulgar fractions Unicode has a single glyph for. Anything else is set as a decimal —
// a readout is a 14px field and cannot set a built-up fraction, which is the same reason
// `MachineFunction.GLYPHS` stops where it does.
const GLYPHS = {
  '1/2': '½',
  '1/3': '⅓',
  '2/3': '⅔',
  '1/4': '¼',
  '3/4': '¾',
  '1/5': '⅕',
  '2/5': '⅖',
  '3/5': '⅗',
  '4/5': '⅘',
  '1/6': '⅙',
  '5/6': '⅚',
  '1/8': '⅛',
  '3/8': '⅜',
  '5/8': '⅝',
  '7/8': '⅞',
};

// **A value, set the way a scale's readout has to set it.** A mixed number with a vulgar
// glyph — `1½`, `⅔`, `−2¼` — because the readout already uses a slash to mean *out of*
// (`3/7`) and a second one inside the left-hand number would be unreadable.
//
// Falls back to a decimal for a fraction Unicode has no glyph for, which is the same trade
// `MachineFunction.GLYPHS` makes on a machine's plate.
export function format(value, maxDenominator = MAX_DENOMINATOR) {
  const { numerator, denominator } = toFraction(value, maxDenominator);
  if (denominator === 1) return `${numerator}`;

  const sign = numerator < 0 ? '−' : '';
  const magnitude = Math.abs(numerator);
  const whole = Math.floor(magnitude / denominator);
  const glyph = GLYPHS[`${magnitude % denominator}/${denominator}`];

  if (!glyph) return `${numerator / denominator}`;

  return `${sign}${whole || ''}${glyph}`;
}
