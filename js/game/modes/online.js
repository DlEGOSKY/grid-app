/* ============================================================
   js/game/modes/online.js — GRID App  v3
   Modo Online: HOST corre el engine, GUEST espejo.

   TURNOS ALTERNADOS v3:
     1. Ambos ven la secuencia (CELL_FLASH broadcast)
     2. Turno HOST: HOST ingresa, GUEST observa
     3. Turno GUEST: GUEST ingresa, HOST observa
     4. Si ambos completan → siguiente ronda
     5. Si alguno falla → pierde vida, vuelve a ver la secuencia
   ============================================================ */

import OnlineEngine from '../../net/online-engine.js';
import Synth        from '../../audio/synth.js';

let _opponentLives     = 3;
let _onOpponentUpdate  = null;
let _guestPhase        = 'idle';     // 'idle' | 'inputting'
let _guestSeq          = [];
let _guestInputIdx     = 0;
let _resolveGuestDone  = null;
let _hostBlocked       = false;

function _wait(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function _handleGuestTurnInput(cellIndex) {
  if (_guestPhase !== 'inputting') return;

  const expected = _guestSeq[_guestInputIdx];

  if (cellIndex === expected) {
    OnlineEngine.sendInputResult(cellIndex, true, _opponentLives);
    _guestInputIdx++;
    if (_guestInputIdx >= _guestSeq.length) {
      _guestPhase = 'idle';
      _resolveGuestDone?.({ success: true });
    }
  } else {
    _opponentLives = Math.max(0, _opponentLives - 1);
    OnlineEngine.sendInputResult(cellIndex, false, _opponentLives);
    _guestPhase = 'idle';
    if (_onOpponentUpdate) _onOpponentUpdate({ lives: _opponentLives, active: false });
    _resolveGuestDone?.({ success: false });
  }
}

async function _runGuestTurn(engine) {
  let done = false;
  while (!done) {
    OnlineEngine.sendTurnPhase('guest');
    OnlineEngine.sendPlayerTurn(_guestSeq.length);
    _guestInputIdx = 0;
    _guestPhase    = 'inputting';
    if (_onOpponentUpdate) _onOpponentUpdate({ lives: _opponentLives, active: true });

    const result = await new Promise(resolve => { _resolveGuestDone = resolve; });
    _resolveGuestDone = null;

    if (result.success) {
      OnlineEngine.sendRoundSuccess(engine.round, engine.score);
      done = true;
    } else {
      if (_opponentLives <= 0) {
        done = true;
      } else {
        /* Repetir secuencia al GUEST antes de reintentar */
        OnlineEngine.sendTurnPhase('replay');
        await _wait(600);
        for (const idx of _guestSeq) {
          OnlineEngine.sendCellFlash(idx);
          await _wait(700);
        }
        await _wait(400);
      }
    }
  }
}

export const OnlineConfig = {
  id:              'online',
  initialGridSize: 3,
  initialLives:    3,
  noInputTimeout:  false,

  setup({ onOpponentUpdate }) {
    _opponentLives    = 3;
    _onOpponentUpdate = onOpponentUpdate ?? null;
    _hostBlocked      = false;
    _guestPhase       = 'idle';
  },

  onGameStart(engine) {
    OnlineEngine.registerCallbacks({
      onGuestInput: (cellIndex) => {
        if (_guestPhase === 'inputting') {
          _handleGuestTurnInput(cellIndex);
        }
      },
    });
    OnlineEngine.sendGameStart(engine.gridSize, engine.lives, 'online');
  },

  onCellShow(engine, cellIndex) {
    OnlineEngine.sendCellFlash(cellIndex);
  },

  onPlayerTurnStart(engine) {
    /* Solo actualizar _guestSeq y enviar la señal 'host' la primera vez
       (cuando _inputIndex = 0, inicio del turno del HOST para esta secuencia).
       En rondas con secuencia larga, el engine vuelve a WAITING tras cada
       input correcto del HOST — no queremos reenviar el mensaje. */
    const isFirstEntry = engine.sequence.length !== _guestSeq.length
      || engine.sequence[engine.sequence.length - 1] !== _guestSeq[_guestSeq.length - 1];

    _guestSeq    = [...engine.sequence];
    _hostBlocked = false;

    if (isFirstEntry) {
      OnlineEngine.sendTurnPhase('host');
      if (_onOpponentUpdate) _onOpponentUpdate({ lives: _opponentLives, active: false });
    }
  },

  async onRoundComplete(engine) {
    _hostBlocked = true;
    await _runGuestTurn(engine);
    _hostBlocked = false;

    if (_opponentLives <= 0) {
      OnlineEngine.sendGameOver({
        winner: 'host', score: engine.score, round: engine.round,
        maxCombo: 0, isVictory: false,
      });
      engine.triggerGameOver();
      return false;
    }
    return true;
  },

  onError(engine) {
    OnlineEngine.sendTurnPhase('host-error');
    return true;
  },

  checkVictory(engine) {
    return _opponentLives <= 0;
  },

  isHostBlocked() {
    return _hostBlocked;
  },

  getFlashSpeedMultiplier() { return 0.9; },

  getInputTimeout(engine) {
    return Math.max(6000, 10000 - engine.round * 150);
  },

  getOpponentLives() { return _opponentLives; },
};
