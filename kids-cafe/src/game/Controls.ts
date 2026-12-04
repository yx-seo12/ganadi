/** Unified keyboard / mouse / touch input. */
export type Action = 'jump' | 'interact' | 'flashlight' | 'crouch' | 'pause' | 'inventory' | 'battery';

export class Controls {
  private keys = new Set<string>();
  private actions = new Set<Action>();
  lookDX = 0;
  lookDY = 0;
  zoom = 0;
  joyX = 0;
  joyY = 0;
  mobileRun = false;
  enabled = true;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;

  constructor(canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0 || e.button === 2) { this.dragging = true; this.lastX = e.clientX; this.lastY = e.clientY; }
    });
    window.addEventListener('mouseup', () => { this.dragging = false; });
    window.addEventListener('mousemove', (e) => {
      if (!this.dragging || !this.enabled) return;
      this.lookDX += e.clientX - this.lastX;
      this.lookDY += e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { if (this.enabled) this.zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const k = e.code;
    if (down) {
      if (k === 'Escape') { this.actions.add('pause'); return; }
      if (!this.enabled) {
        if (k === 'KeyI' || k === 'Tab') { this.actions.add('inventory'); e.preventDefault(); }
        return;
      }
      if (!this.keys.has(k)) {
        if (k === 'Space') this.actions.add('jump');
        if (k === 'KeyE') this.actions.add('interact');
        if (k === 'KeyF') this.actions.add('flashlight');
        if (k === 'KeyC' || k === 'ControlLeft') this.actions.add('crouch');
        if (k === 'KeyI' || k === 'Tab') this.actions.add('inventory');
        if (k === 'KeyR') this.actions.add('battery');
      }
      this.keys.add(k);
      if (k === 'Space' || k === 'Tab' || k.startsWith('Arrow')) e.preventDefault();
    } else {
      this.keys.delete(k);
    }
  }

  trigger(a: Action): void { this.actions.add(a); }

  consume(a: Action): boolean {
    if (this.actions.has(a)) { this.actions.delete(a); return true; }
    return false;
  }

  clearActions(): void { this.actions.clear(); }
  clearAll(): void { this.actions.clear(); this.keys.clear(); this.lookDX = this.lookDY = this.zoom = 0; this.joyX = this.joyY = 0; this.dragging = false; }

  /** movement vector in camera space: x = right, y = forward */
  move(): { x: number; y: number } {
    if (!this.enabled) return { x: 0, y: 0 };
    let x = 0, y = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    x += this.joyX; y += this.joyY;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }

  running(): boolean {
    return this.enabled && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileRun);
  }

  takeLook(): { dx: number; dy: number } {
    const r = { dx: this.lookDX, dy: this.lookDY };
    this.lookDX = this.lookDY = 0;
    return r;
  }
  takeZoom(): number { const z = this.zoom; this.zoom = 0; return z; }
}
