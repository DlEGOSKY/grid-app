/* ============================================================
   js/game/modes/duel.js
   Modo Duelo: 2 jugadores locales en el mismo dispositivo.

   Variantes:
   ALTERNADO  — los jugadores se turnan. El que falla pierde 1 vida.
                Gana quien sobreviva cuando el rival llega a 0 vidas.
   SABOTAJE   — el jugador 1 juega normal; el jugador 2 puede
                añadir celdas falsas a la secuencia del rival.
   CARRERA    — ambos ven la misma secuencia. El primero en
                completarla correctamente gana la ronda.

   Solo implementamos ALTERNADO en el engine base.
   SABOTAJE y CARRERA requieren UI separada y se documentan
   como extensión futura.
   ============================================================ */

import Storage from '../../data/storage.js';
import DB      from '../../data/db.js';
import State   from '../../state.js';

export const DUEL_VARIANTS = {
  ALTERNADO: 'alternado',
  SABOTAJE:  'sabotaje',
  CARRERA:   'carrera',
};

/* ── Estado interno del modo ─────────────────────────────── */
let _variant          = DUEL_VARIANTS.ALTERNADO;
let _currentPlayer    = 0;  // 0 o 1
let _playerNames      = ['Jugador 1', 'Jugador 2'];
let _playerLives      = [3, 3];
let _onPlayerChange   = null;  // game-screen.js registra para actualizar el HUD

export const DuelConfig = {
  id:              'duel',
  initialGridSize: 3,
  initialLives:    3,
  noInputTimeout:  false,

  /* Configurar el duelo antes de startGame */
  setup({ variant, player1, player2 }) {
    _variant       = variant ?? DUEL_VARIANTS.ALTERNADO;
    _playerNames   = [player1 ?? 'J1', player2 ?? 'J2'];
    _playerLives   = [3, 3];
    _currentPlayer = 0;
  },

  setOnPlayerChange(cb) { _onPlayerChange = cb; },

  onGameStart(engine) {
    _currentPlayer = 0;
    _playerLives   = [3, 3];
    _onPlayerChange?.(_currentPlayer, _playerNames, _playerLives);
  },

  onRoundStart(engine, round) {
    /* Notificar qué jugador tiene el turno */
    _onPlayerChange?.(_currentPlayer, _playerNames, _playerLives);
  },

  async onRoundComplete(engine) {
    /* En ALTERNADO: al completar una ronda, cambiar de turno */
    if (_variant === DUEL_VARIANTS.ALTERNADO) {
      _currentPlayer = _currentPlayer === 0 ? 1 : 0;
      _onPlayerChange?.(_currentPlayer, _playerNames, _playerLives);
    }
    return true;
  },

  onGenerateCell: null,

  onError(engine) {
    /* Descontar una vida al jugador actual */
    _playerLives[_currentPlayer] = Math.max(0, _playerLives[_currentPlayer] - 1);
    _onPlayerChange?.(_currentPlayer, _playerNames, _playerLives);

    /* Si el jugador actual se queda sin vidas, fin del juego */
    if (_playerLives[_currentPlayer] <= 0) {
      return true;  // el engine procesará el game over
    }

    /* Cambiar de turno tras el error */
    if (_variant === DUEL_VARIANTS.ALTERNADO) {
      _currentPlayer = _currentPlayer === 0 ? 1 : 0;
      _onPlayerChange?.(_currentPlayer, _playerNames, _playerLives);
    }

    return false; // no usar la lógica de vidas del engine base
  },

  onAfterError: null,

  checkVictory(engine) {
    /* Victoria si algún jugador tiene 0 vidas */
    return _playerLives[0] <= 0 || _playerLives[1] <= 0;
  },

  getFlashSpeedMultiplier(engine) {
    return Math.max(0.6, 1 - engine.round * 0.007);
  },

  getInputTimeout(engine) {
    return Math.max(4000, 9000 - engine.round * 200);
  },

  /* Guardar resultado del duelo en DB */
  async saveResult(engine) {
    const winner = _playerLives[0] > 0 ? _playerNames[0] : _playerNames[1];
    await DB.addDuel({
      player1: _playerNames[0],
      player2: _playerNames[1],
      variant: _variant,
      winner,
      rounds:  engine.round,
    });

    /* Actualizar historial de duelo en Preferences */
    const history = await Storage.getDuelHistory();
    const isP1Win = _playerLives[0] > 0;
    await Storage.saveDuelHistory({
      players: _playerNames,
      wins:    history.wins + (isP1Win ? 1 : 0),
      losses:  history.losses + (isP1Win ? 0 : 1),
    });

    return winner;
  },

  /* Accesores para game-screen.js */
  getPlayerNames()  { return [..._playerNames]; },
  getPlayerLives()  { return [..._playerLives]; },
  getCurrentPlayer(){ return _currentPlayer; },
  getVariant()      { return _variant; },
};
