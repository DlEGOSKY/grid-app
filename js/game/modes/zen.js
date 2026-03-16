/* ============================================================
   js/game/modes/zen.js
   Modo Zen: sin vidas, sin timeout, sin presión.
   Los errores muestran el flash rojo pero no penalizan.
   La secuencia se repite desde el principio al fallar.
   Ideal para aprender patrones o practicar sin ansiedad.
   ============================================================ */

export const ZenConfig = {
  id:              'zen',
  initialGridSize: 3,
  initialLives:    0,    // 0 = vidas infinitas
  noInputTimeout:  true, // sin límite de tiempo

  onGameStart:  null,
  onRoundStart: null,

  async onRoundComplete(engine) {
    return true; // siempre continúa
  },

  onGenerateCell: null,

  /* onError: nunca pierde vida — feedback visual pero sin consecuencias */
  onError(_engine) {
    return false; // false = no descontar vida
  },

  onAfterError: null,
  checkVictory: null,

  /* Sin aceleración de flash — siempre velocidad normal */
  getFlashSpeedMultiplier(_engine) {
    return 1;
  },

  getInputTimeout: null,
};
