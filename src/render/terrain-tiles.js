// Rasterize the static landscape at the current zoom. Keep only the visible
// tiles and one ring around them so a short camera reversal reuses the art.
export class TerrainTiles {
  constructor(paint) { this.paint = paint; }

  dispose() {
    for (const {canvas} of this.tiles.values()) canvas.width = 0;
    for (const canvas of this.spare) canvas.width = 0;
    this.tiles.clear();
    this.spare.length = 0;
  }

  tiles = new Map();
  spare = [];

  draw(ctx) {
    const {a, d, e, f} = ctx.getTransform();
    const {width, height} = ctx.canvas;
    const rescale = a !== this.scaleX || d !== this.scaleY;
    if (rescale) {
      this.scaleX = a;
      this.scaleY = d;
    }
    const side = 384;

    // Snap only the background to device pixels to avoid translucent seams.
    const x = Math.round(e), y = Math.round(f);
    const left = Math.floor(-x / side), right = Math.ceil((width - x) / side);
    const top = Math.floor(-y / side), bottom = Math.ceil((height - y) / side);
    const cols = right-left, rows = bottom-top;
    const ring = (cols+2)*(rows+2);
    // Recycle a column or row during pans.
    // A zoom change invalidates pixels, not the fixed-size surfaces.
    const limit = rescale ? cols*rows : Math.max(cols,rows);
    while (this.spare.length > limit) this.spare.pop().width = 0;
    for (const [key, tile] of this.tiles) {
      if (rescale || tile.col < left-1 || tile.col > right || tile.row < top-1 || tile.row > bottom) {
        this.tiles.delete(key);
        if (this.spare.length < limit) this.spare.push(tile.canvas);
        else tile.canvas.width = 0;
      }
    }
    ctx.save();
    ctx.resetTransform();
    for (let row=top; row<bottom; row++) {
      for (let col=left; col<right; col++) {
        const key = col + ',' + row;
        let tile = this.tiles.get(key);
        const u = col * side, v = row * side;
        if (!tile) {
          let canvas = this.spare.pop();
          if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.width = canvas.height = side;
          }
          const layer = canvas.getContext('2d');
          layer.resetTransform();
          layer.clearRect(0, 0, side, side);
          layer.setTransform(a,0,0,d,-u,-v);
          this.paint(layer, u/a, v/d, (u+side)/a, (v+side)/d);
          tile = {canvas, col, row};
          this.tiles.set(key,tile);
        }
        ctx.drawImage(tile.canvas, x+u, y+v);
      }
    }
    ctx.restore();
    while (this.tiles.size + this.spare.length > ring) this.spare.pop().width = 0;
  }
}
