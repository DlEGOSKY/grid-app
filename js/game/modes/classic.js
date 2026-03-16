/* ============================================================
   js/game/modes/classic.js
   Modos Clásico 2×2 y Clásico 3×3.
   El modo más simple: sin modificadores, grid fijo, 3 vidas.
   Sirve de referencia para implementar los demás modos.
   ============================================================ */

/** Configuración para Clásico 2×2 */
export const Classic2Config = {
  id:               'classic2',
  initialGridSize:  2,
  initialLives:     3,
  noInputTimeout:   false,

  onGameStart:      null,
  onRoundStart:     null,
  onRoundComplete:  null,
  onGenerateCell:   null,   // usa el generador por defecto del engine
  onError:          null,   // usa la lógica por defecto (pierde vida)
  onAfterError:     null,
  checkVictory:     null,   // sin condición de victoria
  getFlashSpeedMultiplier: null,
  getInputTimeout:  null,
};

/** Configuración para Clásico 3×3 */
export const Classic3Config = {
  ...Classic2Config,
  id:              'classic3',
  initialGridSize: 3,
};
