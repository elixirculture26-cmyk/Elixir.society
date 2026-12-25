/**
 * سجل الإجراءات. العناصر تحمل data-click أو data-input أو data-change أو data-toggle
 * باسم إجراء مسجّل هنا، فلا يوجد أي كود داخل HTML ولا تسمح سياسة CSP به.
 */
const registry = { click: new Map(), input: new Map(), change: new Map(), toggle: new Map() };

export function actions(type, handlers) {
  for (const [name, handler] of Object.entries(handlers)) registry[type].set(name, handler);
}

for (const type of Object.keys(registry)) {
  document.addEventListener(
    type,
    event => {
      const node = event.target.closest?.(`[data-${type}]`);
      if (!node || (type === 'toggle' && node !== event.target)) return;
      const { arg = '', extra = '' } = node.dataset;
      registry[type].get(node.dataset[type])?.({ node, arg, extra, value: node.value, event });
    },
    type === 'toggle',
  );
}
