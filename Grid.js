import { Container, Graphics } from 'pixi.js';

export class Grid extends Container {
  constructor({ unitSize, width, height }) {
    super();
    this.unitSize = unitSize;
    this.cols = Math.floor(width / unitSize);
    this.rows = Math.floor(height / unitSize);
    this._draw();
  }

  getPixelWidth() {
    return this.cols * this.unitSize;
  }

  getPixelHeight() {
    return this.rows * this.unitSize;
  }

  _draw() {
    const w = this.getPixelWidth();
    const h = this.getPixelHeight();
    const graphic = new Graphics();

    for (let col = 0; col <= this.cols; col++) {
      const x = col * this.unitSize;
      graphic.moveTo(x, 0).lineTo(x, h);
    }
    for (let row = 0; row <= this.rows; row++) {
      const y = row * this.unitSize;
      graphic.moveTo(0, y).lineTo(w, y);
    }
    graphic.stroke({ width: 1, color: 0xffffff, alpha: 0.35 });

    this.addChild(graphic);
  }
}
