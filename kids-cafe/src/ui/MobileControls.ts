import { h } from './dom';
import type { Controls } from '../game/Controls';

export const isTouchDevice = (): boolean => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

/** Virtual joystick (left), camera drag (right), and action buttons. */
export class MobileControls {
  root: HTMLElement;
  private base: HTMLElement;
  private knob: HTMLElement;
  private runBtn: HTMLElement;
  private crouchBtn: HTMLElement;
  private joyId: number | null = null;
  private joyCenter = { x: 0, y: 0 };
  private looks = new Map<number, { x: number; y: number }>();
  private pinch = 0;

  constructor(parent: HTMLElement, private ctl: Controls) {
    this.knob = h('div', { class: 'stick-knob' });
    this.base = h('div', { class: 'stick-base' }, this.knob);
    const joy = h('div', { class: 'joy' }, this.base);
    const look = h('div', { class: 'look' });
    const btn = (label: string, action: () => void, cls = '') => {
      const b = h('div', { class: 'mbtn ' + cls }, label);
      b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); action(); }, { passive: false });
      return b;
    };
    this.runBtn = btn('달리기', () => { ctl.mobileRun = !ctl.mobileRun; this.runBtn.classList.toggle('on', ctl.mobileRun); });
    this.crouchBtn = btn('숙이기', () => ctl.trigger('crouch'));
    const btns = h('div', { class: 'mbtns' },
      btn('🔦', () => ctl.trigger('flashlight')), this.crouchBtn, this.runBtn,
      btn('가방', () => ctl.trigger('inventory')), btn('점프', () => ctl.trigger('jump')), btn('E', () => ctl.trigger('interact'), 'big'),
    );
    this.root = h('div', { class: 'layer mobile hidden' }, joy, look, btns);
    parent.append(this.root);

    joy.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this.joyId = t.identifier;
      // the base is positioned inside the joystick zone; keep it fully on screen
      const r = joy.getBoundingClientRect();
      const lx = Math.min(Math.max(t.clientX - r.left, 64), r.width - 64);
      const ly = Math.min(Math.max(t.clientY - r.top, 64), r.height - 64);
      this.joyCenter = { x: r.left + lx, y: r.top + ly };
      this.base.style.display = 'block';
      this.base.style.left = lx + 'px';
      this.base.style.top = ly + 'px';
      this.moveKnob(0, 0);
    }, { passive: false });
    joy.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== this.joyId) continue;
        let dx = t.clientX - this.joyCenter.x, dy = t.clientY - this.joyCenter.y;
        const l = Math.hypot(dx, dy), max = 50;
        if (l > max) { dx = (dx / l) * max; dy = (dy / l) * max; }
        this.moveKnob(dx, dy);
        ctl.joyX = dx / max; ctl.joyY = -dy / max;
      }
    }, { passive: false });
    const endJoy = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) if (t.identifier === this.joyId) {
        this.joyId = null; ctl.joyX = ctl.joyY = 0; this.base.style.display = 'none';
      }
    };
    joy.addEventListener('touchend', endJoy);
    joy.addEventListener('touchcancel', endJoy);

    look.addEventListener('touchstart', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) this.looks.set(t.identifier, { x: t.clientX, y: t.clientY });
      if (this.looks.size === 2) this.pinch = this.pinchDist();
    }, { passive: false });
    look.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (this.looks.size >= 2) {
        for (const t of Array.from(e.changedTouches)) if (this.looks.has(t.identifier)) this.looks.set(t.identifier, { x: t.clientX, y: t.clientY });
        const d = this.pinchDist();
        if (Math.abs(d - this.pinch) > 18) { ctl.zoom += d < this.pinch ? 1 : -1; this.pinch = d; }
        return;
      }
      for (const t of Array.from(e.changedTouches)) {
        const p = this.looks.get(t.identifier);
        if (!p) continue;
        ctl.lookDX += (t.clientX - p.x) * 1.3;
        ctl.lookDY += (t.clientY - p.y) * 1.3;
        this.looks.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
    }, { passive: false });
    const endLook = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) this.looks.delete(t.identifier); };
    look.addEventListener('touchend', endLook);
    look.addEventListener('touchcancel', endLook);
  }

  private pinchDist(): number {
    const v = [...this.looks.values()];
    return v.length < 2 ? 0 : Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
  }

  private moveKnob(dx: number, dy: number): void { this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; }

  show(on: boolean): void {
    this.root.classList.toggle('hidden', !on);
    if (!on) { this.ctl.joyX = this.ctl.joyY = 0; this.joyId = null; this.base.style.display = 'none'; }
  }
}
