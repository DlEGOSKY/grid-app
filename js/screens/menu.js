/* ============================================================
   js/screens/menu.js — GRID App
   Menú principal: renderiza los modos, la barra de perfil,
   y escucha el State para mantenerse actualizado.
   ============================================================ */

import Router, { $ } from '../router.js';
import State  from '../state.js';
import Synth  from '../audio/synth.js';

/* ── Definición de modos para el menú ───────────────────── */
const MODES = [
  { id:'classic2',  name:'Clásico 2×2', desc:'Aprende las bases',        diff:1, accent:'var(--mode-classic2-accent)'  },
  { id:'classic3',  name:'Clásico 3×3', desc:'El desafío real',           diff:3, accent:'var(--mode-classic3-accent)'  },
  { id:'expansion', name:'Expansión',   desc:'El grid crece contigo',     diff:4, accent:'var(--mode-expansion-accent)' },
  { id:'chaos',     name:'Caos',        desc:'Reglas que cambian solas',  diff:4, accent:'var(--mode-chaos-accent)'     },
  { id:'nightmare', name:'Pesadilla',   desc:'La memoria no olvida',      diff:5, accent:'var(--mode-nightmare-accent)' },
  { id:'zen',       name:'Zen',         desc:'Sin presión, solo flujo',   diff:1, accent:'var(--mode-zen-accent)'       },
  { id:'timeattack',name:'Contrarreloj',desc:'60 segundos. Todo o nada',  diff:3, accent:'var(--mode-timeattack-accent)'},
  { id:'melody',    name:'Melodía',     desc:'Escucha. Recuerda. Repite', diff:4, accent:'var(--mode-melody-accent)'    },
  { id:'duel',      name:'Duelo',       desc:'2 jugadores, 1 ganador',    diff:3, accent:'var(--mode-duel-accent)'      },
];

/* ── Estado del módulo ───────────────────────────────────── */
let _unsub       = null;
let _ambientTimer = null;
let _el          = null;

export default {
  onMount(el) {
    _el = el;
    _renderModes(el);
    _updateProfile(el);

    /* Suscribirse a cambios de perfil para refrescar la barra */
    _unsub = State.subscribe('profile', () => _updateProfile(el));

    /* Música ambiental suave */
    _startAmbient();

    /* Registrar acción de selección de modo */
    Router.onAction('select-mode', (e, target) => {
      const mode = target.dataset.mode;
      if (!mode) return;
      Synth.playUITap();

      if (mode === 'duel') {
        Router.navigate('game', { mode, showDuelSetup: true });
      } else {
        Router.navigate('game', { mode });
      }
    });
  },

  onResume(el) {
    /* Refrescar perfil al volver de una partida */
    _updateProfile(el);
    _startAmbient();
  },

  onUnmount() {
    _unsub?.();
    _unsub = null;
    _stopAmbient();
    _el = null;
  },
};

/* ── Renderizar las cards de modo ────────────────────────── */
function _renderModes(el) {
  const container = $(el, 'modes-grid');
  if (!container) return;

  container.innerHTML = '';

  MODES.forEach((mode, i) => {
    const card = document.createElement('div');
    card.className   = 'mode-card is-entering';
    card.role        = 'listitem';
    card.dataset.mode = mode.id;
    card.style.setProperty('--card-enter-delay', `${i * 50}ms`);
    card.style.setProperty('--mode-card-accent', mode.accent);

    card.innerHTML = `
      <div class="mode-card__name">${mode.name}</div>
      <div class="mode-card__desc">${mode.desc}</div>
      <div class="difficulty" data-level="${mode.diff}" aria-label="Dificultad ${mode.diff} de 5" style="margin-top:8px">
        ${[1,2,3,4,5].map(() => `<div class="difficulty__bar"></div>`).join('')}
      </div>
    `;

    /* data-action para el router */
    card.dataset.action = 'select-mode';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');

    container.appendChild(card);
  });
}

/* ── Actualizar barra de perfil ──────────────────────────── */
function _updateProfile(el) {
  const profile  = State.getState('profile');
  const xpInfo   = State.getXPInfo(profile.xp);

  const avatar   = $(el, 'avatar');
  const name     = $(el, 'player-name');
  const levelTit = $(el, 'player-level-title');
  const xpText   = $(el, 'player-xp-text');
  const xpFill   = $(el, 'xp-fill');

  if (avatar)   avatar.textContent    = profile.avatar;
  if (name)     name.textContent      = profile.name;
  if (levelTit) levelTit.textContent  = `Nivel ${xpInfo.level} · ${xpInfo.title}`;
  if (xpText)   xpText.textContent    = `${profile.xp} XP`;
  if (xpFill)   xpFill.style.width    = `${Math.round(xpInfo.progress * 100)}%`;
}

/* ── Ambiente sonoro del menú ────────────────────────────── */
const AMBIENT_NOTES = [130.81, 146.83, 164.81, 196.00, 220.00];
let _noteIndex = 0;

function _startAmbient() {
  _stopAmbient();
  _ambientTimer = setInterval(() => {
    Synth.playAmbientPulse(AMBIENT_NOTES[_noteIndex % AMBIENT_NOTES.length]);
    _noteIndex++;
  }, 3500);
}

function _stopAmbient() {
  clearInterval(_ambientTimer);
  _ambientTimer = null;
}
