/* ============================================================
   js/screens/splash.js — GRID App
   Pantalla de splash: logo animado → menú principal.
   Duración total: ~1800ms (animación + pausa).
   ============================================================ */

import Router          from '../router.js';
import { SessionIntent } from '../session-intent.js';

/* CSS del splash — se inyecta una sola vez */
const SPLASH_CSS = `
.screen--splash {
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-base);
  position: absolute;
  inset: 0;
}
.splash__content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
}
.splash__logo {
  display: flex;
  gap: clamp(4px, 2vw, 10px);
  line-height: 1;
}
.splash__letter {
  font-family: var(--font-display);
  font-size: var(--text-logo);
  font-weight: var(--weight-black);
  letter-spacing: var(--tracking-tight);
  color: var(--text-primary);
  opacity: 0;
  animation: logo-letter-enter 500ms var(--ease-bounce) both;
  animation-delay: var(--letter-delay, 0ms);
  text-shadow:
    0 0 20px var(--glow-primary),
    0 0 50px rgba(91,91,255,0.2);
}
.splash__tagline {
  font-family: var(--font-ui);
  font-size: var(--text-small);
  letter-spacing: var(--tracking-widest);
  text-transform: uppercase;
  color: var(--text-secondary);
  opacity: 0;
  animation: fade-in 400ms var(--ease-snap) 600ms both;
}
`;

let _styleInjected = false;

function _injectStyle() {
  if (_styleInjected) return;
  const style = document.createElement('style');
  style.textContent = SPLASH_CSS;
  document.head.appendChild(style);
  _styleInjected = true;
}

let _timer = null;

export default {
  onMount(el) {
    _injectStyle();

    /* Tras la animación del logo, ir al menú */
    _timer = setTimeout(async () => {
      await Router.replace('menu');

      /* Procesar deep link si lo hay */
      const startMode   = SessionIntent.take('startMode');
      const startScreen = SessionIntent.take('startScreen');

      if (startScreen) {
        Router.navigate(startScreen);
      } else if (startMode) {
        Router.navigate('game', { mode: startMode });
      }
    }, 1800);
  },

  onUnmount() {
    clearTimeout(_timer);
    _timer = null;
  },
};
