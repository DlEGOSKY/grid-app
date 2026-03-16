/* ============================================================
   js/game/modes/nightmare.js
   Modo Pesadilla: cuando el jugador falla, la secuencia NO
   se reinicia desde el principio — se acumula con cada error.
   El jugador debe memorizar toda la historia de la sesión.

   Mecánica específica:
   - Al fallar: la secuencia crecida permanece, se añade
     1 celda más de penalización y se vuelve a mostrar todo.
   - El jugador solo tiene 1 vida (cualquier error extiende).
   - A partir de la ronda 10 el flash se acelera sin aviso.
   - El grid es 3×3 fijo.
   ============================================================ */

export const NightmareConfig = {
  id:              'nightmare',
  initialGridSize: 3,
  initialLives:    1,    // un error = penalización, no fin
  noInputTimeout:  false,

  /* Llevamos la cuenta de errores acumulados */
  _penaltyCount: 0,

  onGameStart(engine) {
    NightmareConfig._penaltyCount = 0;
  },

  onRoundStart: null,
  onRoundComplete: null,
  onGenerateCell: null,

  /* onError: no pierde vida pero sí acumula penalización */
  onError(engine) {
    NightmareConfig._penaltyCount++;

    /* Añadir una celda de penalización extra a la secuencia.
       El engine añadirá su celda normal también en la siguiente ronda,
       pero el jugador debe recordar esta penalización desde ahora.   */
    const penalty = Math.floor(
      Math.random() * (engine.gridSize * engine.gridSize)
    );
    engine.sequence.push(penalty);

    /* No pierde vida en el modelo estándar del engine */
    return false;
  },

  /* onAfterError: NO limpiar la secuencia — ese es el horror del modo */
  onAfterError(engine) {
    /* La secuencia ya está extendida desde onError.
       El engine volverá a mostrarla completa. */
  },

  checkVictory: null,

  getFlashSpeedMultiplier(engine) {
    /* Acelera drásticamente a partir de la ronda 10 */
    if (engine.round <= 10) return 1;
    const extra = (engine.round - 10) * 0.04;
    return Math.max(0.35, 1 - extra);
  },

  /* El timeout es más generoso porque la secuencia puede ser muy larga */
  getInputTimeout(engine) {
    return Math.max(5000, 12000 + engine.sequence.length * 600);
  },
};
