/* ============================================================
   js/game/engine.js — GRID App
   Núcleo del juego. State Machine explícita.

   Estados:
     IDLE → STARTING → COUNTDOWN → SHOWING → WAITING
          → CHECKING → ROUND_SUCCESS → GAME_OVER

   El engine no conoce el DOM ni el audio directamente.
   Despacha eventos al State y llama a callbacks registrados
   por game-screen.js. Los modos extienden el engine mediante
   hooks que se llaman en momentos específicos del ciclo.
   ============================================================ */

import State  from '../state.js';
import Synth  from '../audio/synth.js';
import Storage from '../data/storage.js';
import DB      from '../data/db.js';

/* ── Constantes de estado ────────────────────────────────── */
export const ENGINE_STATES = Object.freeze({
  IDLE:          'idle',
  STARTING:      'starting',
  COUNTDOWN:     'countdown',
  SHOWING:       'showing',
  WAITING:       'waiting',
  CHECKING:      'checking',
  ROUND_SUCCESS: 'round_success',
  GAME_OVER:     'game_over',
});

/* ── Velocidades de flash en ms según ajuste del usuario ─── */
const FLASH_DURATIONS = {
  slow:    700,
  normal:  500,
  fast:    320,
  extreme: 180,
};

const FLASH_GAP = {
  slow:    300,
  normal:  200,
  fast:    130,
  extreme:  70,
};

/* ── Puntuación base por ronda ───────────────────────────── */
/* score = BASE_SCORE * round * combo_multiplier
   El multiplicador de combo empieza en 1 y sube 0.1 por
   cada ronda consecutiva sin error, hasta 2.0 máximo.    */
const BASE_SCORE_PER_ROUND = 100;


/* ══════════════════════════════════════════════════════════
   ESTADO INTERNO DEL ENGINE
   ══════════════════════════════════════════════════════════ */

let _state         = ENGINE_STATES.IDLE;
let _sequence      = [];    // secuencia completa de índices de celda
let _inputIndex    = 0;     // posición del jugador en la secuencia actual
let _gridSize      = 3;     // N para grid N×N
let _lives         = 3;
let _score         = 0;
let _round         = 0;
let _combo         = 0;
let _maxCombo      = 0;
let _mode          = null;  // string del modo activo
let _modeConfig    = {};    // configuración del modo (hooks, vidas, etc.)
let _flashSpeed    = 'normal';
let _inputTimeout  = null;  // timer de timeout de input del jugador
let _showingTimer  = null;  // timer durante la secuencia
let _startedAt     = null;

/* Callbacks registrados por game-screen.js */
const _callbacks = {
  onStateChange:    null,   // (newState, prevState)
  onCellFlash:      null,   // (cellIndex, isPlayerTurn)
  onCellError:      null,   // (cellIndex)
  onRoundStart:     null,   // (round, sequence)
  onRoundSuccess:   null,   // (round, score)
  onGameOver:       null,   // ({ score, round, mode, isNewRecord })
  onScoreUpdate:    null,   // (score)
  onLivesUpdate:    null,   // (lives)
  onComboUpdate:    null,   // (combo)
  onModifierAdd:    null,   // (modifier)
  onModifierRemove: null,   // (modifierId)
  onGridResize:     null,   // (newSize)
  onCountdownTick:  null,   // (number: 3|2|1|0 = GO)
};


/* ══════════════════════════════════════════════════════════
   API PÚBLICA
   ══════════════════════════════════════════════════════════ */

/**
 * Iniciar una partida nueva.
 * @param {Object} config
 * @param {string} config.mode        - Identificador del modo
 * @param {Object} config.modeConfig  - Objeto del módulo de modo
 * @param {number} [config.gridSize]  - Tamaño inicial del grid
 * @param {number} [config.lives]     - Vidas iniciales (0 = infinitas en Zen)
 */
async function startGame(config) {
  if (_state !== ENGINE_STATES.IDLE) {
    reset();
  }

  _mode       = config.mode;
  _modeConfig = config.modeConfig ?? {};
  _gridSize   = config.gridSize  ?? _modeConfig.initialGridSize ?? 3;
  _lives      = config.lives     ?? _modeConfig.initialLives    ?? 3;
  _score      = 0;
  _round      = 0;
  _combo      = 0;
  _maxCombo   = 0;
  _sequence   = [];
  _startedAt  = Date.now();

  /* Leer la velocidad de flash de los ajustes actuales */
  _flashSpeed = State.getState('settings').flashSpeed ?? 'normal';

  /* Notificar al State global */
  State.dispatch('GAME_START', {
    mode:     _mode,
    gridSize: _gridSize,
    lives:    _lives,
  });

  _transition(ENGINE_STATES.STARTING);

  /* Hook onGameStart del modo */
  await _modeConfig.onGameStart?.(_engineAPI);

  /* Arrancar el countdown */
  _transition(ENGINE_STATES.COUNTDOWN);
  await _runCountdown();

  /* Primera ronda */
  _nextRound();
}

/**
 * Procesar un input del jugador (toque de celda).
 * Solo tiene efecto en estado WAITING.
 * @param {number} cellIndex
 */
function handleInput(cellIndex) {
  if (_state !== ENGINE_STATES.WAITING) return;
  /* El modo Online puede bloquear el input del HOST durante el turno del GUEST */
  if (_modeConfig.isHostBlocked?.(_engineAPI)) return;

  /* Cancelar el timeout de input — el jugador está respondiendo */
  _clearInputTimeout();

  _transition(ENGINE_STATES.CHECKING);

  const expected = _sequence[_inputIndex];

  if (cellIndex === expected) {
    _handleCorrectInput(cellIndex);
  } else {
    _handleWrongInput(cellIndex);
  }
}

/**
 * Procesar un input enviado por el GUEST en modo Online.
 * El HOST actúa como proxy: valida el input en su engine
 * y retransmite el resultado al GUEST via OnlineEngine.
 * @param {number} cellIndex
 */
function handleInputFromGuest(cellIndex) {
  /* Misma lógica que handleInput — el engine no distingue origen */
  handleInput(cellIndex);
}

/**
 * Registrar callbacks para eventos del engine.
 * game-screen.js los registra en su onMount.
 * @param {Object} callbacks
 */
function registerCallbacks(callbacks) {
  Object.assign(_callbacks, callbacks);
}

/**
 * Resetear el engine al estado IDLE.
 * Llamar antes de iniciar una nueva partida o al salir.
 */
function reset() {
  _clearInputTimeout();
  clearTimeout(_showingTimer);
  _state      = ENGINE_STATES.IDLE;
  _sequence   = [];
  _inputIndex = 0;
  _mode       = null;
  _modeConfig = {};
  State.dispatch('GAME_RESET');
}

/**
 * Pausar/reanudar el timer de input del jugador.
 * Llamar desde pause.js.
 */
function pause() {
  _clearInputTimeout();
}

function resume() {
  if (_state === ENGINE_STATES.WAITING) {
    _startInputTimeout();
  }
}

/**
 * Acceso de solo lectura al estado actual del engine.
 */
function getEngineState() {
  return {
    state:    _state,
    sequence: [..._sequence],
    round:    _round,
    score:    _score,
    lives:    _lives,
    combo:    _combo,
    maxCombo: _maxCombo,
    gridSize: _gridSize,
    mode:     _mode,
  };
}


/* ══════════════════════════════════════════════════════════
   CICLO DE JUEGO INTERNO
   ══════════════════════════════════════════════════════════ */

/**
 * Avanzar a la siguiente ronda.
 * Extiende la secuencia en 1 paso y muestra la secuencia completa.
 */
async function _nextRound() {
  _round++;
  _inputIndex = 0;

  /* Hook onRoundStart del modo — puede modificar la secuencia
     (modo Caos) o cambiar el tamaño del grid (modo Expansión) */
  await _modeConfig.onRoundStart?.(_engineAPI, _round);

  /* Añadir un nuevo elemento a la secuencia */
  const newCell = _generateNextCell();
  _sequence.push(newCell);

  State.dispatch('GAME_ROUND_ADVANCE');
  _callbacks.onRoundStart?.(_round, [..._sequence]);

  _transition(ENGINE_STATES.SHOWING);
  await _showSequence();
}

/**
 * Generar el siguiente índice de celda de la secuencia.
 * El modo puede sobreescribir esta lógica con onGenerateCell.
 */
function _generateNextCell() {
  if (_modeConfig.onGenerateCell) {
    return _modeConfig.onGenerateCell(_engineAPI);
  }
  /* Por defecto: celda aleatoria entre 0 y gridSize²-1 */
  return Math.floor(Math.random() * (_gridSize * _gridSize));
}

/**
 * Mostrar la secuencia completa al jugador, celda a celda.
 * Cada celda flashea durante flashDuration ms, con un gap entre ellas.
 */
async function _showSequence() {
  const flashDur = FLASH_DURATIONS[_flashSpeed] ?? 500;
  const gap      = FLASH_GAP[_flashSpeed]      ?? 200;

  /* El modo puede alterar la velocidad de flash (modo Caos, nivel alto) */
  const speedMult = _modeConfig.getFlashSpeedMultiplier?.(_engineAPI) ?? 1;
  const dur       = Math.max(80, Math.round(flashDur * speedMult));
  const g         = Math.max(50, Math.round(gap     * speedMult));

  for (let i = 0; i < _sequence.length; i++) {
    if (_state !== ENGINE_STATES.SHOWING) return; // abortado

    const cellIndex = _modeConfig.getCellForShow
      ? _modeConfig.getCellForShow(_engineAPI, i)
      : _sequence[i];

    /* Hook del modo: retransmitir flash al GUEST en modo Online */
    _modeConfig.onCellShow?.(_engineAPI, cellIndex);

    /* Flash visual */
    _callbacks.onCellFlash?.(cellIndex, false);

    /* Sonido */
    Synth.playCell(cellIndex, dur / 1000);

    /* Esperar la duración del flash */
    await _wait(dur);

    /* Gap entre celdas (excepto después de la última) */
    if (i < _sequence.length - 1) {
      await _wait(g);
    }
  }

  /* Pausa breve antes de pasar al turno del jugador */
  await _wait(300);

  if (_state !== ENGINE_STATES.SHOWING) return;

  _transition(ENGINE_STATES.WAITING);
  /* Hook del modo: notificar al GUEST que empieza el turno */
  _modeConfig.onPlayerTurnStart?.(_engineAPI);
  _startInputTimeout();
  _callbacks.onRoundStart?.(_round, [..._sequence]);
}

/**
 * Manejar input correcto del jugador.
 * @param {number} cellIndex
 */
async function _handleCorrectInput(cellIndex) {
  _callbacks.onCellFlash?.(cellIndex, true);
  Synth.playCellInput(cellIndex);

  _inputIndex++;

  /* ¿Completó la secuencia completa? */
  if (_inputIndex >= _sequence.length) {
    await _completeRound();
  } else {
    /* Más celdas por ingresar — volver a WAITING */
    _transition(ENGINE_STATES.WAITING);
    _startInputTimeout();
  }
}

/**
 * Manejar input incorrecto del jugador.
 * @param {number} cellIndex
 */
async function _handleWrongInput(cellIndex) {
  _callbacks.onCellError?.(cellIndex);
  Synth.playError();

  /* Hook onError del modo — Zen no descuenta vida */
  const loseLife = _modeConfig.onError?.(_engineAPI) ?? true;

  if (loseLife) {
    _lives = Math.max(0, _lives - 1);
    State.dispatch('GAME_LIFE_LOST');
    _callbacks.onLivesUpdate?.(_lives);
    _combo = 0;
    State.dispatch('GAME_COMBO_UPDATE', { combo: 0 });
    _callbacks.onComboUpdate?.(0);
  }

  await _wait(400);

  if (_lives <= 0 && _modeConfig.initialLives !== 0) {
    await _triggerGameOver();
  } else {
    /* Con vidas restantes: mostrar secuencia de nuevo */
    _transition(ENGINE_STATES.SHOWING);

    /* Hook onAfterError — Pesadilla puede resetear la secuencia */
    await _modeConfig.onAfterError?.(_engineAPI);

    await _showSequence();
  }
}

/**
 * Completar una ronda con éxito.
 */
async function _completeRound() {
  /* Calcular puntuación */
  const comboMult  = Math.min(2.0, 1.0 + _combo * 0.1);
  const roundScore = Math.round(BASE_SCORE_PER_ROUND * _round * comboMult);
  _score += roundScore;

  /* Actualizar combo */
  _combo++;
  _maxCombo = Math.max(_maxCombo, _combo);
  State.dispatch('GAME_SCORE_UPDATE',  { score: _score });
  State.dispatch('GAME_COMBO_UPDATE',  { combo: _combo });
  _callbacks.onScoreUpdate?.(_score);
  _callbacks.onComboUpdate?.(_combo);

  _transition(ENGINE_STATES.ROUND_SUCCESS);
  Synth.playRoundSuccess();
  _callbacks.onRoundSuccess?.(_round, roundScore);

  /* Hook onRoundComplete del modo */
  const shouldContinue = await _modeConfig.onRoundComplete?.(_engineAPI) ?? true;

  if (!shouldContinue) {
    await _triggerGameOver();
    return;
  }

  await _wait(600);

  /* Hook para verificar condición de victoria (modo Campaña) */
  const hasWon = _modeConfig.checkVictory?.(_engineAPI) ?? false;
  if (hasWon) {
    await _triggerGameOver(true);
    return;
  }

  _nextRound();
}

/**
 * Disparar el fin del juego.
 * @param {boolean} [isVictory=false] - true en modo Campaña completado
 */
async function _triggerGameOver(isVictory = false) {
  _transition(ENGINE_STATES.GAME_OVER);

  if (!isVictory) Synth.playGameOver();

  /* Calcular duración */
  const duration = _startedAt
    ? Math.round((Date.now() - _startedAt) / 1000)
    : 0;

  /* ¿Es nuevo récord? */
  const prevBest  = State.getState('profile').stats.bestScores[_mode] ?? 0;
  const isNewRecord = _score > prevBest;

  if (isNewRecord) {
    State.dispatch('PROFILE_BEST_SCORE_UPDATE', { mode: _mode, score: _score });
    await Storage.updateProfile({
      stats: {
        ...State.getState('profile').stats,
        bestScores: {
          ...State.getState('profile').stats.bestScores,
          [_mode]: _score,
        },
      },
    });
    Synth.playNewRecord();
  }

  /* Guardar en DB local */
  await DB.addScore({
    mode:       _mode,
    playerName: State.getState('profile').name,
    score:      _score,
    maxLevel:   _round,
    duration,
  });

  /* Guardar en Supabase (rankings globales) */
  _saveScoreToSupabase({
    mode: _mode,
    score: _score,
    maxLevel: _round,
    duration,
  }).catch(() => { /* silencioso si no hay red */ });

  await DB.addHistory({
    mode:     _mode,
    rounds:   _round,
    duration,
    result:   isVictory ? 'win' : 'loss',
  });

  /* Actualizar estadísticas del perfil */
  const profile = State.getState('profile');
  const updatedStats = {
    gamesPlayed:   profile.stats.gamesPlayed + 1,
    totalRounds:   profile.stats.totalRounds + _round,
    totalPlaytime: profile.stats.totalPlaytime + duration,
    gamesWon:      isNewRecord
      ? profile.stats.gamesWon + 1
      : profile.stats.gamesWon,
  };
  const updatedProfile = await Storage.updateProfile({ stats: updatedStats });
  State.dispatch('SET_PROFILE', updatedProfile);

  /* XP ganado: 10 XP por ronda + bonus por récord */
  const xpGained = _round * 10 + (isNewRecord ? 50 : 0) + Math.floor(_score / 100);
  await _awardXP(xpGained);

  State.dispatch('GAME_END');

  _callbacks.onGameOver?.({
    score:       _score,
    round:       _round,
    maxCombo:    _maxCombo,
    mode:        _mode,
    isNewRecord,
    isVictory,
    xpGained,
    duration,
  });
}

/**
 * Otorgar XP al jugador y manejar subida de nivel.
 * @param {number} xpToAdd
 */
async function _awardXP(xpToAdd) {
  const profile    = State.getState('profile');
  const prevXP     = profile.xp;
  const newXP      = prevXP + xpToAdd;
  const prevInfo   = State.getXPInfo(prevXP);
  const newInfo    = State.getXPInfo(newXP);

  State.dispatch('PROFILE_XP_ADD', {
    xpToAdd,
    newLevel: newInfo.level,
  });

  await Storage.updateProfile({ xp: newXP, level: newInfo.level });

  /* Si subió de nivel, emitir evento para que game-over lo muestre */
  if (newInfo.level > prevInfo.level) {
    State.dispatch('GAME_PHASE_CHANGE', { phase: 'levelup' });
    Synth.playLevelUp();
  }
}


/* ══════════════════════════════════════════════════════════
   COUNTDOWN 3-2-1-GO
   ══════════════════════════════════════════════════════════ */

async function _runCountdown() {
  for (let n = 3; n >= 0; n--) {
    _callbacks.onCountdownTick?.(n);
    if (n > 0) Synth.playCountdownTick();
    else       Synth.playCountdownGo();
    await _wait(n > 0 ? 800 : 600);
  }
}


/* ══════════════════════════════════════════════════════════
   TIMEOUT DE INPUT
   Si el jugador no toca ninguna celda en el tiempo límite,
   se cuenta como error. El límite aumenta con la ronda.
   ══════════════════════════════════════════════════════════ */

function _startInputTimeout() {
  _clearInputTimeout();

  /* Sin timeout en modo Zen */
  if (_modeConfig.noInputTimeout) return;

  /* Tiempo límite: 8s base, +0.5s por cada celda de la secuencia,
     reducido un 2% por ronda (más presión con el tiempo).
     El modo puede sobreescribir con getInputTimeout(). */
  const base    = _modeConfig.getInputTimeout
    ? _modeConfig.getInputTimeout(_engineAPI)
    : Math.max(3000, 8000 + _sequence.length * 500 - _round * 200);

  _inputTimeout = setTimeout(() => {
    if (_state !== ENGINE_STATES.WAITING) return;
    /* Timeout = fallo por la celda esperada */
    handleInput(-1);  // índice -1 nunca coincide
  }, base);
}

function _clearInputTimeout() {
  if (_inputTimeout) {
    clearTimeout(_inputTimeout);
    _inputTimeout = null;
  }
}


/* ══════════════════════════════════════════════════════════
   TRANSICIÓN DE ESTADO
   ══════════════════════════════════════════════════════════ */

/* Mapa de transiciones válidas.
   Si una transición no aparece aquí, es un bug en el engine. */
const VALID_TRANSITIONS = {
  [ENGINE_STATES.IDLE]:          [ENGINE_STATES.STARTING],
  [ENGINE_STATES.STARTING]:      [ENGINE_STATES.COUNTDOWN],
  [ENGINE_STATES.COUNTDOWN]:     [ENGINE_STATES.SHOWING],
  [ENGINE_STATES.SHOWING]:       [ENGINE_STATES.WAITING, ENGINE_STATES.GAME_OVER],
  [ENGINE_STATES.WAITING]:       [ENGINE_STATES.CHECKING],
  [ENGINE_STATES.CHECKING]:      [ENGINE_STATES.WAITING, ENGINE_STATES.ROUND_SUCCESS, ENGINE_STATES.SHOWING, ENGINE_STATES.GAME_OVER],
  [ENGINE_STATES.ROUND_SUCCESS]: [ENGINE_STATES.SHOWING, ENGINE_STATES.GAME_OVER],
  [ENGINE_STATES.GAME_OVER]:     [ENGINE_STATES.IDLE],
};

function _transition(nextState) {
  const valid = VALID_TRANSITIONS[_state];
  if (!valid?.includes(nextState)) {
    console.warn(`[Engine] Transición inválida: ${_state} → ${nextState}`);
    return;
  }

  const prev = _state;
  _state     = nextState;

  State.dispatch('GAME_PHASE_CHANGE', { phase: nextState });
  _callbacks.onStateChange?.(nextState, prev);
}


/* ══════════════════════════════════════════════════════════
   API INTERNA EXPUESTA A LOS MODOS (hooks)
   Los módulos de modo reciben este objeto como argumento
   en sus hooks. Les permite leer y modificar el engine
   sin acceder directamente a las variables privadas.
   ══════════════════════════════════════════════════════════ */

const _engineAPI = {
  /* Getters */
  get state()    { return _state; },
  get sequence() { return _sequence; },
  get round()    { return _round; },
  get score()    { return _score; },
  get lives()    { return _lives; },
  get combo()    { return _combo; },
  get gridSize() { return _gridSize; },
  get mode()     { return _mode; },

  /* Setters controlados */
  setGridSize(n) {
    if (n === _gridSize) return;
    _gridSize = n;
    State.dispatch('GAME_GRID_RESIZE', { gridSize: n });
    _callbacks.onGridResize?.(n);
  },

  setLives(n) {
    _lives = Math.max(0, n);
    State.dispatch('GAME_LIFE_LOST'); // reutilizamos para notificar
    _callbacks.onLivesUpdate?.(_lives);
  },

  addScore(points) {
    _score += points;
    State.dispatch('GAME_SCORE_UPDATE', { score: _score });
    _callbacks.onScoreUpdate?.(_score);
  },

  /* Modificadores de secuencia (modo Caos, Pesadilla) */
  shuffleSequence() {
    for (let i = _sequence.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [_sequence[i], _sequence[j]] = [_sequence[j], _sequence[i]];
    }
  },

  clearSequence() {
    _sequence = [];
  },

  /* Modificadores de UI (modo Caos) */
  addModifier(modifier) {
    State.dispatch('GAME_MODIFIER_ADD', { modifier });
    _callbacks.onModifierAdd?.(modifier);
  },

  removeModifier(id) {
    State.dispatch('GAME_MODIFIER_REMOVE', { id });
    _callbacks.onModifierRemove?.(id);
  },

  /* Forzar game over desde un modo (Contrarreloj agotado) */
  triggerGameOver() {
    if (_state !== ENGINE_STATES.GAME_OVER) {
      _clearInputTimeout();
      _triggerGameOver(false);
    }
  },

  /* Acceso a utilidades */
  wait: _wait,
};


/* ── Utilidad: espera async ──────────────────────────────── */
function _wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}


/* ── Guardar score en Supabase (global leaderboard) ──────── */
async function _saveScoreToSupabase({ mode, score, maxLevel, duration }) {
  try {
    const { getSupabase } = await import('../data/supabase.js');
    const sb = await getSupabase();
    const profile = State.getState('profile');
    if (!profile?.id) return;  // sin sesión, no guardar

    await sb.from('scores').insert({
      user_id:    profile.id,
      username:   profile.name,
      avatar_color: profile.avatarColor ?? '#5b5bff',
      mode,
      score,
      max_level:  maxLevel,
      duration,
    });
  } catch (err) {
    console.warn('[Engine] Supabase score save failed:', err.message);
  }
}


/* ── Exportaciones ───────────────────────────────────────── */
export const Engine = {
  startGame,
  handleInput,
  registerCallbacks,
  reset,
  pause,
  resume,
  getEngineState,
  ENGINE_STATES,
};

export default Engine;
