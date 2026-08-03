import { AdditionWindow } from '../components/AdditionWindow.js';
import { MultiplicationWindow } from '../components/MultiplicationWindow.js';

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

  return runMachine(unitTile, machineTile, machineFunction, showMachinationWindow).then((units) => {
    // A run spends every charge the machine was loaded with — the window's
    // gauge emptied a slug at a time as it worked, and the tile's own magazine
    // now matches it. A run that never happened (an operator with no window)
    // costs nothing, so the tube is left alone.
    if (units) machineTile.emptyMagazine();
    return units;
  });
}

function runMachine(unitTile, machineTile, machineFunction, showMachinationWindow) {
  switch (machineFunction.operator) {
    case '+':
      return applyMachineAddition(unitTile, machineTile, { showMachinationWindow });
    case '×':
      return applyMachineMultiplication(unitTile, machineTile, { showMachinationWindow });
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

// Shows a MultiplicationWindow whose claw stamps out the machine's number of
// fresh UnitTiles from the input tile before closing.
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
