// =========================================
// toast.js : 화면 아래에 잠깐 떠 있는 알림 (main.js에서 나눠 옴, v1.05)
// =========================================
import { el } from './dom.js';
import { takeNotice } from '../core/state.js';

export function showToast(message, ms = 8000) {
  document.querySelectorAll('.toast').forEach((old) => old.remove()); // 알림은 한 번에 하나만
  const toast = el('div', { className: 'toast', text: message, attrs: { role: 'alert' } });
  document.body.append(toast);
  setTimeout(() => toast.remove(), ms);
}

/** 저장 데이터에 문제가 있었으면 한 번 알려 준다 */
export function showStartNotice() {
  const notice = takeNotice();
  if (notice) showToast(notice);
}
