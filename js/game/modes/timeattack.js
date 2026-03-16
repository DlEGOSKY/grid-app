/* ============================================================
   js/game/modes/timeattack.js
   Modo Contrarreloj: 60 segundos para acumular el mayor score.
   La puntuación incluye un bonus por velocidad de respuesta:
   cuanto más rápido responde el jugador, más puntos.
   Al agotarse el tiempo, el engine termina la partida.
   ============================================================ */

const TOTAL_TIME_MS = 60_000;

let _timerInterval  = null;
let _startTime      = null;
let _elapsed        = 0;
let _onTickCallback = null;  // game-screen.js registra esto para el HUD

export const TimeAttackConfig = {
  id:              'timeattack',
  initialGridSize: 3,
  initialLives:    3,
  noInputTimeout:  false,

  /* Registrar el callback para el tick del timer */
  setOnTick(cb) { _onTickCallback = cb; },

  onGameStart(engine) {
    _startTime = Date.now();
    _elapsed   = 0;

    /* Tick cada 100ms para actualizar la barra del timer */
    _timerInterval = setInterval(() => {
      _elapsed = Date.now() - _startTime;
      const remaining = Math.max(0, TOTAL_TIME_MS - _elapsed);

      _onTickCallback?.(remaining, TOTAL_TIME_MS);

      if (remaining <= 0) {
        clearInterval(_timerInterval);
        engine.triggerGameOver();
      }
    }, 100);
  },

  onRoundStart: null,

  onRoundComplete(engine) {
    /* Bonus de velocidad: tiempo que tardó en completar la ronda
       (aproximado desde el inicio del turno del jugador).
       Más rápido = más puntos extra. */
    const remaining  = Math.max(0, TOTAL_TIME_MS - _elapsed);
    const speedBonus = Math.floor(remaining / 1000) * 5;
    engine.addScore(speedBonus);
    return true;
  },

  onGenerateCell: null,
  onError:        null,
  onAfterError:   null,
  checkVictory:   null,

  /* Flash se acelera progresivamente con el tiempo restante */
  getFlashSpeedMultiplier(engine) {
    const progress = Math.min(1, _elapsed / TOTAL_TIME_MS);
    return Math.max(0.5, 1 - progress * 0.5);
  },

  /* Timeout de input más corto — hay urgencia */
  getInputTimeout(engine) {
    return Math.max(2000, 6000 - engine.round * 150);
  },

  /* Limpiar timer si el juego termina antes de que se agote */
  cleanup() {
    clearInterval(_timerInterval);
    _timerInterval = null;
  },
};
