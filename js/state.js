/* ============================================================
   js/state.js — GRID App
   Store global con patrón Observable.

   Principio: un único árbol de estado inmutable.
   Nadie modifica _state directamente. Todo cambio pasa por
   dispatch(action, payload), que produce un estado nuevo
   y notifica solo a los suscriptores del slice afectado.

   Esto hace el flujo de datos unidireccional y predecible:
   UI → dispatch → reducer → notify → UI actualiza.
   ============================================================ */

/* ── Estado inicial ──────────────────────────────────────── */
/* Representa la aplicación recién instalada, sin datos.
   storage.js sobreescribe los slices de perfil y ajustes
   al inicializar, antes de montar ninguna pantalla.        */
const _initialState = {

  /* Perfil del jugador activo */
  profile: {
    name:      'Jugador',
    avatar:    '🟣',
    xp:        0,
    level:     1,
    createdAt: null,
    stats: {
      gamesPlayed:   0,
      gamesWon:      0,
      totalRounds:   0,
      bestStreak:    0,
      totalPlaytime: 0,
      accuracyRate:  0,
      bestScores: {
        classic2:    0,
        classic3:    0,
        expansion:   0,
        chaos:       0,
        nightmare:   0,
        timeattack:  0,
        melody:      0,
      },
    },
  },

  /* Ajustes de la app */
  settings: {
    volume:        0.8,
    sfxVolume:     0.8,
    ambientVolume: 0.4,
    instrument:    'piano',
    theme:         'dark',
    flashSpeed:    'normal',
    vibration:     true,
    language:      'es',
    reducedMotion: false,
  },

  /* Progreso de campaña */
  campaign: {
    unlockedLevel: 1,
    stars:         new Array(30).fill(0),
    worldProgress: { world1: false, world2: false, world3: false, world4: false },
  },

  /* Logros desbloqueados */
  achievements: {
    unlocked: [],   // [{ id, unlockedAt }]
  },

  /* Estado de la partida en curso.
     El engine actualiza este slice en tiempo real. */
  game: {
    isActive:     false,
    mode:         null,      // string: 'classic3', 'chaos', etc.
    phase:        'idle',    // 'idle' | 'countdown' | 'showing' | 'input' | 'checking' | 'gameover'
    round:        0,
    score:        0,
    lives:        3,
    combo:        0,
    maxCombo:     0,
    startedAt:    null,
    modifiers:    [],        // mods activos en modo Caos
    gridSize:     3,         // N para un grid N×N
  },

  /* Estado de la UI (pantalla activa, etc.)
     Solo lo usa el router; el resto del código no lo lee. */
  ui: {
    currentScreen: null,
    screenStack:   [],
  },
};

/* ── Store interno ───────────────────────────────────────── */
/* Se clona en profundidad al inicializar para que las
   mutaciones accidentales del exterior no corrompan el estado. */
let _state = structuredClone(_initialState);

/* Mapa de suscriptores: slice → Set de callbacks */
const _subscribers = new Map();

/* Cola de acciones pendientes cuando un dispatch se llama
   desde dentro de un notificador (evita recursión). */
let _isDispatching = false;
const _queue       = [];


/* ══════════════════════════════════════════════════════════
   API PÚBLICA
   ══════════════════════════════════════════════════════════ */

/**
 * Suscribirse a cambios de un slice del estado.
 *
 * @param {string}   slice    - Clave de primer nivel del estado.
 *                              Usar '*' para suscribirse a cualquier cambio.
 * @param {Function} callback - Recibe (newSliceValue, prevSliceValue, action).
 * @returns {Function}         Función de desuscripción.
 *
 * Uso:
 *   const unsub = State.subscribe('game', (game) => updateHUD(game));
 *   // Cuando ya no se necesite:
 *   unsub();
 */
function subscribe(slice, callback) {
  if (!_subscribers.has(slice)) {
    _subscribers.set(slice, new Set());
  }
  _subscribers.get(slice).add(callback);

  /* Devuelve la función de cleanup — el patrón es el mismo
     que useEffect de React, familiar para cualquier dev. */
  return () => {
    _subscribers.get(slice)?.delete(callback);
  };
}

/**
 * Despachar una acción para modificar el estado.
 *
 * @param {string} action  - Identificador de la acción (SCREAMING_SNAKE_CASE).
 * @param {*}      payload - Datos necesarios para el reducer.
 *
 * Uso:
 *   State.dispatch('GAME_SCORE_UPDATE', { score: 240 });
 */
function dispatch(action, payload) {
  /* Si ya estamos en medio de un dispatch (callback que despacha),
     encolar en lugar de ejecutar recursivamente. */
  if (_isDispatching) {
    _queue.push({ action, payload });
    return;
  }

  _isDispatching = true;

  try {
    const prevState = _state;
    const nextState = _reduce(_state, action, payload);

    /* Si el reducer no cambió nada, no notificar */
    if (nextState === prevState) {
      _isDispatching = false;
      return;
    }

    _state = nextState;

    /* Notificar solo a los suscriptores de los slices modificados */
    _notifyChanged(prevState, nextState, action);

  } finally {
    _isDispatching = false;

    /* Procesar la cola de acciones pendientes */
    if (_queue.length > 0) {
      const next = _queue.shift();
      dispatch(next.action, next.payload);
    }
  }
}

/**
 * Leer el estado actual (o un slice de él).
 * Solo lectura: nunca mutar el objeto devuelto.
 *
 * @param {string} [slice] - Si se omite, devuelve el estado completo.
 * @returns {*}
 */
function getState(slice) {
  return slice ? _state[slice] : _state;
}

/**
 * Reemplazar un slice completo del estado.
 * Útil para la carga inicial desde storage.js.
 * No pasa por el reducer: setea directamente y notifica.
 *
 * @param {string} slice
 * @param {*}      value
 */
function setSlice(slice, value) {
  dispatch(`SET_${slice.toUpperCase()}`, value);
}


/* ══════════════════════════════════════════════════════════
   REDUCER
   Función pura: (state, action, payload) → newState.
   Nunca muta _state; siempre produce un objeto nuevo.
   ══════════════════════════════════════════════════════════ */
function _reduce(state, action, payload) {
  switch (action) {

    /* ── Inicialización de slices desde storage ──────────── */
    case 'SET_PROFILE':
      return { ...state, profile: { ...state.profile, ...payload } };

    case 'SET_SETTINGS':
      return { ...state, settings: { ...state.settings, ...payload } };

    case 'SET_CAMPAIGN':
      return { ...state, campaign: { ...state.campaign, ...payload } };

    case 'SET_ACHIEVEMENTS':
      return { ...state, achievements: payload };

    /* ── Perfil ───────────────────────────────────────────── */
    case 'PROFILE_UPDATE':
      return {
        ...state,
        profile: { ...state.profile, ...payload },
      };

    case 'PROFILE_XP_ADD': {
      const { xpToAdd, newLevel, newTitle } = payload;
      return {
        ...state,
        profile: {
          ...state.profile,
          xp:    state.profile.xp + xpToAdd,
          level: newLevel ?? state.profile.level,
        },
      };
    }

    case 'PROFILE_STATS_UPDATE':
      return {
        ...state,
        profile: {
          ...state.profile,
          stats: { ...state.profile.stats, ...payload },
        },
      };

    case 'PROFILE_BEST_SCORE_UPDATE': {
      const { mode, score } = payload;
      const current = state.profile.stats.bestScores[mode] ?? 0;
      if (score <= current) return state;   // no es nuevo récord
      return {
        ...state,
        profile: {
          ...state.profile,
          stats: {
            ...state.profile.stats,
            bestScores: {
              ...state.profile.stats.bestScores,
              [mode]: score,
            },
          },
        },
      };
    }

    /* ── Ajustes ──────────────────────────────────────────── */
    case 'SETTINGS_UPDATE':
      return {
        ...state,
        settings: { ...state.settings, ...payload },
      };

    /* ── Campaña ──────────────────────────────────────────── */
    case 'CAMPAIGN_UNLOCK_LEVEL': {
      const { level } = payload;
      const current   = state.campaign.unlockedLevel;
      if (level <= current) return state;
      return {
        ...state,
        campaign: { ...state.campaign, unlockedLevel: level },
      };
    }

    case 'CAMPAIGN_SET_STARS': {
      const { levelIndex, stars } = payload;
      const prevStars = state.campaign.stars[levelIndex];
      if (stars <= prevStars) return state;  // no pierde estrellas
      const newStars = [...state.campaign.stars];
      newStars[levelIndex] = stars;
      return {
        ...state,
        campaign: { ...state.campaign, stars: newStars },
      };
    }

    /* ── Logros ───────────────────────────────────────────── */
    case 'ACHIEVEMENT_UNLOCK': {
      const { id } = payload;
      const already = state.achievements.unlocked.some(a => a.id === id);
      if (already) return state;
      return {
        ...state,
        achievements: {
          unlocked: [
            ...state.achievements.unlocked,
            { id, unlockedAt: new Date().toISOString() },
          ],
        },
      };
    }

    /* ── Juego — ciclo de vida ────────────────────────────── */
    case 'GAME_START':
      return {
        ...state,
        game: {
          ...state.game,
          isActive:  true,
          mode:      payload.mode,
          gridSize:  payload.gridSize ?? 3,
          phase:     'countdown',
          round:     0,
          score:     0,
          lives:     payload.lives ?? 3,
          combo:     0,
          maxCombo:  0,
          startedAt: Date.now(),
          modifiers: [],
        },
      };

    case 'GAME_PHASE_CHANGE':
      return {
        ...state,
        game: { ...state.game, phase: payload.phase },
      };

    case 'GAME_ROUND_ADVANCE':
      return {
        ...state,
        game: {
          ...state.game,
          round: state.game.round + 1,
          phase: 'showing',
        },
      };

    case 'GAME_SCORE_UPDATE':
      return {
        ...state,
        game: { ...state.game, score: payload.score },
      };

    case 'GAME_LIFE_LOST': {
      const newLives = Math.max(0, state.game.lives - 1);
      return {
        ...state,
        game: {
          ...state.game,
          lives: newLives,
          combo: 0,   // el error rompe el combo
        },
      };
    }

    case 'GAME_COMBO_UPDATE': {
      const newCombo = payload.combo;
      return {
        ...state,
        game: {
          ...state.game,
          combo:    newCombo,
          maxCombo: Math.max(state.game.maxCombo, newCombo),
        },
      };
    }

    case 'GAME_MODIFIER_ADD':
      return {
        ...state,
        game: {
          ...state.game,
          modifiers: [...state.game.modifiers, payload.modifier],
        },
      };

    case 'GAME_MODIFIER_REMOVE':
      return {
        ...state,
        game: {
          ...state.game,
          modifiers: state.game.modifiers.filter(m => m.id !== payload.id),
        },
      };

    case 'GAME_GRID_RESIZE':
      return {
        ...state,
        game: { ...state.game, gridSize: payload.gridSize },
      };

    case 'GAME_END':
      return {
        ...state,
        game: { ...state.game, isActive: false, phase: 'gameover' },
      };

    case 'GAME_RESET':
      return {
        ...state,
        game: { ..._initialState.game },
      };

    /* ── UI ───────────────────────────────────────────────── */
    case 'UI_SCREEN_PUSH':
      return {
        ...state,
        ui: {
          currentScreen: payload.screen,
          screenStack:   [...state.ui.screenStack, payload.screen],
        },
      };

    case 'UI_SCREEN_POP': {
      const newStack = state.ui.screenStack.slice(0, -1);
      return {
        ...state,
        ui: {
          currentScreen: newStack[newStack.length - 1] ?? null,
          screenStack:   newStack,
        },
      };
    }

    case 'UI_SCREEN_REPLACE': {
      const stack = state.ui.screenStack;
      return {
        ...state,
        ui: {
          currentScreen: payload.screen,
          screenStack:   [...stack.slice(0, -1), payload.screen],
        },
      };
    }

    default:
      /* Acción desconocida: devolver estado sin cambios.
         En desarrollo esto ayuda a detectar typos en action names. */
      if (false) { // dev warnings disabled in production
        console.warn(`[State] Acción desconocida: "${action}"`);
      }
      return state;
  }
}


/* ── Notificación de cambios ──────────────────────────────── */
function _notifyChanged(prevState, nextState, action) {
  const changedSlices = [];

  /* Detectar qué slices cambiaron por referencia */
  for (const key of Object.keys(nextState)) {
    if (nextState[key] !== prevState[key]) {
      changedSlices.push(key);
    }
  }

  /* Notificar suscriptores específicos */
  for (const slice of changedSlices) {
    const callbacks = _subscribers.get(slice);
    if (callbacks) {
      for (const cb of callbacks) {
        try {
          cb(nextState[slice], prevState[slice], action);
        } catch (err) {
          console.error(`[State] Error en suscriptor de "${slice}":`, err);
        }
      }
    }
  }

  /* Notificar suscriptores globales '*' */
  const globalCallbacks = _subscribers.get('*');
  if (globalCallbacks && changedSlices.length > 0) {
    for (const cb of globalCallbacks) {
      try {
        cb(nextState, prevState, action);
      } catch (err) {
        console.error('[State] Error en suscriptor global:', err);
      }
    }
  }
}


/* ── Utilidad: nivel desde XP ────────────────────────────── */
/* Exportada para que tanto el engine como la UI puedan
   calcular el nivel sin reimplementar la fórmula.          */

/* Tabla de XP acumulado por nivel (1–50).
   La curva es progresiva: los primeros niveles son rápidos,
   los últimos requieren mucho más tiempo.
   Fórmula: XP_nivel = base * (nivel ^ 1.8) redondeado a 50.  */
const _XP_TABLE = (() => {
  const base  = 100;
  const table = [0];   // índice 0 = no usado, nivel 1 comienza en 0 XP acumulado

  for (let lvl = 1; lvl <= 50; lvl++) {
    const xpForThisLevel = Math.round((base * Math.pow(lvl, 1.8)) / 50) * 50;
    table.push(table[lvl - 1] + xpForThisLevel);
  }
  return table;
})();

/**
 * Devuelve el nivel (1–50) correspondiente a la XP total acumulada.
 * @param {number} totalXP
 * @returns {number} nivel
 */
function getLevelFromXP(totalXP) {
  for (let lvl = 50; lvl >= 1; lvl--) {
    if (totalXP >= _XP_TABLE[lvl - 1]) return lvl;
  }
  return 1;
}

/**
 * Devuelve el XP necesario para el siguiente nivel
 * y el progreso dentro del nivel actual (0–1).
 * @param {number} totalXP
 * @returns {{ level, xpInLevel, xpForNextLevel, progress, title }}
 */
function getXPInfo(totalXP) {
  const level       = getLevelFromXP(totalXP);
  const xpStart     = _XP_TABLE[level - 1];
  const xpEnd       = _XP_TABLE[level] ?? xpStart; // nivel 50: no hay siguiente
  const xpInLevel   = totalXP - xpStart;
  const xpForLevel  = xpEnd - xpStart;
  const progress    = level === 50 ? 1 : xpInLevel / xpForLevel;

  return {
    level,
    xpInLevel,
    xpForNextLevel: xpForLevel - xpInLevel,
    progress: Math.min(1, Math.max(0, progress)),
    title: LEVEL_TITLES[level] ?? 'Grid Master',
  };
}

/* Títulos de nivel — la identidad del jugador en el juego */
const LEVEL_TITLES = {
   1: 'Aprendiz',
   2: 'Iniciado',
   3: 'Observador',
   4: 'Explorador',
   5: 'Despertado',
   6: 'Agudo',
   7: 'Certero',
   8: 'Alerta',
   9: 'Perspicaz',
  10: 'Enfocado',
  11: 'Preciso',
  12: 'Veloz',
  13: 'Tenaz',
  14: 'Calculador',
  15: 'Analítico',
  16: 'Concentrado',
  17: 'Metódico',
  18: 'Estratega',
  19: 'Implacable',
  20: 'Experto',
  21: 'Brillante',
  22: 'Agudísimo',
  23: 'Infalible',
  24: 'Maestro',
  25: 'Virtuoso',
  26: 'Prodigio',
  27: 'Elite',
  28: 'Leyenda',
  29: 'Supremo',
  30: 'Trascendente',
  31: 'Visionario',
  32: 'Oráculo',
  33: 'Fenómeno',
  34: 'Arcano',
  35: 'Místico',
  36: 'Singular',
  37: 'Excepcional',
  38: 'Sobrehumano',
  39: 'Absoluto',
  40: 'Trascendido',
  41: 'Iluminado',
  42: 'Eterno',
  43: 'Infinito',
  44: 'Dimensional',
  45: 'Cósmico',
  46: 'Omnisciente',
  47: 'Primordial',
  48: 'Supremo',
  49: 'Ascendido',
  50: 'Grid Master',
};

/* ── Exportaciones ───────────────────────────────────────── */
export const State = {
  subscribe,
  dispatch,
  getState,
  setSlice,
  getLevelFromXP,
  getXPInfo,
  LEVEL_TITLES,
  XP_TABLE: _XP_TABLE,
};

export default State;
