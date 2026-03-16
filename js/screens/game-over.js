/* ============================================================
   js/screens/game-over.js — GRID App
   Pantalla de fin de partida.
   Muestra: score, ronda, XP ganado, nuevo récord, opciones.
   ============================================================ */

import Router from '../router.js';
import State  from '../state.js';
import Synth  from '../audio/synth.js';
import { $ }  from '../router.js';

export default {
  onMount(el, params) {
    const result = params?.result ?? {};
    const {
      score       = 0,
      round       = 0,
      mode        = 'classic3',
      isNewRecord = false,
      isVictory   = false,
      xpGained    = 0,
      campaignStars,
      duelWinner,
    } = result;

    /* Etiquetas */
    _setText(el, 'game-over-mode',  _modeLabel(mode));
    _setText(el, 'game-over-title', isVictory ? '¡VICTORIA!' : 'FIN DEL JUEGO');
    _setText(el, 'final-score',     score.toLocaleString());
    _setText(el, 'final-round',     String(round));
    _setText(el, 'xp-gained',       `+${xpGained} XP`);

    /* Nuevo récord */
    const recordBanner = $(el, 'new-record');
    if (recordBanner) recordBanner.hidden = !isNewRecord;

    /* Barra de XP */
    const profile  = State.getState('profile');
    const xpInfo   = State.getXPInfo(profile.xp);
    const xpFill   = $(el, 'xp-fill');
    const levelLbl = $(el, 'level-label');
    const xpRem    = $(el, 'xp-remaining');

    if (xpFill)   xpFill.style.width   = `${Math.round(xpInfo.progress * 100)}%`;
    if (levelLbl) levelLbl.textContent = `Nivel ${xpInfo.level} — ${xpInfo.title}`;
    if (xpRem)    xpRem.textContent    = `${xpInfo.xpForNextLevel} XP para el siguiente`;

    /* Animar la barra de XP con shimmer tras un breve delay */
    setTimeout(() => xpFill?.classList.add('is-gaining'), 400);

    /* Estrellas de campaña */
    if (campaignStars !== undefined) {
      _showCampaignStars(el, campaignStars);
    }

    /* Resultado de duelo */
    if (duelWinner) {
      _setText(el, 'game-over-title', `${duelWinner.toUpperCase()} GANA`);
    }

    /* Acciones */
    Router.onAction('play-again', () => {
      Synth.playUITap();
      Router.replace('game', { mode });
    });
  },

  onUnmount() {},
};

function _setText(el, bind, text) {
  const node = $(el, bind);
  if (node) node.textContent = text;
}

function _modeLabel(mode) {
  const labels = {
    classic2:'CLÁSICO 2×2', classic3:'CLÁSICO 3×3',
    expansion:'EXPANSIÓN', chaos:'CAOS', nightmare:'PESADILLA',
    zen:'ZEN', timeattack:'CONTRARRELOJ', melody:'MELODÍA',
    duel:'DUELO', campaign:'CAMPAÑA',
  };
  return labels[mode] ?? mode.toUpperCase();
}

function _showCampaignStars(el, stars) {
  /* Inyectar estrellas bajo el score */
  const scoreEl = $(el, 'final-score');
  if (!scoreEl) return;

  const starsEl = document.createElement('div');
  starsEl.style.cssText = 'display:flex;justify-content:center;gap:8px;margin-top:8px;font-size:1.5rem;';
  starsEl.setAttribute('aria-label', `${stars} estrellas obtenidas`);

  for (let i = 1; i <= 3; i++) {
    const s = document.createElement('span');
    s.textContent = '★';
    s.style.color = i <= stars
      ? 'var(--accent-gold)'
      : 'var(--border-subtle)';
    if (i <= stars) {
      s.style.setProperty('--star-delay', `${(i - 1) * 200}ms`);
      s.style.animation = 'star-earn 500ms var(--ease-bounce) var(--star-delay) both';
    }
    starsEl.appendChild(s);
  }

  scoreEl.insertAdjacentElement('afterend', starsEl);
}
