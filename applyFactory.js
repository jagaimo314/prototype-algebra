import { AdditionWindow } from './AdditionWindow.js';
import { MultiplicationWindow } from './MultiplicationWindow.js';

// Returns a Promise resolving with the output UnitTiles the factory
// produced, or null if the factory has no function set.
export function applyFactory(unitTile, factoryTile) {
  const factoryFunction = factoryTile.factoryFunction;
  if (!factoryFunction) return Promise.resolve(null);

  switch (factoryFunction.operator) {
    case '+':
      return applyFactoryAddition(unitTile, factoryTile);
    case '×':
      return applyFactoryMultiplication(unitTile, factoryTile);
    default:
      return Promise.resolve(null);
  }
}

// Shows an AdditionWindow "thinking" over the factory; its own animation
// sequence produces and delivers the output UnitTiles before closing.
export function applyFactoryAddition(unitTile, factoryTile) {
  const stage = factoryTile.parent;

  const additionWindow = new AdditionWindow(stage, unitTile, factoryTile);
  const factoryTopCenterX = factoryTile.x + factoryTile.unitSize / 2;
  additionWindow.x = factoryTopCenterX - AdditionWindow.WIDTH / 2;
  additionWindow.y = factoryTile.y - AdditionWindow.HEIGHT;
  stage.addChild(additionWindow);

  return additionWindow.showMachinations().then((units) => {
    stage.removeChild(additionWindow);
    additionWindow.destroy({ children: true });
    return units;
  });
}

// Shows a MultiplicationWindow whose claw stamps out the factory's number of
// fresh UnitTiles from the input tile before closing.
export function applyFactoryMultiplication(unitTile, factoryTile) {
  const stage = factoryTile.parent;

  const multiplicationWindow = new MultiplicationWindow(stage, unitTile, factoryTile);
  const factoryTopCenterX = factoryTile.x + factoryTile.unitSize / 2;
  multiplicationWindow.x = factoryTopCenterX - MultiplicationWindow.WIDTH / 2;
  multiplicationWindow.y = factoryTile.y - MultiplicationWindow.HEIGHT;
  stage.addChild(multiplicationWindow);

  return multiplicationWindow.showMachinations().then((units) => {
    stage.removeChild(multiplicationWindow);
    multiplicationWindow.destroy({ children: true });
    return units;
  });
}
