type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;

/** tiny hyperscript helper */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'html') el.innerHTML = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

export function modal(root: HTMLElement, content: HTMLElement, onClose?: () => void, wide = false): { wrap: HTMLElement; close: () => void } {
  const box = h('div', { class: 'panel modal' + (wide ? ' wide' : '') });
  const close = () => { wrap.remove(); onClose?.(); };
  box.append(h('button', { class: 'close-x', 'aria-label': '닫기', onclick: close }, '✕'), content);
  const wrap = h('div', { class: 'layer modal-wrap' }, box);
  wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
  root.append(wrap);
  return { wrap, close };
}
