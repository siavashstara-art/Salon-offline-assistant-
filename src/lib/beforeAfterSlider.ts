// ============================================================
// src/lib/beforeAfterSlider.ts
// اسلایدر مقایسه قبل/بعد — فقط Canvas + Pointer Events
// ============================================================

export type SliderSource = HTMLImageElement | ImageBitmap | HTMLCanvasElement;

export class BeforeAfterSlider {
  private container: HTMLElement;
  private before: SliderSource;
  private after: SliderSource;
  public pos: number; // 0..1
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private _drag = false;
  private _mirror = false;
  private _onPointerDown: (e: PointerEvent) => void;
  private _onPointerMove: (e: PointerEvent) => void;
  private _onPointerUp: () => void;

  constructor(
    container: HTMLElement,
    before: SliderSource,
    after: SliderSource,
    options?: { initialPos?: number; mirror?: boolean }
  ) {
    this.container = container;
    this.before = before;
    this.after = after;
    this.pos = Math.max(0, Math.min(1, options?.initialPos ?? 0.5));
    this._mirror = Boolean(options?.mirror);

    const w = this.before.width || 1;
    const h = this.before.height || 1;
    this.canvas = document.createElement("canvas");
    this.canvas.width = w;
    this.canvas.height = h;
    this.canvas.setAttribute("aria-label", "اسلایدر مقایسه قبل و بعد");
    this.canvas.style.cssText =
      "max-width:100%;max-height:660px;width:auto;height:auto;display:block;margin:0 auto;touch-action:none;cursor:ew-resize;border-radius:8px;";

    const ctx = this.canvas.getContext("2d");
    if (!ctx) {
      throw new Error("امکان ایجاد کانتکست Canvas وجود ندارد.");
    }
    this.ctx = ctx;

    this.container.innerHTML = "";
    this.container.appendChild(this.canvas);

    const move = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      if (r.width <= 0) return;
      const x = e.clientX - r.left;
      this.pos = Math.max(0, Math.min(1, x / r.width));
      this.render();
    };

    this._onPointerDown = (e: PointerEvent) => {
      this.canvas.setPointerCapture(e.pointerId);
      this._drag = true;
      move(e);
    };

    this._onPointerMove = (e: PointerEvent) => {
      if (this._drag) move(e);
    };

    this._onPointerUp = () => {
      this._drag = false;
    };

    this._bind();
    this.render();
  }

  private _bind(): void {
    this.canvas.addEventListener("pointerdown", this._onPointerDown);
    this.canvas.addEventListener("pointermove", this._onPointerMove);
    this.canvas.addEventListener("pointerup", this._onPointerUp);
    this.canvas.addEventListener("pointercancel", this._onPointerUp);
  }

  /** Update source bitmaps/canvases in place without resetting slider position. */
  update(before: SliderSource, after: SliderSource, mirror?: boolean): void {
    this.before = before;
    this.after = after;
    if (typeof mirror === "boolean") {
      this._mirror = mirror;
    }
    const w = this.before.width || 1;
    const h = this.before.height || 1;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.render();
  }

  private _drawImage(src: SliderSource, w: number, h: number): void {
    const { ctx } = this;
    if (this._mirror) {
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(src, 0, 0, w, h);
      ctx.restore();
    } else {
      ctx.drawImage(src, 0, 0, w, h);
    }
  }

  render(): void {
    const { ctx, canvas, before, after, pos } = this;
    const w = canvas.width;
    const h = canvas.height;
    if (w <= 0 || h <= 0) return;

    ctx.clearRect(0, 0, w, h);

    // بعد (کامل)
    this._drawImage(after, w, h);

    // قبل (برش تا pos)
    const splitX = Math.round(w * pos);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    this._drawImage(before, w, h);
    ctx.restore();

    // خط جداکننده طلایی
    ctx.strokeStyle = "#D4AF37";
    ctx.lineWidth = Math.max(2, w * 0.004);
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, h);
    ctx.stroke();

    // دستگیره طلایی
    const r = Math.max(10, w * 0.025);
    ctx.fillStyle = "#D4AF37";
    ctx.beginPath();
    ctx.arc(splitX, h / 2, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#0B0B0F";
    ctx.font = `${Math.round(r)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("⇔", splitX, h / 2);
  }

  destroy(): void {
    this.canvas.removeEventListener("pointerdown", this._onPointerDown);
    this.canvas.removeEventListener("pointermove", this._onPointerMove);
    this.canvas.removeEventListener("pointerup", this._onPointerUp);
    this.canvas.removeEventListener("pointercancel", this._onPointerUp);
    if (this.canvas.parentNode === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}
