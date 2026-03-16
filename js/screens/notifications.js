/* ============================================================
   js/screens/notifications.js — GRID App
   Notificaciones globales: toasts de logro y level-up.
   Se montan en #notifications (fuera de #app) para no verse
   afectados por las transiciones de pantalla del router.

   Se inicializa desde main.js una sola vez.
   ============================================================ */

import State from '../state.js';
import Synth from '../audio/synth.js';

const _container = document.getElementById('notifications');

/* ── Toast de logro ──────────────────────────────────────── */
function showAchievement(achievement) {
  const toast = document.createElement('div');
  toast.className = 'achievement-toast is-entering';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  toast.innerHTML = `
    <div class="achievement-toast__icon">${achievement.icon}</div>
    <div class="achievement-toast__content">
      <div class="achievement-toast__label">Logro desbloqueado</div>
      <div class="achievement-toast__name">${achievement.name}</div>
    </div>
  `;

  _container.appendChild(toast);

  /* Auto-dismiss tras 2.5s */
  setTimeout(() => {
    toast.classList.remove('is-entering');
    toast.classList.add('is-leaving');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
    /* Fallback si la animación no dispara */
    setTimeout(() => toast.remove(), 350);
  }, 2500);
}

/* ── Overlay de subida de nivel ──────────────────────────── */
function showLevelUp(level, title) {
  const overlay = document.createElement('div');
  overlay.className = 'levelup-overlay';
  overlay.setAttribute('aria-live', 'assertive');

  overlay.innerHTML = `
    <div class="levelup-overlay__label">Nuevo nivel</div>
    <div class="levelup-overlay__level">${level}</div>
    <div class="levelup-overlay__title">${title}</div>
  `;

  _container.appendChild(overlay);

  /* Auto-dismiss tras 2s */
  setTimeout(() => {
    overlay.style.transition = 'opacity var(--dur-fast)';
    overlay.style.opacity    = '0';
    setTimeout(() => overlay.remove(), 250);
  }, 2000);
}

/* ── Inicialización ──────────────────────────────────────── */
export function initNotifications() {
  /* Escuchar el evento custom de logro */
  document.addEventListener('grid:achievement', (e) => {
    showAchievement(e.detail);
  });

  /* Escuchar subidas de nivel desde el State */
  State.subscribe('game', (game, prev) => {
    if (game.phase === 'levelup' && prev.phase !== 'levelup') {
      const profile = State.getState('profile');
      const xpInfo  = State.getXPInfo(profile.xp);
      showLevelUp(xpInfo.level, xpInfo.title);
    }
  });
}

export default { initNotifications, showAchievement, showLevelUp };
