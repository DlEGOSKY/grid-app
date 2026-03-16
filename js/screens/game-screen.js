/* ============================================================
   js/screens/game-screen.js — GRID App
   Pantalla de juego activo. Orquesta Engine + Grid + HUD.
   Es el pegamento entre el motor de juego y la UI.
   ============================================================ */

import Router  from '../router.js';
import State   from '../state.js';
import Engine  from '../game/engine.js';
import Grid    from '../game/grid.js';
import Synth   from '../audio/synth.js';
import { $, $q } from '../router.js';

/* Importar configuraciones de modos */
import { Classic2Config, Classic3Config } from '../game/modes/classic.js';
import { ExpansionConfig }  from '../game/modes/expansion.js';
import { ChaosConfig }      from '../game/modes/chaos.js';
import { NightmareConfig }  from '../game/modes/nightmare.js';
import { ZenConfig }        from '../game/modes/zen.js';
import { TimeAttackConfig } from '../game/modes/timeattack.js';
import { MelodyConfig, MELODY_SUBMODES } from '../game/modes/melody.js';
import { DuelConfig }       from '../game/modes/duel.js';
import { CampaignConfig }   from '../game/modes/campaign.js';
import { OnlineConfig }    from '../game/modes/online.js';
import OnlineEngine        from '../net/online-engine.js';
import Peer                from '../net/peer.js';
import { OnlineSession }   from './online-lobby.js';
import { createAvatarBubble, updateAvatarBubble } from '../net/player-avatar.js';

const MODE_CONFIGS = {
  classic2:   Classic2Config,
  classic3:   Classic3Config,
  expansion:  ExpansionConfig,
  chaos:      ChaosConfig,
  nightmare:  NightmareConfig,
  zen:        ZenConfig,
  timeattack: TimeAttackConfig,
  melody:     MelodyConfig,
  duel:       DuelConfig,
  campaign:   CampaignConfig,
  online:     OnlineConfig,
};

const MODE_LABELS = {
  classic2:   'CLÁSICO 2×2',
  classic3:   'CLÁSICO 3×3',
  expansion:  'EXPANSIÓN',
  chaos:      'CAOS',
  nightmare:  'PESADILLA',
  zen:        'ZEN',
  timeattack: 'CONTRARRELOJ',
  melody:     'MELODÍA',
  duel:       'DUELO',
  campaign:   'CAMPAÑA',
  online:     'ONLINE',
};

/* ── Estado del módulo ───────────────────────────────────── */
let _el         = null;
let _mode       = null;
let _params     = null;
let _unsubs     = [];
let _gameResult = null;  // guardado hasta que game-over lo consume

export default {
  async onMount(el, params) {
    _el     = el;
    _params = params;
    _mode   = params.mode ?? 'classic3';

    /* Aplicar data-mode al contenedor para las CSS vars */
    el.dataset.mode = _mode;

    /* Obtener y configurar el config del modo */
    const modeConfig = _getModeConfig(_mode, params);

    /* Inicializar Grid con los elementos del DOM */
    const gridEl    = $(el, 'grid');
    const wrapperEl = $(el, 'grid-wrapper');

    Grid.init(gridEl, wrapperEl, {
      size: modeConfig.initialGridSize ?? 3,
      mode: _mode,
      onTap: (cellIndex) => Engine.handleInput(cellIndex),
    });

    /* Registrar callbacks del Engine */
    Engine.registerCallbacks({
      onStateChange:   (state) => _onEngineState(el, state),
      onCellFlash:     (idx, isPlayer) => _onCellFlash(idx, isPlayer),
      onCellError:     (idx) => _onCellError(idx),
      onRoundStart:    (round, seq) => _onRoundStart(el, round, seq),
      onRoundSuccess:  (round, pts) => _onRoundSuccess(el, round, pts),
      onGameOver:      (result) => _onGameOver(el, result),
      onScoreUpdate:   (score) => _updateScore(el, score),
      onLivesUpdate:   (lives) => _updateLives(el, lives),
      onComboUpdate:   (combo) => _updateCombo(el, combo),
      onModifierAdd:   (mod) => _addModifier(el, mod),
      onModifierRemove:(id) => _removeModifier(el, id),
      onGridResize:    (n) => _onGridResize(el, n),
      onCountdownTick: (n) => _onCountdownTick(el, n),
    });

    /* Ajustes especiales por modo */
    _setupModeExtras(el, _mode, modeConfig);

    /* Actualizar etiqueta del modo en el HUD */
    const modeLabel = $(el, 'mode-label');
    if (modeLabel) modeLabel.textContent = MODE_LABELS[_mode] ?? _mode.toUpperCase();

    /* Inicializar vidas en el HUD */
    _renderLives(el, modeConfig.initialLives ?? 3);

    /* Acción de pausa */
    Router.onAction('pause', () => {
      Engine.pause();
      Router.navigate('pause');
    });

    /* Arrancar el juego — sin await para no bloquear el fade-in del router.
       Se lanza con un microtask delay para que el DOM sea visible primero. */
    setTimeout(() => {
      Engine.startGame({ mode: _mode, modeConfig });
    }, 50);
  },

  onUnmount(el) {
    _unsubs.forEach(u => u());
    _unsubs = [];
    Grid.destroy();
    Engine.reset();
    TimeAttackConfig.cleanup?.();
    _el = null;
  },
};

/* ══════════════════════════════════════════════════════════
   SETUP ESPECÍFICO POR MODO
   ══════════════════════════════════════════════════════════ */

function _getModeConfig(mode, params) {
  const cfg = MODE_CONFIGS[mode];
  if (!cfg) return {};

  /* Configurar modos que necesitan parámetros previos */
  if (mode === 'campaign' && params.levelIndex !== undefined) {
    CampaignConfig.setup({
      levelIndex: params.levelIndex,
      onVictory:  null,
    });
  }

  if (mode === 'duel') {
    DuelConfig.setup({
      variant: params.variant ?? 'alternado',
      player1: params.player1 ?? 'J1',
      player2: params.player2 ?? 'J2',
    });
  }

  if (mode === 'online') {
    OnlineConfig.setup({
      onOpponentUpdate: null,  // se puede conectar al HUD si se quiere
    });
  }

  return cfg;
}

function _setupModeExtras(el, mode, modeConfig) {
  /* Contrarreloj: mostrar la barra de timer */
  if (mode === 'timeattack') {
    const timerBar = $(el, 'timer-bar');
    if (timerBar) timerBar.hidden = false;

    TimeAttackConfig.setOnTick((remaining, total) => {
      const fill    = $(el, 'timer-bar-fill');
      const display = $(el, 'timer');
      const pct     = (remaining / total) * 100;

      if (fill) fill.style.width = `${pct}%`;

      /* Urgencia en los últimos 10 segundos */
      const secs = Math.ceil(remaining / 1000);
      if (display) {
        display.textContent = `${secs}s`;
        display.classList.toggle('is-urgent', secs <= 10);
      }
      if (fill) fill.classList.toggle('is-urgent', secs <= 10);
    });
  }

  /* Melodía: callback de submodo */
  if (mode === 'melody') {
    MelodyConfig.setOnSubmodeChange((submode) => {
      const label = $(el, 'phase-label');
      if (!label) return;
      const texts = {
        [MELODY_SUBMODES.AV]:     'Audio + Visual',
        [MELODY_SUBMODES.AUDIO]:  'Solo Audio 🎵',
        [MELODY_SUBMODES.VISUAL]: 'Solo Visual 👁️',
      };
      label.textContent = texts[submode] ?? '';

      /* Ocultar/mostrar el grid según submodo */
      Grid.setGridHidden(submode === MELODY_SUBMODES.AUDIO);
      Grid.setLabelsVisible(submode !== MELODY_SUBMODES.VISUAL);
    });
  }

  /* Online: montar burbujas de jugadores y conectar protocolo */
  if (mode === 'online') {
    _setupOnlineHUD(el, modeConfig);
  }

  /* Duelo: callback de cambio de jugador */
  if (mode === 'duel') {
    DuelConfig.setOnPlayerChange((player, names, lives) => {
      const label = $(el, 'mode-label');
      if (label) label.textContent = `${names[player].toUpperCase()} — TURNO`;
      _renderLives(el, lives[player]);
    });
  }
}

/* ══════════════════════════════════════════════════════════
   CALLBACKS DEL ENGINE
   ══════════════════════════════════════════════════════════ */

function _onEngineState(el, state) {
  const phaseLabel = $(el, 'phase-label');
  if (!phaseLabel) return;

  const texts = {
    showing:       'Observa la secuencia',
    waiting:       '¡Tu turno!',
    checking:      '',
    round_success: '¡Perfecto!',
    countdown:     '',
    game_over:     '',
  };

  const phases = {
    showing: 'watch',
    waiting: 'input',
    checking: 'input',
  };

  phaseLabel.textContent     = texts[state] ?? '';
  phaseLabel.dataset.phase   = phases[state] ?? 'wait';

  /* Habilitar input solo en estado 'waiting' */
  Grid.setEnabled(state === 'waiting');
  if (state === 'showing') Grid.setPlayerTurnPulse(false);
}

function _onCellFlash(cellIndex, isPlayer) {
  /* En modo melodía: respetar shouldFlashOnShow */
  if (!isPlayer && _mode === 'melody') {
    if (!MelodyConfig.shouldFlashOnShow()) {
      /* Solo sonido, sin flash */
      Synth.playCell(cellIndex);
      return;
    }
    if (!MelodyConfig.shouldPlaySoundOnShow()) {
      /* Solo flash, sin sonido */
      Grid.flashCell(cellIndex);
      return;
    }
  }

  if (isPlayer) {
    Grid.flashCellInput(cellIndex);
  } else {
    Grid.flashCell(cellIndex);
  }
}

function _onCellError(cellIndex) {
  Grid.flashCellError(cellIndex);
  Grid.setEnabled(false);

  /* Vibración háptica si está activada */
  const { vibration } = State.getState('settings');
  if (vibration && navigator.vibrate) navigator.vibrate([100, 50, 100]);
}

function _onRoundStart(el, round, sequence) {
  const roundEl = $(el, 'round');
  if (roundEl) roundEl.textContent = String(round);
}

function _onRoundSuccess(el, round, pts) {
  /* Mostrar el aro de pulso */
  Grid.animatePulseRing();

  /* Indicador flotante de puntos */
  _showScoreFloat(el, `+${pts}`);
}

async function _onGameOver(el, result) {
  _gameResult = result;

  /* Animar el grid */
  if (result.isNewRecord) {
    await Grid.animateNewRecord();
  } else {
    await Grid.animateGameOver();
  }

  /* Guardar resultado de campaña si aplica */
  if (_mode === 'campaign') {
    const stars = await CampaignConfig.saveResult(result.round);
    result.campaignStars = stars;
  }

  /* Guardar resultado de duelo si aplica */
  if (_mode === 'duel') {
    result.duelWinner = await DuelConfig.saveResult(
      Engine.getEngineState()
    );
  }

  /* En modo Online: enviar GAME_OVER al GUEST antes de navegar */
  if (_mode === 'online') {
    OnlineEngine.sendGameOver(result);
    /* Pequeña pausa para que el mensaje llegue */
    await new Promise(r => setTimeout(r, 200));
  }

  /* Ir a la pantalla de game-over */
  await Router.navigate('game-over', { result });
}

function _updateScore(el, score) {
  const scoreEl = $(el, 'score');
  if (!scoreEl) return;
  scoreEl.textContent = score.toLocaleString();
  scoreEl.classList.remove('is-bumping');
  void scoreEl.offsetWidth;
  scoreEl.classList.add('is-bumping');
  scoreEl.addEventListener('animationend', () =>
    scoreEl.classList.remove('is-bumping'), { once: true });
}

function _updateLives(el, lives) {
  _renderLives(el, lives);
}

function _updateCombo(el, combo) {
  const comboEl = $(el, 'combo');
  if (!comboEl) return;
  if (combo >= 3) {
    comboEl.classList.add('is-active');
    comboEl.textContent = `${combo}× combo`;
    comboEl.classList.remove('is-bumping');
    void comboEl.offsetWidth;
    comboEl.classList.add('is-bumping');
  } else {
    comboEl.classList.remove('is-active');
    comboEl.textContent = '';
  }
}

function _addModifier(el, modifier) {
  const container = $(el, 'modifiers');
  if (!container) return;
  const badge = document.createElement('div');
  badge.className       = 'modifier-badge';
  badge.dataset.modId   = modifier.id;
  badge.textContent     = modifier.label;
  container.appendChild(badge);
}

function _removeModifier(el, id) {
  const container = $(el, 'modifiers');
  if (!container) return;
  const badge = container.querySelector(`[data-mod-id="${id}"]`);
  badge?.remove();
}

function _onGridResize(el, newSize) {
  Grid.resize(newSize);
}

function _onCountdownTick(el, n) {
  /* Mostrar/actualizar el countdown overlay */
  let overlay = $q(el, '.countdown-overlay');

  if (n === 0 && overlay) {
    /* "GO" — mostrar brevemente y eliminar */
    const numEl = overlay.querySelector('.countdown-number');
    if (numEl) {
      numEl.textContent = 'GO';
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
      numEl.textContent = String(n);
      /* Reiniciar animación */
      numEl.style.animation = 'none';
      void numEl.offsetWidth;
      numEl.style.animation = '';
    }
  }
}

/* ══════════════════════════════════════════════════════════
   UTILIDADES DE HUD
   ══════════════════════════════════════════════════════════ */

function _renderLives(el, lives) {
  const container = $(el, 'lives-container');
  if (!container) return;

  const maxLives = 3;
  container.innerHTML = '';

  for (let i = 0; i < maxLives; i++) {
    const dot = document.createElement('div');
    dot.className = 'lives__dot';
    if (i >= lives) dot.classList.add('is-lost');
    container.appendChild(dot);
  }
}

/* ── HUD Online: burbujas de jugadores ───────────────────── */
function _setupOnlineHUD(el, modeConfig) {
  const profile      = State.getState('profile');
  const myName       = profile.name ?? 'Jugador';
  const opponentName = OnlineSession.opponentName ?? 'Rival';

  /* Crear contenedor de burbujas y reemplazar el header-center */
  const headerCenter = el.querySelector('.game__header-center');
  if (!headerCenter) return;

  /* Guardar el score original arriba del contenedor de burbujas */
  const scoreEl = $(el, 'score');
  const roundEl = el.querySelector('.round-indicator');

  /* Crear las dos burbujas */
  const mySaved  = profile.avatarColor ?? null;
  const myBubble  = createAvatarBubble({ name: myName, savedColor: mySaved, isMe: true,  lives: 3, active: false });
  const opBubble  = createAvatarBubble({ name: opponentName, isMe: false, lives: 3, active: true });
  const vs        = document.createElement('span');
  vs.className    = 'online-players__vs';
  vs.textContent  = 'VS';

  const bubbleContainer = document.createElement('div');
  bubbleContainer.className = 'online-players';
  bubbleContainer.dataset.bind = 'online-players';
  bubbleContainer.appendChild(myBubble);
  bubbleContainer.appendChild(vs);
  bubbleContainer.appendChild(opBubble);

  /* Insertar el contenedor después del header */
  const header = el.querySelector('.game__header');
  header?.insertAdjacentElement('afterend', bubbleContainer);

  /* Guardar referencias para actualizarlas */
  el._myBubble = myBubble;
  el._opBubble = opBubble;

  /* Conectar el engine para que actualice las burbujas */
  const origLivesUpdate = el._onLivesUpdate;
  // el onLivesUpdate ya se registra en registerCallbacks como _updateLives(el, lives)
  // pero para online necesitamos distinguir cuál jugador perdió vida
  // El HOST sabe ambas vidas; para el GUEST solo sabemos la nuestra
}

function _showScoreFloat(el, text) {
  const scoreEl = $(el, 'score');
  if (!scoreEl) return;

  const float = document.createElement('div');
  float.className   = 'score-float';
  float.textContent = text;

  /* Posicionar encima del score */
  const rect = scoreEl.getBoundingClientRect();
  float.style.cssText = `
    left: ${rect.left + rect.width / 2}px;
    top:  ${rect.top}px;
    transform: translateX(-50%);
  `;

  document.body.appendChild(float);
  float.addEventListener('animationend', () => float.remove(), { once: true });
}
