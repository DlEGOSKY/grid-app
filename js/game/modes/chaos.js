/* ============================================================
   js/game/modes/chaos.js
   Modo Caos: modificadores aleatorios se activan cada 3 rondas.
   Cada modificador altera las reglas del juego durante N rondas.
   Nunca se repite el mismo modificador dos veces seguidas.
   ============================================================ */

/* ── Pool de modificadores ───────────────────────────────── */
/* Cada modificador tiene:
   id:          identificador único
   label:       texto mostrado en el HUD
   duration:    rondas que dura (0 = solo afecta esa ronda)
   apply:       función que altera el comportamiento del engine  */
const MODIFIER_POOL = [
  {
    id:       'speed_up',
    label:    '⚡ Turbo',
    duration: 2,
    apply(engine) {
      /* El flashSpeedMultiplier ya lo lee el engine via getFlashSpeedMultiplier */
      engine._chaosSpeedMult = 0.55;
    },
    remove(engine) { engine._chaosSpeedMult = 1; },
  },
  {
    id:       'reverse',
    label:    '🔄 Inversa',
    duration: 1,
    /* La secuencia se muestra al revés — el engine la invierte en getCellForShow */
    apply(engine)  { engine._chaosReverse = true; },
    remove(engine) { engine._chaosReverse = false; },
  },
  {
    id:       'dark',
    label:    '🌑 A Oscuras',
    duration: 1,
    /* Las celdas no flashean visualmente, solo suenan */
    apply(engine)  { engine._chaosDark = true; },
    remove(engine) { engine._chaosDark = false; },
  },
  {
    id:       'shuffle',
    label:    '🔀 Barajada',
    duration: 0,
    /* La secuencia se baraja antes de mostrarse */
    apply(engine) { engine.shuffleSequence(); },
    remove(_) {},
  },
  {
    id:       'double',
    label:    '✕2 Doble',
    duration: 1,
    /* Cada celda se muestra dos veces consecutivas */
    apply(engine)  { engine._chaosDouble = true; },
    remove(engine) { engine._chaosDouble = false; },
  },
  {
    id:       'silent',
    label:    '🔇 Silencio',
    duration: 1,
    /* Las celdas flashean pero sin sonido */
    apply(engine)  { engine._chaosSilent = true; },
    remove(engine) { engine._chaosSilent = false; },
  },
  {
    id:       'extra_cell',
    label:    '➕ Extra',
    duration: 0,
    /* Añade una celda falsa extra al final de la secuencia visible
       que el jugador NO debe repetir (solo mide su atención) */
    apply(engine)  { engine._chaosExtraCell = true; },
    remove(engine) { engine._chaosExtraCell = false; },
  },
];

/* ── Estado interno del modo ─────────────────────────────── */
let _activeModifiers = [];
let _lastModifierId  = null;

export const ChaosConfig = {
  id:              'chaos',
  initialGridSize: 3,
  initialLives:    3,
  noInputTimeout:  false,

  onGameStart(engine) {
    _activeModifiers = [];
    _lastModifierId  = null;
    /* Variables de estado del modo en el objeto engine
       (se adjuntan dinámicamente — patrón de extensión) */
    engine._chaosSpeedMult  = 1;
    engine._chaosReverse    = false;
    engine._chaosDark       = false;
    engine._chaosDouble     = false;
    engine._chaosSilent     = false;
    engine._chaosExtraCell  = false;
  },

  onRoundStart(engine, round) {
    /* Expirar modificadores con duration agotada */
    _activeModifiers = _activeModifiers.filter(entry => {
      entry.roundsLeft--;
      if (entry.roundsLeft <= 0) {
        entry.modifier.remove(engine);
        engine.removeModifier(entry.modifier.id);
        return false;
      }
      return true;
    });

    /* Activar nuevo modificador cada 3 rondas */
    if (round > 1 && (round - 1) % 3 === 0) {
      _activateRandomModifier(engine);
    }
  },

  async onRoundComplete(engine) {
    return true; // continuar siempre
  },

  /* El engine llama a getCellForShow en lugar de leer _sequence[i]
     directamente cuando está definido. Aquí manejamos reverse y double. */
  getCellForShow(engine, i) {
    const seq = engine.sequence;
    let index = engine._chaosReverse
      ? seq[seq.length - 1 - i]
      : seq[i];
    return index;
  },

  /* El flash "a oscuras" no muestra la celda visualmente */
  onError(engine) {
    return true; // siempre pierde vida en caos
  },

  onAfterError: null,
  checkVictory: null,

  getFlashSpeedMultiplier(engine) {
    const roundBonus = Math.min(0.4, engine.round * 0.008);
    return Math.max(0.4, (engine._chaosSpeedMult ?? 1) - roundBonus);
  },

  getInputTimeout: null,
};

/* ── Activar un modificador aleatorio ────────────────────── */
function _activateRandomModifier(engine) {
  /* Filtrar el último activado para no repetir */
  const candidates = MODIFIER_POOL.filter(m => m.id !== _lastModifierId);
  if (!candidates.length) return;

  const mod = candidates[Math.floor(Math.random() * candidates.length)];
  _lastModifierId = mod.id;

  mod.apply(engine);

  const entry = {
    modifier:   mod,
    roundsLeft: mod.duration > 0 ? mod.duration : 1,
  };
  _activeModifiers.push(entry);

  engine.addModifier({ id: mod.id, label: mod.label });
}
