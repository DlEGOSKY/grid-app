/* ============================================================
   js/net/online-engine.js — GRID App  v2
   Protocolo WebRTC HOST ↔ GUEST.

   FIX CRÍTICO v2: el READY del GUEST llegaba ANTES de que
   onGameStart registrara el handler → promesa nunca resolvía.
   Solución: el lobby coordina el handshake completo ANTES
   de navegar a la pantalla de juego. OnlineEngine es un
   singleton con cola de mensajes para no perder nada.
   ============================================================ */

import Peer from './peer.js';

/* Cola de mensajes recibidos antes de que los handlers estén listos */
const _queue = [];
let _initialized = false;
let _guestName   = null;   // nombre local cuando somos GUEST

const _cb = {
  onGuestReady:    null,
  onGuestInput:    null,
  onCellFlash:     null,
  onPlayerTurn:    null,
  onInputResult:   null,
  onRoundSuccess:  null,
  onGameOver:      null,
  onCountdown:     null,
  onGameStart:     null,
  onDisconnect:    null,
  onTurnPhase:     null,
  onWelcome:       null,   // GUEST recibe nombre del HOST
};

let _latency  = 0;
let _pingStart = 0;

/* ── Inicializar una sola vez en el lobby ─────────────────── */
function init() {
  if (_initialized) return;
  _initialized = true;
  Peer.onMessage(_handleMessage);
  Peer.onDisconnected(() => _cb.onDisconnect?.());
}

/* ── Reiniciar entre partidas ─────────────────────────────── */
function reset() {
  _initialized = false;
  _guestName   = null;
  _queue.length = 0;
  Object.keys(_cb).forEach(k => _cb[k] = null);
}

function setGuestName(name) { _guestName = name; }

function registerCallbacks(callbacks) {
  Object.assign(_cb, callbacks);
  /* Procesar mensajes encolados que llegaron antes del registro */
  while (_queue.length > 0) {
    _handleMessage(_queue.shift());
  }
}

/* ── HOST → GUEST ─────────────────────────────────────────── */
function sendWelcome(hostName)             { _send({ type:'WELCOME', hostName }); }
function sendGameStart(g, l, m)           { _send({ type:'GAME_START', gridSize:g, lives:l, mode:m }); }
function sendCountdown(n)                 { _send({ type:'COUNTDOWN', n }); }
function sendCellFlash(idx)               { _send({ type:'CELL_FLASH', cellIndex:idx }); }
function sendPlayerTurn(len)              { _send({ type:'PLAYER_TURN', sequenceLength:len }); }
function sendInputResult(idx, ok, lives)  { _send({ type:'INPUT_RESULT', cellIndex:idx, correct:ok, lives }); }
function sendRoundSuccess(round, score)   { _send({ type:'ROUND_SUCCESS', round, score }); }
function sendGameOver(result)             { _send({ type:'GAME_OVER', ...result }); }
function sendPing()                       { _pingStart = performance.now(); _send({ type:'PING' }); }
function sendTurnPhase(phase)             { _send({ type:'TURN_PHASE', phase }); }

/* ── GUEST → HOST ─────────────────────────────────────────── */
function sendReady(guestName)  { _send({ type:'READY', guestName }); }
function sendInput(cellIndex) { _send({ type:'INPUT', cellIndex }); }

/* ── Procesar mensajes ────────────────────────────────────── */
function _handleMessage(msg) {
  if (!msg?.type) return;

  switch (msg.type) {
    /* HOST recibe */
    case 'READY':
      if (_cb.onGuestReady) _cb.onGuestReady(msg.guestName ?? 'Rival');
      else _queue.push(msg);
      break;

    case 'INPUT':
      if (_cb.onGuestInput) _cb.onGuestInput(msg.cellIndex);
      else _queue.push(msg);
      break;

    case 'PONG':
      _latency = Math.round((performance.now() - _pingStart) / 2);
      break;

    /* GUEST recibe */
    case 'WELCOME':
      sendReady(_guestName ?? 'Rival');  // sendReady siempre, sin esperar callback
      if (_cb.onWelcome) _cb.onWelcome(msg.hostName ?? 'Host');
      else _queue.push(msg);  // encolar hostName para cuando llegue el handler
      break;

    case 'GAME_START':
      if (_cb.onGameStart) _cb.onGameStart({ gridSize:msg.gridSize, lives:msg.lives, mode:msg.mode });
      else _queue.push(msg);
      break;

    case 'COUNTDOWN':
      if (_cb.onCountdown) _cb.onCountdown(msg.n);
      else _queue.push(msg);
      break;

    case 'CELL_FLASH':
      if (_cb.onCellFlash) _cb.onCellFlash(msg.cellIndex);
      else _queue.push(msg);
      break;

    case 'PLAYER_TURN':
      if (_cb.onPlayerTurn) _cb.onPlayerTurn(msg.sequenceLength);
      else _queue.push(msg);
      break;

    case 'INPUT_RESULT':
      if (_cb.onInputResult) _cb.onInputResult({ cellIndex:msg.cellIndex, correct:msg.correct, lives:msg.lives });
      else _queue.push(msg);
      break;

    case 'ROUND_SUCCESS':
      if (_cb.onRoundSuccess) _cb.onRoundSuccess({ round:msg.round, score:msg.score });
      else _queue.push(msg);
      break;

    case 'GAME_OVER':
      if (_cb.onGameOver) _cb.onGameOver(msg);
      else _queue.push(msg);
      break;

    case 'PING':
      _send({ type:'PONG' });
      break;

    case 'TURN_PHASE':
      if (_cb.onTurnPhase) _cb.onTurnPhase(msg.phase);
      else _queue.push(msg);
      break;
  }
}

function _send(data) { Peer.send(data); }

function getLatency() { return _latency; }

export const OnlineEngine = {
  init, reset, registerCallbacks, setGuestName,
  sendWelcome, sendGameStart, sendCountdown,
  sendCellFlash, sendPlayerTurn, sendInputResult,
  sendRoundSuccess, sendGameOver, sendPing, sendTurnPhase,
  sendReady, sendInput,
  getLatency,
};

export default OnlineEngine;
