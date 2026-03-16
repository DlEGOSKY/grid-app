/* ============================================================
   js/screens/pause.js — GRID App
   Overlay de pausa. Se monta sobre la pantalla de juego.
   ============================================================ */

import Router from '../router.js';
import Engine from '../game/engine.js';
import State  from '../state.js';
import { $ }  from '../router.js';

export default {
  onMount(el) {
    const game  = State.getState('game');
    const score = $(el, 'pause-score');
    if (score) score.textContent = `Puntuación: ${game.score.toLocaleString()}`;

    Router.onAction('resume', () => {
      Engine.resume();
      Router.back();
    });

    Router.onAction('restart', async () => {
      Engine.reset();
      /* Volver a la pantalla de juego — el stack tiene game debajo */
      Router.back();
      /* Pequeña pausa para que el back termine y remontar */
      setTimeout(() => {
        const { mode } = State.getState('game');
        if (mode) Router.navigate('game', { mode });
      }, 250);
    });
  },

  onUnmount() {},
};
