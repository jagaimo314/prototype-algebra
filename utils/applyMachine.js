import { AdditionWindow } from '../components/AdditionWindow.js';
import { MultiplicationWindow } from '../components/MultiplicationWindow.js';

// Returns a Promise resolving with the output UnitTiles the machine
// produced, or null if the machine has no function set.
export function applyMachine(unitTile, machineTile) {
  const machineFunction = machineTile.machineFunction;
  if (!machineFunction) return Promise.resolve(null);

  return runMachine(unitTile, machineTile, machineFunction).then((units) => {
    // A run spends every charge the machine was loaded with — the window's
    // gauge emptied a slug at a time as it worked, and the tile's own magazine
    // now matches it. A run that never happened (an operator with no window)
    // costs nothing, so the tube is left alone.
    if (units) machineTile.emptyMagazine();
    return units;
  });
}

function runMachine(unitTile, machineTile, machineFunction) {
  switch (machineFunction.operator) {
    case '+':
      return applyMachineAddition(unitTile, machineTile);
    case '×':
      return applyMachineMultiplication(unitTile, machineTile);
    default:
      return Promise.resolve(null);
  }
}

// Shows an AdditionWindow "thinking" over the machine; its own animation
// sequence produces and delivers the output UnitTiles before closing.
export function applyMachineAddition(unitTile, machineTile) {
  const stage = machineTile.parent;

  const additionWindow = new AdditionWindow(stage, unitTile, machineTile);
  const machineTopCenterX = machineTile.x + machineTile.unitSize / 2;
  additionWindow.x = machineTopCenterX - AdditionWindow.WIDTH / 2;
  additionWindow.y = machineTile.y - AdditionWindow.HEIGHT;
  stage.addChild(additionWindow);

  return additionWindow.showMachinations().then((units) => {
    stage.removeChild(additionWindow);
    additionWindow.destroy({ children: true });
    return units;
  });
}

// Shows a MultiplicationWindow whose claw stamps out the machine's number of
// fresh UnitTiles from the input tile before closing.
export function applyMachineMultiplication(unitTile, machineTile) {
  const stage = machineTile.parent;

  const multiplicationWindow = new MultiplicationWindow(stage, unitTile, machineTile);
  const machineTopCenterX = machineTile.x + machineTile.unitSize / 2;
  multiplicationWindow.x = machineTopCenterX - MultiplicationWindow.WIDTH / 2;
  multiplicationWindow.y = machineTile.y - MultiplicationWindow.HEIGHT;
  stage.addChild(multiplicationWindow);

  return multiplicationWindow.showMachinations().then((units) => {
    stage.removeChild(multiplicationWindow);
    multiplicationWindow.destroy({ children: true });
    return units;
  });
}
