import { Container, Graphics } from 'pixi.js';

export class Grid extends Container {
  static DOT_RADIUS = 1.1;

  // `style` picks between ruled squares ('lines', what the sandbox uses) and a
  // dot at every intersection ('dots', the snap grid of a drawing sheet).
  // `majorEvery` draws a stronger rule every N cells; 0 disables it.
  constructor({
    unitSize,
    width,
    height,
    style = 'lines',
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
    this.style = style;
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
    if (this.style === 'dots') {
      this.addChild(this._buildDots());
    } else {
      this.addChild(this._buildMinorLines());
    }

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

  _buildMinorLines() {
    const w = this.getPixelWidth();
    const h = this.getPixelHeight();
    const minor = new Graphics();

    for (let col = 0; col <= this.cols; col++) {
      if (this._isMajor(col)) continue;
      const x = col * this.unitSize;
      minor.moveTo(x, 0).lineTo(x, h);
    }
    for (let row = 0; row <= this.rows; row++) {
      if (this._isMajor(row)) continue;
      const y = row * this.unitSize;
      minor.moveTo(0, y).lineTo(w, y);
    }

    minor.stroke({ width: 1, color: this.lineColor, alpha: this.lineAlpha });
    return minor;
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
