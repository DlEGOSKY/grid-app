/* ============================================================
   js/data/db.js — GRID App
   Wrapper sobre idb para acceso a IndexedDB.

   idb (~2KB) es la única dependencia externa del proyecto.
   Expone Promises en lugar de la API de callbacks de IDB nativo.

   REGLA: ningún módulo fuera de data/ llama a openDB o
   interactúa con IDB directamente. Esta capa abstrae
   la base de datos y maneja errores silenciosamente.

   Las operaciones que fallan no lanzan excepciones hacia
   arriba: devuelven valores vacíos o null. El juego debe
   funcionar aunque IDB no esté disponible (modo privado).
   ============================================================ */

/* idb se carga desde CDN en el index.html o vía import map.
   Aquí usamos un import estático que el build de Capacitor
   resolverá. En desarrollo sirve desde CDN con import map.  */
import { openDB } from 'https://cdn.jsdelivr.net/npm/idb@8/+esm';
import { runMigrations } from './migrations.js';

const DB_NAME    = 'grid_db';
const DB_VERSION = 1;

/* Referencia a la instancia abierta — singleton.
   Se inicializa en init() y se reutiliza en todas las ops. */
let _db = null;

/* ── Apertura y versionado ───────────────────────────────── */
/**
 * Abrir la base de datos y aplicar migraciones.
 * Llamar desde main.js durante la inicialización.
 * Es idempotente: llamadas posteriores devuelven la misma instancia.
 *
 * @returns {Promise<IDBDatabase>}
 */
async function init() {
  if (_db) return _db;

  try {
    _db = await openDB(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion, newVersion, tx) {
        /* Ejecutar migraciones sincrónicamente dentro de la
           transacción de upgrade para que IDB no la cierre antes. */
        runMigrations(db, oldVersion, newVersion, tx);
      },
      blocked() {
        /* Otra pestaña tiene la DB abierta con versión anterior.
           En producción esto no debería ocurrir. */
        console.warn('[DB] Actualización bloqueada por otra pestaña');
      },
      blocking() {
        /* Esta pestaña está bloqueando a otra más nueva.
           Cerrar la conexión para que la nueva versión pueda abrir. */
        _db?.close();
        _db = null;
      },
      terminated() {
        _db = null;
      },
    });
  } catch (err) {
    console.error('[DB] No se pudo abrir IndexedDB:', err);
    _db = null;
  }

  return _db;
}

/**
 * Helper interno: obtener la DB (con auto-init si necesario).
 * Si IDB no está disponible, devuelve null silenciosamente.
 */
async function _getDB() {
  if (_db) return _db;
  return await init();
}


/* ══════════════════════════════════════════════════════════
   SCORES — Top scores por modo
   ══════════════════════════════════════════════════════════ */

/**
 * Añadir un score al leaderboard.
 * @param {{ mode, playerName, score, maxLevel, duration }} entry
 * @returns {Promise<number|null>} id generado, o null si falla
 */
async function addScore(entry) {
  const db = await _getDB();
  if (!db) return null;

  try {
    return await db.add('scores', {
      ...entry,
      date: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('[DB] Error al añadir score:', err);
    return null;
  }
}

/**
 * Obtener el top N de scores para un modo específico.
 * Los resultados vienen ordenados de mayor a menor score.
 *
 * @param {string} mode
 * @param {number} [limit=10]
 * @returns {Promise<Array>}
 */
async function getTopScores(mode, limit = 10) {
  const db = await _getDB();
  if (!db) return [];

  try {
    const tx    = db.transaction('scores', 'readonly');
    const index = tx.store.index('by_mode_score');

    /* El índice compuesto [mode, score] nos permite iterar
       sobre los scores de un modo de mayor a menor
       usando IDBKeyRange y cursor en dirección 'prev'. */
    const range   = IDBKeyRange.bound([mode, 0], [mode, Infinity]);
    const results = [];
    let cursor    = await index.openCursor(range, 'prev');

    while (cursor && results.length < limit) {
      results.push(cursor.value);
      cursor = await cursor.continue();
    }

    return results;
  } catch (err) {
    console.warn('[DB] Error al leer top scores:', err);
    return [];
  }
}

/**
 * Obtener el mejor score personal para un modo.
 * @param {string} mode
 * @returns {Promise<number>}
 */
async function getBestScore(mode) {
  const top = await getTopScores(mode, 1);
  return top[0]?.score ?? 0;
}

/**
 * Obtener todos los scores de un modo (para análisis de perfil).
 * @param {string} mode
 * @returns {Promise<Array>}
 */
async function getAllScoresByMode(mode) {
  return await getTopScores(mode, 1000);
}


/* ══════════════════════════════════════════════════════════
   HISTORY — Historial de las últimas 100 partidas
   ══════════════════════════════════════════════════════════ */

const HISTORY_MAX = 100;

/**
 * Añadir una partida al historial.
 * Si hay más de HISTORY_MAX entradas, elimina las más antiguas.
 *
 * @param {{ mode, rounds, duration, result }} entry
 * @returns {Promise<void>}
 */
async function addHistory(entry) {
  const db = await _getDB();
  if (!db) return;

  try {
    const tx    = db.transaction('history', 'readwrite');
    const store = tx.store;

    /* Añadir la nueva entrada */
    await store.add({
      ...entry,
      date: new Date().toISOString(),
    });

    /* Purgar entradas antiguas si se supera el máximo */
    const count = await store.count();
    if (count > HISTORY_MAX) {
      /* Las entradas más antiguas tienen los IDs más bajos.
         Abrimos un cursor en dirección ascendente y eliminamos
         las primeras (count - HISTORY_MAX) entradas. */
      const toDelete = count - HISTORY_MAX;
      let cursor     = await store.openCursor();
      let deleted    = 0;

      while (cursor && deleted < toDelete) {
        await cursor.delete();
        cursor = await cursor.continue();
        deleted++;
      }
    }

    await tx.done;
  } catch (err) {
    console.warn('[DB] Error al añadir historial:', err);
  }
}

/**
 * Obtener las últimas N partidas del historial.
 * @param {number} [limit=20]
 * @returns {Promise<Array>}
 */
async function getRecentHistory(limit = 20) {
  const db = await _getDB();
  if (!db) return [];

  try {
    const tx      = db.transaction('history', 'readonly');
    const index   = tx.store.index('by_date');
    const results = [];
    /* 'prev' devuelve las más recientes primero */
    let cursor    = await index.openCursor(null, 'prev');

    while (cursor && results.length < limit) {
      results.push(cursor.value);
      cursor = await cursor.continue();
    }

    return results;
  } catch (err) {
    console.warn('[DB] Error al leer historial:', err);
    return [];
  }
}

/**
 * Contar partidas por resultado para estadísticas.
 * @returns {Promise<{ total, wins, losses, quits }>}
 */
async function getHistoryStats() {
  const db = await _getDB();
  if (!db) return { total: 0, wins: 0, losses: 0, quits: 0 };

  try {
    const all = await db.getAll('history');
    return {
      total:  all.length,
      wins:   all.filter(h => h.result === 'win').length,
      losses: all.filter(h => h.result === 'loss').length,
      quits:  all.filter(h => h.result === 'quit').length,
    };
  } catch (err) {
    console.warn('[DB] Error al calcular stats de historial:', err);
    return { total: 0, wins: 0, losses: 0, quits: 0 };
  }
}


/* ══════════════════════════════════════════════════════════
   DUEL — Historial de partidas de duelo
   ══════════════════════════════════════════════════════════ */

/**
 * Añadir una partida de duelo al historial.
 * @param {{ player1, player2, variant, winner, rounds }} entry
 * @returns {Promise<number|null>} id generado
 */
async function addDuel(entry) {
  const db = await _getDB();
  if (!db) return null;

  try {
    return await db.add('duel', {
      ...entry,
      date: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('[DB] Error al añadir duelo:', err);
    return null;
  }
}

/**
 * Obtener los últimos N duelos.
 * @param {number} [limit=20]
 * @returns {Promise<Array>}
 */
async function getRecentDuels(limit = 20) {
  const db = await _getDB();
  if (!db) return [];

  try {
    const tx      = db.transaction('duel', 'readonly');
    const index   = tx.store.index('by_date');
    const results = [];
    let cursor    = await index.openCursor(null, 'prev');

    while (cursor && results.length < limit) {
      results.push(cursor.value);
      cursor = await cursor.continue();
    }

    return results;
  } catch (err) {
    console.warn('[DB] Error al leer duelos:', err);
    return [];
  }
}


/* ══════════════════════════════════════════════════════════
   UTILIDADES
   ══════════════════════════════════════════════════════════ */

/**
 * Borrar todas las tablas (reset de fábrica / desarrollo).
 * @returns {Promise<void>}
 */
async function clearAll() {
  const db = await _getDB();
  if (!db) return;

  try {
    const tx = db.transaction(['scores', 'history', 'duel'], 'readwrite');
    await Promise.all([
      tx.objectStore('scores').clear(),
      tx.objectStore('history').clear(),
      tx.objectStore('duel').clear(),
    ]);
    await tx.done;
  } catch (err) {
    console.warn('[DB] Error al limpiar tablas:', err);
  }
}

/**
 * Comprobar si IndexedDB está disponible en este entorno.
 * @returns {boolean}
 */
function isAvailable() {
  return typeof indexedDB !== 'undefined';
}


/* ── Exportaciones ───────────────────────────────────────── */
export const DB = {
  init,
  isAvailable,

  /* Scores */
  addScore,
  getTopScores,
  getBestScore,
  getAllScoresByMode,

  /* Historial */
  addHistory,
  getRecentHistory,
  getHistoryStats,

  /* Duelo */
  addDuel,
  getRecentDuels,

  /* Utilidades */
  clearAll,
};

export default DB;
