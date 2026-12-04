// Keyboard and mouse input. Keys are tracked as held state for thrust,
// plus a pressed-this-frame set for one-shot actions. Mouse clicks are
// tested against button regions the renderer registers each frame.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.buttons = [];

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.held.add(k);
    });
    window.addEventListener('keyup', (e) => {
      this.held.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.held.clear();
    });

    const toGame = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height,
      };
    };
    canvas.addEventListener('mousemove', (e) => {
      const p = toGame(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = toGame(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.down = true;
      this.mouse.clicked = true;
    });
    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      const p = toGame(t);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.down = true;
      this.mouse.clicked = true;
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', () => {
      this.mouse.down = false;
    });
  }

  isHeld(...keys) {
    return keys.some((k) => this.held.has(k));
  }

  wasPressed(...keys) {
    return keys.some((k) => this.pressed.has(k));
  }

  // Called by the renderer while drawing: registers a clickable region
  // and reports hover so the button can light up.
  button(id, x, y, w, h) {
    const hover = this.mouse.x >= x && this.mouse.x <= x + w && this.mouse.y >= y && this.mouse.y <= y + h;
    this.buttons.push({ id, x, y, w, h, hover });
    return hover;
  }

  clickedButton(id) {
    if (!this.mouse.clicked) return false;
    const b = this.buttons.find((r) => r.id === id);
    return Boolean(b && b.hover);
  }

  clickedAt(x, y, r) {
    if (!this.mouse.clicked) return false;
    return Math.hypot(this.mouse.x - x, this.mouse.y - y) <= r;
  }

  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
    this.buttons = [];
  }
}
