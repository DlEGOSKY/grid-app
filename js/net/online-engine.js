/* ============================================================
   js/net/online-engine.js — GRID App
   Protocolo de comunicación entre el engine de juego y WebRTC.

   HOST corre el Engine real. En cada evento del engine,
   serializa y envía el estado al GUEST via DataChannel.

   GUEST no corre el Engine. Recibe mensajes del HOST
   y los convierte en llamadas directas a Grid + Synth.

   TIPOS DE MENSAJE:
   ┌─────────────────────────────────────────────────────┐
   │ HOST → GUEST                                        │
   │  GAME_START    { gridSize, lives, mode }            │
   │  COUNTDOWN     { n: 3|2|1|0 }                      │
   │  CELL_FLASH    { cellIndex }                        │
   │  PLAYER_TURN   { sequence.length }                  │
   │  INPUT_RESULT  { cellIndex, correct, lives }        │
   │  ROUND_SUCCESS { round, score }                     │
   │  GAME_OVER     { score, round, isNewRecord }        │
   │  PING          {}                                   │
   ├─────────────────────────────────────────────────────┤
   │ GUEST → HOST                                        │
   │  READY         {}                                   │
   │  INPUT         { cellIndex }                        │
   │  PONG          {}                                   │
   └─────────────────────────────────────────────────────┘
   ============================================================ */

import Peer from './peer.js';

/* ── Callbacks registrados por las pantallas ─────────────── */
const _cb = {
  onGuestInput:    null,   // HOST usa: (cellIndex) => Engine.handleInput(idx)
  onCellFlash:     null,   // GUEST usa: (cellIndex) => Grid.flashCell(idx)
  onPlayerTurn:    null,   // GUEST usa: () => Grid.setEnabled(true)
  onInputResult:   null,   // GUEST usa: ({ correct, cellIndex, lives })
  onRoundSuccess:  null,   // GUEST usa: ({ round, score })
  onGameOver:      null,   // GUEST usa: (result)
  onCountdown:     null,   // GUEST usa: (n)
  onGameStart:     null,   // GUEST usa: ({ gridSize, lives, mode })
  onDisconnect:    null,   // ambos: () => void
};

/* Latencia promedio en ms (calculada con PING/PONG) */
let _latency = 0;
let _pingStart = 0;

/* ── API pública ─────────────────────────────────────────── */

/**
 * Registrar callbacks para eventos de red.
 * Llamar desde game-screen.js (HOST) o guest-screen.js (GUEST).
 */
function registerCallbacks(callbacks) {
  Object.assign(_cb, callbacks);
}

/**
 * Inicializar el protocolo y empezar a escuchar mensajes.
 * Llamar UNA VEZ tras establecer la conexión P2P.
 */
function init() {
  Peer.onMessage(_handleMessage);
  Peer.onDisconnected(() => {
    _cb.onDisconnect?.();
  });

  /* Ping periódico para mantener la conexión y medir latencia */
  if (Peer.getRole() === 'host') {
    setInterval(_sendPing, 5000);
  }
}

/* ── HOST: enviar eventos del engine al GUEST ────────────── */

function sendGameStart(gridSize, lives, mode) {
  _send({ type: 'GAME_START', gridSize, lives, mode });
}

function sendCountdown(n) {
  _send({ type: 'COUNTDOWN', n });
}

function sendCellFlash(cellIndex) {
  _send({ type: 'CELL_FLASH', cellIndex });
}

function sendPlayerTurn(sequenceLength) {
  _send({ type: 'PLAYER_TURN', sequenceLength });
}

function sendInputResult(cellIndex, correct, lives) {
  _send({ type: 'INPUT_RESULT', cellIndex, correct, lives });
}

function sendRoundSuccess(round, score) {
  _send({ type: 'ROUND_SUCCESS', round, score });
}

function sendGameOver(result) {
  _send({ type: 'GAME_OVER', ...result });
}

/* ── GUEST: enviar input al HOST ─────────────────────────── */

function sendReady() {
  _send({ type: 'READY' });
}

function sendInput(cellIndex) {
  _send({ type: 'INPUT', cellIndex });
}

/* ── Procesar mensajes recibidos ─────────────────────────── */

function _handleMessage(msg) {
  if (!msg?.type) return;

  switch (msg.type) {

    /* HOST recibe: */
    case 'READY':
      /* GUEST está listo — el HOST puede arrancar el engine */
      _cb.onGuestInput?.(-1);  // señal especial: guest listo
      break;

    case 'INPUT':
      /* GUEST envió un input — HOST lo procesa en su engine */
      _cb.onGuestInput?.(msg.cellIndex);
      break;

    case 'PONG':
      _latency = Math.round((performance.now() - _pingStart) / 2);
      break;

    /* GUEST recibe: */
    case 'GAME_START':
      _cb.onGameStart?.({ gridSize: msg.gridSize, lives: msg.lives, mode: msg.mode });
      break;

    case 'COUNTDOWN':
      _cb.onCountdown?.(msg.n);
      break;

    case 'CELL_FLASH':
      _cb.onCellFlash?.(msg.cellIndex);
      break;

    case 'PLAYER_TURN':
      _cb.onPlayerTurn?.(msg.sequenceLength);
      break;

    case 'INPUT_RESULT':
      _cb.onInputResult?.({
        cellIndex: msg.cellIndex,
        correct:   msg.correct,
        lives:     msg.lives,
      });
      break;

    case 'ROUND_SUCCESS':
      _cb.onRoundSuccess?.({ round: msg.round, score: msg.score });
      break;

    case 'GAME_OVER':
      _cb.onGameOver?.({
        score:       msg.score,
        round:       msg.round,
        isNewRecord: msg.isNewRecord,
        isVictory:   msg.isVictory,
        xpGained:    msg.xpGained,
        winner:      msg.winner,
      });
      break;

    case 'PING':
      _send({ type: 'PONG' });
      break;
  }
}

function _send(data) {
  Peer.send(data);
}

function _sendPing() {
  _pingStart = performance.now();
  _send({ type: 'PING' });
}

function getLatency() { return _latency; }

export const OnlineEngine = {
  init,
  registerCallbacks,
  /* HOST */
  sendGameStart,
  sendCountdown,
  sendCellFlash,
  sendPlayerTurn,
  sendInputResult,
  sendRoundSuccess,
  sendGameOver,
  /* GUEST */
  sendReady,
  sendInput,
  /* Utils */
  getLatency,
};

export default OnlineEngine;
