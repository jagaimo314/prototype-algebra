import { Container, Graphics } from 'pixi.js';

export class Grid extends Container {
  static DOT_RADIUS = 1.1;

  // A dot at every intersection — the snap grid of a drawing sheet, and the only
  // grid the board draws. There used to be a `style` option choosing between
  // this and ruled squares; the sandbox page was the only thing that ever asked
  // for the squares, so the branch went with it.
  //
  // `majorEvery` still rules a stronger *line* every N cells, which is what
  // gives the dotted field its zones. 0 disables it.
  constructor({
    unitSize,
    width,
    height,
    lineColor = 0xffffff,
    lineAlpha = 0.35,
    majorEvery = 0,
    majorColor = lineColor,
    majorAlpha = lineAlpha,
  }) {
    super();
    this.unitSize = unitSize;
    this.cols = Math.floor(width / unitSize);
    this.rows = Math.floor(height / unitSize);
    this.lineColor = lineColor;
    this.lineAlpha = lineAlpha;
    this.majorEvery = majorEvery;
    this.majorColor = majorColor;
    this.majorAlpha = majorAlpha;
    this._draw();
  }

  getPixelWidth() {
    return this.cols * this.unitSize;
  }

  getPixelHeight() {
    return this.rows * this.unitSize;
  }

  _isMajor(index) {
    return this.majorEvery > 0 && index % this.majorEvery === 0;
  }

  _draw() {
    this.addChild(this._buildDots());

    if (this.majorEvery > 0) {
      this.addChild(this._buildMajorLines());
    }
  }

  _buildDots() {
    const dots = new Graphics();

    for (let col = 0; col <= this.cols; col++) {
      for (let row = 0; row <= this.rows; row++) {
        dots.circle(col * this.unitSize, row * this.unitSize, Grid.DOT_RADIUS);
      }
    }

    dots.fill({ color: this.lineColor, alpha: this.lineAlpha });
    return dots;
  }

  _buildMajorLines() {
    const w = this.getPixelWidth();
    const h = this.getPixelHeight();
    const major = new Graphics();

    for (let col = 0; col <= this.cols; col++) {
      if (!this._isMajor(col)) continue;
      const x = col * this.unitSize;
      major.moveTo(x, 0).lineTo(x, h);
    }
    for (let row = 0; row <= this.rows; row++) {
      if (!this._isMajor(row)) continue;
      const y = row * this.unitSize;
      major.moveTo(0, y).lineTo(w, y);
    }

    major.stroke({ width: 1, color: this.majorColor, alpha: this.majorAlpha });
    return major;
  }
}
