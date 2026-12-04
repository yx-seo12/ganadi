import { h } from './dom';

export class HUD {
  root: HTMLElement;
  private mission: HTMLElement;
  private missionTxt: HTMLElement;
  private area: HTMLElement;
  private areaKo: HTMLElement;
  private areaEn: HTMLElement;
  private prompt: HTMLElement;
  private promptTxt: HTMLElement;
  private sub: HTMLElement;
  private toasts: HTMLElement;
  private battery: HTMLElement;
  private batFill: HTMLElement;
  private batPct: HTMLElement;
  private batHint: HTMLElement;
  private stamina: HTMLElement;
  private staminaFill: HTMLElement;
  private quick: HTMLElement;
  private danger: HTMLElement;
  private hiddenOv: HTMLElement;
  private hiddenLbl: HTMLElement;
  private flashEl: HTMLElement;
  private fadeEl: HTMLElement;
  private areaTimer = 0;
  private subTimer = 0;
  private lastPrompt = '';

  constructor(parent: HTMLElement, onPause: () => void, onInventory: () => void, onBattery: () => void) {
    this.root = h('div', { class: 'layer hud hidden' });
    this.root.append(h('div', { class: 'vignette' }));
    this.danger = h('div', { class: 'danger' });
    this.hiddenOv = h('div', { class: 'hidden-ov' });
    this.hiddenLbl = h('div', { class: 'hidden-label' }, '숨는 중 — [E] 나가기');
    this.missionTxt = h('div', { class: 'txt' });
    this.mission = h('div', { class: 'mission' }, h('div', { class: 'lbl' }, 'MISSION'), this.missionTxt);
    this.areaKo = h('div', { class: 'ko' });
    this.areaEn = h('div', { class: 'en' });
    this.area = h('div', { class: 'area-name' }, this.areaEn, this.areaKo, h('div', { class: 'line' }));
    this.promptTxt = h('span');
    this.prompt = h('div', { class: 'prompt' }, h('span', { class: 'key' }, 'E'), this.promptTxt);
    this.sub = h('div', { class: 'subtitle' });
    this.toasts = h('div', { class: 'toasts' });
    this.batFill = h('div', { class: 'fill' });
    this.batPct = h('span', { class: 'pct' }, '100%');
    this.batHint = h('span', { class: 'hint' });
    this.battery = h('div', { class: 'battery clickable', onclick: onBattery }, h('span', {}, '🔦'), h('div', { class: 'cell' }, this.batFill), this.batPct, this.batHint);
    this.staminaFill = h('div', { class: 'fill' });
    this.stamina = h('div', { class: 'stamina' }, this.staminaFill);
    this.quick = h('div', { class: 'quickinv clickable', onclick: onInventory });
    this.flashEl = h('div', { class: 'flash' });
    this.fadeEl = h('div', { class: 'fade' });
    this.root.append(
      this.danger, this.hiddenOv, this.hiddenLbl, this.mission, this.area, this.prompt, this.sub, this.toasts,
      h('div', { class: 'status' }, this.battery, this.stamina), this.quick,
      h('button', { class: 'pause-btn clickable', 'aria-label': '일시정지', onclick: onPause }, '❚❚'),
      this.flashEl, this.fadeEl,
    );
    parent.append(this.root);
  }

  show(on: boolean): void { this.root.classList.toggle('hidden', !on); }

  setObjective(text: string, pulse = false): void {
    if (this.missionTxt.textContent !== text) this.missionTxt.textContent = text;
    if (pulse) { this.mission.classList.remove('updated'); void this.mission.offsetWidth; this.mission.classList.add('updated'); }
  }

  showArea(ko: string, en: string): void {
    this.areaKo.textContent = ko;
    this.areaEn.textContent = en;
    this.area.classList.add('show');
    this.areaTimer = 3.2;
  }

  setPrompt(label: string | null): void {
    const l = label ?? '';
    if (l === this.lastPrompt) return;
    this.lastPrompt = l;
    if (l) { this.promptTxt.textContent = l; this.prompt.classList.add('show'); }
    else this.prompt.classList.remove('show');
  }

  subtitle(text: string, dur = 3): void {
    this.sub.textContent = text;
    this.sub.classList.add('show');
    this.subTimer = dur;
  }

  private toast(el: HTMLElement, dur = 3200): void {
    this.toasts.append(el);
    while (this.toasts.children.length > 4) this.toasts.firstElementChild?.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, dur);
  }
  message(text: string): void {
    this.toast(h('div', { class: 'toast msg' }, h('span', {}, text)), 3800);
  }
  itemToast(icon: string, name: string): void {
    this.toast(h('div', { class: 'toast' }, h('span', { class: 'ic' }, icon), h('div', {}, h('div', { class: 't1' }, 'ITEM'), h('div', {}, name))));
  }

  setBattery(pct: number, on: boolean, spare: number): void {
    const p = Math.max(0, Math.round(pct));
    this.batFill.style.width = p + '%';
    this.batPct.textContent = p + '%';
    this.battery.classList.toggle('low', p < 20);
    this.battery.classList.toggle('off', !on);
    this.batHint.textContent = spare > 0 && p < 60 ? `R: 건전지(${spare})` : !on ? 'F: 켜기' : '';
  }
  setStamina(v: number): void {
    this.staminaFill.style.width = Math.round(v * 100) + '%';
    this.stamina.style.opacity = v > 0.99 ? '0' : '1';
  }
  setQuickInv(items: { icon: string; count: number }[]): void {
    this.quick.innerHTML = '';
    for (const it of items.slice(-5)) this.quick.append(h('div', { class: 'slot' }, it.icon, it.count > 1 ? h('span', { class: 'n' }, String(it.count)) : null));
    this.quick.append(h('div', { class: 'invbtn' }, 'I · 가방'));
  }
  setDanger(on: boolean): void { this.danger.classList.toggle('on', on); }
  setHidden(on: boolean): void { this.hiddenOv.classList.toggle('show', on); this.hiddenLbl.classList.toggle('show', on); }
  flash(color = '#fff'): void {
    this.flashEl.style.background = color;
    this.flashEl.classList.remove('go'); void this.flashEl.offsetWidth; this.flashEl.classList.add('go');
  }
  fade(on: boolean): void { this.fadeEl.classList.toggle('on', on); }
  setLetterbox(on: boolean): void {
    this.root.classList.toggle('letterbox', on);
    this.mission.style.opacity = on ? '0' : '1';
  }

  update(dt: number): void {
    if (this.areaTimer > 0) { this.areaTimer -= dt; if (this.areaTimer <= 0) this.area.classList.remove('show'); }
    if (this.subTimer > 0) { this.subTimer -= dt; if (this.subTimer <= 0) this.sub.classList.remove('show'); }
  }
}
