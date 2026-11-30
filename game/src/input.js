// input.js — mouse and keyboard, with a snap grid so parts land exactly
// where the player meant them to. All coordinates are world coordinates:
// the canvas is fixed at 1280x720 and scaled by CSS, so we un-scale here.
export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.mouse = { x: 0, y: 0, down: false };
    this.drag = null; // {part} when dragging a placed part
    this.beamStart = null; // first click of a beam / plank / rope drag
    this.weldFirst = null; // first particle picked for welding
    this.snap = true;
    this.keys = new Set();

    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  toWorld(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width * 1280,
      y: (e.clientY - r.top) / r.height * 720,
    };
  }

  snapPoint(p) {
    if (!this.snap) return { x: Math.round(p.x), y: Math.round(p.y) };
    return { x: Math.round(p.x / 10) * 10, y: Math.round(p.y / 10) * 10 };
  }

  onDown(e) {
    const p = this.snapPoint(this.toWorld(e));
    this.mouse.x = p.x; this.mouse.y = p.y; this.mouse.down = true;
    this.game.onPointerDown(p, e.button);
  }

  onMove(e) {
    const p = this.snapPoint(this.toWorld(e));
    this.mouse.x = p.x; this.mouse.y = p.y;
    this.game.onPointerMove(p);
  }

  onUp(e) {
    const p = this.snapPoint(this.toWorld(e));
    this.mouse.down = false;
    this.game.onPointerUp(p);
  }

  onKey(e, down) {
    const k = e.key.toLowerCase();
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (down) this.game.onKey(k, e);
  }
}
