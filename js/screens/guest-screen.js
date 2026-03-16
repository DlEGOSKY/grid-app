/* ============================================================
   js/screens/guest-screen.js — GRID App
   Pantalla del GUEST en una partida online.

   El GUEST no corre el Engine. Recibe mensajes del HOST
   vía OnlineEngine y los renderiza directamente con Grid + Synth.
   Solo envía sus inputs de vuelta al HOST para validación.

   Flujo del GUEST:
     1. onMount → inicializa Grid → envía READY al HOST
     2. Recibe GAME_START → configura HUD
     3. Recibe COUNTDOWN → muestra cuenta atrás
     4. Recibe CELL_FLASH → flashea celdas (secuencia del HOST)
     5. Recibe PLAYER_TURN → habilita el grid, espera input
     6. Usuario toca celda → envía INPUT al HOST
     7. Recibe INPUT_RESULT → feedback correcto/error
     8. Recibe ROUND_SUCCESS / GAME_OVER → actualiza UI
   ============================================================ */

import Router, { $, $q } from '../router.js';
import State              from '../state.js';
import Grid               from '../game/grid.js';
import Synth              from '../audio/synth.js';
import OnlineEngine        from '../net/online-engine.js';
import Peer                from '../net/peer.js';
import { OnlineSession }   from './online-lobby.js';
import { createAvatarBubble, updateAvatarBubble } from '../net/player-avatar.js';

/* Estado de la sesión del GUEST */
let _el          = null;
let _lives       = 3;
let _score       = 0;
let _round       = 0;
let _seqLen      = 0;   // longitud de la secuencia actual
let _inputIdx    = 0;   // posición en la secuencia que toca ingresar
let _isMyTurn    = false;

export default {
  async onMount(el, params) {
    _el      = el;
    _lives   = 3;
    _score   = 0;
    _round   = 0;
    _isMyTurn = false;

    /* Inicializar Grid */
    const gridEl    = $(el, 'grid');
    const wrapperEl = $(el, 'grid-wrapper');

    Grid.init(gridEl, wrapperEl, {
      size: params.gridSize ?? 3,
      mode: 'online',
      onTap: (cellIndex) => _handleInput(cellIndex),
    });

    /* Configurar data-mode para CSS vars */
    el.dataset.mode = 'online';

    /* Actualizar HUD inicial */
    _updateHUD(el);

    /* Registrar callbacks del protocolo de red */
    OnlineEngine.init();
    OnlineEngine.registerCallbacks({
      onGameStart:    (data) => _onGameStart(el, data),
      onCountdown:    (n)    => _onCountdown(el, n),
      onCellFlash:    (idx)  => _onCellFlash(idx),
      onPlayerTurn:   (len)  => _onPlayerTurn(el, len),
      onInputResult:  (res)  => _onInputResult(el, res),
      onRoundSuccess: (data) => _onRoundSuccess(el, data),
      onGameOver:     (res)  => _onGameOver(el, res),
      onDisconnect:   ()     => _onDisconnect(el),
    });

    /* Montar burbujas de jugadores */
    _mountBubbles(el);

    /* Los mensajes del HOST ya están siendo procesados por online-engine
       (WELCOME ya lo manejó automáticamente → sendReady ya fue enviado).
       Solo registramos los callbacks de UI aquí. */

    /* Fase label inicial */
    const label = $(el, 'phase-label');
    if (label) {
      label.textContent   = 'Conectando al rival...';
      label.dataset.phase = 'wait';
    }

    /* Pausa */
    Router.onAction('pause', () => {
      Router.navigate('pause');
    });
  },

  onUnmount() {
    Grid.destroy();
    _el = null;
  },
};

/* ── Handlers de mensajes del HOST ───────────────────────── */

function _onGameStart(el, { gridSize, lives, mode }) {
  _lives = lives;
  Grid.resize(gridSize);
  _updateHUD(el);

  const label = $(el, 'mode-label');
  if (label) label.textContent = 'ONLINE';

  _setPhase(el, 'wait', 'Preparando partida...');
}

function _onCountdown(el, n) {
  _onCountdownTick(el, n);
  if (n > 0) Synth.playCountdownTick();
  else       Synth.playCountdownGo();
}

function _onCellFlash(cellIndex) {
  /* El HOST controla el timing del flash — nosotros solo lo mostramos */
  Grid.flashCell(cellIndex);
  Synth.playCell(cellIndex);
}

function _onPlayerTurn(el, sequenceLength) {
  _seqLen   = sequenceLength;
  _inputIdx = 0;
  _isMyTurn = true;
  Grid.setEnabled(true);
  Grid.setPlayerTurnPulse(true);
  _setPhase(el, 'input', '¡Tu turno!');
}

function _onInputResult(el, { cellIndex, correct, lives }) {
  if (correct) {
    /* Input correcto — flash de confirmación */
    if (cellIndex >= 0) Grid.flashCellInput(cellIndex);
    _inputIdx++;

    if (_inputIdx >= _seqLen) {
      /* Completó la secuencia — esperar confirmación de ROUND_SUCCESS */
      _isMyTurn = false;
      Grid.setEnabled(false);
      Grid.setPlayerTurnPulse(false);
      _setPhase(el, 'wait', '');
    }
  } else {
    /* Error */
    if (cellIndex >= 0) Grid.flashCellError(cellIndex);
    Synth.playError();
    _lives = lives;
    _isMyTurn = false;
    Grid.setEnabled(false);
    Grid.setPlayerTurnPulse(false);

    const { vibration } = State.getState('settings');
    if (vibration && navigator.vibrate) navigator.vibrate([100, 50, 100]);

    _updateLives(el);
    _setPhase(el, 'watch', 'Observa de nuevo...');
  }
}

function _onRoundSuccess(el, { round, score }) {
  _round = round;
  _score = score;
  Grid.animatePulseRing();
  Synth.playRoundSuccess();
  _updateHUD(el);
  _setPhase(el, 'watch', 'Observa la secuencia');
}

async function _onGameOver(el, result) {
  _isMyTurn = false;
  Grid.setEnabled(false);

  if (result.isNewRecord) {
    await Grid.animateNewRecord();
  } else {
    await Grid.animateGameOver();
  }

  /* Navegar a game-over con el resultado */
  Router.navigate('game-over', {
    result: {
      ...result,
      mode: 'online',
    },
  });
}

function _onDisconnect(el) {
  _isMyTurn = false;
  Grid.setEnabled(false);
  _setPhase(el, 'wait', 'Rival desconectado');

  /* Mostrar un overlay de desconexión y volver al menú */
  setTimeout(() => Router.goHome(), 2500);
}

/* ── Input del jugador (GUEST) ───────────────────────────── */
function _handleInput(cellIndex) {
  if (!_isMyTurn) return;

  /* Flash visual inmediato (feedback local, no esperamos confirmación) */
  Grid.flashCellInput(cellIndex);
  Synth.playCellInput(cellIndex);

  /* Enviar el input al HOST para validación */
  OnlineEngine.sendInput(cellIndex);

  /* Optimistic: deshabilitar hasta recibir INPUT_RESULT */
  /* (no deshabilitar totalmente para permitir más inputs seguidos) */
}

/* ── Helpers de HUD ──────────────────────────────────────── */

function _updateHUD(el) {
  _updateScore(el);
  _updateLives(el);

  const roundEl = $(el, 'round');
  if (roundEl) roundEl.textContent = String(_round || 1);
}

function _updateScore(el) {
  const scoreEl = $(el, 'score');
  if (!scoreEl) return;
  scoreEl.textContent = _score.toLocaleString();
  scoreEl.classList.remove('is-bumping');
  void scoreEl.offsetWidth;
  scoreEl.classList.add('is-bumping');
  scoreEl.addEventListener('animationend',
    () => scoreEl.classList.remove('is-bumping'), { once: true });
}

function _updateLives(el) {
  const container = $(el, 'lives-container');
  if (!container) return;
  container.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const dot = document.createElement('div');
    dot.className = 'lives__dot';
    if (i >= _lives) dot.classList.add('is-lost');
    container.appendChild(dot);
  }
}

function _setPhase(el, phase, text) {
  const label = $(el, 'phase-label');
  if (!label) return;
  label.textContent   = text;
  label.dataset.phase = phase;
}

/* ── Burbujas de jugadores ───────────────────────────────── */
function _mountBubbles(el) {
  const profile  = State.getState('profile');
  const myName   = profile.name ?? 'Jugador';
  const opName   = OnlineSession.opponentName ?? 'Host';

  const myBubble = createAvatarBubble({ name: myName, isMe: true,  lives: 3, active: false });
  const opBubble = createAvatarBubble({ name: opName, isMe: false, lives: 3, active: true  });
  const vs       = document.createElement('span');
  vs.className   = 'online-players__vs';
  vs.textContent = 'VS';

  const wrap = document.createElement('div');
  wrap.className = 'online-players';
  wrap.appendChild(myBubble);
  wrap.appendChild(vs);
  wrap.appendChild(opBubble);

  el.querySelector('.game__header')?.insertAdjacentElement('afterend', wrap);
  el._myBubble = myBubble;
  el._opBubble = opBubble;
}

/* ── Countdown overlay ───────────────────────────────────── */
function _onCountdownTick(el, n) {
  let overlay = $q(el, '.countdown-overlay');

  if (n === 0 && overlay) {
    const numEl = overlay.querySelector('.countdown-number');
    if (numEl) {
      numEl.textContent      = 'GO';
      numEl.style.animation  = 'none';
      void numEl.offsetWidth;
      numEl.style.animation  = '';
    }
    setTimeout(() => overlay?.remove(), 500);
    return;
  }

  if (!overlay && n > 0) {
    overlay = document.createElement('div');
    overlay.className = 'countdown-overlay';
    const numEl = document.createElement('div');
    numEl.className = 'countdown-number';
    overlay.appendChild(numEl);
    $(el, 'grid-wrapper')?.appendChild(overlay);
  }

  if (overlay && n > 0) {
    const numEl = overlay.querySelector('.countdown-number');
    if (numEl) {
      numEl.textContent     = String(n);
      numEl.style.animation = 'none';
      void numEl.offsetWidth;
      numEl.style.animation = '';
    }
  }
}
