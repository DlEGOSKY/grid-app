/* ============================================================
   js/screens/guest-screen.js — GRID App  v3
   Pantalla del GUEST en partida online con turnos alternados.

   Fases de turno (recibidas por TURN_PHASE):
     'host'       → HOST está ingresando, GUEST solo observa
     'guest'      → GUEST debe ingresar la secuencia
     'replay'     → HOST repite la secuencia (GUEST falló y reintenta)
     'host-error' → HOST cometió error, GUEST solo observa
   ============================================================ */

import Router, { $, $q } from '../router.js';
import State              from '../state.js';
import Grid               from '../game/grid.js';
import Synth              from '../audio/synth.js';
import OnlineEngine       from '../net/online-engine.js';
import Peer               from '../net/peer.js';
import { OnlineSession }  from './online-lobby.js';
import { createAvatarBubble, updateAvatarBubble } from '../net/player-avatar.js';

let _el          = null;
let _lives       = 3;
let _score       = 0;
let _round       = 0;
let _seqLen      = 0;
let _inputIdx    = 0;
let _isMyTurn    = false;
let _myBubble    = null;
let _opBubble    = null;

export default {
  async onMount(el, params) {
    _el       = el;
    _lives    = 3;
    _score    = 0;
    _round    = 0;
    _isMyTurn = false;

    const gridEl    = $(el, 'grid');
    const wrapperEl = $(el, 'grid-wrapper');

    Grid.init(gridEl, wrapperEl, {
      size:  params.gridSize ?? 3,
      mode:  'online',
      onTap: (cellIndex) => _handleInput(cellIndex),
    });

    el.dataset.mode = 'online';
    _updateHUD(el);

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
      onTurnPhase:    (ph)   => _onTurnPhase(el, ph),
    });

    _mountBubbles(el);

    const label = $(el, 'phase-label');
    if (label) {
      label.textContent   = 'Conectando al rival...';
      label.dataset.phase = 'wait';
    }

    Router.onAction('pause', () => Router.navigate('pause'));
  },

  onUnmount() {
    Grid.destroy();
    _el = _myBubble = _opBubble = null;
  },
};

/* ── Fases de turno ──────────────────────────────────────── */

function _onTurnPhase(el, phase) {
  switch (phase) {
    case 'host':
      /* Es el turno del HOST — GUEST solo observa */
      _isMyTurn = false;
      Grid.setEnabled(false);
      Grid.setPlayerTurnPulse(false);
      _setPhase(el, 'watch', 'Rival ingresando...');
      /* Burbujas: rival activo, yo inactivo */
      if (_myBubble) updateAvatarBubble(_myBubble, { lives: _lives, active: false });
      if (_opBubble) updateAvatarBubble(_opBubble, { lives: 3,      active: true  });
      break;

    case 'guest':
      /* Es el turno del GUEST (yo) */
      _inputIdx = 0;
      _isMyTurn = true;
      Grid.setEnabled(true);
      Grid.setPlayerTurnPulse(true);
      _setPhase(el, 'input', '¡Tu turno!');
      if (_myBubble) updateAvatarBubble(_myBubble, { lives: _lives, active: true  });
      if (_opBubble) updateAvatarBubble(_opBubble, { lives: 3,      active: false });
      break;

    case 'replay':
      /* El HOST va a repetir la secuencia después de error del GUEST */
      _isMyTurn = false;
      Grid.setEnabled(false);
      Grid.setPlayerTurnPulse(false);
      _setPhase(el, 'watch', 'Observa de nuevo...');
      if (_myBubble) updateAvatarBubble(_myBubble, { lives: _lives, active: false });
      if (_opBubble) updateAvatarBubble(_opBubble, { lives: 3,      active: false });
      break;

    case 'host-error':
      /* El HOST cometió error */
      _isMyTurn = false;
      Grid.setEnabled(false);
      _setPhase(el, 'watch', 'Rival falló...');
      break;
  }
}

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
  Grid.flashCell(cellIndex);
  Synth.playCell(cellIndex);
}

function _onPlayerTurn(el, sequenceLength) {
  _seqLen   = sequenceLength;
  _inputIdx = 0;
  /* No habilitamos el grid aquí — esperamos el TURN_PHASE 'guest' */
  /* (que llega justo antes de PLAYER_TURN desde el HOST) */
}

function _onInputResult(el, { cellIndex, correct, lives }) {
  if (correct) {
    /* El tracking de _inputIdx y el flash ya se hicieron optimistamente
       en _handleInput. _onInputResult solo actúa en caso de ERROR. */
    return;
  }

  /* Error — HOST rechazó el input */
  if (cellIndex >= 0) Grid.flashCellError(cellIndex);
  Synth.playError();
  _lives = lives;
  _isMyTurn = false;
  _inputIdx = 0;
  Grid.setEnabled(false);
  Grid.setPlayerTurnPulse(false);

  const { vibration } = State.getState('settings');
  if (vibration && navigator.vibrate) navigator.vibrate([100, 50, 100]);

  _updateLives(el);
  if (_myBubble) updateAvatarBubble(_myBubble, { lives: _lives, active: false });
  _setPhase(el, 'watch', 'Observa de nuevo...');
}

function _onRoundSuccess(el, { round, score }) {
  _round = round;
  _score = score;
  Grid.animatePulseRing();
  Synth.playRoundSuccess();
  _updateHUD(el);
  _setPhase(el, 'watch', 'Observa la secuencia');
  if (_myBubble) updateAvatarBubble(_myBubble, { lives: _lives, active: false });
  if (_opBubble) updateAvatarBubble(_opBubble, { lives: 3,      active: false });
}

async function _onGameOver(el, result) {
  _isMyTurn = false;
  Grid.setEnabled(false);

  if (result.winner === 'host') {
    /* El HOST ganó — GUEST perdió */
    await Grid.animateGameOver();
  } else if (result.isNewRecord) {
    await Grid.animateNewRecord();
  } else {
    await Grid.animateGameOver();
  }

  Router.navigate('game-over', { result: { ...result, mode: 'online' } });
}

function _onDisconnect(el) {
  _isMyTurn = false;
  Grid.setEnabled(false);
  _setPhase(el, 'wait', 'Rival desconectado');
  setTimeout(() => Router.goHome(), 2500);
}

/* ── Input del GUEST ─────────────────────────────────────── */
function _handleInput(cellIndex) {
  if (!_isMyTurn) return;

  /* Feedback visual inmediato */
  Grid.flashCellInput(cellIndex);
  Synth.playCellInput(cellIndex);

  /* Enviar al HOST para validación */
  OnlineEngine.sendInput(cellIndex);

  /* Actualizar índice local (optimista) */
  _inputIdx++;
  if (_inputIdx >= _seqLen) {
    _isMyTurn = false;
    Grid.setEnabled(false);
    Grid.setPlayerTurnPulse(false);
  }
}

/* ── HUD ─────────────────────────────────────────────────── */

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
  const profile    = State.getState('profile');
  const myName     = profile.name ?? 'Jugador';
  const mySaved    = profile.avatarColor ?? null;
  const opName     = OnlineSession.opponentName ?? 'Host';

  _myBubble = createAvatarBubble({ name: myName, savedColor: mySaved, isMe: true,  lives: 3, active: false });
  _opBubble = createAvatarBubble({ name: opName, isMe: false, lives: 3, active: false });

  const vs       = document.createElement('span');
  vs.className   = 'online-players__vs';
  vs.textContent = 'VS';

  const wrap     = document.createElement('div');
  wrap.className = 'online-players';
  wrap.appendChild(_myBubble);
  wrap.appendChild(vs);
  wrap.appendChild(_opBubble);

  /* Insertar DESPUÉS del header para que quede sobre el grid */
  el.querySelector('.game__header')?.insertAdjacentElement('afterend', wrap);

  el._myBubble = _myBubble;
  el._opBubble = _opBubble;
}

/* ── Countdown overlay ───────────────────────────────────── */
function _onCountdownTick(el, n) {
  let overlay = $q(el, '.countdown-overlay');

  if (n === 0 && overlay) {
    const numEl = overlay.querySelector('.countdown-number');
    if (numEl) {
      numEl.textContent     = 'GO';
      numEl.style.animation = 'none';
      void numEl.offsetWidth;
      numEl.style.animation = '';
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
