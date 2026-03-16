/* ============================================================
   js/main.js — GRID App
   Punto de entrada de la SPA.

   Responsabilidad única: orquestar la inicialización en el
   orden correcto y registrar todas las pantallas en el router.
   No contiene lógica de juego ni de UI.

   Orden de inicialización:
     1. DB (IndexedDB)
     2. Storage (Preferences / localStorage)
     3. Hidratar State con datos persistidos
     4. Aplicar tema y ajustes al DOM
     5. Registrar módulos de pantalla en el Router
     6. Registrar handlers de acciones globales
     7. Registrar listeners de sistema (Android back, visibility)
     8. Navegar a splash → menú
   ============================================================ */

import State  from './state.js';
import Router from './router.js';
import DB      from './data/db.js';
import Storage from './data/storage.js';
import { getSession, fetchProfile, profileToState, onAuthChange, signOut } from './data/auth.js';
import { getSupabase } from './data/supabase.js';

/* Módulos de pantalla */
import SplashScreen    from './screens/splash.js';
import MenuScreen      from './screens/menu.js';
import GameScreen      from './screens/game-screen.js';
import ProfileScreen   from './screens/profile.js';
import SettingsScreen  from './screens/settings.js';
import LeaderboardScreen from './screens/leaderboard.js';
import CampaignMapScreen from './screens/campaign-map.js';
import PauseScreen     from './screens/pause.js';
import GameOverScreen  from './screens/game-over.js';
import OnlineLobbyScreen from './screens/online-lobby.js';
import GuestScreen       from './screens/guest-screen.js';
import AuthScreen        from './screens/auth.js';

/* Motor de audio — singleton, se inicializa al primer gesto del usuario */
import Synth from './audio/synth.js';

/* Motor de logros — escucha el State pasivamente */
import Achievements from './game/achievements.js';

/* Notificaciones globales */
import { initNotifications } from './screens/notifications.js';
import { SessionIntent } from './session-intent.js';



/* ══════════════════════════════════════════════════════════
   INICIALIZACIÓN
   ══════════════════════════════════════════════════════════ */

async function init() {
  try {

    /* ── 0. Inicializar Supabase SDK en paralelo con IndexedDB ── */
    const supabaseReady = getSupabase().catch(err => {
      console.warn('[Main] Supabase no disponible:', err.message);
    });

    /* ── 1. Base de datos IndexedDB ──────────────────────── */
    if (DB.isAvailable()) {
      await DB.init();
    }

    /* Esperar que Supabase esté listo antes de verificar sesión */
    await supabaseReady;

    /* ── 2. Cargar datos persistidos ─────────────────────── */
    const { profile, settings, campaign, achievements } =
      await Storage.loadAll();

    /* ── 3. Hidratar el store global ─────────────────────── */
    /* setSlice no pasa por el reducer de dispatch — es una
       inicialización directa del estado antes de que nadie
       esté suscrito todavía, así que es segura.            */
    State.dispatch('SET_PROFILE',      profile);
    State.dispatch('SET_SETTINGS',     settings);
    State.dispatch('SET_CAMPAIGN',     campaign);
    State.dispatch('SET_ACHIEVEMENTS', achievements);

    /* ── 4. Aplicar tema y ajustes al DOM ────────────────── */
    _applyTheme(settings.theme);
    _applyFlashSpeed(settings.flashSpeed);
    _applyReducedMotion(settings.reducedMotion);

    /* Suscribirse a cambios de ajustes para reflejarlos al vuelo */
    State.subscribe('settings', (newSettings, prevSettings) => {
      if (newSettings.theme         !== prevSettings.theme)
        _applyTheme(newSettings.theme);
      if (newSettings.flashSpeed    !== prevSettings.flashSpeed)
        _applyFlashSpeed(newSettings.flashSpeed);
      if (newSettings.reducedMotion !== prevSettings.reducedMotion)
        _applyReducedMotion(newSettings.reducedMotion);
    });

    /* ── 5. Registrar pantallas en el router ─────────────── */
    Router.registerScreen('splash',      SplashScreen);
    Router.registerScreen('auth',        AuthScreen);
    Router.registerScreen('menu',        MenuScreen);
    Router.registerScreen('game',        GameScreen);
    Router.registerScreen('profile',     ProfileScreen);
    Router.registerScreen('settings',    SettingsScreen);
    Router.registerScreen('leaderboard', LeaderboardScreen);
    Router.registerScreen('campaign',    CampaignMapScreen);
    Router.registerScreen('pause',       PauseScreen);
    Router.registerScreen('game-over',   GameOverScreen);
    Router.registerScreen('online-lobby', OnlineLobbyScreen);
    Router.registerScreen('guest',        GuestScreen);

    /* ── 6. Registrar acciones globales del router ───────── */
    _registerGlobalActions();

    /* ── 7. Inicializar motor de logros ──────────────────── */
    Achievements.init();

    /* ── 8. Inicializar notificaciones globales ───────────── */
    initNotifications();

    /* ── 8b. Listeners de sistema ────────────────────────── */
    _registerSystemListeners();

    /* ── 9. Comprobar sesión de Supabase ─────────────────── */
    const session = await getSession();

    if (session) {
      /* Sesión activa: cargar perfil desde Supabase */
      const supaProfile = await fetchProfile(session.user.id);
      if (supaProfile) {
        const stateProfile = profileToState(supaProfile);
        State.dispatch('SET_PROFILE', stateProfile);
      }
      /* Ir al splash → menú */
      await Router.navigate('splash');
    } else {
      /* Sin sesión: mostrar pantalla de login */
      await Router.navigate('auth');
    }

    /* ── 10. Deep links ──────────────────────────────────── */
    const urlParams  = new URLSearchParams(window.location.search);
    const deepMode   = urlParams.get('mode');
    const deepScreen = urlParams.get('screen');
    if (deepMode)   SessionIntent.set('startMode',   deepMode);
    if (deepScreen) SessionIntent.set('startScreen', deepScreen);

  } catch (err) {
    console.error('[Main] Error crítico en inicialización:', err);
    /* Intentar mostrar el menú de todas formas, sin datos */
    Router.navigate('menu');
  }
}


/* ══════════════════════════════════════════════════════════
   ACCIONES GLOBALES
   Acciones que no pertenecen a una pantalla específica y
   que múltiples pantallas pueden disparar.
   ══════════════════════════════════════════════════════════ */

function _registerGlobalActions() {

  /* ── Navegación estándar ─────────────────────────────────
     Estas acciones abren pantallas independientemente de
     dónde estén los botones que las disparan.              */

  Router.onAction('open-profile', () => {
    Router.navigate('profile');
  });

  Router.onAction('open-settings', () => {
    Router.navigate('settings');
  });

  Router.onAction('open-leaderboard', () => {
    Router.navigate('leaderboard');
  });

  Router.onAction('open-campaign', () => {
    Router.navigate('campaign');
  });

  Router.onAction('open-online', () => {
    Router.navigate('online-lobby');
  });

  Router.onAction('logout', async () => {
    await signOut();
    /* Limpiar state */
    State.dispatch('SET_PROFILE', {
      name: 'Jugador', avatarColor: '#5b5bff',
      xp: 0, level: 1, createdAt: null,
      stats: { gamesPlayed:0, gamesWon:0, totalRounds:0,
               bestStreak:0, totalPlaytime:0, accuracyRate:0, bestScores:{} },
    });
    Router.replace('auth');
  });

  Router.onAction('quit-to-menu', async () => {
    /* Si hay una partida activa, registrarla como abandonada */
    const game = State.getState('game');
    if (game.isActive) {
      State.dispatch('GAME_END');
      await _recordGameResult('quit');
    }
    Router.goHome();
  });

  Router.onAction('pause', () => {
    Router.navigate('pause');
  });

  /* ── Audio: el primer gesto del usuario desbloquea
     el AudioContext (política de autoplay de navegadores) ── */
  document.addEventListener('click', _unlockAudio, { once: true });
  document.addEventListener('touchend', _unlockAudio, { once: true });
}


/* ══════════════════════════════════════════════════════════
   LISTENERS DE SISTEMA
   ══════════════════════════════════════════════════════════ */

function _registerSystemListeners() {

  /* ── Visibilidad de página ───────────────────────────────
     Cuando el usuario minimiza la app o cambia de pestaña,
     pausar la partida si está activa.                      */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      const game = State.getState('game');
      if (game.isActive && game.phase !== 'gameover') {
        /* Solo pausar si no estamos ya en la pantalla de pausa */
        if (Router.current() === 'game') {
          Router.navigate('pause');
        }
      }
    }
  });

  /* ── Botón "atrás" de Android vía Capacitor ─────────────
     Capacitor expone el evento 'backButton' en App plugin.
     Si no está disponible (web), el back nativo del navegador
     no afecta a la SPA porque no usamos el historial.      */
  _registerCapacitorBack();

  /* ── Resize del viewport ─────────────────────────────────
     Recalcular --grid-size si el viewport cambia.
     En Android, el teclado virtual puede cambiar el viewport. */
  window.addEventListener('resize', _updateViewportVars, { passive: true });
  _updateViewportVars();
}

async function _registerCapacitorBack() {
  try {
    const { App } = await import(
      /* webpackIgnore: true */ '@capacitor/app'
    );
    App.addListener('backButton', ({ canGoBack }) => {
      /* Si el router tiene stack, navegar atrás */
      if (Router.current() !== 'menu' && Router.current() !== 'splash') {
        Router.back();
      } else {
        /* En el menú principal, minimizar la app */
        App.minimizeApp?.();
      }
    });
  } catch {
    /* Capacitor App no disponible en web — ignorar */
  }
}

function _updateViewportVars() {
  /* Actualizar --grid-size basado en el viewport real.
     min(72vw, 68vh) ya está en tokens.css, pero el JS puede
     ajustarlo para considerar la altura real del viewport
     descontando el safe area de iOS/Android.               */
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const size = Math.min(vw * 0.72, vh * 0.68);
  document.documentElement.style.setProperty('--grid-size', `${Math.floor(size)}px`);
}


/* ══════════════════════════════════════════════════════════
   APLICAR AJUSTES AL DOM
   ══════════════════════════════════════════════════════════ */

function _applyTheme(theme) {
  document.documentElement.dataset.theme = theme ?? 'dark';
}

/* Multiplicador de velocidad de flash:
   El engine multiplica sus duraciones de secuencia por este valor.
   También se expone como CSS variable para los módulos que lo necesiten. */
const FLASH_SPEED_MULTIPLIERS = {
  slow:    1.6,
  normal:  1.0,
  fast:    0.6,
  extreme: 0.35,
};

function _applyFlashSpeed(speed) {
  const mult = FLASH_SPEED_MULTIPLIERS[speed] ?? 1;
  document.documentElement.style.setProperty(
    '--flash-speed-multiplier', String(mult)
  );
}

function _applyReducedMotion(reduced) {
  document.documentElement.dataset.reducedMotion = reduced ? 'true' : 'false';
}


/* ══════════════════════════════════════════════════════════
   AUDIO UNLOCK
   ══════════════════════════════════════════════════════════ */

async function _unlockAudio() {
  try {
    await Synth.unlock();
  } catch {
    /* Silenciar — el audio no es crítico para el juego */
  }
}


/* ══════════════════════════════════════════════════════════
   RECORD DE RESULTADO DE PARTIDA
   Centralizado aquí para que tanto quit-to-menu como
   game-over lo llamen de la misma forma.
   ══════════════════════════════════════════════════════════ */

export async function _recordGameResult(result) {
  const game    = State.getState('game');
  const profile = State.getState('profile');
  if (!game.mode) return;

  const duration = game.startedAt
    ? Math.round((Date.now() - game.startedAt) / 1000)
    : 0;

  /* Guardar en historial de IDB */
  await DB.addHistory({
    mode:    game.mode,
    rounds:  game.round,
    duration,
    result,
  });

  /* Actualizar tiempo de juego total en perfil */
  const updatedProfile = await Storage.updateProfile({
    stats: {
      ...profile.stats,
      gamesPlayed:   profile.stats.gamesPlayed + 1,
      totalRounds:   profile.stats.totalRounds + game.round,
      totalPlaytime: profile.stats.totalPlaytime + duration,
    },
  });
  State.dispatch('SET_PROFILE', updatedProfile);
}




/* ── Arrancar la app ─────────────────────────────────────── */
init();
