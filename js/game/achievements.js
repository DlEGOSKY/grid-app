/* ============================================================
   js/game/achievements.js — GRID App
   Motor de logros: define los 30 logros y los evalúa
   escuchando el State global pasivamente.

   Los logros se verifican al final de cada partida (en
   GAME_END) y también en eventos específicos (nivel, etc.)
   Sin polling: solo reacciona a cambios de State.
   ============================================================ */

import State   from '../state.js';
import Storage from '../data/storage.js';
import Synth   from '../audio/synth.js';

/* ── Definición de los 30 logros ─────────────────────────── */
export const ACHIEVEMENTS = [
  /* ── Primeros pasos ────────────────────────────────────── */
  {
    id:    'first_game',
    name:  'Primera Partida',
    desc:  'Juega tu primera partida',
    icon:  '🎮',
    check: (profile, game) => profile.stats.gamesPlayed >= 1,
  },
  {
    id:    'first_win',
    name:  'Primera Victoria',
    desc:  'Supera la ronda 5 en cualquier modo',
    icon:  '🏆',
    check: (profile, game) =>
      game?.round >= 5 && game?.phase === 'gameover',
  },
  {
    id:    'ten_games',
    name:  'Veterano',
    desc:  'Juega 10 partidas',
    icon:  '🎯',
    check: (profile) => profile.stats.gamesPlayed >= 10,
  },
  {
    id:    'fifty_games',
    name:  'Dedicado',
    desc:  'Juega 50 partidas',
    icon:  '💪',
    check: (profile) => profile.stats.gamesPlayed >= 50,
  },

  /* ── Rendimiento ───────────────────────────────────────── */
  {
    id:    'round_10',
    name:  'Décima Ronda',
    desc:  'Llega a la ronda 10 en cualquier modo',
    icon:  '🔟',
    check: (profile, game) => game?.round >= 10,
  },
  {
    id:    'round_20',
    name:  'Veinte Rondas',
    desc:  'Llega a la ronda 20 en cualquier modo',
    icon:  '💫',
    check: (profile, game) => game?.round >= 20,
  },
  {
    id:    'round_30',
    name:  'Treinta Rondas',
    desc:  'Llega a la ronda 30 en cualquier modo',
    icon:  '🌟',
    check: (profile, game) => game?.round >= 30,
  },
  {
    id:    'score_1000',
    name:  'Puntuador',
    desc:  'Alcanza 1.000 puntos en una partida',
    icon:  '💯',
    check: (profile, game) => game?.score >= 1000,
  },
  {
    id:    'score_5000',
    name:  'Élite',
    desc:  'Alcanza 5.000 puntos en una partida',
    icon:  '⭐',
    check: (profile, game) => game?.score >= 5000,
  },
  {
    id:    'score_10000',
    name:  'Leyenda',
    desc:  'Alcanza 10.000 puntos en una partida',
    icon:  '🌠',
    check: (profile, game) => game?.score >= 10000,
  },

  /* ── Combos ────────────────────────────────────────────── */
  {
    id:    'combo_5',
    name:  'En Racha',
    desc:  'Consigue un combo de 5 rondas seguidas',
    icon:  '🔥',
    check: (profile, game) => game?.maxCombo >= 5,
  },
  {
    id:    'combo_10',
    name:  'Imparable',
    desc:  'Consigue un combo de 10 rondas seguidas',
    icon:  '🌪️',
    check: (profile, game) => game?.maxCombo >= 10,
  },
  {
    id:    'combo_20',
    name:  'Invencible',
    desc:  'Consigue un combo de 20 rondas seguidas',
    icon:  '⚡',
    check: (profile, game) => game?.maxCombo >= 20,
  },

  /* ── Modos específicos ─────────────────────────────────── */
  {
    id:    'classic2_master',
    name:  'Maestro 2×2',
    desc:  'Llega a la ronda 15 en Clásico 2×2',
    icon:  '🟦',
    check: (profile, game) =>
      game?.mode === 'classic2' && game?.round >= 15,
  },
  {
    id:    'classic3_master',
    name:  'Maestro 3×3',
    desc:  'Llega a la ronda 15 en Clásico 3×3',
    icon:  '🟪',
    check: (profile, game) =>
      game?.mode === 'classic3' && game?.round >= 15,
  },
  {
    id:    'expansion_full',
    name:  'Expansión Total',
    desc:  'Llega al grid 5×5 en modo Expansión',
    icon:  '📐',
    check: (profile, game) =>
      game?.mode === 'expansion' && game?.gridSize >= 5,
  },
  {
    id:    'chaos_survivor',
    name:  'Superviviente del Caos',
    desc:  'Supera la ronda 10 en modo Caos',
    icon:  '🌀',
    check: (profile, game) =>
      game?.mode === 'chaos' && game?.round >= 10,
  },
  {
    id:    'nightmare_5',
    name:  'Pesadilla Lvl 5',
    desc:  'Llega a la ronda 5 en modo Pesadilla',
    icon:  '👁️',
    check: (profile, game) =>
      game?.mode === 'nightmare' && game?.round >= 5,
  },
  {
    id:    'zen_30',
    name:  'Mente Zen',
    desc:  'Completa 30 rondas en modo Zen',
    icon:  '☯️',
    check: (profile, game) =>
      game?.mode === 'zen' && game?.round >= 30,
  },
  {
    id:    'timeattack_300',
    name:  'Velocista',
    desc:  'Supera 300 puntos en Contrarreloj',
    icon:  '⏱️',
    check: (profile, game) =>
      game?.mode === 'timeattack' && game?.score >= 300,
  },
  {
    id:    'melody_10',
    name:  'Oído Musical',
    desc:  'Llega a la ronda 10 en modo Melodía',
    icon:  '🎵',
    check: (profile, game) =>
      game?.mode === 'melody' && game?.round >= 10,
  },
  {
    id:    'duel_win',
    name:  'Duelista',
    desc:  'Gana una partida de Duelo',
    icon:  '⚔️',
    check: (profile, game) =>
      game?.mode === 'duel' && game?.isVictory,
  },

  /* ── Campaña ────────────────────────────────────────────── */
  {
    id:    'campaign_world1',
    name:  'Mundo 1 Completado',
    desc:  'Completa todos los niveles del Mundo 1',
    icon:  '🌍',
    check: (profile) =>
      State.getState('campaign').worldProgress.world1,
  },
  {
    id:    'campaign_world4',
    name:  'El Abismo Conquistado',
    desc:  'Completa todos los niveles del Mundo 4',
    icon:  '🌌',
    check: (profile) =>
      State.getState('campaign').worldProgress.world4,
  },
  {
    id:    'campaign_all_gold',
    name:  'Perfección',
    desc:  'Obtén 3 estrellas en todos los niveles',
    icon:  '✨',
    check: (profile) =>
      State.getState('campaign').stars.every(s => s === 3),
  },

  /* ── Nivel de jugador ───────────────────────────────────── */
  {
    id:    'level_10',
    name:  'Enfocado',
    desc:  'Alcanza el nivel 10',
    icon:  '🎖️',
    check: (profile) => profile.level >= 10,
  },
  {
    id:    'level_25',
    name:  'Virtuoso',
    desc:  'Alcanza el nivel 25',
    icon:  '🏅',
    check: (profile) => profile.level >= 25,
  },
  {
    id:    'level_50',
    name:  'Grid Master',
    desc:  'Alcanza el nivel máximo: 50',
    icon:  '👑',
    check: (profile) => profile.level >= 50,
  },

  /* ── Tiempo jugado ──────────────────────────────────────── */
  {
    id:    'playtime_1h',
    name:  'Una Hora',
    desc:  'Juega durante 1 hora en total',
    icon:  '⌚',
    check: (profile) => profile.stats.totalPlaytime >= 3600,
  },
  {
    id:    'playtime_10h',
    name:  'Adicto',
    desc:  'Juega durante 10 horas en total',
    icon:  '🕰️',
    check: (profile) => profile.stats.totalPlaytime >= 36000,
  },
];


/* ══════════════════════════════════════════════════════════
   MOTOR DE EVALUACIÓN
   ══════════════════════════════════════════════════════════ */

/* IDs de logros ya desbloqueados en esta sesión (para no reevaluar) */
let _unlockedThisSession = new Set();
let _unsubscribe         = null;

/**
 * Inicializar el motor de logros.
 * Llamar desde main.js tras hidratar el State.
 */
function init() {
  /* Cargar logros ya desbloqueados para no procesarlos de nuevo */
  const { unlocked } = State.getState('achievements');
  unlocked.forEach(a => _unlockedThisSession.add(a.id));

  /* Suscribirse al fin de cada partida */
  _unsubscribe = State.subscribe('game', (game, prevGame) => {
    if (game.phase === 'gameover' && prevGame.phase !== 'gameover') {
      _evaluateAll(game);
    }
  });

  /* También al cambiar de nivel (para logros de nivel de jugador) */
  State.subscribe('profile', (profile) => {
    _evaluateAll(null, profile);
  });
}

/**
 * Evaluar todos los logros no desbloqueados.
 * @param {Object|null} game    - Estado del juego que acaba de terminar
 * @param {Object|null} profile - Perfil actualizado (si el trigger fue un cambio de perfil)
 */
async function _evaluateAll(game, profile) {
  const currentProfile = profile ?? State.getState('profile');
  const gameData       = game ?? State.getState('game');

  for (const achievement of ACHIEVEMENTS) {
    /* Saltar los ya desbloqueados */
    if (_unlockedThisSession.has(achievement.id)) continue;

    let earned = false;
    try {
      earned = achievement.check(currentProfile, gameData);
    } catch (err) {
      console.warn(`[Achievements] Error al evaluar "${achievement.id}":`, err);
    }

    if (earned) {
      await _unlock(achievement);
    }
  }
}

/**
 * Desbloquear un logro: persistir, actualizar State, notificar UI.
 * @param {Object} achievement
 */
async function _unlock(achievement) {
  _unlockedThisSession.add(achievement.id);

  /* Persistir */
  const isNew = await Storage.unlockAchievement(achievement.id);
  if (!isNew) return;  // ya estaba guardado (carrera de condición)

  /* Actualizar State */
  State.dispatch('ACHIEVEMENT_UNLOCK', { id: achievement.id });

  /* Sonido */
  Synth.playAchievement();

  /* Mostrar notificación — emitir evento custom que notifications.js escucha */
  document.dispatchEvent(new CustomEvent('grid:achievement', {
    detail: achievement,
  }));
}

/**
 * Evaluación puntual desde fuera del motor (ej: campaign.js
 * puede llamar esto al completar todos los niveles de un mundo).
 * @param {string} achievementId
 */
async function checkById(achievementId) {
  const achievement = ACHIEVEMENTS.find(a => a.id === achievementId);
  if (!achievement) return;
  if (_unlockedThisSession.has(achievementId)) return;

  const profile = State.getState('profile');
  const game    = State.getState('game');

  const earned = achievement.check(profile, game);
  if (earned) await _unlock(achievement);
}

/**
 * Destruir el motor (desubscribir). Para tests.
 */
function destroy() {
  _unsubscribe?.();
  _unlockedThisSession.clear();
}


/* ── Exportaciones ───────────────────────────────────────── */
export const Achievements = {
  init,
  destroy,
  checkById,
  ACHIEVEMENTS,
};

export default Achievements;
