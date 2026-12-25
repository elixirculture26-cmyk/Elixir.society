import { byId } from './dom.js';
import { actions } from './actions.js';

let toastTimer;
export function notify(text) {
  const toast = byId('toast');
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = text;
  // إعادة الفتح تضع التنبيه فوق أي نافذة مفتوحة.
  if (toast.matches(':popover-open')) toast.hidePopover();
  toast.showPopover();
  toastTimer = setTimeout(() => toast.hidePopover(), 4000);
}

let closeGuard = null;

/** يفتح النافذة المشتركة. guard دالة اختيارية تعيد false لمنع الإغلاق. */
export function openModal(html, { guard = null } = {}) {
  byId('modalContent').innerHTML = html;
  closeGuard = guard;
  const modal = byId('modal');
  if (!modal.open) modal.showModal();
  byId('modalContent').scrollTop = 0;
}

export function closeModal({ force = false } = {}) {
  if (!force && closeGuard && !closeGuard()) return;
  closeGuard = null;
  const modal = byId('modal');
  if (modal?.open) modal.close();
  if (byId('modalContent')) byId('modalContent').innerHTML = '';
}

export function setupModal() {
  const modal = byId('modal');
  modal.addEventListener('cancel', event => {
    event.preventDefault();
    closeModal();
  });
  modal.addEventListener('click', event => {
    if (event.target === modal) closeModal();
  });
  actions('click', { closeModal: () => closeModal() });
}
