/* ============================================================
   js/data/migrations.js — GRID App
   Versionado del esquema de IndexedDB.

   openDB de idb llama a upgrade() cuando la versión de la DB
   en disco es menor que DB_VERSION en db.js. upgrade() recibe
   la DB, la versión anterior y la nueva, y la transacción activa.

   Aquí definimos una migración por versión, en orden.
   Cada migración es idempotente: si el object store ya existe
   no falla, simplemente lo omite.

   Regla: NUNCA eliminar una migración existente.
   Solo añadir nuevas al final. Esto garantiza que cualquier
   instalación antigua pueda actualizarse sin perder datos.
   ============================================================ */

/**
 * Ejecutar todas las migraciones necesarias para actualizar
 * el esquema de la DB desde oldVersion hasta newVersion.
 *
 * @param {IDBDatabase}       db
 * @param {number}            oldVersion - 0 si es instalación nueva
 * @param {number}            newVersion
 * @param {IDBTransaction}    tx         - Transacción de upgrade activa
 */
export function runMigrations(db, oldVersion, newVersion, tx) {
  console.log(`[DB] Migrando esquema: v${oldVersion} → v${newVersion}`);

  /* Cada migración se ejecuta solo si oldVersion < esa versión.
     Esto garantiza que al instalar fresh (oldVersion=0) se ejecutan
     todas, y al actualizar desde v1 a v3 solo se ejecutan v2 y v3. */

  if (oldVersion < 1) {
    _migrate_v1(db, tx);
  }

  /* Espacio reservado para futuras migraciones:
  if (oldVersion < 2) { _migrate_v2(db, tx); }
  if (oldVersion < 3) { _migrate_v3(db, tx); }
  */
}


/* ══════════════════════════════════════════════════════════
   MIGRACIÓN v1 — Esquema inicial
   Crea los 3 object stores con sus índices.
   ══════════════════════════════════════════════════════════ */
function _migrate_v1(db, tx) {

  /* ── Object Store: scores ──────────────────────────────── */
  /*   { id, mode, playerName, score, maxLevel, duration, date } */
  if (!db.objectStoreNames.contains('scores')) {
    const scoresStore = db.createObjectStore('scores', {
      keyPath:       'id',
      autoIncrement: true,
    });

    /* Índice compuesto [mode, score] para consultas top-N por modo.
       Usar el índice en dirección 'prev' da los scores más altos primero. */
    scoresStore.createIndex('by_mode_score', ['mode', 'score'], {
      unique: false,
    });

    /* Índice de fecha para ordenar por reciente */
    scoresStore.createIndex('by_date', 'date', { unique: false });

    console.log('[DB] v1: Object store "scores" creado');
  }

  /* ── Object Store: history ─────────────────────────────── */
  /*   { id, mode, rounds, duration, result, date } */
  if (!db.objectStoreNames.contains('history')) {
    const historyStore = db.createObjectStore('history', {
      keyPath:       'id',
      autoIncrement: true,
    });

    historyStore.createIndex('by_date', 'date', { unique: false });

    /* Índice por modo para filtrar el historial por tipo de juego */
    historyStore.createIndex('by_mode', 'mode', { unique: false });

    console.log('[DB] v1: Object store "history" creado');
  }

  /* ── Object Store: duel ────────────────────────────────── */
  /*   { id, player1, player2, variant, winner, rounds, date } */
  if (!db.objectStoreNames.contains('duel')) {
    const duelStore = db.createObjectStore('duel', {
      keyPath:       'id',
      autoIncrement: true,
    });

    duelStore.createIndex('by_date', 'date', { unique: false });

    console.log('[DB] v1: Object store "duel" creado');
  }
}


/* ══════════════════════════════════════════════════════════
   PLANTILLA PARA MIGRACIONES FUTURAS
   Descomentar y adaptar cuando se necesite ampliar el esquema.
   ══════════════════════════════════════════════════════════ */

/*
function _migrate_v2(db, tx) {
  // Ejemplo: añadir un índice nuevo a scores existente
  // La transacción de upgrade permite modificar stores existentes
  // a través de tx.objectStore(name) incluso si ya existen.

  const scoresStore = tx.objectStore('scores');

  if (!_indexExists(scoresStore, 'by_player')) {
    scoresStore.createIndex('by_player', 'playerName', { unique: false });
    console.log('[DB] v2: Índice "by_player" en scores creado');
  }
}

function _migrate_v3(db, tx) {
  // Ejemplo: añadir un nuevo object store
  if (!db.objectStoreNames.contains('challenges')) {
    const store = db.createObjectStore('challenges', {
      keyPath: 'id', autoIncrement: true,
    });
    store.createIndex('by_date', 'date', { unique: false });
    console.log('[DB] v3: Object store "challenges" creado');
  }
}
*/


/* ── Helper: comprobar si un índice ya existe en un store ── */
/* Útil en migraciones donde no sabemos si el índice existe
   porque la migración parcial pudo haber fallado antes.    */
function _indexExists(store, indexName) {
  try {
    return Array.from(store.indexNames).includes(indexName);
  } catch {
    return false;
  }
}
