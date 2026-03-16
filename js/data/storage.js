/* ============================================================
   js/data/storage.js — GRID App
   Abstracción sobre Capacitor Preferences para datos
   de perfil, ajustes, campaña y logros.

   Fallback automático a localStorage cuando Capacitor no está
   disponible (entorno web durante desarrollo).

   REGLA: ningún módulo fuera de data/ importa Capacitor
   directamente. Todo pasa por esta API tipada.

   Todas las funciones son async aunque el fallback sea
   síncrono — así los consumidores no necesitan saber
   en qué entorno corren.
   ============================================================ */

/* ── Detectar entorno ────────────────────────────────────── */
/* Capacitor inyecta su objeto global antes de que cargue
   el JS de la app cuando se ejecuta en el APK.
   En navegador puro durante desarrollo, usamos localStorage.  */
const _isCapacitor = () =>
  typeof window !== 'undefined' &&
  typeof window.Capacitor !== 'undefined' &&
  window.Capacitor.isNativePlatform?.();

/* Prefijo de namespace para todas las claves */
const NS = 'grid_';

/* ── Capa de acceso unificada ────────────────────────────── */
/* getItem / setItem / removeItem con la misma firma async
   tanto para Capacitor Preferences como para localStorage. */

async function _get(key) {
  const fullKey = `${NS}${key}`;
  try {
    if (_isCapacitor()) {
      const { Preferences } = await import(
        /* webpackIgnore: true */ '@capacitor/preferences'
      );
      const { value } = await Preferences.get({ key: fullKey });
      return value;
    } else {
      return localStorage.getItem(fullKey);
    }
  } catch (err) {
    console.warn(`[Storage] Error al leer "${fullKey}":`, err);
    return null;
  }
}

async function _set(key, value) {
  const fullKey = `${NS}${key}`;
  try {
    if (_isCapacitor()) {
      const { Preferences } = await import(
        /* webpackIgnore: true */ '@capacitor/preferences'
      );
      await Preferences.set({ key: fullKey, value });
    } else {
      localStorage.setItem(fullKey, value);
    }
  } catch (err) {
    console.warn(`[Storage] Error al escribir "${fullKey}":`, err);
  }
}

async function _remove(key) {
  const fullKey = `${NS}${key}`;
  try {
    if (_isCapacitor()) {
      const { Preferences } = await import(
        /* webpackIgnore: true */ '@capacitor/preferences'
      );
      await Preferences.remove({ key: fullKey });
    } else {
      localStorage.removeItem(fullKey);
    }
  } catch (err) {
    console.warn(`[Storage] Error al eliminar "${fullKey}":`, err);
  }
}

/* ── Serialización ────────────────────────────────────────── */
/* Capacitor Preferences y localStorage solo almacenan strings.
   Estas helpers encapsulan el JSON.parse/stringify y manejan
   los errores de deserialización sin propagar excepciones.   */

async function _getJSON(key, defaultValue = null) {
  const raw = await _get(key);
  if (raw === null || raw === undefined) return defaultValue;
  try {
    return JSON.parse(raw);
  } catch {
    console.warn(`[Storage] JSON inválido en "${key}", usando valor por defecto`);
    return defaultValue;
  }
}

async function _setJSON(key, value) {
  await _set(key, JSON.stringify(value));
}


/* ══════════════════════════════════════════════════════════
   API PÚBLICA — PERFIL
   ══════════════════════════════════════════════════════════ */

const DEFAULT_PROFILE = {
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
      classic2:   0,
      classic3:   0,
      expansion:  0,
      chaos:      0,
      nightmare:  0,
      timeattack: 0,
      melody:     0,
    },
  },
};

/**
 * Leer el perfil del jugador.
 * Si no existe, devuelve DEFAULT_PROFILE con createdAt = now.
 * @returns {Promise<Object>}
 */
async function getProfile() {
  const stored = await _getJSON('profile', null);
  if (!stored) {
    return {
      ...DEFAULT_PROFILE,
      createdAt: new Date().toISOString(),
    };
  }
  /* Merge defensivo: si el esquema creció desde la instalación,
     los campos nuevos se inicializan con el valor por defecto. */
  return _mergeDeep(DEFAULT_PROFILE, stored);
}

/**
 * Guardar el perfil completo.
 * @param {Object} profile
 */
async function saveProfile(profile) {
  await _setJSON('profile', profile);
}

/**
 * Actualizar solo algunos campos del perfil.
 * @param {Partial<Object>} partial
 * @returns {Promise<Object>} perfil actualizado
 */
async function updateProfile(partial) {
  const current = await getProfile();
  const updated = _mergeDeep(current, partial);
  await saveProfile(updated);
  return updated;
}


/* ══════════════════════════════════════════════════════════
   API PÚBLICA — AJUSTES
   ══════════════════════════════════════════════════════════ */

const DEFAULT_SETTINGS = {
  volume:        0.8,
  sfxVolume:     0.8,
  ambientVolume: 0.4,
  instrument:    'piano',
  theme:         'dark',
  flashSpeed:    'normal',
  vibration:     true,
  language:      'es',
  reducedMotion: false,
};

/**
 * Leer los ajustes de la app.
 * @returns {Promise<Object>}
 */
async function getSettings() {
  const stored = await _getJSON('settings', null);
  if (!stored) return { ...DEFAULT_SETTINGS };
  return { ...DEFAULT_SETTINGS, ...stored };
}

/**
 * Guardar los ajustes completos.
 * @param {Object} settings
 */
async function saveSettings(settings) {
  await _setJSON('settings', settings);
}

/**
 * Actualizar solo algunos ajustes.
 * @param {Partial<Object>} partial
 * @returns {Promise<Object>} ajustes actualizados
 */
async function updateSettings(partial) {
  const current = await getSettings();
  const updated = { ...current, ...partial };
  await saveSettings(updated);
  return updated;
}


/* ══════════════════════════════════════════════════════════
   API PÚBLICA — CAMPAÑA
   ══════════════════════════════════════════════════════════ */

const DEFAULT_CAMPAIGN = {
  unlockedLevel: 1,
  stars:         new Array(30).fill(0),
  worldProgress: { world1: false, world2: false, world3: false, world4: false },
};

/**
 * Leer el progreso de campaña.
 * @returns {Promise<Object>}
 */
async function getCampaign() {
  const stored = await _getJSON('campaign', null);
  if (!stored) return { ...DEFAULT_CAMPAIGN, stars: new Array(30).fill(0) };
  /* Garantizar que stars siempre tiene 30 elementos */
  const stars = Array.isArray(stored.stars) ? stored.stars : new Array(30).fill(0);
  while (stars.length < 30) stars.push(0);
  return { ...DEFAULT_CAMPAIGN, ...stored, stars };
}

/**
 * Guardar el progreso de campaña completo.
 * @param {Object} campaign
 */
async function saveCampaign(campaign) {
  await _setJSON('campaign', campaign);
}

/**
 * Actualizar las estrellas de un nivel específico.
 * Solo actualiza si las nuevas estrellas son mayores (no se pierden).
 * @param {number} levelIndex - 0-based
 * @param {number} stars      - 1, 2 o 3
 * @returns {Promise<Object>} campaña actualizada
 */
async function setLevelStars(levelIndex, stars) {
  const campaign = await getCampaign();
  if (stars <= campaign.stars[levelIndex]) return campaign;

  const newStars = [...campaign.stars];
  newStars[levelIndex] = stars;

  /* Desbloquear el siguiente nivel */
  const nextLevel = levelIndex + 2;  // +1 por 0-based, +1 por el siguiente
  const unlockedLevel = Math.max(campaign.unlockedLevel, nextLevel);

  /* Detectar si un mundo se completó (cada mundo tiene 7 o 8 niveles) */
  const worldProgress = _computeWorldProgress(newStars);

  const updated = { ...campaign, stars: newStars, unlockedLevel, worldProgress };
  await saveCampaign(updated);
  return updated;
}

function _computeWorldProgress(stars) {
  /* Mundo 1: niveles 0–6  (7 niveles)
     Mundo 2: niveles 7–14 (8 niveles)
     Mundo 3: niveles 15–22 (8 niveles)
     Mundo 4: niveles 23–29 (7 niveles) */
  return {
    world1: stars.slice(0, 7).every(s => s > 0),
    world2: stars.slice(7, 15).every(s => s > 0),
    world3: stars.slice(15, 23).every(s => s > 0),
    world4: stars.slice(23, 30).every(s => s > 0),
  };
}


/* ══════════════════════════════════════════════════════════
   API PÚBLICA — LOGROS
   ══════════════════════════════════════════════════════════ */

/**
 * Leer todos los logros desbloqueados.
 * @returns {Promise<{ unlocked: Array<{id, unlockedAt}> }>}
 */
async function getAchievements() {
  return await _getJSON('achievements', { unlocked: [] });
}

/**
 * Desbloquear un logro por ID.
 * Si ya estaba desbloqueado, no hace nada y devuelve false.
 * @param {string} id
 * @returns {Promise<boolean>} true si es nuevo desbloqueo
 */
async function unlockAchievement(id) {
  const current = await getAchievements();
  const already = current.unlocked.some(a => a.id === id);
  if (already) return false;

  const updated = {
    unlocked: [
      ...current.unlocked,
      { id, unlockedAt: new Date().toISOString() },
    ],
  };
  await _setJSON('achievements', updated);
  return true;
}

/**
 * Comprobar si un logro está desbloqueado.
 * @param {string} id
 * @returns {Promise<boolean>}
 */
async function isAchievementUnlocked(id) {
  const { unlocked } = await getAchievements();
  return unlocked.some(a => a.id === id);
}


/* ══════════════════════════════════════════════════════════
   API PÚBLICA — HISTORIAL DE DUELO
   ══════════════════════════════════════════════════════════ */

const DEFAULT_DUEL_HISTORY = { players: [], wins: 0, losses: 0 };

async function getDuelHistory() {
  return await _getJSON('duel_history', DEFAULT_DUEL_HISTORY);
}

async function saveDuelHistory(data) {
  await _setJSON('duel_history', data);
}


/* ══════════════════════════════════════════════════════════
   API PÚBLICA — CARGA INICIAL (hidratación del store)
   ══════════════════════════════════════════════════════════ */

/**
 * Cargar todos los datos persistidos y devolver un objeto
 * listo para hidratar el State global.
 * Llamar desde main.js antes de montar ninguna pantalla.
 *
 * @returns {Promise<{ profile, settings, campaign, achievements }>}
 */
async function loadAll() {
  const [profile, settings, campaign, achievements] = await Promise.all([
    getProfile(),
    getSettings(),
    getCampaign(),
    getAchievements(),
  ]);
  return { profile, settings, campaign, achievements };
}

/**
 * Borrar todos los datos del jugador (reset de fábrica).
 * Solo para uso en desarrollo / opción de ajustes avanzados.
 */
async function clearAll() {
  await Promise.all([
    _remove('profile'),
    _remove('settings'),
    _remove('campaign'),
    _remove('achievements'),
    _remove('duel_history'),
  ]);
}

/**
 * Limpiar solo la sesión local (perfil en caché).
 * Llamar al hacer logout para que el próximo login
 * cargue el perfil fresco del servidor.
 */
function clearLocalSession() {
  try {
    localStorage.removeItem(`${NS}profile`);
  } catch { /* silencioso */ }
}


/* ══════════════════════════════════════════════════════════
   UTILIDAD INTERNA — Merge profundo
   ══════════════════════════════════════════════════════════ */
/**
 * Merge profundo que respeta los valores almacenados sobre
 * los valores por defecto, pero añade campos nuevos del
 * default que no existen en el almacenado.
 * Solo para objetos planos anidados (no arrays).
 */
function _mergeDeep(defaults, stored) {
  const result = { ...defaults };
  for (const key of Object.keys(stored)) {
    if (
      stored[key] !== null &&
      typeof stored[key] === 'object' &&
      !Array.isArray(stored[key]) &&
      typeof defaults[key] === 'object' &&
      !Array.isArray(defaults[key])
    ) {
      result[key] = _mergeDeep(defaults[key] ?? {}, stored[key]);
    } else {
      result[key] = stored[key];
    }
  }
  return result;
}


/* ── Exportaciones ───────────────────────────────────────── */
export const Storage = {
  /* Perfil */
  getProfile,
  saveProfile,
  updateProfile,

  /* Ajustes */
  getSettings,
  saveSettings,
  updateSettings,

  /* Campaña */
  getCampaign,
  saveCampaign,
  setLevelStars,

  /* Logros */
  getAchievements,
  unlockAchievement,
  isAchievementUnlocked,

  /* Duelo */
  getDuelHistory,
  saveDuelHistory,

  /* Hidratación */
  loadAll,
  clearAll,
  clearLocalSession,
};

export default Storage;
