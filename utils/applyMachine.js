import { AdditionWindow } from '../components/machine/AdditionWindow.js';
import { DivisionWindow } from '../components/machine/DivisionWindow.js';
import { MultiplicationWindow } from '../components/machine/MultiplicationWindow.js';
import { SubtractionWindow } from '../components/machine/SubtractionWindow.js';

// Returns a Promise resolving with the output UnitTiles the machine
// produced, or null if the machine has no function set.
//
// `showMachinationWindow` is true by default and every current caller wants it:
// the bubble popping over the machine *is* the animation. Passing false runs the
// same arithmetic with no window and no bubble sequence, for a board that shows
// the work somewhere else — on the belt itself, say — rather than above the
// machine.
export function applyMachine(unitTile, machineTile, { showMachinationWindow = true } = {}) {
  const machineFunction = machineTile.machineFunction;
  if (!machineFunction) return Promise.resolve(null);

  // **The hopper drains first.** Whatever brought us here has already travelled
  // into the machine — `checkMachineAdjacency` tweens the carrier to its centre
  // before calling this — so the machine is holding both operands and the bubble
  // has not opened yet. That is the same instant `SchematicScene` drains at on the
  // run, reached by a different road. A no-op for a machine holding a magazine or
  // an `Operand`, which is every operator but `+` and `−`.
  return machineTile
    .drainLoad()
    .then(() => runMachine(unitTile, machineTile, machineFunction, showMachinationWindow))
    .then((units) => {
      // A run spends everything the machine was loaded with — the window's gauge
      // emptied a slug at a time as it worked, and the tile now matches it. A run
      // that never happened (an operator with no window) costs nothing, so what
      // the machine is holding is left alone.
      //
      // `emptyLoad` rather than `emptyMagazine` because a `+` or a `−` no longer
      // has a tube: it holds its operand as boxes in its hopper. Those have
      // already gone down the throat by this point, so for those two this is the
      // backstop rather than the event — see the drain above.
      if (units) machineTile.emptyLoad();
      return units;
    });
}

function runMachine(unitTile, machineTile, machineFunction, showMachinationWindow) {
  switch (machineFunction.operator) {
    case '+':
      return applyMachineAddition(unitTile, machineTile, { showMachinationWindow });
    // U+2212 MINUS SIGN, not a hyphen — the same choice '×' makes over the letter
    // x. It is what the operator plate has to draw, and the plate and this switch
    // read the same string off the same MachineFunction.
    case '−':
      return applyMachineSubtraction(unitTile, machineTile, { showMachinationWindow });
    case '×':
      return applyMachineMultiplication(unitTile, machineTile, { showMachinationWindow });
    // U+00F7 DIVISION SIGN, the same choice '×' and '−' make over the letter x and the
    // hyphen. The plate and this switch read the same string off the same MachineFunction.
    case '÷':
      return applyMachineDivision(unitTile, machineTile, { showMachinationWindow });
    default:
      return Promise.resolve(null);
  }
}

// Runs a window's sequence with the bubble itself hidden. The window still owns
// the input tile, still produces the row, and still hands it out through
// _emergeFromMachine — only the bubble and its mechanism are not drawn. That
// keeps one code path producing output rather than two that can disagree.
function withoutBubble(machinationWindow) {
  machinationWindow.visible = false;
  return machinationWindow;
}

// Shows an AdditionWindow "thinking" over the machine; its own animation
// sequence produces and delivers the output UnitTiles before closing.
export function applyMachineAddition(unitTile, machineTile, { showMachinationWindow = true } = {}) {
  const stage = machineTile.parent;

  const additionWindow = new AdditionWindow(stage, unitTile, machineTile);
  const machineTopCenterX = machineTile.x + machineTile.unitSize / 2;
  additionWindow.x = machineTopCenterX - AdditionWindow.WIDTH / 2;
  additionWindow.y = machineTile.y - AdditionWindow.HEIGHT;
  if (!showMachinationWindow) withoutBubble(additionWindow);
  stage.addChild(additionWindow);

  return additionWindow.showMachinations().then((units) => {
    stage.removeChild(additionWindow);
    additionWindow.destroy({ children: true });
    return units;
  });
}

// Shows a SubtractionWindow over the machine. Identical to the addition path in
// every respect but the window class — which is itself identical to
// AdditionWindow but for what its extruder makes — because `− n` is `+ (−n)` and
// the sequence has nothing else to say differently. See SubtractionWindow.
export function applyMachineSubtraction(unitTile, machineTile, { showMachinationWindow = true } = {}) {
  const stage = machineTile.parent;

  const subtractionWindow = new SubtractionWindow(stage, unitTile, machineTile);
  const machineTopCenterX = machineTile.x + machineTile.unitSize / 2;
  subtractionWindow.x = machineTopCenterX - SubtractionWindow.WIDTH / 2;
  subtractionWindow.y = machineTile.y - SubtractionWindow.HEIGHT;
  if (!showMachinationWindow) withoutBubble(subtractionWindow);
  stage.addChild(subtractionWindow);

  return subtractionWindow.showMachinations().then((units) => {
    stage.removeChild(subtractionWindow);
    subtractionWindow.destroy({ children: true });
    return units;
  });
}

// Shows a DivisionWindow over the machine: the row feeds a gate set to the divisor, and
// every time the gate fills it triggers the extruder to make one whole box. Same shape as
// the other three paths — the window owns the sequence and this only places it.
//
// **One caution the other operators do not have.** Handed a case it cannot draw — a row
// with a crate in it — `DivisionWindow` returns a promise that never resolves and the
// bubble stays up. That is deliberate (see the class), but it means this function can
// legitimately never settle, and a caller awaiting it will wait forever rather than fail.
export function applyMachineDivision(unitTile, machineTile, { showMachinationWindow = true } = {}) {
  const stage = machineTile.parent;

  const divisionWindow = new DivisionWindow(stage, unitTile, machineTile);
  const machineTopCenterX = machineTile.x + machineTile.unitSize / 2;
  divisionWindow.x = machineTopCenterX - DivisionWindow.WIDTH / 2;
  divisionWindow.y = machineTile.y - DivisionWindow.HEIGHT;
  if (!showMachinationWindow) withoutBubble(divisionWindow);
  stage.addChild(divisionWindow);

  return divisionWindow.showMachinations().then((units) => {
    stage.removeChild(divisionWindow);
    divisionWindow.destroy({ children: true });
    return units;
  });
}

// Shows a MultiplicationWindow, whose press swallows what arrives and runs off the
// machine's number of copies of it before closing. Same shape as the other three
// paths — the window owns the sequence and this only places it.
//
// It takes a row as well as a carrier now, feeding a `Consist` through one **kind**
// at a time, so this function is no longer the single-tile-only path it was. What it
// returns still means two things depending on which it got — see the note on
// `applyMachineSubtraction`, which has the same split for the same reason.
export function applyMachineMultiplication(unitTile, machineTile, { showMachinationWindow = true } = {}) {
  const stage = machineTile.parent;

  const multiplicationWindow = new MultiplicationWindow(stage, unitTile, machineTile);
  const machineTopCenterX = machineTile.x + machineTile.unitSize / 2;
  multiplicationWindow.x = machineTopCenterX - MultiplicationWindow.WIDTH / 2;
  multiplicationWindow.y = machineTile.y - MultiplicationWindow.HEIGHT;
  if (!showMachinationWindow) withoutBubble(multiplicationWindow);
  stage.addChild(multiplicationWindow);

  return multiplicationWindow.showMachinations().then((units) => {
    stage.removeChild(multiplicationWindow);
    multiplicationWindow.destroy({ children: true });
    return units;
  });
}
