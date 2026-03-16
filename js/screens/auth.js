/* ============================================================
   js/screens/auth.js — GRID App
   Pantalla de autenticación: login y registro real con Supabase.
   Primera pantalla que ve el usuario si no tiene sesión activa.
   ============================================================ */

import Router from '../router.js';
import State  from '../state.js';
import { signIn, signUp, isUsernameAvailable, profileToState } from '../data/auth.js';
import { getSupabase } from '../data/supabase.js';

/* ── Paleta de colores de burbuja ────────────────────────── */
const PALETTE = [
  { label: 'Índigo',    color: '#5b5bff' },
  { label: 'Verde',     color: '#22c55e' },
  { label: 'Rosa',      color: '#ec4899' },
  { label: 'Naranja',   color: '#f97316' },
  { label: 'Cian',      color: '#06b6d4' },
  { label: 'Amarillo',  color: '#eab308' },
  { label: 'Violeta',   color: '#8b5cf6' },
  { label: 'Rojo',      color: '#ef4444' },
  { label: 'Esmeralda', color: '#10b981' },
  { label: 'Ámbar',     color: '#f59e0b' },
];

const CSS = `
/* ── Pantalla contenedor ─────────────────────────────────── */
.auth-screen {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  min-height: 100%;
  padding: var(--space-6) var(--padding-screen-x) var(--space-8);
  background: var(--bg-base);
  overflow-y: auto;
  position: relative;
}

/* Fondo decorativo */
.auth-screen::before {
  content: '';
  position: fixed;
  width: 600px; height: 600px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(91,91,255,0.06) 0%, transparent 65%);
  top: -150px; left: 50%; transform: translateX(-50%);
  pointer-events: none;
  z-index: 0;
}

.auth-screen > * { position: relative; z-index: 1; }

/* ── Logo ────────────────────────────────────────────────── */
.auth__logo {
  display: flex;
  gap: 6px;
  margin-bottom: var(--space-2);
  margin-top: var(--space-4);
}
.auth__logo-letter {
  font-family: var(--font-display);
  font-size: clamp(2.4rem, 10vw, 3.5rem);
  font-weight: var(--weight-black);
  letter-spacing: -0.04em;
  color: var(--text-primary);
  text-shadow:
    0 0 20px var(--glow-primary),
    0 0 50px rgba(91,91,255,0.15);
  animation: logo-letter-enter 400ms var(--ease-bounce) both;
}
.auth__logo-letter:nth-child(1) { animation-delay: 0ms; }
.auth__logo-letter:nth-child(2) { animation-delay: 60ms; }
.auth__logo-letter:nth-child(3) { animation-delay: 120ms; }
.auth__logo-letter:nth-child(4) { animation-delay: 180ms; }

.auth__tagline {
  font-family: var(--font-ui);
  font-size: 0.65rem;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--text-secondary);
  margin-bottom: var(--space-7);
  animation: fade-in 400ms var(--ease-snap) 300ms both;
}

/* ── Card principal ──────────────────────────────────────── */
.auth__card {
  width: 100%;
  max-width: 400px;
  background: var(--bg-surface);
  border: 1.5px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  animation: fade-in 300ms var(--ease-snap) 200ms both;
}

/* ── Tabs login / registro ───────────────────────────────── */
.auth__tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  background: var(--bg-elevated);
  border-radius: var(--radius-md);
  padding: 4px;
}
.auth__tab {
  padding: var(--space-2) var(--space-3);
  border-radius: calc(var(--radius-md) - 2px);
  font-family: var(--font-display);
  font-weight: var(--weight-bold);
  font-size: 0.72rem;
  letter-spacing: var(--tracking-wider);
  text-transform: uppercase;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--dur-fast);
  border: none;
  background: transparent;
  touch-action: manipulation;
}
.auth__tab.is-active {
  background: var(--bg-surface);
  color: var(--text-primary);
  box-shadow: 0 1px 4px rgba(0,0,0,0.3);
}

/* ── Campos ──────────────────────────────────────────────── */
.auth__fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.auth__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.auth__field-label {
  font-family: var(--font-ui);
  font-size: 0.62rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--text-secondary);
  padding-left: 2px;
}

.auth__input {
  width: 100%;
  background: var(--bg-elevated);
  border: 1.5px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  font-family: var(--font-ui);
  font-size: 1rem;
  color: var(--text-primary);
  outline: none;
  transition: border-color var(--dur-fast), box-shadow var(--dur-fast);
  -webkit-appearance: none;
}
.auth__input:focus {
  border-color: var(--accent-primary);
  box-shadow: 0 0 0 3px rgba(91,91,255,0.18);
}
.auth__input.is-error {
  border-color: var(--accent-danger);
  box-shadow: 0 0 0 3px rgba(239,68,68,0.12);
}
.auth__input::placeholder { color: var(--text-disabled); }

/* ── Preview de burbuja + paleta ─────────────────────────── */
.auth__bubble-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  align-items: center;
}

.auth__bubble-preview {
  width: 72px; height: 72px;
  border-radius: 50%;
  padding: 3px;
  display: flex; align-items: center; justify-content: center;
  transition: background 0.25s, box-shadow 0.25s;
}

.auth__bubble-inner {
  width: 64px; height: 64px;
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  border: 2px solid;
  transition: background 0.25s, border-color 0.25s;
}

.auth__bubble-initials {
  font-family: var(--font-display);
  font-size: 1.4rem;
  font-weight: var(--weight-black);
  transition: color 0.25s;
}

.auth__palette {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.auth__swatch {
  width: 28px; height: 28px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  transition: transform 0.15s, border-color 0.15s, box-shadow 0.15s;
  touch-action: manipulation;
}
.auth__swatch:hover { transform: scale(1.15); }
.auth__swatch.is-selected {
  border-color: white;
  transform: scale(1.2);
  box-shadow: 0 0 0 2px rgba(255,255,255,0.2);
}

/* ── Error general ───────────────────────────────────────── */
.auth__error {
  display: none;
  background: color-mix(in srgb, var(--accent-danger) 12%, var(--bg-elevated));
  border: 1px solid color-mix(in srgb, var(--accent-danger) 30%, transparent);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  font-family: var(--font-ui);
  font-size: 0.82rem;
  color: color-mix(in srgb, var(--accent-danger) 80%, white);
  text-align: center;
}
.auth__error.is-visible { display: block; }

/* ── Botón de acción ─────────────────────────────────────── */
.auth__btn {
  width: 100%;
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--accent-primary);
  border: none;
  font-family: var(--font-display);
  font-weight: var(--weight-bold);
  font-size: 0.85rem;
  letter-spacing: var(--tracking-wider);
  text-transform: uppercase;
  color: white;
  cursor: pointer;
  transition: opacity 0.15s, transform 0.15s, box-shadow 0.15s;
  touch-action: manipulation;
  position: relative;
  overflow: hidden;
}
.auth__btn:not(:disabled):hover {
  box-shadow: 0 0 20px rgba(91,91,255,0.4);
}
.auth__btn:active { transform: scale(0.98); }
.auth__btn:disabled { opacity: 0.45; cursor: not-allowed; }
.auth__btn.is-loading { pointer-events: none; }

.auth__btn-spinner {
  display: none;
  width: 16px; height: 16px;
  border: 2px solid rgba(255,255,255,0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
  position: absolute;
  right: var(--space-4);
  top: 50%; transform: translateY(-50%);
}
.auth__btn.is-loading .auth__btn-spinner { display: block; }

@keyframes spin { to { transform: translateY(-50%) rotate(360deg); } }

/* ── Hint abajo ──────────────────────────────────────────── */
.auth__footer-hint {
  text-align: center;
  font-family: var(--font-ui);
  font-size: 0.7rem;
  color: var(--text-disabled);
  margin-top: var(--space-2);
  max-width: 400px;
}
`;

let _cssInjected = false;
function _inject() {
  if (_cssInjected) return;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.appendChild(s);
  _cssInjected = true;
}

function _initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default {
  onMount(el) {
    _inject();
    /* Pre-inicializar Supabase para que el primer click sea rápido */
    getSupabase().catch(() => {});

    let mode          = 'login';       // 'login' | 'register'
    let selectedColor = PALETTE[0].color;

    el.innerHTML = `
      <div class="auth-screen">
        <div class="auth__logo">
          <span class="auth__logo-letter">G</span>
          <span class="auth__logo-letter">R</span>
          <span class="auth__logo-letter">I</span>
          <span class="auth__logo-letter">D</span>
        </div>
        <div class="auth__tagline">Juego de memoria · Rankings globales</div>

        <div class="auth__card">
          <div class="auth__tabs">
            <button class="auth__tab is-active" data-mode="login">Iniciar sesión</button>
            <button class="auth__tab" data-mode="register">Crear cuenta</button>
          </div>

          <div id="auth-fields" class="auth__fields"></div>

          <div class="auth__error" id="auth-error"></div>

          <button class="auth__btn" id="auth-btn">
            <span id="auth-btn-text">Iniciar sesión</span>
            <div class="auth__btn-spinner"></div>
          </button>
        </div>

        <p class="auth__footer-hint">
          Tus puntuaciones y perfil se guardan en nuestros servidores.<br>
          Accede desde cualquier dispositivo.
        </p>
      </div>
    `;

    /* ── Tabs ── */
    el.querySelectorAll('.auth__tab').forEach(tab => {
      tab.addEventListener('click', () => {
        mode = tab.dataset.mode;
        el.querySelectorAll('.auth__tab').forEach(t =>
          t.classList.toggle('is-active', t.dataset.mode === mode));
        _renderFields(el, mode, selectedColor, (color) => {
          selectedColor = color;
        });
        _setError(el, '');
        document.getElementById('auth-btn-text').textContent =
          mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta';
      });
    });

    /* ── Render inicial ── */
    _renderFields(el, mode, selectedColor, (color) => {
      selectedColor = color;
    });

    /* ── Submit ── */
    document.getElementById('auth-btn').addEventListener('click', async () => {
      const btn = document.getElementById('auth-btn');
      btn.disabled = true;
      btn.classList.add('is-loading');
      _setError(el, '');

      try {
        if (mode === 'login') {
          await _handleLogin(el);
        } else {
          await _handleRegister(el, selectedColor);
        }
      } catch (err) {
        _setError(el, _translateError(err.message));
        btn.disabled = false;
        btn.classList.remove('is-loading');
      }
    });
  },

  onUnmount() {},
};

/* ── Renderizar campos según modo ────────────────────────── */
function _renderFields(el, mode, selectedColor, onColorChange) {
  const container = document.getElementById('auth-fields');
  if (!container) return;

  if (mode === 'login') {
    container.innerHTML = `
      <div class="auth__field">
        <label class="auth__field-label">Email</label>
        <input type="email" id="auth-email" class="auth__input"
               placeholder="tu@email.com" autocomplete="email"
               inputmode="email" />
      </div>
      <div class="auth__field">
        <label class="auth__field-label">Contraseña</label>
        <input type="password" id="auth-password" class="auth__input"
               placeholder="••••••••" autocomplete="current-password" />
      </div>
    `;
  } else {
    container.innerHTML = `
      <div class="auth__field">
        <label class="auth__field-label">Nombre de usuario</label>
        <input type="text" id="auth-username" class="auth__input"
               placeholder="CómoTeLlamarán" maxlength="20"
               autocomplete="off" autocorrect="off" spellcheck="false" />
      </div>
      <div class="auth__field">
        <label class="auth__field-label">Email</label>
        <input type="email" id="auth-email" class="auth__input"
               placeholder="tu@email.com" autocomplete="email"
               inputmode="email" />
      </div>
      <div class="auth__field">
        <label class="auth__field-label">Contraseña</label>
        <input type="password" id="auth-password" class="auth__input"
               placeholder="Mínimo 6 caracteres" autocomplete="new-password" />
      </div>
      <div class="auth__field">
        <label class="auth__field-label">Confirmar contraseña</label>
        <input type="password" id="auth-confirm" class="auth__input"
               placeholder="••••••••" autocomplete="new-password" />
      </div>
      <div class="auth__bubble-section">
        <div class="auth__bubble-preview" id="bubble-preview">
          <div class="auth__bubble-inner" id="bubble-inner">
            <span class="auth__bubble-initials" id="bubble-initials">?</span>
          </div>
        </div>
        <div class="auth__palette" id="auth-palette"></div>
      </div>
    `;

    /* Actualizar preview cuando cambia el nombre */
    document.getElementById('auth-username')?.addEventListener('input', (e) => {
      const name = e.target.value.trim();
      _updateBubblePreview(name, selectedColor);
    });

    /* Paleta de colores */
    const palette = document.getElementById('auth-palette');
    if (palette) {
      PALETTE.forEach(({ color }, i) => {
        const swatch = document.createElement('button');
        swatch.className = `auth__swatch${i === 0 && color === selectedColor ? ' is-selected' : color === selectedColor ? ' is-selected' : ''}`;
        swatch.style.background = color;
        swatch.title = PALETTE[i].label;
        swatch.addEventListener('click', () => {
          selectedColor = color;
          onColorChange(color);
          palette.querySelectorAll('.auth__swatch').forEach(s =>
            s.classList.toggle('is-selected', s === swatch));
          const name = document.getElementById('auth-username')?.value?.trim() ?? '';
          _updateBubblePreview(name, color);
        });
        palette.appendChild(swatch);
      });
    }

    /* Init bubble con color por defecto */
    _updateBubblePreview('', selectedColor);
  }
}

function _updateBubblePreview(name, color) {
  const preview  = document.getElementById('bubble-preview');
  const inner    = document.getElementById('bubble-inner');
  const initials = document.getElementById('bubble-initials');
  if (!preview) return;
  preview.style.background = `conic-gradient(${color} 100%, ${color} 100%)`;
  preview.style.boxShadow  = `0 0 16px ${color}55`;
  inner.style.background   = `${color}20`;
  inner.style.borderColor  = color;
  initials.style.color     = color;
  initials.textContent     = name ? _initials(name) : '?';
}

/* ── Login ───────────────────────────────────────────────── */
async function _handleLogin(el) {
  const email    = document.getElementById('auth-email')?.value?.trim();
  const password = document.getElementById('auth-password')?.value;

  if (!email || !password) throw new Error('Completa todos los campos');

  const { user, profile } = await signIn(email, password);

  /* Hidratar State con el perfil real */
  const stateProfile = profileToState(profile);
  State.dispatch('SET_PROFILE', stateProfile);

  /* Ir al menú */
  Router.replace('menu');
}

/* ── Registro ────────────────────────────────────────────── */
async function _handleRegister(el, avatarColor) {
  const username = document.getElementById('auth-username')?.value?.trim();
  const email    = document.getElementById('auth-email')?.value?.trim();
  const password = document.getElementById('auth-password')?.value;
  const confirm  = document.getElementById('auth-confirm')?.value;

  if (!username || !email || !password || !confirm)
    throw new Error('Completa todos los campos');
  if (username.length < 2)
    throw new Error('El nombre debe tener al menos 2 caracteres');
  if (!/^[a-záéíóúüñA-ZÁÉÍÓÚÜÑ0-9 _\-\.]+$/.test(username))
    throw new Error('El nombre solo puede tener letras, números y _ - .');
  if (password.length < 6)
    throw new Error('La contraseña debe tener al menos 6 caracteres');
  if (password !== confirm)
    throw new Error('Las contraseñas no coinciden');

  /* Verificar disponibilidad del username */
  const available = await isUsernameAvailable(username);
  if (!available) throw new Error('Ese nombre ya está en uso, elige otro');

  const { user, profile } = await signUp(email, password, username, avatarColor);

  const stateProfile = profileToState(profile);
  State.dispatch('SET_PROFILE', stateProfile);

  Router.replace('menu');
}

/* ── Error display ───────────────────────────────────────── */
function _setError(el, msg) {
  const errEl = document.getElementById('auth-error');
  if (!errEl) return;
  errEl.textContent = msg;
  errEl.classList.toggle('is-visible', !!msg);
}

/* ── Traducir errores de Supabase al español ─────────────── */
function _translateError(msg = '') {
  const m = msg.toLowerCase();
  if (m.includes('invalid login') || m.includes('invalid credentials'))
    return 'Email o contraseña incorrectos';
  if (m.includes('email already'))
    return 'Ya existe una cuenta con ese email';
  if (m.includes('password') && m.includes('short'))
    return 'La contraseña es demasiado corta (mínimo 6 caracteres)';
  if (m.includes('email') && m.includes('invalid'))
    return 'El email no es válido';
  if (m.includes('network') || m.includes('fetch'))
    return 'Error de conexión. Comprueba tu internet';
  if (m.includes('rate limit'))
    return 'Demasiados intentos. Espera un momento';
  return msg || 'Algo salió mal, intenta de nuevo';
}
