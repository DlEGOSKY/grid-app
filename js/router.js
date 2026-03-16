/* ============================================================
   js/router.js — GRID App
   Gestor de pantallas de la SPA.

   No modifica la URL (no hay hash, no hay history API).
   La app es completamente autónoma: el estado de navegación
   vive en un stack en memoria y en State.ui.

   Flujo de navegación:
     navigate(name, params) → fade-out actual → clonar template
       → montar screen → llamar onMount → fade-in nueva screen

   Cada módulo de pantalla (js/screens/*.js) exporta:
     { onMount(el, params), onUnmount(el) }
   El router llama a estos hooks en el momento correcto.
   ============================================================ */

import State from './state.js';

/* ── Registro de pantallas ───────────────────────────────── */
/* Mapa de nombre → módulo de pantalla.
   Se llena con registerScreen() desde main.js al inicializar.
   Separado del import para no crear dependencias circulares. */
const _registry = new Map();

/* ── Estado interno del router ───────────────────────────── */
const _stack  = [];   // stack de { name, el, params }
let _isTransitioning = false;

/* Contenedor raíz donde se montan las pantallas */
const _app = document.getElementById('app');


/* ══════════════════════════════════════════════════════════
   API PÚBLICA
   ══════════════════════════════════════════════════════════ */

/**
 * Registrar una pantalla con su módulo de comportamiento.
 * Llamar desde main.js antes de la primera navegación.
 *
 * @param {string} name       - Nombre de la pantalla (igual que data-screen).
 * @param {Object} screenModule - { onMount, onUnmount }
 */
function registerScreen(name, screenModule) {
  _registry.set(name, screenModule);
}

/**
 * Navegar a una pantalla nueva, apilándola sobre la actual.
 *
 * @param {string} name    - Nombre de la pantalla.
 * @param {Object} [params] - Parámetros opcionales pasados a onMount.
 */
async function navigate(name, params = {}) {
  if (_isTransitioning) return;
  if (_stack.length > 0 && _stack.at(-1).name === name) return;

  await _pushScreen(name, params, 'push');
  State.dispatch('UI_SCREEN_PUSH', { screen: name });
}

/**
 * Volver a la pantalla anterior en el stack.
 * Si el stack tiene solo una pantalla, no hace nada.
 */
async function back() {
  if (_isTransitioning) return;
  if (_stack.length <= 1) return;

  await _popScreen();
  State.dispatch('UI_SCREEN_POP');
}

/**
 * Reemplazar la pantalla actual (sin apilar).
 * Útil para game-over → menú sin que el usuario pueda
 * volver al estado de game-over con back().
 *
 * @param {string} name
 * @param {Object} [params]
 */
async function replace(name, params = {}) {
  if (_isTransitioning) return;

  await _pushScreen(name, params, 'replace');
  State.dispatch('UI_SCREEN_REPLACE', { screen: name });
}

/**
 * Volver al menú principal, limpiando todo el stack.
 */
async function goHome() {
  if (_isTransitioning) return;

  /* Desmontar silenciosamente todas las pantallas menos la nueva */
  while (_stack.length > 0) {
    const { el, name } = _stack.pop();
    _callUnmount(name, el);
    el.remove();
  }

  await _pushScreen('menu', {}, 'push');
  State.dispatch('UI_SCREEN_PUSH', { screen: 'menu' });
}

/**
 * Nombre de la pantalla actualmente visible.
 * @returns {string|null}
 */
function current() {
  return _stack.at(-1)?.name ?? null;
}


/* ══════════════════════════════════════════════════════════
   IMPLEMENTACIÓN INTERNA
   ══════════════════════════════════════════════════════════ */

/**
 * Montar una nueva pantalla sobre el stack.
 * @param {string} name
 * @param {Object} params
 * @param {'push'|'replace'} mode
 */
async function _pushScreen(name, params, mode) {
  _isTransitioning = true;

  /* 1. Clonar el template de la pantalla */
  const el = _cloneTemplate(name);
  if (!el) {
    console.error(`[Router] Template no encontrado: tpl-${name}`);
    _isTransitioning = false;
    return;
  }

  /* 2. Fade-out de la pantalla actual (si existe) */
  const current = _stack.at(-1);
  if (current) {
    await _fadeOut(current.el);

    if (mode === 'replace') {
      /* Desmontar y eliminar la pantalla reemplazada */
      _callUnmount(current.name, current.el);
      current.el.remove();
      _stack.pop();
    } else {
      /* En push: ocultar sin eliminar (permite back() eficiente) */
      current.el.classList.remove('is-active');
      current.el.style.display = 'none';
    }
  }

  /* 3. Añadir al DOM con opacity 0, sin is-active todavía */
  el.style.opacity = '0';
  _app.appendChild(el);

  /* 4. Llamar onMount antes del fade-in para que el módulo
        tenga el DOM disponible y pueda inyectar datos. */
  await _callMount(name, el, params);

  /* 5. Apilar */
  _stack.push({ name, el, params });

  /* 6. Fade-in */
  await _fadeIn(el);

  _isTransitioning = false;
}

/**
 * Desmontar la pantalla actual y restaurar la anterior.
 */
async function _popScreen() {
  _isTransitioning = true;

  const top  = _stack.at(-1);
  const prev = _stack.at(-2);

  /* 1. Fade-out de la pantalla actual */
  await _fadeOut(top.el);

  /* 2. Desmontar y eliminar */
  _callUnmount(top.name, top.el);
  top.el.remove();
  _stack.pop();

  /* 3. Restaurar y hacer fade-in de la pantalla anterior */
  if (prev) {
    prev.el.style.display = '';
    await _callResume(prev.name, prev.el, prev.params);
    await _fadeIn(prev.el);
  }

  _isTransitioning = false;
}

/**
 * Clonar el template de una pantalla.
 * @param {string} name
 * @returns {HTMLElement|null}
 */
function _cloneTemplate(name) {
  const tpl = document.getElementById(`tpl-${name}`);
  if (!tpl) return null;

  const fragment = tpl.content.cloneNode(true);
  /* El template contiene exactamente un elemento raíz (la section/div) */
  const el = fragment.firstElementChild;

  if (!el) return null;

  /* Asegurarse de que tiene la clase .screen para las transiciones */
  if (!el.classList.contains('screen') && !el.classList.contains('overlay')) {
    el.classList.add('screen');
  }

  return el;
}

/**
 * Fade-in de un elemento: opacity 0 → 1 en --dur-fast (200ms).
 */
function _fadeIn(el) {
  return new Promise(resolve => {
    /* Forzar reflow para que la transición se active */
    el.getBoundingClientRect();

    el.style.transition = `opacity var(--dur-fast) var(--ease-snap)`;
    el.style.opacity    = '1';
    el.classList.add('is-active');

    const onEnd = () => {
      el.removeEventListener('transitionend', onEnd);
      el.style.transition = '';
      resolve();
    };

    el.addEventListener('transitionend', onEnd, { once: true });

    /* Fallback: si la transición no dispara (reduced-motion),
       resolver después de un tick */
    setTimeout(resolve, 250);
  });
}

/**
 * Fade-out de un elemento: opacity 1 → 0 en --dur-fast (200ms).
 */
function _fadeOut(el) {
  return new Promise(resolve => {
    el.style.transition = `opacity var(--dur-fast) var(--ease-snap)`;
    el.style.opacity    = '0';

    const onEnd = () => {
      el.removeEventListener('transitionend', onEnd);
      el.style.transition = '';
      resolve();
    };

    el.addEventListener('transitionend', onEnd, { once: true });
    setTimeout(resolve, 250);
  });
}

/**
 * Llamar a onMount del módulo de pantalla con el elemento y parámetros.
 * Si el módulo no existe o onMount no está definido, es silencioso.
 */
async function _callMount(name, el, params) {
  const mod = _registry.get(name);
  try {
    await mod?.onMount?.(el, params);
  } catch (err) {
    console.error(`[Router] Error en onMount de "${name}":`, err);
  }
}

/**
 * Llamar a onUnmount del módulo de pantalla.
 * Sirve para limpiar listeners, timers y referencias del módulo.
 */
function _callUnmount(name, el) {
  const mod = _registry.get(name);
  try {
    mod?.onUnmount?.(el);
  } catch (err) {
    console.error(`[Router] Error en onUnmount de "${name}":`, err);
  }
}

/**
 * Llamar a onResume cuando una pantalla vuelve a ser visible tras back().
 * Permite que la pantalla refresque datos si algo cambió.
 */
async function _callResume(name, el, params) {
  const mod = _registry.get(name);
  try {
    await mod?.onResume?.(el, params);
  } catch (err) {
    console.error(`[Router] Error en onResume de "${name}":`, err);
  }
}


/* ══════════════════════════════════════════════════════════
   DELEGACIÓN DE EVENTOS GLOBAL
   En lugar de añadir listeners en cada módulo de pantalla,
   el router escucha todos los clicks en #app y delega según
   data-action. Los módulos de pantalla registran handlers
   para cada action con Router.onAction().
   ══════════════════════════════════════════════════════════ */

/* Mapa de action → handler global */
const _actionHandlers = new Map();

/**
 * Registrar un handler para un data-action global.
 * Llamar desde main.js o desde cada módulo de pantalla.
 *
 * @param {string}   action
 * @param {Function} handler - Recibe (event, element)
 */
function onAction(action, handler) {
  _actionHandlers.set(action, handler);
}

/* Listener único en #app — patrón de delegación de eventos.
   Un solo listener es mucho más eficiente que N listeners
   en N botones, especialmente con pantallas que se montan
   y desmontan constantemente.                             */
_app.addEventListener('click', (event) => {
  /* Buscar el elemento con data-action más cercano al click */
  const target = event.target.closest('[data-action]');
  if (!target) return;

  const action = target.dataset.action;

  /* Acciones de navegación manejadas directamente por el router */
  if (action === 'back') {
    back();
    return;
  }

  /* El resto va a los handlers registrados */
  const handler = _actionHandlers.get(action);
  if (handler) {
    handler(event, target);
  } else if (false) { // dev warnings disabled in production
    console.warn(`[Router] data-action sin handler: "${action}"`);
  }
});


/* ══════════════════════════════════════════════════════════
   UTILIDADES DE DOM PARA MÓDULOS DE PANTALLA
   Helpers que todos los módulos usan frecuentemente.
   Exportados aquí para no crear un módulo de utilidades aparte.
   ══════════════════════════════════════════════════════════ */

/**
 * Buscar un elemento por data-bind dentro de un contenedor.
 * @param {HTMLElement} root
 * @param {string}      bind
 * @returns {HTMLElement|null}
 */
function $ (root, bind) {
  return root.querySelector(`[data-bind="${bind}"]`);
}

/**
 * Buscar todos los elementos por data-bind.
 * @param {HTMLElement} root
 * @param {string}      bind
 * @returns {NodeList}
 */
function $$ (root, bind) {
  return root.querySelectorAll(`[data-bind="${bind}"]`);
}

/**
 * Buscar por selector CSS estándar dentro de un contenedor.
 * @param {HTMLElement} root
 * @param {string}      selector
 * @returns {HTMLElement|null}
 */
function $q (root, selector) {
  return root.querySelector(selector);
}


/* ── Exportaciones ───────────────────────────────────────── */
export const Router = {
  registerScreen,
  navigate,
  back,
  replace,
  goHome,
  current,
  onAction,
  $,
  $$,
  $q,
};

export default Router;

/* Named exports de utilidades DOM para import destructurado
   en los módulos de pantalla: import { $, $$, $q } from '../router.js' */
export { $, $$, $q };
