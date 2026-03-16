/* ============================================================
   js/game/modes/online.js — GRID App
   Modo Online: HOST corre el engine, GUEST es espejo.

   Este config lo usa SOLO el HOST en game-screen.js.
   Actúa como un modo normal del engine pero intercepta
   cada evento para retransmitirlo al GUEST vía OnlineEngine.

   El GUEST no usa este archivo — tiene su propia pantalla
   (guest-screen.js) que recibe los mensajes y renderiza.
   ============================================================ */

import OnlineEngine from '../../net/online-engine.js';
import Synth        from '../../audio/synth.js';

/* Estado interno del modo */
let _guestReady    = false;
let _waitingGuest  = null;  // resolve() de la promesa que espera READY
let _opponentLives = 3;
let _onOpponentUpdate = null;  // callback para actualizar el HUD del rival

export const OnlineConfig = {
  id:              'online',
  initialGridSize: 3,
  initialLives:    3,
  noInputTimeout:  false,

  /* Configurar antes de startGame */
  setup({ onOpponentUpdate }) {
    _guestReady       = false;
    _opponentLives    = 3;
    _onOpponentUpdate = onOpponentUpdate ?? null;
  },

  async onGameStart(engine) {
    /* Inicializar el protocolo de red */
    OnlineEngine.init();

    /* Registrar el handler de inputs del GUEST:
       cuando llega INPUT del guest, el engine lo procesa */
    OnlineEngine.registerCallbacks({
      onGuestInput: (cellIndex) => {
        if (cellIndex === -1) {
          /* Señal READY del guest */
          _guestReady = true;
          _waitingGuest?.();
          _waitingGuest = null;
        } else {
          /* Input real del guest — el engine del HOST lo valida */
          engine.handleInputFromGuest(cellIndex);
        }
      },
    });

    /* Enviar GAME_START al GUEST para que monte su pantalla */
    OnlineEngine.sendGameStart(
      engine.gridSize,
      engine.lives,
      'online'
    );

    /* Esperar hasta recibir READY del guest (máx 15s) */
    await Promise.race([
      new Promise(resolve => { _waitingGuest = resolve; }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Guest timeout')), 15000)
      ),
    ]);
  },

  onRoundStart(engine, round) {
    /* Notificar al GUEST que empieza la ronda */
    /* La secuencia se enviará celda a celda en onCellShow */
  },

  onRoundComplete(engine) {
    OnlineEngine.sendRoundSuccess(engine.round, engine.score);
    return true;
  },

  onGenerateCell: null,

  /* Hook de flash: cada vez que el engine va a mostrar una celda,
     también la retransmite al GUEST */
  onCellShow(engine, cellIndex) {
    OnlineEngine.sendCellFlash(cellIndex);
  },

  /* Cuando comienza el turno del jugador */
  onPlayerTurnStart(engine) {
    OnlineEngine.sendPlayerTurn(engine.sequence.length);
  },

  onError(engine) {
    /* Transmitir la vida perdida al GUEST */
    OnlineEngine.sendInputResult(-1, false, engine.lives - 1);
    return true;  // sí pierde vida
  },

  onAfterError: null,

  checkVictory(engine) {
    /* Victoria si el rival perdió todas sus vidas */
    return _opponentLives <= 0;
  },

  getFlashSpeedMultiplier(engine) {
    /* Velocidad fija para compensar la latencia de red */
    return 0.9;
  },

  getInputTimeout(engine) {
    /* Timeout generoso para compensar latencia */
    return Math.max(6000, 10000 - engine.round * 150);
  },

  /* Accesores */
  getOpponentLives() { return _opponentLives; },
};
