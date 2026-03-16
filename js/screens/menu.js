/* ============================================================
   js/screens/menu.js — GRID App  v4  "The Terminal"
   Sin emojis. SVG geométricos. Tipografía como héroe.
   ============================================================ */

import Router, { $ } from '../router.js';
import State          from '../state.js';
import Synth          from '../audio/synth.js';

/* ── SVG iconografía propia ─────────────────────────────────
   Todos en viewBox="0 0 24 24", stroke="currentColor".
   Minimalistas, geométricos, legibles a 38px.
   NO son íconos de librería — se diseñaron para cada modo.   */
const ICONS = {

  /* Clásico 2×2: cuatro cuadrados simples */
  classic2: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3"  y="3"  width="7" height="7" rx="1.5"/>
    <rect x="14" y="3"  width="7" height="7" rx="1.5" opacity=".35"/>
    <rect x="3"  y="14" width="7" height="7" rx="1.5" opacity=".35"/>
    <rect x="14" y="14" width="7" height="7" rx="1.5" opacity=".35"/>
  </svg>`,

  /* Clásico 3×3: cuadrícula 3×3 con centro destacado */
  classic3: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4">
    <rect x="2"  y="2"  width="6" height="6" rx="1" stroke-opacity=".3"/>
    <rect x="9"  y="2"  width="6" height="6" rx="1" stroke-opacity=".3"/>
    <rect x="16" y="2"  width="6" height="6" rx="1" stroke-opacity=".3"/>
    <rect x="2"  y="9"  width="6" height="6" rx="1" stroke-opacity=".3"/>
    <rect x="9"  y="9"  width="6" height="6" rx="1"/>
    <rect x="16" y="9"  width="6" height="6" rx="1" stroke-opacity=".3"/>
    <rect x="2"  y="16" width="6" height="6" rx="1" stroke-opacity=".3"/>
    <rect x="9"  y="16" width="6" height="6" rx="1" stroke-opacity=".3"/>
    <rect x="16" y="16" width="6" height="6" rx="1" stroke-opacity=".3"/>
  </svg>`,

  /* Expansión: cuadrado que crece hacia afuera con flechas */
  expansion: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
    <rect x="7" y="7" width="10" height="10" rx="1.5"/>
    <path d="M4 4 L7 7 M20 4 L17 7 M4 20 L7 17 M20 20 L17 17" stroke-opacity=".5"/>
    <path d="M2 12 L4.5 12 M21.5 12 L19 12 M12 2 L12 4.5 M12 21.5 L12 19" stroke-opacity=".3"/>
  </svg>`,

  /* Caos: líneas fragmentadas, asimetría intencional */
  chaos: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
    <path d="M3 12 L9 12"/>
    <path d="M15 12 L21 12" opacity=".4"/>
    <path d="M12 3 L12 9" opacity=".4"/>
    <path d="M12 15 L12 21"/>
    <rect x="9"  y="9"  width="6" height="6" rx="1" opacity=".5"/>
    <path d="M5  5 L8  8 M19 5 L16 8"  opacity=".3"/>
    <path d="M5 19 L8 16"  opacity=".6"/>
    <path d="M16 16 L20 20" opacity=".25"/>
  </svg>`,

  /* Pesadilla: ojo abierto sin párpados, estático y vigilante */
  nightmare: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M1 12 C5 5, 19 5, 23 12 C19 19, 5 19, 1 12 Z"/>
    <circle cx="12" cy="12" r="4"/>
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>
  </svg>`,

  /* Zen: tres círculos concéntricos, punto central */
  zen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round">
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>
    <circle cx="12" cy="12" r="4.5" stroke-width="1.2" opacity=".6"/>
    <circle cx="12" cy="12" r="8"   stroke-width="1"   opacity=".3"/>
    <circle cx="12" cy="12" r="11"  stroke-width=".8"  opacity=".15"/>
  </svg>`,

  /* Contrarreloj: círculo con aguja y marcador de urgencia */
  timeattack: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
    <circle cx="12" cy="13" r="8" opacity=".5"/>
    <path d="M12 13 L12 7.5"/>
    <path d="M12 13 L16 10.5" opacity=".7"/>
    <circle cx="12" cy="13" r="1.2" fill="currentColor" stroke="none"/>
    <path d="M9.5 2 L14.5 2" opacity=".4"/>
    <path d="M12 2 L12 5"   opacity=".6"/>
  </svg>`,

  /* Melodía: forma de onda sinusoidal */
  melody: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M2 12 C3.5 12, 4.5 6, 6 6 S8.5 18, 10 18 S12.5 6, 14 6 S16.5 18, 18 18 S20.5 12, 22 12"/>
  </svg>`,

  /* Duelo local: dos grids 2×2 enfrentados */
  duel: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4">
    <rect x="2"  y="8"  width="4" height="4" rx=".8"/>
    <rect x="7"  y="8"  width="4" height="4" rx=".8" opacity=".3"/>
    <rect x="2"  y="13" width="4" height="4" rx=".8" opacity=".3"/>
    <rect x="7"  y="13" width="4" height="4" rx=".8" opacity=".6"/>
    <path d="M12 12 L13.5 12 M13 10.5 L14.5 12 L13 13.5" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="13" y="8"  width="4" height="4" rx=".8" opacity=".6"/>
    <rect x="18" y="8"  width="4" height="4" rx=".8" opacity=".3"/>
    <rect x="13" y="13" width="4" height="4" rx=".8" opacity=".3"/>
    <rect x="18" y="13" width="4" height="4" rx=".8"/>
  </svg>`,

  /* Campaña: ruta de tres nodos conectados */
  campaign: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
    <circle cx="4"  cy="18" r="2.5"/>
    <circle cx="12" cy="12" r="2.5" opacity=".6"/>
    <circle cx="20" cy="6"  r="2.5" opacity=".3"/>
    <path d="M6 17 L10 13" stroke-opacity=".4" stroke-dasharray="2.5 2"/>
    <path d="M14 11 L18 7"  stroke-opacity=".3" stroke-dasharray="2.5 2"/>
  </svg>`,

  /* Online: dos nodos con señal de conexión entre ellos */
  online: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <rect x="2"  y="9" width="6" height="6" rx="1.5"/>
    <rect x="16" y="9" width="6" height="6" rx="1.5" opacity=".6"/>
    <path d="M8 12 Q12 7  16 12" opacity=".9"/>
    <path d="M8 12 Q12 17 16 12" opacity=".4"/>
    <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>
    <path d="M9.5 3 Q12 1.5 14.5 3" opacity=".5"/>
    <path d="M10.5 5.5 Q12 4.5 13.5 5.5" opacity=".35"/>
  </svg>`,
};

/* ── Definición de los modos ─────────────────────────────── */
const MODES = [
  { id:'classic2',   name:'Clásico 2×2',  desc:'El punto de partida',                 diff:1, accent:'var(--mode-classic2-accent)',   badge:null      },
  { id:'classic3',   name:'Clásico 3×3',  desc:'Donde empieza el desafío real',        diff:3, accent:'var(--mode-classic3-accent)',   badge:null      },
  { id:'expansion',  name:'Expansión',    desc:'El grid crece con cada etapa',          diff:4, accent:'var(--mode-expansion-accent)',  badge:null      },
  { id:'chaos',      name:'Caos',         desc:'Las reglas cambian sin aviso',          diff:4, accent:'var(--mode-chaos-accent)',      badge:'Intenso' },
  { id:'nightmare',  name:'Pesadilla',    desc:'La secuencia no se reinicia',           diff:5, accent:'var(--mode-nightmare-accent)',  badge:'Extremo' },
  { id:'zen',        name:'Zen',          desc:'Sin vidas, sin tiempo',                 diff:1, accent:'var(--mode-zen-accent)',        badge:null      },
  { id:'timeattack', name:'Contrarreloj', desc:'60 segundos para todo',                 diff:3, accent:'var(--mode-timeattack-accent)', badge:null      },
  { id:'melody',     name:'Melodía',      desc:'Escucha. Recuerda. Repite',             diff:4, accent:'var(--mode-melody-accent)',     badge:null      },
  { id:'duel',       name:'Duelo Local',  desc:'Dos jugadores, un dispositivo',         diff:3, accent:'var(--mode-duel-accent)',       badge:'2J'      },
  { id:'campaign',   name:'Campaña',      desc:'30 niveles diseñados a mano',           diff:3, accent:'var(--mode-campaign-accent)',   badge:null      },
  { id:'online',     name:'Online',       desc:'Duelo P2P en tiempo real',               diff:3, accent:'#00d4ff',                         badge:'NUEVO'   },
];

let _unsub        = null;
let _ambientTimer = null;

export default {
  onMount(el) {
    _renderModes(el);
    _updateProfile(el);
    _unsub = State.subscribe('profile', () => _updateProfile(el));
    _startAmbient();

    Router.onAction('select-mode', (e, target) => {
      const row  = target.closest('[data-mode]');
      const mode = row?.dataset.mode;
      if (!mode) return;
      Synth.playUITap();

      /* Modo online va al lobby, no directamente al engine */
      if (mode === 'online') {
        Router.navigate('online-lobby');
      } else {
        Router.navigate('game', { mode });
      }
    });
  },

  onResume(el) {
    _updateProfile(el);
    _startAmbient();
  },

  onUnmount() {
    _unsub?.();
    _unsub = null;
    _stopAmbient();
  },
};

/* ── Renderizar lista de modos ───────────────────────────── */
function _renderModes(el) {
  const container = $(el, 'modes-grid');
  if (!container) return;
  container.innerHTML = '';

  MODES.forEach((mode, i) => {
    const entry = document.createElement('div');
    entry.className = 'mode-entry is-entering';
    entry.style.setProperty('--entry-accent', mode.accent);
    entry.style.setProperty('--entry-delay',  `${i * 38}ms`);
    entry.dataset.action = 'select-mode';
    entry.dataset.mode   = mode.id;
    entry.setAttribute('role', 'button');
    entry.setAttribute('tabindex', '0');
    entry.setAttribute('aria-label', `${mode.name} — ${mode.desc}`);

    /* Pips de dificultad: 5 líneas horizontales */
    const pips = [1,2,3,4,5].map(n =>
      `<div class="mode-entry__diff-pip${n <= mode.diff ? ' on' : ''}"></div>`
    ).join('');

    /* Número de orden formateado */
    const num = String(i + 1).padStart(2, '0');

    entry.innerHTML = `
      <div class="mode-entry__accent" aria-hidden="true"></div>
      <div class="mode-entry__icon" aria-hidden="true">
        ${ICONS[mode.id] ?? ICONS.classic3}
        <span class="mode-entry__num">${num}</span>
      </div>
      <div class="mode-entry__body">
        <div class="mode-entry__name">${mode.name}</div>
        <div class="mode-entry__desc">${mode.desc}</div>
      </div>
      <div class="mode-entry__right">
        ${mode.badge ? `<div class="mode-entry__badge">${mode.badge}</div>` : ''}
        <div class="mode-entry__diff" aria-label="Dificultad ${mode.diff} de 5">
          ${pips}
        </div>
      </div>
    `;

    container.appendChild(entry);
  });

  /* Indicador visual de scroll: solo si el contenido desborda */
  requestAnimationFrame(() => {
    const hasScroll = container.scrollHeight > container.clientHeight + 10;
    const existing  = container.parentElement?.querySelector('.menu__modes-fade');
    if (hasScroll && !existing) {
      const fade = document.createElement('div');
      fade.className = 'menu__modes-fade';
      container.style.position = 'relative';
      container.insertAdjacentElement('afterend', fade);
      /* Ocultar el fade cuando el usuario llega al final */
      container.addEventListener('scroll', () => {
        const atBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - 10;
        fade.style.opacity = atBottom ? '0' : '1';
      }, { passive: true });
    }
  });
}

/* ── Actualizar perfil ───────────────────────────────────── */
function _updateProfile(el) {
  const profile = State.getState('profile');
  const xpInfo  = State.getXPInfo(profile.xp);

  const avatar  = $(el, 'avatar');
  const levelEl = $(el, 'player-level');
  const nameEl  = $(el, 'player-name');
  const titleEl = $(el, 'player-level-title');
  const fillEl  = $(el, 'xp-fill-inline');

  if (avatar)  avatar.textContent  = profile.avatar;
  if (levelEl) levelEl.textContent = String(xpInfo.level);
  if (nameEl)  nameEl.textContent  = profile.name;
  if (titleEl) titleEl.textContent = xpInfo.title;
  if (fillEl)  fillEl.style.width  = `${Math.round(xpInfo.progress * 100)}%`;
}

/* ── Ambiente sonoro ─────────────────────────────────────── */
const AMB = [130.81, 146.83, 164.81, 196.00, 220.00];
let _ni = 0;

function _startAmbient() {
  _stopAmbient();
  _ambientTimer = setInterval(() => {
    Synth.playAmbientPulse(AMB[_ni++ % AMB.length]);
  }, 3800);
}

function _stopAmbient() {
  clearInterval(_ambientTimer);
  _ambientTimer = null;
}
