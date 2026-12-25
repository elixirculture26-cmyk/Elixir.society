export const byId = id => document.getElementById(id);

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => entities[c]);

export const isId = value => /^[a-f0-9-]{36}$/i.test(value);

/** زر مرتبط بإجراء مسجّل في actions.js. النص label يجب أن يكون آمناً أو مُهرّباً. */
export function button(label, action, { arg = '', extra = '', cls = 'alt mini', attrs = '' } = {}) {
  return `<button type="button" class="${cls}" data-click="${action}" data-arg="${esc(arg)}" data-extra="${esc(extra)}" ${attrs}>${label}</button>`;
}

export const chip = (text, cls = '') => `<span class="pill ${cls}">${esc(text)}</span>`;

/** ينشئ عنصراً بنص عادي ويضيفه إلى الأب. */
export function add(parent, tag, text = '', { cls = '', click } = {}) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.textContent = text;
  if (click) {
    node.type = 'button';
    node.onclick = click;
  }
  parent.append(node);
  return node;
}

export const dateTime = value =>
  new Date(value).toLocaleString('ar-SY', { timeZone: 'Asia/Damascus', dateStyle: 'medium', timeStyle: 'short' });
