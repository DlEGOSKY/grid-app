/* ============================================================
   js/game/modes/expansion.js
   Modo Expansión: el grid crece de 2×2 a 5×5.
   Cada N rondas completadas el grid aumenta en 1 columna/fila.
   La secuencia se reinicia al expandir para dar respiro.
   ============================================================ */

/* El grid crece cada ROUNDS_PER_EXPANSION rondas */
const ROUNDS_PER_EXPANSION = 5;
const MAX_GRID_SIZE        = 5;

export const ExpansionConfig = {
  id:              'expansion',
  initialGridSize: 2,
  initialLives:    3,
  noInputTimeout:  false,

  onGameStart(engine) {
    /* Nada especial al inicio */
  },

  onRoundStart(engine, round) {
    /* Comprobar si hay que expandir el grid antes de esta ronda */
    const shouldExpand =
      round > 1 &&
      (round - 1) % ROUNDS_PER_EXPANSION === 0 &&
      engine.gridSize < MAX_GRID_SIZE;

    if (shouldExpand) {
      const newSize = engine.gridSize + 1;
      engine.setGridSize(newSize);

      /* Limpiar la secuencia al expandir — el jugador empieza
         de cero en el nuevo grid, sin memoria acumulada. */
      engine.clearSequence();
    }
  },

  onRoundComplete: null,

  onGenerateCell(engine) {
    /* Celda aleatoria en el grid actual (ya actualizado por onRoundStart) */
    return Math.floor(Math.random() * (engine.gridSize * engine.gridSize));
  },

  onError:         null,
  onAfterError:    null,
  checkVictory:    null,

  getFlashSpeedMultiplier(engine) {
    /* El flash se acelera progresivamente con el tamaño del grid */
    const sizeBonus = (engine.gridSize - 2) * 0.08;  // 0 en 2×2, 0.24 en 5×5
    const roundBonus = Math.min(0.3, engine.round * 0.005);
    return Math.max(0.5, 1 - sizeBonus - roundBonus);
  },

  getInputTimeout: null,
};
