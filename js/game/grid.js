/* ============================================================
   js/game/grid.js — GRID App
   Renderizador del grid de celdas.

   Responsabilidad exclusiva: DOM y animaciones.
   No toma decisiones de juego: solo recibe órdenes del engine
   y emite eventos de celda tocada hacia arriba.

   Gestiona:
   - Generación del grid N×N de celdas
   - Flash de celda (secuencia y turno del jugador)
   - Animaciones de error, aparición, colapso, récord
   - Touch y click → callback hacia engine
   ============================================================ */

import { PENTATONIC_FREQS } from '../audio/synth.js';

/* ── Estado del módulo ───────────────────────────────────── */
let _gridEl       = null;   // elemento .grid del DOM
let _wrapperEl    = null;   // elemento .grid-wrapper
let _cells        = [];     // array de elementos .cell
let _gridSize     = 3;
let _mode         = null;
let _onCellTapped = null;   // callback → engine.handleInput(index)
let _isEnabled    = false;  // false durante la secuencia, true en WAITING

/* Duración del flash en ms — se sincroniza con el engine */
let _flashDuration = 500;
let _flashGap      = 200;

/* Colores del modo activo — leídos de CSS variables */
let _flashColor = '';
let _flashGlow  = '';


/* ══════════════════════════════════════════════════════════
   INICIALIZACIÓN
   ══════════════════════════════════════════════════════════ */

/**
 * Inicializar el grid con los elementos del DOM provistos
 * por game-screen.js.
 *
 * @param {HTMLElement} gridEl     - El elemento .grid
 * @param {HTMLElement} wrapperEl  - El elemento .grid-wrapper
 * @param {Object}      config
 * @param {number}      config.size     - Tamaño N del grid
 * @param {string}      config.mode     - Identificador del modo
 * @param {Function}    config.onTap    - callback(cellIndex)
 * @param {number}      [config.flashDuration]
 * @param {number}      [config.flashGap]
 */
function init(gridEl, wrapperEl, config) {
  _gridEl       = gridEl;
  _wrapperEl    = wrapperEl;
  _gridSize     = config.size     ?? 3;
  _mode         = config.mode     ?? 'classic3';
  _onCellTapped = config.onTap    ?? (() => {});
  _flashDuration = config.flashDuration ?? 500;
  _flashGap      = config.flashGap      ?? 200;
  _isEnabled    = false;

  /* Leer los colores del modo desde CSS variables */
  _readModeColors();

  /* Construir el grid */
  _buildGrid();
}

/**
 * Reconstruir el grid con un nuevo tamaño.
 * Llamado por el engine cuando un modo cambia el grid (Expansión).
 * @param {number} newSize
 */
function resize(newSize) {
  _gridSize = newSize;
  _buildGrid();
  _readModeColors();
}

/**
 * Destruir el grid y limpiar listeners.
 * Llamar desde game-screen.js en onUnmount.
 */
function destroy() {
  if (_gridEl) {
    _gridEl.innerHTML = '';
  }
  _cells     = [];
  _gridEl    = null;
  _wrapperEl = null;
  _isEnabled = false;
}


/* ══════════════════════════════════════════════════════════
   CONSTRUCCIÓN DEL GRID
   ══════════════════════════════════════════════════════════ */

function _buildGrid() {
  if (!_gridEl) return;

  /* Limpiar celdas previas */
  _gridEl.innerHTML = '';
  _cells = [];

  /* Actualizar variable CSS para el número de columnas */
  _gridEl.style.setProperty('--grid-cols', String(_gridSize));

  const total = _gridSize * _gridSize;

  for (let i = 0; i < total; i++) {
    const cell = _createCell(i);
    _gridEl.appendChild(cell);
    _cells.push(cell);
  }

  /* Animar la aparición de las celdas con delay escalonado */
  _animateCellsAppear();
}

/**
 * Crear un elemento .cell individual.
 * @param {number} index - 0-based
 * @returns {HTMLElement}
 */
function _createCell(index) {
  const cell = document.createElement('div');
  cell.className  = 'cell';
  cell.dataset.index = String(index);
  cell.setAttribute('role', 'button');
  cell.setAttribute('aria-label', `Celda ${index + 1}`);
  cell.setAttribute('tabindex', '0');

  /* Label interno (visible en modo Melodía con etiquetas) */
  const label = document.createElement('span');
  label.className = 'cell__label';
  label.textContent = String(index + 1);
  label.setAttribute('aria-hidden', 'true');
  cell.appendChild(label);

  /* Asignar el color del flash vía CSS custom property */
  cell.style.setProperty('--flash-color', _flashColor);
  cell.style.setProperty('--flash-glow',  _flashGlow);

  /* Evento de touch — usamos pointerdown para máxima respuesta */
  cell.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    _onCellPointerDown(index);
  }, { passive: false });

  /* Teclado: Enter y Space para accesibilidad */
  cell.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      _onCellPointerDown(index);
    }
  });

  return cell;
}

function _onCellPointerDown(index) {
  if (!_isEnabled) return;
  _onCellTapped(index);
}

/**
 * Animar la aparición del grid al montarse.
 * Cada celda entra con un delay escalonado de 60ms.
 */
function _animateCellsAppear() {
  _cells.forEach((cell, i) => {
    cell.style.setProperty('--cell-enter-delay', `${i * 60}ms`);
    cell.classList.add('is-entering');

    /* Limpiar la clase de animación al terminar */
    cell.addEventListener('animationend', () => {
      cell.classList.remove('is-entering');
      cell.style.removeProperty('--cell-enter-delay');
    }, { once: true });
  });
}


/* ══════════════════════════════════════════════════════════
   FLASH DE CELDA
   ══════════════════════════════════════════════════════════ */

/**
 * Flashear una celda durante la secuencia del juego.
 * @param {number} cellIndex
 * @param {number} duration - ms que permanece iluminada
 */
function flashCell(cellIndex, duration) {
  const cell = _cells[cellIndex];
  if (!cell) return;

  cell.classList.add('is-flashing');

  setTimeout(() => {
    cell.classList.remove('is-flashing');
  }, duration ?? _flashDuration);
}

/**
 * Flashear una celda como respuesta al toque del jugador.
 * Flash blanco más corto y más intenso.
 * @param {number} cellIndex
 */
function flashCellInput(cellIndex) {
  const cell = _cells[cellIndex];
  if (!cell) return;

  cell.classList.remove('is-tapped');
  /* Forzar reflow para reiniciar la animación si se toca rápido */
  void cell.offsetWidth;
  cell.classList.add('is-tapped');

  cell.addEventListener('animationend', () => {
    cell.classList.remove('is-tapped');
  }, { once: true });
}

/**
 * Mostrar error en una celda (shake rojo).
 * @param {number} cellIndex
 */
function flashCellError(cellIndex) {
  const cell = _cells[cellIndex];
  if (!cell) return;

  cell.classList.add('is-error');

  setTimeout(() => {
    cell.classList.remove('is-error');
  }, 400);
}

/**
 * Flashear todas las celdas en error (game over).
 */
function flashAllError() {
  _cells.forEach(cell => {
    cell.classList.add('is-error');
    setTimeout(() => cell.classList.remove('is-error'), 400);
  });
}


/* ══════════════════════════════════════════════════════════
   ANIMACIONES DE ESTADO
   ══════════════════════════════════════════════════════════ */

/**
 * Activar el pulso del borde del grid (turno del jugador).
 */
function setPlayerTurnPulse(active) {
  if (!_wrapperEl) return;
  _wrapperEl.classList.toggle('is-player-turn', active);
}

/**
 * Animación de game over: grid flashea rojo y colapsa al centro.
 * @returns {Promise} resuelve cuando la animación termina
 */
function animateGameOver() {
  return new Promise(resolve => {
    if (!_wrapperEl) { resolve(); return; }

    /* Flash rojo del wrapper */
    _wrapperEl.classList.add('is-game-over');

    /* Tras el flash, colapsar cada celda hacia el centro */
    setTimeout(() => {
      const centerX = _wrapperEl.offsetWidth  / 2;
      const centerY = _wrapperEl.offsetHeight / 2;

      _cells.forEach((cell, i) => {
        const rect  = cell.getBoundingClientRect();
        const wRect = _wrapperEl.getBoundingClientRect();

        /* Vector desde el centro de la celda al centro del grid */
        const cellCX = rect.left - wRect.left + rect.width  / 2;
        const cellCY = rect.top  - wRect.top  + rect.height / 2;
        const dx     = centerX - cellCX;
        const dy     = centerY - cellCY;

        cell.style.setProperty('--collapse-x', `${dx}px`);
        cell.style.setProperty('--collapse-y', `${dy}px`);
        cell.style.setProperty('--cell-collapse-delay', `${i * 25}ms`);
        cell.classList.add('is-collapsing');
      });

      setTimeout(resolve, 600);
    }, 500);
  });
}

/**
 * Animación de nuevo récord: cascada dorada de izquierda a derecha.
 * @returns {Promise}
 */
function animateNewRecord() {
  return new Promise(resolve => {
    /* Delay por columna — todas las celdas de la misma columna
       se iluminan al mismo tiempo, columna a columna. */
    _cells.forEach((cell, i) => {
      const col   = i % _gridSize;
      const delay = col * 100;
      cell.style.setProperty('--cell-cascade-delay', `${delay}ms`);
      cell.classList.add('is-gold-cascade');

      cell.addEventListener('animationend', () => {
        cell.classList.remove('is-gold-cascade');
        cell.style.removeProperty('--cell-cascade-delay');
      }, { once: true });
    });

    setTimeout(resolve, _gridSize * 100 + 700);
  });
}

/**
 * Mostrar el aro de pulso SVG al completar una ronda.
 * Se crea un elemento .pulse-ring, se anima y se elimina.
 */
function animatePulseRing() {
  if (!_wrapperEl) return;

  const ring   = document.createElement('div');
  ring.className = 'pulse-ring';

  const circle = document.createElement('div');
  circle.className = 'pulse-ring__circle';

  /* El tamaño del círculo debe cubrir el grid completo */
  const size = Math.max(_wrapperEl.offsetWidth, _wrapperEl.offsetHeight);
  circle.style.width  = `${size}px`;
  circle.style.height = `${size}px`;
  circle.style.marginLeft = `${-size / 2 + _wrapperEl.offsetWidth  / 2}px`;
  circle.style.marginTop  = `${-size / 2 + _wrapperEl.offsetHeight / 2}px`;

  ring.appendChild(circle);
  _wrapperEl.appendChild(ring);

  circle.addEventListener('animationend', () => ring.remove(), { once: true });
}


/* ══════════════════════════════════════════════════════════
   CONTROL DE ESTADO DE INTERACCIÓN
   ══════════════════════════════════════════════════════════ */

/**
 * Habilitar/deshabilitar el input del jugador en todas las celdas.
 * @param {boolean} enabled
 */
function setEnabled(enabled) {
  _isEnabled = enabled;
  _cells.forEach(cell => {
    cell.classList.toggle('is-disabled', !enabled);
    cell.setAttribute('aria-disabled', String(!enabled));
  });
  setPlayerTurnPulse(enabled);
}

/**
 * Mostrar/ocultar las etiquetas numéricas de las celdas.
 * Usado en modo Melodía.
 * @param {boolean} show
 */
function setLabelsVisible(show) {
  _cells.forEach(cell => {
    cell.classList.toggle('show-label', show);
  });
}

/**
 * Ocultar el grid visualmente (modo Melodía, submodo solo-audio).
 * @param {boolean} hidden
 */
function setGridHidden(hidden) {
  if (_gridEl) {
    _gridEl.style.visibility = hidden ? 'hidden' : 'visible';
  }
}


/* ══════════════════════════════════════════════════════════
   UTILIDADES
   ══════════════════════════════════════════════════════════ */

/**
 * Leer los colores del modo desde las CSS variables computadas.
 * Esto garantiza que el grid siempre usa el color correcto
 * sin hardcodear nada en JS.
 */
function _readModeColors() {
  if (!_wrapperEl) return;
  const styles = getComputedStyle(_wrapperEl);
  _flashColor  = styles.getPropertyValue('--mode-accent').trim()
    || 'var(--accent-primary)';
  _flashGlow   = styles.getPropertyValue('--mode-glow').trim()
    || 'var(--glow-primary)';

  /* Propagar a las celdas existentes */
  _cells.forEach(cell => {
    cell.style.setProperty('--flash-color', _flashColor);
    cell.style.setProperty('--flash-glow',  _flashGlow);
  });
}

/**
 * Obtener el índice de celda de una posición (fila, columna).
 * @param {number} row - 0-based
 * @param {number} col - 0-based
 * @returns {number}
 */
function cellIndexAt(row, col) {
  return row * _gridSize + col;
}

/**
 * Obtener (fila, col) de un índice de celda.
 * @param {number} index
 * @returns {{ row, col }}
 */
function cellPositionOf(index) {
  return {
    row: Math.floor(index / _gridSize),
    col: index % _gridSize,
  };
}

/**
 * Acceso directo al elemento DOM de una celda.
 * @param {number} index
 * @returns {HTMLElement|undefined}
 */
function getCellElement(index) {
  return _cells[index];
}

/**
 * Número total de celdas en el grid actual.
 * @returns {number}
 */
function getCellCount() {
  return _gridSize * _gridSize;
}

/**
 * Sincronizar la velocidad de flash desde los ajustes.
 * @param {{ flashDuration, flashGap }} config
 */
function setFlashConfig(config) {
  if (config.flashDuration !== undefined) _flashDuration = config.flashDuration;
  if (config.flashGap      !== undefined) _flashGap      = config.flashGap;
}


/* ── Exportaciones ───────────────────────────────────────── */
export const Grid = {
  init,
  resize,
  destroy,

  /* Flash */
  flashCell,
  flashCellInput,
  flashCellError,
  flashAllError,

  /* Animaciones */
  animateGameOver,
  animateNewRecord,
  animatePulseRing,
  setPlayerTurnPulse,

  /* Control */
  setEnabled,
  setLabelsVisible,
  setGridHidden,
  setFlashConfig,

  /* Utilidades */
  cellIndexAt,
  cellPositionOf,
  getCellElement,
  getCellCount,
};

export default Grid;
