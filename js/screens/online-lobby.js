/* ============================================================
   js/screens/online-lobby.js — GRID App  v2
   Lobby online: HOST / GUEST.

   FIX v2: el handshake completo (WELCOME → READY) ocurre
   DENTRO del lobby, antes de navegar al juego.
   Así no hay race condition entre mensajes y handlers.

   Flujo corregido:
   HOST:  host() → recibe conexión → sendWelcome()
          → espera READY del GUEST → navega a 'game'
   GUEST: join() → recibe WELCOME → sendReady()
          → navega a 'guest' y espera GAME_START
   ============================================================ */

import Router     from '../router.js';
import Synth      from '../audio/synth.js';
import Peer       from '../net/peer.js';
import OnlineEngine from '../net/online-engine.js';
import State       from '../state.js';

/* Perfil de los jugadores para el HUD de burbuja */
export const OnlineSession = {
  myName:       'Jugador',
  opponentName: 'Rival',
  myColor:      '#5b5bff',
  opColor:      '#22c55e',
  role:         null,   // 'host' | 'guest'
};

/* CSS del lobby — inyectado una vez */
const CSS = `
.lobby {
  display:flex; flex-direction:column;
  height:100%; background:var(--bg-base);
  overflow:hidden; position:relative;
}
.lobby::before {
  content:'';
  position:absolute; inset:0;
  background-image: repeating-linear-gradient(
    0deg, transparent, transparent 2px,
    rgba(255,255,255,0.01) 2px, rgba(255,255,255,0.01) 4px
  );
  pointer-events:none;
}
.lobby > * { position:relative; z-index:1; }

.lobby__header {
  display:flex; align-items:center; gap:var(--space-3);
  padding: var(--space-5) var(--padding-screen-x) var(--space-3);
  flex-shrink:0;
}
.lobby__title {
  font-family:var(--font-display); font-weight:var(--weight-bold);
  font-size:var(--text-heading); letter-spacing:var(--tracking-wide);
  color:var(--text-primary);
}

.lobby__body {
  flex:1; display:flex; flex-direction:column;
  align-items:center; justify-content:center;
  gap:var(--space-5); padding:0 var(--padding-screen-x);
}

/* Tabs HOST / GUEST */
.lobby__tabs {
  display:grid; grid-template-columns:1fr 1fr;
  gap:var(--space-2); width:100%; max-width:400px;
}
.lobby__tab {
  padding:var(--space-3) var(--space-4);
  border-radius:var(--radius-md);
  border:1.5px solid var(--border-subtle);
  background:var(--bg-surface);
  font-family:var(--font-display); font-weight:var(--weight-bold);
  font-size:var(--text-small); letter-spacing:var(--tracking-wider);
  text-transform:uppercase; color:var(--text-secondary);
  cursor:pointer; transition:all var(--dur-fast);
  touch-action:manipulation;
}
.lobby__tab.is-active {
  border-color:var(--mode-campaign-accent);
  color:var(--mode-campaign-accent);
  background:color-mix(in srgb, var(--mode-campaign-accent) 10%, transparent);
}

/* Panel central */
.lobby__panel {
  width:100%; max-width:400px;
  display:flex; flex-direction:column;
  align-items:center; gap:var(--space-5);
}

/* Código de sala grande */
.lobby__code-wrap { text-align:center; }
.lobby__code-caption {
  font-family:var(--font-ui); font-size:0.62rem;
  letter-spacing:0.2em; text-transform:uppercase;
  color:var(--text-secondary); margin-bottom:var(--space-3);
}
.lobby__code {
  font-family:var(--font-display); font-weight:var(--weight-black);
  font-size:clamp(2.8rem,10vw,4.5rem);
  letter-spacing:0.18em; line-height:1;
  color:var(--mode-campaign-accent);
  text-shadow:
    0 0 16px rgba(16,185,129,0.5),
    0 0 48px rgba(16,185,129,0.2);
  animation:levelup-glow-pulse 2s ease-in-out infinite;
}
.lobby__code-hint {
  font-family:var(--font-ui); font-size:var(--text-small);
  color:var(--text-secondary); margin-top:var(--space-3);
}

/* Input del GUEST */
.lobby__input-wrap { width:100%; display:flex; flex-direction:column; gap:var(--space-3); }
.lobby__input {
  width:100%; background:var(--bg-elevated);
  border:2px solid var(--border-subtle); border-radius:var(--radius-md);
  padding:var(--space-4); text-align:center;
  font-family:var(--font-display); font-weight:var(--weight-black);
  font-size:clamp(1.8rem,7vw,3rem); color:var(--text-primary);
  letter-spacing:0.3em; outline:none;
  transition:border-color var(--dur-fast), box-shadow var(--dur-fast);
  user-select:text; -webkit-user-select:text;
}
.lobby__input::placeholder { color:var(--text-disabled); letter-spacing:0.1em; }
.lobby__input:focus {
  border-color:var(--mode-campaign-accent);
  box-shadow:0 0 0 3px rgba(16,185,129,0.15);
}

/* Estado de conexión */
.lobby__status {
  display:flex; align-items:center; gap:var(--space-2);
  font-family:var(--font-ui); font-size:var(--text-small);
  color:var(--text-secondary);
}
.lobby__dot {
  width:8px; height:8px; border-radius:50%;
  background:var(--border-subtle); flex-shrink:0;
  transition:background var(--dur-normal);
}
.lobby__dot.waiting   { background:var(--mode-timeattack-accent); animation:blink-soft 1.2s ease-in-out infinite; }
.lobby__dot.connected { background:var(--accent-positive); }
.lobby__dot.error     { background:var(--accent-danger); }
`;

let _cssInjected = false;
let _tabMode = 'host';
let _el = null;

export default {
  onMount(el) {
    _el = el; _tabMode = 'host';
    if (!_cssInjected) {
      const s = document.createElement('style');
      s.textContent = CSS;
      document.head.appendChild(s);
      _cssInjected = true;
    }
    /* Inicializar OnlineEngine desde el lobby — antes de cualquier mensaje */
    OnlineEngine.init();
    _render(el);
    _bindTabs(el);
  },
  onUnmount() {
    _el = null;
  },
};

/* ── Renderizar ───────────────────────────────────────────── */
function _render(el) {
  const panel = el.querySelector('[data-bind="lobby-panel"]');
  if (!panel) return;
  panel.innerHTML = '';
  _tabMode === 'host' ? _renderHost(panel) : _renderGuest(panel);
}

/* ── HOST ────────────────────────────────────────────────── */
async function _renderHost(panel) {
  panel.innerHTML = `
    <div class="lobby__code-wrap">
      <div class="lobby__code-caption">Tu código de sala</div>
      <div class="lobby__code" id="lc-code">
        <div class="spinner" style="margin:0 auto"></div>
      </div>
      <div class="lobby__code-hint">Comparte este código con tu rival</div>
    </div>
    <div class="lobby__status">
      <div class="lobby__dot waiting" id="lc-dot"></div>
      <span id="lc-status">Esperando conexión...</span>
    </div>
  `;

  try {
    /* host() resuelve cuando el peer está registrado, NO cuando alguien conecta */
    const code = await Peer.host();

    const codeEl = document.getElementById('lc-code');
    if (codeEl) codeEl.textContent = `${code.slice(0,3)}·${code.slice(3)}`;

    /* Cuando el GUEST conecta, el peer.js llama onConnected */
    Peer.onConnected(() => {
      const myName = State.getState('profile').name ?? 'Host';
      OnlineSession.myName = myName;

      /* PASO 1: enviar WELCOME con nombre del HOST */
      OnlineEngine.sendWelcome(myName);

      /* PASO 2: esperar READY del GUEST con su nombre */
      OnlineEngine.registerCallbacks({
        onGuestReady: (guestName) => {
          OnlineSession.opponentName = guestName ?? 'Rival';
          const dot  = document.getElementById('lc-dot');
          const stat = document.getElementById('lc-status');
          if (dot)  { dot.className = 'lobby__dot connected'; }
          if (stat) { stat.textContent = 'Rival conectado — iniciando partida...'; }
          Synth.playCountdownGo();

          /* PASO 3: navegar al juego DESPUÉS de confirmar READY */
          OnlineSession.role = 'host';
          setTimeout(() => {
            Router.navigate('game', { mode:'online', onlineRole:'host' });
          }, 1000);
        },
        onDisconnect: () => {
          const dot  = document.getElementById('lc-dot');
          const stat = document.getElementById('lc-status');
          if (dot)  { dot.className = 'lobby__dot error'; }
          if (stat) { stat.textContent = 'Conexión perdida. Intenta de nuevo.'; }
        },
      });
    });

  } catch {
    const codeEl = document.getElementById('lc-code');
    if (codeEl) codeEl.textContent = 'Error';
    const dot = document.getElementById('lc-dot');
    if (dot) dot.className = 'lobby__dot error';
  }
}

/* ── GUEST ───────────────────────────────────────────────── */
function _renderGuest(panel) {
  panel.innerHTML = `
    <div class="lobby__input-wrap">
      <div class="lobby__code-caption" style="text-align:center">
        Código de sala del rival
      </div>
      <input type="tel" maxlength="6" class="lobby__input"
             id="lc-input" placeholder="······"
             inputmode="numeric" autocomplete="off"
             aria-label="Código de sala"/>
      <button class="btn btn--primary btn--lg" id="lc-join" disabled
              style="background:var(--mode-campaign-accent);width:100%">
        Unirse a la partida
      </button>
    </div>
    <div class="lobby__status">
      <div class="lobby__dot" id="lc-dot"></div>
      <span id="lc-status">Introduce el código de 6 dígitos</span>
    </div>
  `;

  const input  = document.getElementById('lc-input');
  const joinBtn = document.getElementById('lc-join');

  input?.addEventListener('input', () => {
    const v = input.value.replace(/\D/g,'').slice(0,6);
    input.value = v;
    if (joinBtn) joinBtn.disabled = v.length !== 6;
  });

  joinBtn?.addEventListener('click', async () => {
    const code = input?.value?.trim();
    if (!code || code.length !== 6) return;

    joinBtn.disabled = true;
    const dot  = document.getElementById('lc-dot');
    const stat = document.getElementById('lc-status');
    if (dot)  { dot.className = 'lobby__dot waiting'; }
    if (stat) { stat.textContent = 'Conectando...'; }

    try {
      /* Registrar nombre del GUEST para que se envíe en el READY */
      const myName = State.getState('profile').name ?? 'Rival';
      OnlineSession.myName = myName;
      OnlineEngine.setGuestName(myName);

      await Peer.join(code);

      /* Registrar callbacks ANTES de que llegue WELCOME/GAME_START */
      OnlineEngine.registerCallbacks({
        onWelcome: (hostName) => {
          /* Guardamos el nombre del HOST para mostrarlo en el HUD */
          OnlineSession.opponentName = hostName ?? 'Host';
        },
        onDisconnect: () => {
          if (dot)  { dot.className = 'lobby__dot error'; }
          if (stat) { stat.textContent = 'Conexión perdida.'; }
          if (joinBtn) joinBtn.disabled = false;
        },
      });

      /* Esperar a que la conexión abra */
      Peer.onConnected(() => {
        if (dot)  { dot.className = 'lobby__dot connected'; }
        if (stat) { stat.textContent = 'Conectado — esperando al host...'; }

        OnlineSession.role = 'guest';
        Synth.playCountdownGo();

        /* Navegar a guest-screen — el GAME_START llegará después */
        setTimeout(() => {
          Router.navigate('guest', { onlineRole:'guest' });
        }, 800);
      });

    } catch {
      if (dot)  { dot.className = 'lobby__dot error'; }
      if (stat) { stat.textContent = 'No se pudo conectar. Verifica el código.'; }
      if (joinBtn) joinBtn.disabled = false;
    }
  });
}

/* ── Tabs ────────────────────────────────────────────────── */
function _bindTabs(el) {
  el.querySelectorAll('.lobby__tab').forEach(tab => {
    tab.addEventListener('click', () => {
      _tabMode = tab.dataset.tab;
      el.querySelectorAll('.lobby__tab')
        .forEach(t => t.classList.toggle('is-active', t.dataset.tab === _tabMode));
      Peer.destroy();
      OnlineEngine.reset();
      OnlineEngine.init();
      _render(el);
    });
  });
}
