/* ============================================================
   js/screens/account-setup.js — GRID App
   Pantalla de creación de cuenta/perfil.
   Solo se muestra la primera vez que se abre la app
   (cuando profile.name === 'Jugador' y no existe un nombre
   personalizado guardado).

   Flujo:
     1. Usuario ingresa su nombre (obligatorio)
     2. Elige color de burbuja (de la paleta de avatares)
     3. Confirma → guarda en Storage → navega al menú
   ============================================================ */

import Router   from '../router.js';
import State    from '../state.js';
import Storage  from '../data/storage.js';
import { getAvatarColor } from '../net/player-avatar.js';

/* Colores disponibles para elegir */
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
.account-setup {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: var(--space-8) var(--padding-screen-x);
  gap: var(--space-7);
  background: var(--bg-base);
  position: relative;
  overflow: hidden;
}

/* Fondo decorativo */
.account-setup::before {
  content: '';
  position: absolute;
  width: 400px; height: 400px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(91,91,255,0.08) 0%, transparent 70%);
  top: -100px; left: 50%; transform: translateX(-50%);
  pointer-events: none;
}

.account-setup__heading {
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.account-setup__title {
  font-family: var(--font-display);
  font-size: clamp(1.6rem, 5vw, 2.2rem);
  font-weight: var(--weight-black);
  color: var(--text-primary);
  letter-spacing: var(--tracking-tight);
}

.account-setup__subtitle {
  font-family: var(--font-ui);
  font-size: var(--text-small);
  color: var(--text-secondary);
  letter-spacing: var(--tracking-wide);
}

/* Vista previa del avatar */
.account-setup__preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
}

.account-setup__avatar-ring {
  width: 96px; height: 96px;
  border-radius: 50%;
  padding: 4px;
  transition: background 0.3s ease, box-shadow 0.3s ease;
  display: flex; align-items: center; justify-content: center;
}

.account-setup__avatar-circle {
  width: 86px; height: 86px;
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  border: 2.5px solid;
  transition: background 0.3s ease, border-color 0.3s ease;
}

.account-setup__avatar-initials {
  font-family: var(--font-display);
  font-size: 1.9rem;
  font-weight: var(--weight-black);
  letter-spacing: -0.02em;
  transition: color 0.3s ease;
}

.account-setup__preview-name {
  font-family: var(--font-display);
  font-size: 0.9rem;
  font-weight: var(--weight-bold);
  color: var(--text-secondary);
  letter-spacing: 0.05em;
  min-height: 1.2em;
  text-align: center;
}

/* Input de nombre */
.account-setup__field {
  width: 100%;
  max-width: 340px;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.account-setup__label {
  font-family: var(--font-ui);
  font-size: 0.62rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--text-secondary);
  padding-left: 4px;
}

.account-setup__input {
  width: 100%;
  background: var(--bg-surface);
  border: 2px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  text-align: center;
  font-family: var(--font-display);
  font-weight: var(--weight-bold);
  font-size: 1.3rem;
  color: var(--text-primary);
  letter-spacing: 0.05em;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
  -webkit-appearance: none;
}

.account-setup__input:focus {
  border-color: var(--accent-primary);
  box-shadow: 0 0 0 3px rgba(91,91,255,0.18);
}

.account-setup__input.is-error {
  border-color: var(--accent-danger);
  box-shadow: 0 0 0 3px rgba(239,68,68,0.15);
}

.account-setup__input-hint {
  font-size: 0.68rem;
  font-family: var(--font-ui);
  color: var(--accent-danger);
  text-align: center;
  min-height: 1em;
}

/* Paleta de colores */
.account-setup__palette-label {
  font-family: var(--font-ui);
  font-size: 0.62rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--text-secondary);
  text-align: center;
}

.account-setup__palette {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
  max-width: 320px;
}

.account-setup__color {
  width: 36px; height: 36px;
  border-radius: 50%;
  border: 2.5px solid transparent;
  cursor: pointer;
  transition: transform 0.15s, border-color 0.15s, box-shadow 0.15s;
  touch-action: manipulation;
  position: relative;
}

.account-setup__color:hover {
  transform: scale(1.15);
}

.account-setup__color.is-selected {
  border-color: var(--text-primary);
  box-shadow: 0 0 0 2px rgba(255,255,255,0.3);
  transform: scale(1.18);
}

/* Botón */
.account-setup__btn {
  width: 100%;
  max-width: 340px;
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--accent-primary);
  border: none;
  font-family: var(--font-display);
  font-weight: var(--weight-bold);
  font-size: var(--text-body);
  letter-spacing: var(--tracking-wider);
  text-transform: uppercase;
  color: white;
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s;
  touch-action: manipulation;
}

.account-setup__btn:active { transform: scale(0.97); }
.account-setup__btn:disabled { opacity: 0.4; cursor: not-allowed; }
`;

let _cssInjected = false;

function _injectCSS() {
  if (_cssInjected) return;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.appendChild(s);
  _cssInjected = true;
}

function _getInitials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default {
  onMount(el) {
    _injectCSS();

    let selectedColor = PALETTE[0].color;
    let currentName   = '';

    /* ── Build DOM ── */
    el.innerHTML = `
      <div class="account-setup">
        <div class="account-setup__heading">
          <div class="account-setup__title">Crea tu cuenta</div>
          <div class="account-setup__subtitle">Tu nombre y color aparecerán en los rankings</div>
        </div>

        <div class="account-setup__preview">
          <div class="account-setup__avatar-ring" id="as-ring">
            <div class="account-setup__avatar-circle" id="as-circle">
              <span class="account-setup__avatar-initials" id="as-initials">?</span>
            </div>
          </div>
          <div class="account-setup__preview-name" id="as-preview-name">Tu nombre aquí</div>
        </div>

        <div class="account-setup__field">
          <div class="account-setup__label">Nombre</div>
          <input
            type="text"
            id="as-name-input"
            class="account-setup__input"
            placeholder="Ingresa tu nombre"
            maxlength="20"
            autocomplete="off"
            autocorrect="off"
            spellcheck="false"
          />
          <div class="account-setup__input-hint" id="as-hint"></div>
        </div>

        <div style="display:flex;flex-direction:column;align-items:center;gap:var(--space-2);">
          <div class="account-setup__palette-label">Color de burbuja</div>
          <div class="account-setup__palette" id="as-palette"></div>
        </div>

        <button class="account-setup__btn" id="as-btn" disabled>
          Crear cuenta →
        </button>
      </div>
    `;

    /* ── Palette ── */
    const paletteEl = el.querySelector('#as-palette');
    PALETTE.forEach(({ color }, i) => {
      const swatch = document.createElement('button');
      swatch.className = `account-setup__color${i === 0 ? ' is-selected' : ''}`;
      swatch.style.background = color;
      swatch.title = PALETTE[i].label;
      swatch.addEventListener('click', () => {
        selectedColor = color;
        paletteEl.querySelectorAll('.account-setup__color').forEach(s =>
          s.classList.toggle('is-selected', s === swatch));
        _updatePreview(el, currentName, selectedColor);
      });
      paletteEl.appendChild(swatch);
    });

    /* ── Input de nombre ── */
    const nameInput = el.querySelector('#as-name-input');
    const hint      = el.querySelector('#as-hint');
    const btn       = el.querySelector('#as-btn');

    nameInput.addEventListener('input', () => {
      currentName = nameInput.value.trim();
      nameInput.classList.remove('is-error');
      hint.textContent = '';
      btn.disabled = currentName.length < 2;
      _updatePreview(el, currentName, selectedColor);
    });

    /* ── Submit ── */
    btn.addEventListener('click', async () => {
      const name = nameInput.value.trim();
      if (name.length < 2) {
        nameInput.classList.add('is-error');
        hint.textContent = 'El nombre debe tener al menos 2 caracteres';
        return;
      }

      btn.disabled    = true;
      btn.textContent = 'Guardando...';

      /* Guardar perfil con nombre y color elegido */
      const profile = State.getState('profile');
      const updated = {
        ...profile,
        name,
        avatarColor:  selectedColor,   /* nuevo campo */
        createdAt:    new Date().toISOString(),
      };

      State.dispatch('SET_PROFILE', updated);
      await Storage.saveProfile(updated);

      /* Ir al menú */
      Router.replace('menu');
    });

    /* Inicializar preview con color por defecto */
    _updatePreview(el, '', selectedColor);
  },

  onUnmount() {},
};

function _updatePreview(el, name, color) {
  const ring       = el.querySelector('#as-ring');
  const circle     = el.querySelector('#as-circle');
  const initialsEl = el.querySelector('#as-initials');
  const previewName = el.querySelector('#as-preview-name');

  if (!ring) return;

  ring.style.background = `conic-gradient(${color} 100%, ${color} 100%)`;
  ring.style.boxShadow  = `0 0 20px ${color}55, 0 0 40px ${color}22`;

  circle.style.background   = `${color}20`;
  circle.style.borderColor  = color;
  initialsEl.style.color    = color;
  initialsEl.textContent    = name ? _getInitials(name) : '?';
  previewName.textContent   = name || 'Tu nombre aquí';
  previewName.style.color   = name ? 'var(--text-primary)' : 'var(--text-secondary)';
}
