import { h, modal } from './dom';
import { ITEMS, RECORD_IDS, type Inventory } from '../game/Inventory';

export function openInventory(root: HTMLElement, inv: Inventory, flags: Set<string>, actions: { read: (id: string) => void; useBattery: () => void }, onClose: () => void): () => void {
  const body = h('div');
  const grid = h('div', { class: 'inv-grid' });
  const detail = h('div', { class: 'inv-detail' }, '아이템을 선택하세요.');
  const found = RECORD_IDS.filter((r) => flags.has('got:' + r)).length;
  body.append(
    h('h2', { class: 'title' }, '인벤토리'),
    h('div', { class: 'inv-meta' }, h('span', {}, `소지품 ${inv.items.size}종`), h('span', {}, `숨겨진 기록 ${found} / ${RECORD_IDS.length}`)),
    grid, detail,
  );
  let m: { close: () => void } | null = null;
  const select = (id: string, el: HTMLElement) => {
    grid.querySelectorAll('.sel').forEach((e) => e.classList.remove('sel'));
    el.classList.add('sel');
    const d = ITEMS[id];
    detail.innerHTML = '';
    detail.append(h('div', { class: 'nm' }, `${d.icon} ${d.name}`), h('div', {}, d.desc));
    const act = h('div', { class: 'actions' });
    if (d.text) act.append(h('button', { class: 'btn small primary', onclick: () => { m?.close(); actions.read(id); } }, '읽기'));
    if (id === 'battery') act.append(h('button', { class: 'btn small primary', onclick: () => { actions.useBattery(); m?.close(); } }, '사용 (충전)'));
    detail.append(act);
  };
  if (inv.items.size === 0) grid.append(h('div', { style: 'color:#8a979c;font-size:13px;grid-column:1/-1' }, '아직 가진 것이 없다.'));
  for (const [id, n] of inv.items) {
    const d = ITEMS[id];
    if (!d) continue;
    const el = h('div', { class: 'inv-item' + (d.kind === 'record' ? ' record' : '') }, d.icon, h('span', { class: 'nm' }, d.name), n > 1 ? h('span', { class: 'n' }, '×' + n) : null);
    el.addEventListener('click', () => select(id, el));
    grid.append(el);
  }
  m = modal(root, body, onClose, true);
  return m.close;
}
