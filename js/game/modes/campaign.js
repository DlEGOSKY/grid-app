/* ============================================================
   js/game/modes/campaign.js
   Modo Campaña: 30 niveles diseñados a mano en 4 mundos.
   Cada nivel tiene un objetivo de ronda mínima para ganar
   1, 2 o 3 estrellas. Los niveles introducen mecánicas
   graduales para que la campaña sea un tutorial extendido.
   ============================================================ */

import State   from '../../state.js';
import Storage from '../../data/storage.js';

/* ── Definición de los 30 niveles ─────────────────────────
   Cada nivel:
     id:          0-based
     name:        nombre del nivel
     world:       1–4
     gridSize:    tamaño del grid
     lives:       vidas disponibles
     flashSpeed:  'slow'|'normal'|'fast'|'extreme'
     targetRounds: [bronze, silver, gold] — rondas para 1, 2 y 3 estrellas
     maxRounds:    rondas para ganar (null = sin límite, sobrevive)
     modifiers:   array de ids de modificadores fijos (para introducirlos)
   ──────────────────────────────────────────────────────── */
export const CAMPAIGN_LEVELS = [
  /* ═══ MUNDO 1: Despertar (2×2, introducción) ════════════ */
  { id:0,  name:'Primer Paso',   world:1, gridSize:2, lives:5, flashSpeed:'slow',   targetRounds:[3,5,7],   maxRounds:null },
  { id:1,  name:'Dos Celdas',    world:1, gridSize:2, lives:5, flashSpeed:'slow',   targetRounds:[5,7,9],   maxRounds:null },
  { id:2,  name:'Cuatro Puntos', world:1, gridSize:2, lives:4, flashSpeed:'slow',   targetRounds:[6,9,12],  maxRounds:null },
  { id:3,  name:'En Cadena',     world:1, gridSize:2, lives:4, flashSpeed:'normal', targetRounds:[7,10,13], maxRounds:null },
  { id:4,  name:'Sin Red',       world:1, gridSize:2, lives:3, flashSpeed:'normal', targetRounds:[8,11,15], maxRounds:null },
  { id:5,  name:'Último Umbral', world:1, gridSize:2, lives:2, flashSpeed:'normal', targetRounds:[10,13,17],maxRounds:null },
  { id:6,  name:'Maestro 2×2',   world:1, gridSize:2, lives:1, flashSpeed:'fast',   targetRounds:[10,14,18],maxRounds:null },

  /* ═══ MUNDO 2: Expansión (3×3, mecánicas nuevas) ════════ */
  { id:7,  name:'Nueva Cuadrícula',world:2, gridSize:3, lives:5, flashSpeed:'slow',  targetRounds:[4,6,9],   maxRounds:null },
  { id:8,  name:'Nueve Celdas',  world:2, gridSize:3, lives:4, flashSpeed:'slow',   targetRounds:[5,8,11],  maxRounds:null },
  { id:9,  name:'Orden y Caos',  world:2, gridSize:3, lives:4, flashSpeed:'normal', targetRounds:[6,9,13],  maxRounds:null },
  { id:10, name:'Velocidad',     world:2, gridSize:3, lives:3, flashSpeed:'fast',   targetRounds:[6,9,13],  maxRounds:null },
  { id:11, name:'Presión',       world:2, gridSize:3, lives:3, flashSpeed:'fast',   targetRounds:[7,10,14], maxRounds:null },
  { id:12, name:'Sin Margen',    world:2, gridSize:3, lives:2, flashSpeed:'fast',   targetRounds:[8,11,15], maxRounds:null },
  { id:13, name:'El Abismo',     world:2, gridSize:3, lives:1, flashSpeed:'fast',   targetRounds:[9,12,16], maxRounds:null },
  { id:14, name:'Maestro 3×3',   world:2, gridSize:3, lives:3, flashSpeed:'extreme',targetRounds:[10,14,18],maxRounds:null },

  /* ═══ MUNDO 3: Tormenta (4×4, alta dificultad) ══════════ */
  { id:15, name:'Cuatro por Cuatro',world:3, gridSize:4, lives:4, flashSpeed:'normal',targetRounds:[4,6,9],  maxRounds:null },
  { id:16, name:'Dieciséis',     world:3, gridSize:4, lives:4, flashSpeed:'normal', targetRounds:[5,8,11],  maxRounds:null },
  { id:17, name:'Confusión',     world:3, gridSize:4, lives:3, flashSpeed:'fast',   targetRounds:[6,9,12],  maxRounds:null },
  { id:18, name:'Caos Puro',     world:3, gridSize:4, lives:3, flashSpeed:'fast',   targetRounds:[7,10,13], maxRounds:null },
  { id:19, name:'Sin Respiro',   world:3, gridSize:4, lives:2, flashSpeed:'fast',   targetRounds:[7,10,14], maxRounds:null },
  { id:20, name:'Torbellino',    world:3, gridSize:4, lives:2, flashSpeed:'extreme',targetRounds:[8,11,15], maxRounds:null },
  { id:21, name:'Infierno 4×4',  world:3, gridSize:4, lives:1, flashSpeed:'extreme',targetRounds:[8,12,16], maxRounds:null },
  { id:22, name:'Maestro 4×4',   world:3, gridSize:4, lives:3, flashSpeed:'extreme',targetRounds:[10,14,18],maxRounds:null },

  /* ═══ MUNDO 4: El Abismo (5×5, máxima dificultad) ═══════ */
  { id:23, name:'Veinticinco',   world:4, gridSize:5, lives:5, flashSpeed:'normal', targetRounds:[3,5,8],   maxRounds:null },
  { id:24, name:'La Grid Entera',world:4, gridSize:5, lives:4, flashSpeed:'normal', targetRounds:[4,6,9],   maxRounds:null },
  { id:25, name:'Memoria Total', world:4, gridSize:5, lives:3, flashSpeed:'fast',   targetRounds:[5,8,11],  maxRounds:null },
  { id:26, name:'Sin Piedad',    world:4, gridSize:5, lives:2, flashSpeed:'fast',   targetRounds:[6,9,13],  maxRounds:null },
  { id:27, name:'La Prueba',     world:4, gridSize:5, lives:2, flashSpeed:'extreme',targetRounds:[7,10,14], maxRounds:null },
  { id:28, name:'El Desafío',    world:4, gridSize:5, lives:1, flashSpeed:'extreme',targetRounds:[8,11,15], maxRounds:null },
  { id:29, name:'Grid Master',   world:4, gridSize:5, lives:1, flashSpeed:'extreme',targetRounds:[10,15,20],maxRounds:null },
];

/* ── Estado interno del modo ─────────────────────────────── */
let _levelIndex   = 0;
let _levelData    = null;
let _onVictory    = null;  // callback para mostrar resultado en game-screen

export const CampaignConfig = {
  id: 'campaign',

  /* Se configura antes de startGame */
  setup({ levelIndex, onVictory }) {
    _levelIndex = levelIndex;
    _levelData  = CAMPAIGN_LEVELS[levelIndex];
    _onVictory  = onVictory ?? null;

    if (!_levelData) {
      console.error('[Campaign] Nivel no encontrado:', levelIndex);
    }
  },

  get initialGridSize() { return _levelData?.gridSize ?? 3; },
  get initialLives()    { return _levelData?.lives    ?? 3; },
  noInputTimeout: false,

  onGameStart(engine) {
    /* Ajustar flash speed para este nivel */
    engine._campaignFlashSpeed = _levelData?.flashSpeed ?? 'normal';
  },

  onRoundStart: null,

  async onRoundComplete(engine) {
    /* Verificar si ya alcanzó el máximo de rondas del nivel */
    if (_levelData?.maxRounds && engine.round >= _levelData.maxRounds) {
      return false; // señal al engine de que debe terminar
    }
    return true;
  },

  onGenerateCell: null,
  onError:        null,
  onAfterError:   null,

  /* Condición de victoria: alcanzar la ronda mínima para 1 estrella */
  checkVictory(engine) {
    if (!_levelData) return false;
    return engine.round >= _levelData.targetRounds[0];
  },

  getFlashSpeedMultiplier(engine) {
    const speeds = { slow: 1.6, normal: 1.0, fast: 0.6, extreme: 0.35 };
    return speeds[engine._campaignFlashSpeed ?? 'normal'] ?? 1;
  },

  getInputTimeout: null,

  /* Calcular estrellas obtenidas según rondas completadas */
  calculateStars(roundsCompleted) {
    if (!_levelData) return 0;
    const [bronze, silver, gold] = _levelData.targetRounds;
    if (roundsCompleted >= gold)   return 3;
    if (roundsCompleted >= silver) return 2;
    if (roundsCompleted >= bronze) return 1;
    return 0;
  },

  /* Guardar resultado y desbloquear siguiente nivel */
  async saveResult(roundsCompleted) {
    const stars = CampaignConfig.calculateStars(roundsCompleted);
    if (stars > 0) {
      const updated = await Storage.setLevelStars(_levelIndex, stars);
      State.dispatch('SET_CAMPAIGN', updated);
    }
    return stars;
  },

  getLevelData()  { return _levelData; },
  getLevelIndex() { return _levelIndex; },
};
