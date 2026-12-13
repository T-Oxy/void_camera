export class Renderer {
  constructor(canvas, video) {
    this.canvas = canvas;
    this.video = video;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.sample = document.createElement('canvas');
    this.reader = this.sample.getContext('2d', { alpha: false, willReadFrequently: true });
  }

  resize(ratio, resolution) {
    const [x, y] = ratio.split(':').map(Number);
    const base = Math.min(x, y);
    this.canvas.width = Math.round(resolution * x / base / 2) * 2;
    this.canvas.height = Math.round(resolution * y / base / 2) * 2;
  }

  clear() {
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(effect, p, mirror) {
    const w = this.canvas.width, h = this.canvas.height;
    const vw = this.video.videoWidth, vh = this.video.videoHeight;
    if (!vw || !vh || this.video.readyState < 2) return false;
    const cropW = Math.min(vw, vh * w / h);
    const cropH = Math.min(vh, vw * h / w);
    const cells = (cols, rows) => {
      if (this.sample.width !== cols) this.sample.width = cols;
      if (this.sample.height !== rows) this.sample.height = rows;
      const ctx = this.reader;
      ctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? cols : 0, 0);
      ctx.drawImage(this.video, (vw - cropW) / 2, (vh - cropH) / 2, cropW, cropH, 0, 0, cols, rows);
      return { pixels: ctx.getImageData(0, 0, cols, rows).data };
    };
    this.clear();
    this.ctx.save();
    try {
      effect.draw({ ctx: this.ctx, cells, w, h, p });
    } finally {
      this.ctx.restore();
    }
    return true;
  }
}
