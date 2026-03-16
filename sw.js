/* ============================================================
   sw.js — GRID App — Service Worker
   Estrategia: Cache-First con precaché en install.
   Todos los assets se cachean en la instalación para
   garantizar funcionamiento 100% offline desde el primer uso.

   Versión: incrementar CACHE_VERSION en cada deploy para
   invalidar el caché anterior y servir los assets nuevos.
   ============================================================ */

const CACHE_VERSION  = 'grid-v1';
const CACHE_STATIC   = `${CACHE_VERSION}-static`;
const CACHE_FONTS    = `${CACHE_VERSION}-fonts`;

/* Lista explícita de assets a precachear.
   Deben coincidir exactamente con las rutas del servidor.
   Si se añade un archivo JS/CSS nuevo, añadirlo aquí también. */
const PRECACHE_ASSETS = [
  /* Documento raíz */
  '/',
  '/index.html',

  /* Manifest y SW */
  '/manifest.webmanifest',

  /* CSS — orden de carga */
  '/css/tokens.css',
  '/css/base.css',
  '/css/animations.css',
  '/css/components.css',
  '/css/screens/menu.css',
  '/css/screens/game.css',
  '/css/screens/profile.css',
  '/css/screens/settings.css',
  '/css/screens/campaign.css',

  /* JS — módulo principal y árbol de dependencias */
  '/js/main.js',
  '/js/router.js',
  '/js/state.js',

  /* Datos */
  '/js/data/db.js',
  '/js/data/storage.js',
  '/js/data/migrations.js',

  /* Audio */
  '/js/audio/synth.js',

  /* Motor de juego */
  '/js/game/engine.js',
  '/js/game/grid.js',
  '/js/game/achievements.js',

  /* Modos */
  '/js/game/modes/classic.js',
  '/js/game/modes/expansion.js',
  '/js/game/modes/chaos.js',
  '/js/game/modes/nightmare.js',
  '/js/game/modes/zen.js',
  '/js/game/modes/timeattack.js',
  '/js/game/modes/melody.js',
  '/js/game/modes/duel.js',
  '/js/game/modes/campaign.js',

  /* Pantallas */
  '/js/screens/splash.js',
  '/js/screens/menu.js',
  '/js/screens/game-screen.js',
  '/js/screens/profile.js',
  '/js/screens/settings.js',
  '/js/screens/leaderboard.js',
  '/js/screens/campaign-map.js',
  '/js/screens/pause.js',
  '/js/screens/game-over.js',
  '/js/screens/online-lobby.js',
  '/js/screens/guest-screen.js',
  '/js/screens/notifications.js',

  /* Red */
  '/js/net/peer.js',
  '/js/net/online-engine.js',
  '/js/net/player-avatar.js',

  /* Iconos PWA */
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

/* URLs de fuentes de Google Fonts que también se cachean.
   Se separan en su propio caché porque tienen URLs largas
   con parámetros y se invalidan independientemente. */
const FONT_ORIGINS = [
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
];


/* ── INSTALL: precachear todos los assets estáticos ──────── */
self.addEventListener('install', event => {
  event.waitUntil(
    Promise.all([
      /* Assets estáticos del juego */
      caches.open(CACHE_STATIC).then(cache => {
        return cache.addAll(PRECACHE_ASSETS).catch(err => {
          /* Si falla algún asset no bloqueamos la instalación.
             El juego intentará cargarlo en la siguiente visita. */
          console.warn('[SW] Precaché parcial, algunos assets fallaron:', err);
        });
      }),
      /* El caché de fuentes se abre pero no precachea:
         las fuentes se cachean al primer fetch. */
      caches.open(CACHE_FONTS),
    ]).then(() => {
      /* Activar el nuevo SW inmediatamente sin esperar a que
         se cierren las pestañas con el SW anterior. */
      return self.skipWaiting();
    })
  );
});


/* ── ACTIVATE: limpiar cachés de versiones anteriores ───── */
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys
          /* Eliminar cachés que no pertenezcan a la versión actual */
          .filter(key => key.startsWith('grid-') && !key.startsWith(CACHE_VERSION))
          .map(key => {
            console.log('[SW] Eliminando caché obsoleto:', key);
            return caches.delete(key);
          })
      );
    }).then(() => {
      /* Tomar el control de todos los clientes abiertos de inmediato */
      return self.clients.claim();
    })
  );
});


/* ── FETCH: estrategia Cache-First ───────────────────────── */
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  /* Solo interceptamos GET. Las peticiones POST/PUT/etc
     (que no deberían existir en esta app offline) pasan directo. */
  if (request.method !== 'GET') return;

  /* Determinar qué caché usar según el origen de la request */
  const isFontRequest = FONT_ORIGINS.some(origin =>
    url.href.startsWith(origin)
  );

  if (isFontRequest) {
    event.respondWith(handleFontFetch(request));
    return;
  }

  /* Para todos los assets del juego: Cache-First */
  event.respondWith(handleStaticFetch(request));
});


/* ── Cache-First para assets estáticos ──────────────────── */
async function handleStaticFetch(request) {
  const cache    = await caches.open(CACHE_STATIC);
  const cached   = await cache.match(request);

  /* Si está en caché, devolverlo inmediatamente */
  if (cached) {
    return cached;
  }

  /* Si no está en caché (primera visita o asset nuevo),
     fetchar de la red y guardar en caché para las próximas. */
  try {
    const response = await fetch(request);

    /* Solo cachear respuestas válidas */
    if (response && response.status === 200 && response.type === 'basic') {
      const responseToCache = response.clone();
      cache.put(request, responseToCache);
    }

    return response;
  } catch {
    /* Si la red falla y no hay caché: devolver un fallback mínimo.
       Para el documento raíz devolvemos el index.html cacheado. */
    const fallback = await cache.match('/index.html');
    if (fallback) return fallback;

    /* Si no hay ni fallback, la respuesta fallará naturalmente */
    return new Response('Sin conexión', {
      status: 503,
      headers: { 'Content-Type': 'text/plain' },
    });
  }
}


/* ── Stale-While-Revalidate para fuentes ─────────────────── */
/* Las fuentes de Google Fonts cambian raramente.
   Servimos la versión cacheada y actualizamos en background. */
async function handleFontFetch(request) {
  const cache  = await caches.open(CACHE_FONTS);
  const cached = await cache.match(request);

  /* Fetch en background para revalidar */
  const networkPromise = fetch(request).then(response => {
    if (response && response.status === 200) {
      cache.put(request, response.clone());
    }
    return response;
  }).catch(() => null);

  /* Si tenemos la fuente cacheada, la devolvemos inmediatamente */
  return cached || networkPromise;
}


/* ── Mensajes desde el cliente ───────────────────────────── */
/* El cliente puede pedir al SW que limpie el caché (debug)
   o que se actualice. */
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data && event.data.type === 'CLEAR_CACHE') {
    caches.keys().then(keys =>
      Promise.all(keys.map(k => caches.delete(k)))
    ).then(() => {
      event.ports[0]?.postMessage({ success: true });
    });
  }
});
