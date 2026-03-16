/* ============================================================
   js/game/modes/melody.js
   Modo Melodía: el jugador memoriza secuencias por sonido.
   Tres submodos que se desbloquean progresivamente:

   1. AUDIO+VISUAL  — celdas flashean Y suenan (fácil, intro)
   2. SOLO AUDIO    — celdas solo suenan, sin flash visual
   3. SOLO VISUAL   — celdas flashean sin sonido (el más difícil)

   Los submodos se alternan según la ronda actual:
   Rondas 1–4: Audio+Visual | 5–9: Solo Audio | 10+: intercalados
   ============================================================ */

export const MELODY_SUBMODES = {
  AV:     'audio_visual',
  AUDIO:  'audio_only',
  VISUAL: 'visual_only',
};

let _currentSubmode   = MELODY_SUBMODES.AV;
let _submodeCallback  = null;  // game-screen.js registra para actualizar el HUD

export const MelodyConfig = {
  id:              'melody',
  initialGridSize: 3,
  initialLives:    3,
  noInputTimeout:  false,

  setOnSubmodeChange(cb) { _submodeCallback = cb; },

  onGameStart(engine) {
    _currentSubmode = MELODY_SUBMODES.AV;
    _submodeCallback?.(_currentSubmode);
  },

  onRoundStart(engine, round) {
    const prev = _currentSubmode;

    if (round <= 4) {
      _currentSubmode = MELODY_SUBMODES.AV;
    } else if (round <= 9) {
      _currentSubmode = MELODY_SUBMODES.AUDIO;
    } else {
      /* Alternancia: AV en pares, Audio en impares, Visual cada 5 rondas */
      if (round % 5 === 0) {
        _currentSubmode = MELODY_SUBMODES.VISUAL;
      } else if (round % 2 === 0) {
        _currentSubmode = MELODY_SUBMODES.AV;
      } else {
        _currentSubmode = MELODY_SUBMODES.AUDIO;
      }
    }

    if (_currentSubmode !== prev) {
      _submodeCallback?.(_currentSubmode);
    }
  },

  onRoundComplete: null,
  onGenerateCell:  null,

  /* En SOLO VISUAL: las notas no suenan durante la secuencia.
     El engine usa este hook si está definido para decidir
     si reproducir sonido al flashear cada celda.
     Retorna false = no reproducir sonido.                    */
  shouldPlaySoundOnShow(_engine) {
    return _currentSubmode !== MELODY_SUBMODES.VISUAL;
  },

  /* En SOLO AUDIO: el grid no flashea visualmente.
     Retorna false = no hacer flash visual.                   */
  shouldFlashOnShow(_engine) {
    return _currentSubmode !== MELODY_SUBMODES.AUDIO;
  },

  onError:      null,
  onAfterError: null,
  checkVictory: null,

  getFlashSpeedMultiplier(engine) {
    /* Melodía mantiene un ritmo más musical — sin aceleración extrema */
    return Math.max(0.7, 1 - engine.round * 0.01);
  },

  /* Timeout más generoso — el jugador escucha, no solo ve */
  getInputTimeout(engine) {
    return Math.max(5000, 10000 + engine.sequence.length * 400);
  },

  /* Acceso al submodo actual para game-screen.js */
  getCurrentSubmode() { return _currentSubmode; },
};
