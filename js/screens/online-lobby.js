/* ============================================================
   js/screens/online-lobby.js — GRID App
   Lobby para partidas online: HOST o JOIN.
   HOST genera un código de 6 dígitos que el GUEST introduce.
   Una vez conectados, arranca la partida automáticamente.
   ============================================================ */

import Router, { $, $q } from '../router.js';
import State  from '../state.js';
import Peer   from '../net/peer.js';
import Synth  from '../audio/synth.js';

/* CSS del lobby — inyectado una sola vez */
const CSS = `
.lobby {
  display: flex; flex-direction: column;
  height: 100%; background: var(--bg-base);
  padding: var(--padding-screen-y) var(--padding-screen-x);
  gap: var(--space-5);
  overflow: hidden;
}
.lobby__header {
  display: flex; align-items: center; gap: var(--space-3);
  flex-shrink: 0;
}
.lobby__title {
  font-family: var(--font-display);
  font-size: var(--text-heading); font-weight: var(--weight-bold);
  letter-spacing: var(--tracking-wide); color: var(--text-primary);
}
.lobby__body {
  flex: 1; display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  gap: var(--space-6);
}
/* Selector HOST / GUEST */
.lobby__tabs {
  display: grid; grid-template-columns: 1fr 1fr;
  gap: var(--space-2); width: 100%;
}
.lobby__tab {
  padding: var(--space-4); border-radius: var(--radius-lg);
  border: 1.5px solid var(--border-subtle);
  background: var(--bg-surface);
  font-family: var(--font-display); font-weight: var(--weight-bold);
  font-size: var(--text-small); letter-spacing: var(--tracking-wide);
  text-transform: uppercase; color: var(--text-secondary);
  cursor: pointer; transition: all var(--dur-fast);
  text-align: center;
}
.lobby__tab.is-active {
  border-color: var(--mode-campaign-accent);
  color: var(--mode-campaign-accent);
  background: color-mix(in srgb, var(--mode-campaign-accent) 10%, transparent);
}
/* Panel central dinámico */
.lobby__panel {
  width: 100%; display: flex; flex-direction: column;
  align-items: center; gap: var(--space-5);
}
/* Código de sala (HOST) */
.lobby__code-display {
  text-align: center;
}
.lobby__code-label {
  font-family: var(--font-ui); font-size: var(--text-small);
  color: var(--text-secondary); letter-spacing: var(--tracking-widest);
  text-transform: uppercase; margin-bottom: var(--space-3);
}
.lobby__code {
  font-family: var(--font-display); font-weight: var(--weight-black);
  font-size: clamp(2.5rem, 10vw, 4rem);
  letter-spacing: 0.2em;
  color: var(--mode-campaign-accent);
  text-shadow: 0 0 20px rgba(16,185,129,0.4);
  animation: levelup-glow-pulse 2s ease-in-out infinite;
}
.lobby__code-hint {
  font-family: var(--font-ui); font-size: var(--text-small);
  color: var(--text-secondary); margin-top: var(--space-3);
}
/* Input del guest */
.lobby__code-input-wrap {
  width: 100%; display: flex; flex-direction: column; gap: var(--space-3);
}
.lobby__code-input {
  width: 100%;
  background: var(--bg-elevated);
  border: 2px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: var(--space-4);
  font-family: var(--font-display); font-weight: var(--weight-black);
  font-size: clamp(1.5rem, 6vw, 2.5rem);
  color: var(--text-primary); text-align: center;
  letter-spacing: 0.3em; outline: none;
  transition: border-color var(--dur-fast), box-shadow var(--dur-fast);
  user-select: text; -webkit-user-select: text;
}
.lobby__code-input::placeholder { color: var(--text-disabled); letter-spacing: 0.1em; }
.lobby__code-input:focus {
  border-color: var(--mode-campaign-accent);
  box-shadow: 0 0 0 3px rgba(16,185,129,0.15);
}
/* Estado de conexión */
.lobby__status {
  display: flex; align-items: center; gap: var(--space-2);
  font-family: var(--font-ui); font-size: var(--text-small);
  color: var(--text-secondary);
}
.lobby__status-dot {
  width: 8px; height: 8px; border-radius: 50%;
  background: var(--border-subtle); flex-shrink: 0;
  transition: background var(--dur-normal);
}
.lobby__status-dot.is-waiting  { animation: blink-soft 1.2s ease-in-out infinite; background: var(--mode-timeattack-accent); }
.lobby__status-dot.is-connected { background: var(--accent-positive); }
.lobby__status-dot.is-error     { background: var(--accent-danger); }
`;

let _cssInjected = false;
let _mode        = 'host';  // 'host' | 'guest'
let _el          = null;

export default {
  onMount(el) {
    _el   = el;
    _mode = 'host';

    if (!_cssInjected) {
      const s = document.createElement('style');
      s.textContent = CSS;
      document.head.appendChild(s);
      _cssInjected = true;
    }

    _render(el);
    _bindTabs(el);
  },

  onUnmount() {
    Peer.destroy();
    _el = null;
  },
};

/* ── Renderizar lobby ────────────────────────────────────── */
function _render(el) {
  const panel = $(el, 'lobby-panel');
  if (!panel) return;
  panel.innerHTML = '';

  if (_mode === 'host') {
    _renderHost(panel);
  } else {
    _renderGuest(panel);
  }
}

/* ── Modo HOST ───────────────────────────────────────────── */
async function _renderHost(panel) {
  panel.innerHTML = `
    <div class="lobby__code-display">
      <div class="lobby__code-label">Tu código de sala</div>
      <div class="lobby__code" id="room-code-display">
        <div class="spinner" style="margin:0 auto"></div>
      </div>
      <div class="lobby__code-hint">Comparte este código con tu rival</div>
    </div>
    <div class="lobby__status">
      <div class="lobby__status-dot is-waiting" id="status-dot"></div>
      <span id="status-text">Esperando conexión...</span>
    </div>
  `;

  try {
    const code = await Peer.host();
    const codeEl = document.getElementById('room-code-display');
    if (codeEl) {
      /* Formatear como XXX·XXX */
      codeEl.textContent = `${code.slice(0,3)}·${code.slice(3)}`;
    }

    Peer.onConnected(() => {
      const dot  = document.getElementById('status-dot');
      const text = document.getElementById('status-text');
      if (dot)  { dot.className  = 'lobby__status-dot is-connected'; }
      if (text) { text.textContent = 'Rival conectado — iniciando partida...'; }
      Synth.playCountdownGo();
      setTimeout(() => _startOnlineGame('host'), 1200);
    });

  } catch (err) {
    const codeEl = document.getElementById('room-code-display');
    if (codeEl) codeEl.textContent = 'Error de red';
    const dot = document.getElementById('status-dot');
    if (dot) dot.className = 'lobby__status-dot is-error';
  }
}

/* ── Modo GUEST ──────────────────────────────────────────── */
function _renderGuest(panel) {
  panel.innerHTML = `
    <div class="lobby__code-input-wrap">
      <div class="lobby__code-label" style="text-align:center;font-family:var(--font-ui);font-size:var(--text-small);color:var(--text-secondary);letter-spacing:var(--tracking-widest);text-transform:uppercase">
        Código de sala del rival
      </div>
      <input
        type="tel"
        maxlength="6"
        class="lobby__code-input text-selectable"
        id="code-input"
        placeholder="······"
        inputmode="numeric"
        autocomplete="off"
        aria-label="Código de sala"
      />
      <button class="btn btn--primary btn--lg" id="join-btn" disabled
              style="background:var(--mode-campaign-accent)">
        Unirse a la partida
      </button>
    </div>
    <div class="lobby__status">
      <div class="lobby__status-dot" id="status-dot"></div>
      <span id="status-text">Introduce el código de 6 dígitos</span>
    </div>
  `;

  const input  = document.getElementById('code-input');
  const joinBtn = document.getElementById('join-btn');

  input?.addEventListener('input', () => {
    const val = input.value.replace(/\D/g, '').slice(0, 6);
    input.value = val;
    if (joinBtn) joinBtn.disabled = val.length !== 6;
  });

  joinBtn?.addEventListener('click', async () => {
    const code = input?.value?.trim();
    if (!code || code.length !== 6) return;

    joinBtn.disabled = true;
    const dot  = document.getElementById('status-dot');
    const text = document.getElementById('status-text');
    if (dot)  dot.className   = 'lobby__status-dot is-waiting';
    if (text) text.textContent = 'Conectando...';

    try {
      await Peer.join(code);

      Peer.onConnected(() => {
        if (dot)  dot.className   = 'lobby__status-dot is-connected';
        if (text) text.textContent = 'Conectado — iniciando partida...';
        Synth.playCountdownGo();
        setTimeout(() => _startOnlineGame('guest'), 1200);
      });

    } catch (err) {
      if (dot)  dot.className   = 'lobby__status-dot is-error';
      if (text) text.textContent = 'No se pudo conectar. Verifica el código.';
      joinBtn.disabled = false;
    }
  });
}

/* ── Iniciar partida online ──────────────────────────────── */
function _startOnlineGame(role) {
  if (role === 'host') {
    /* HOST corre el engine real */
    Router.navigate('game', {
      mode:       'online',
      onlineRole: 'host',
    });
  } else {
    /* GUEST va a la pantalla espejo — no corre el engine */
    Router.navigate('guest', {
      onlineRole: 'guest',
    });
  }
}

/* ── Tabs HOST / GUEST ───────────────────────────────────── */
function _bindTabs(el) {
  const tabs = el.querySelectorAll('.lobby__tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      _mode = tab.dataset.tab;
      tabs.forEach(t => t.classList.toggle('is-active', t.dataset.tab === _mode));
      Peer.destroy();
      _render(el);
    });
  });
}
