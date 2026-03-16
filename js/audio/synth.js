/* ============================================================
   js/audio/synth.js — GRID App
   Motor de síntesis de audio basado en Web Audio API.
   Sin archivos .mp3 ni .ogg: todo se genera matemáticamente.

   Arquitectura del grafo de audio:
     Osciladores → GainNode (envolvente ADSR)
       → GainNode (volumen SFX)
         → ConvolverNode (reverb, solo campana)
           → GainNode (volumen maestro)
             → AudioContext.destination

   El contexto se crea en unlock() tras el primer gesto
   del usuario para cumplir la política de autoplay.
   ============================================================ */

/* ── Escala pentatónica mayor para las celdas ──────────────
   Usamos Do mayor pentatónica: C, D, E, G, A en 3 octavas.
   Esto garantiza que cualquier combinación de celdas suena
   armónica — no hay disonancia posible en la secuencia.

   Las frecuencias están calculadas desde A4 = 440 Hz
   usando la fórmula: f = 440 * 2^((n-69)/12)
   donde n es el número de nota MIDI.                       */
const PENTATONIC_FREQS = [
  /* Octava 3 — grave, para grids 4×4 y 5×5 */
  130.81,  // C3
  146.83,  // D3
  164.81,  // E3
  196.00,  // G3
  220.00,  // A3

  /* Octava 4 — media, para grid 3×3 */
  261.63,  // C4
  293.66,  // D4
  329.63,  // E4
  392.00,  // G4
  440.00,  // A4

  /* Octava 5 — aguda, para grid 2×2 */
  523.25,  // C5
  587.33,  // D5
  659.25,  // E5
  783.99,  // G5
  880.00,  // A5

  /* Octava 6 — muy aguda, reserva para grids grandes */
  1046.50, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
  1760.00, // A6

  /* 5 más para completar el grid 5×5 (25 celdas) */
  2093.00, // C7
  2349.32, // D7
  2637.02, // E7
  3135.96, // G7
  3520.00, // A7
];

/* ── Perfiles de instrumento ────────────────────────────────
   Cada perfil define cómo suena una nota individual.
   ADSR: attack, decay, sustain (nivel 0-1), release (segundos)
   oscillatorType: OscillatorNode.type nativo de Web Audio API  */
const INSTRUMENT_PROFILES = {
  piano: {
    oscillatorType: 'triangle',
    attack:   0.005,
    decay:    0.3,
    sustain:  0.0,     // el piano no tiene sustain real
    release:  0.4,
    duration: 0.6,     // duración total de la nota
    detune:   0,
    /* Segunda onda para dar cuerpo al piano */
    secondary: {
      type: 'sine',
      gainRatio: 0.3,  // 30% del volumen de la onda principal
      detuneOffset: 7, // ligero detune para engrosar
    },
  },

  marimba: {
    oscillatorType: 'sine',
    attack:   0.001,
    decay:    0.15,
    sustain:  0.0,
    release:  0.2,
    duration: 0.35,
    detune:   0,
    /* Las marimbas tienen harmónicos característicos */
    secondary: {
      type: 'sine',
      gainRatio: 0.5,
      detuneOffset: 1200, // una octava arriba (1200 cents)
    },
  },

  bell: {
    oscillatorType: 'sine',
    attack:   0.001,
    decay:    2.0,
    sustain:  0.1,
    release:  1.5,
    duration: 3.0,
    detune:   0,
    useReverb: true,
    /* Las campanas tienen parciales inarmónicos característicos */
    secondary: {
      type: 'sine',
      gainRatio: 0.6,
      detuneOffset: 2400, // dos octavas arriba
    },
    tertiary: {
      type: 'sine',
      gainRatio: 0.3,
      detuneOffset: 3100, // intervalo inarmónico
    },
  },

  retro: {
    oscillatorType: 'square',
    attack:   0.001,
    decay:    0.05,
    sustain:  0.7,
    release:  0.05,
    duration: 0.18,
    detune:   0,
    /* Filtro paso-bajo para suavizar los armónicos del square */
    lowpass: { frequency: 2000, Q: 1 },
  },
};

/* ── Estado del módulo ──────────────────────────────────── */
let _ctx            = null;   // AudioContext singleton
let _masterGain     = null;   // Volumen maestro
let _sfxGain        = null;   // Volumen de efectos
let _ambientGain    = null;   // Volumen ambiental
let _reverbNode     = null;   // ConvolverNode para reverb
let _currentInstrument = 'piano';
let _isUnlocked     = false;

/* Volúmenes actuales (0–1) */
let _volumes = {
  master:  0.8,
  sfx:     0.8,
  ambient: 0.4,
};


/* ══════════════════════════════════════════════════════════
   INICIALIZACIÓN
   ══════════════════════════════════════════════════════════ */

/**
 * Crear el AudioContext y el grafo de nodos base.
 * Debe llamarse desde un gesto del usuario (click/touch).
 * Es idempotente: llamadas posteriores son no-ops.
 */
async function unlock() {
  if (_isUnlocked) return;

  try {
    _ctx = new (window.AudioContext || window.webkitAudioContext)();

    /* Si el contexto arranca suspendido (Chrome), resumirlo */
    if (_ctx.state === 'suspended') {
      await _ctx.resume();
    }

    /* Construir el grafo de nodos */
    _masterGain  = _ctx.createGain();
    _sfxGain     = _ctx.createGain();
    _ambientGain = _ctx.createGain();

    _masterGain.gain.value  = _volumes.master;
    _sfxGain.gain.value     = _volumes.sfx;
    _ambientGain.gain.value = _volumes.ambient;

    /* Grafo: sfxGain → masterGain → destination */
    _sfxGain.connect(_masterGain);
    _ambientGain.connect(_masterGain);
    _masterGain.connect(_ctx.destination);

    /* Crear el nodo de reverb para el instrumento campana */
    _reverbNode = await _createReverb();

    _isUnlocked = true;
  } catch (err) {
    console.warn('[Synth] No se pudo inicializar Web Audio API:', err);
  }
}

/**
 * Generar un reverb sintético usando un impulse response generado
 * matemáticamente (sin archivos de audio externos).
 * Técnica: ruido blanco con envolvente exponencial decreciente.
 */
async function _createReverb() {
  if (!_ctx) return null;

  const duration   = 2.5;   // segundos de cola de reverb
  const decay      = 2.0;
  const sampleRate = _ctx.sampleRate;
  const length     = sampleRate * duration;
  const impulse    = _ctx.createBuffer(2, length, sampleRate);

  for (let channel = 0; channel < 2; channel++) {
    const channelData = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      /* Ruido blanco con envolvente exponencial */
      channelData[i] =
        (Math.random() * 2 - 1) *
        Math.pow(1 - i / length, decay);
    }
  }

  const convolver = _ctx.createConvolver();
  convolver.buffer = impulse;

  /* El reverb se mezcla en paralelo (wet/dry mix) */
  const reverbGain = _ctx.createGain();
  reverbGain.gain.value = 0.25;  // 25% wet
  convolver.connect(reverbGain);
  reverbGain.connect(_masterGain);

  return convolver;
}


/* ══════════════════════════════════════════════════════════
   REPRODUCCIÓN DE CELDAS
   ══════════════════════════════════════════════════════════ */

/**
 * Reproducir el tono de una celda.
 * El índice de celda mapea a una frecuencia de la escala pentatónica.
 *
 * @param {number} cellIndex - 0-based, máximo 24 (para grid 5×5)
 * @param {number} [durationOverride] - sobreescribir duración del perfil
 */
function playCell(cellIndex, durationOverride) {
  if (!_isUnlocked || !_ctx) return;

  const freq    = PENTATONIC_FREQS[cellIndex] ?? PENTATONIC_FREQS[0];
  const profile = INSTRUMENT_PROFILES[_currentInstrument];
  const duration = durationOverride ?? profile.duration;

  _playNote(freq, profile, duration, _sfxGain);
}

/**
 * Reproducir el tono de una celda para el turno del jugador.
 * Ligeramente más corto y brillante que el de secuencia.
 * @param {number} cellIndex
 */
function playCellInput(cellIndex) {
  if (!_isUnlocked || !_ctx) return;

  const freq    = PENTATONIC_FREQS[cellIndex] ?? PENTATONIC_FREQS[0];
  const profile = INSTRUMENT_PROFILES[_currentInstrument];
  /* La nota del input es 15% más corta */
  const duration = profile.duration * 0.85;

  _playNote(freq, profile, duration, _sfxGain);
}


/* ══════════════════════════════════════════════════════════
   EFECTOS DE SONIDO DEL JUEGO
   ══════════════════════════════════════════════════════════ */

/**
 * Sonido de error — ruido descendente disonante.
 * Simula el "bzzt" de respuesta incorrecta.
 */
function playError() {
  if (!_isUnlocked || !_ctx) return;
  const now = _ctx.currentTime;

  /* Oscilador con portamento descendente rápido */
  const osc  = _ctx.createOscillator();
  const gain = _ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(280, now);
  osc.frequency.exponentialRampToValueAtTime(60, now + 0.35);

  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.35, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

  /* Filtro paso-bajo para hacerlo menos estridente */
  const filter = _ctx.createBiquadFilter();
  filter.type            = 'lowpass';
  filter.frequency.value = 600;
  filter.Q.value         = 2;

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(_sfxGain);

  osc.start(now);
  osc.stop(now + 0.36);
}

/**
 * Sonido de ronda completada — acorde mayor ascendente breve.
 */
function playRoundSuccess() {
  if (!_isUnlocked || !_ctx) return;
  const now = _ctx.currentTime;

  /* Arpeggio de Do mayor: C5, E5, G5 con delays */
  const notes   = [523.25, 659.25, 783.99];
  const delays  = [0, 0.08, 0.16];
  const profile = { ...INSTRUMENT_PROFILES[_currentInstrument], duration: 0.4 };

  notes.forEach((freq, i) => {
    setTimeout(() => {
      _playNote(freq, profile, 0.4, _sfxGain);
    }, delays[i] * 1000);
  });
}

/**
 * Fanfarria de nuevo récord — melodía ascendente de 5 notas.
 */
function playNewRecord() {
  if (!_isUnlocked || !_ctx) return;

  /* C5 → E5 → G5 → C6 → E6, con aceleración */
  const notes  = [523.25, 659.25, 783.99, 1046.50, 1318.51];
  const delays = [0, 120, 230, 330, 420];

  notes.forEach((freq, i) => {
    setTimeout(() => {
      const profile = {
        oscillatorType: 'triangle',
        attack:  0.005,
        decay:   0.2,
        sustain: 0.0,
        release: 0.3,
        duration: 0.5,
        detune: 0,
      };
      _playNote(freq, profile, 0.5, _sfxGain);
    }, delays[i]);
  });
}

/**
 * Fanfarria de subida de nivel — más dramática que el récord.
 * Acorde mayor con campana dorada.
 */
function playLevelUp() {
  if (!_isUnlocked || !_ctx) return;
  const now = _ctx.currentTime;

  /* Barrido ascendente + acorde final */
  const sweep = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50];
  const sweepDelays = [0, 60, 110, 160, 210, 260, 310];

  sweep.forEach((freq, i) => {
    setTimeout(() => {
      _playNote(freq, INSTRUMENT_PROFILES.bell, 2.0, _sfxGain);
    }, sweepDelays[i]);
  });
}

/**
 * Sonido de logro desbloqueado — dos notas brillantes.
 */
function playAchievement() {
  if (!_isUnlocked || !_ctx) return;

  setTimeout(() => _playNote(880.00, INSTRUMENT_PROFILES.bell, 1.5, _sfxGain), 0);
  setTimeout(() => _playNote(1760.00, INSTRUMENT_PROFILES.bell, 2.0, _sfxGain), 150);
}

/**
 * Tick de cuenta atrás (3-2-1).
 */
function playCountdownTick() {
  if (!_isUnlocked || !_ctx) return;
  const now = _ctx.currentTime;

  const osc  = _ctx.createOscillator();
  const gain = _ctx.createGain();

  osc.type           = 'sine';
  osc.frequency.value = 440;

  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.2, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  osc.connect(gain);
  gain.connect(_sfxGain);
  osc.start(now);
  osc.stop(now + 0.13);
}

/**
 * Tick final de "GO" — más agudo y enérgico.
 */
function playCountdownGo() {
  if (!_isUnlocked || !_ctx) return;

  _playNote(783.99, INSTRUMENT_PROFILES.marimba, 0.4, _sfxGain);
  setTimeout(() => _playNote(1046.50, INSTRUMENT_PROFILES.marimba, 0.5, _sfxGain), 80);
}

/**
 * Sonido de game over — tono descendente sombrío.
 */
function playGameOver() {
  if (!_isUnlocked || !_ctx) return;
  const now = _ctx.currentTime;

  const notes  = [261.63, 220.00, 174.61, 130.81];
  const delays = [0, 200, 450, 750];

  notes.forEach((freq, i) => {
    setTimeout(() => {
      const osc  = _ctx.createOscillator();
      const gain = _ctx.createGain();

      osc.type            = 'triangle';
      osc.frequency.value = freq;

      gain.gain.setValueAtTime(0, _ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.25, _ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, _ctx.currentTime + 0.6);

      osc.connect(gain);
      gain.connect(_sfxGain);
      osc.start(_ctx.currentTime);
      osc.stop(_ctx.currentTime + 0.65);
    }, delays[i]);
  });
}

/**
 * Sonido de UI — tap genérico para botones.
 */
function playUITap() {
  if (!_isUnlocked || !_ctx) return;
  const now = _ctx.currentTime;

  const osc  = _ctx.createOscillator();
  const gain = _ctx.createGain();

  osc.type            = 'sine';
  osc.frequency.value = 1200;

  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.06, now + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

  osc.connect(gain);
  gain.connect(_sfxGain);
  osc.start(now);
  osc.stop(now + 0.07);
}

/**
 * Pulso ambiental suave para el menú.
 * Se llama con setInterval desde menu.js.
 * @param {number} freq - frecuencia base (varía en el llamador)
 */
function playAmbientPulse(freq = 130.81) {
  if (!_isUnlocked || !_ctx) return;

  const now  = _ctx.currentTime;
  const osc  = _ctx.createOscillator();
  const gain = _ctx.createGain();

  osc.type            = 'sine';
  osc.frequency.value = freq;

  /* Envolvente muy suave — apenas perceptible */
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.04, now + 0.5);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);

  osc.connect(gain);
  gain.connect(_ambientGain);
  osc.start(now);
  osc.stop(now + 2.6);
}


/* ══════════════════════════════════════════════════════════
   MODO MELODÍA — Reproducción de secuencias
   ══════════════════════════════════════════════════════════ */

/**
 * Reproducir una secuencia de notas para el modo Melodía.
 * Las notas suenan una tras otra con un gap entre ellas.
 *
 * @param {number[]} cellIndices  - Índices de celdas en orden
 * @param {number}   noteDuration - Duración de cada nota en ms
 * @param {number}   gapDuration  - Silencio entre notas en ms
 * @returns {Function} Función para cancelar la secuencia
 */
function playMelodySequence(cellIndices, noteDuration = 500, gapDuration = 100) {
  let cancelled = false;
  const timers  = [];

  cellIndices.forEach((cellIndex, i) => {
    const delay = i * (noteDuration + gapDuration);
    const t = setTimeout(() => {
      if (cancelled) return;
      playCell(cellIndex, noteDuration / 1000);
    }, delay);
    timers.push(t);
  });

  /* Devolver función de cancelación para que el engine
     pueda abortar la secuencia si el jugador hace back(). */
  return () => {
    cancelled = true;
    timers.forEach(t => clearTimeout(t));
  };
}


/* ══════════════════════════════════════════════════════════
   NÚCLEO: SÍNTESIS DE NOTA CON ENVOLVENTE ADSR
   ══════════════════════════════════════════════════════════ */

/**
 * Sintetizar y reproducir una nota con el perfil ADSR dado.
 *
 * @param {number}  freq       - Frecuencia en Hz
 * @param {Object}  profile    - Perfil del instrumento
 * @param {number}  duration   - Duración total en segundos
 * @param {GainNode} destination - Nodo destino en el grafo
 */
function _playNote(freq, profile, duration, destination) {
  if (!_ctx) return;
  const now = _ctx.currentTime;

  /* ── Oscilador principal ─────────────────────────────── */
  const osc  = _ctx.createOscillator();
  const gain = _ctx.createGain();

  osc.type = profile.oscillatorType;
  osc.frequency.value = freq;
  if (profile.detune) osc.detune.value = profile.detune;

  /* Envolvente ADSR sobre el GainNode */
  _applyADSR(gain.gain, profile, duration, now);

  /* Filtro paso-bajo opcional (instrumento retro) */
  if (profile.lowpass) {
    const filter    = _ctx.createBiquadFilter();
    filter.type     = 'lowpass';
    filter.frequency.value = profile.lowpass.frequency;
    filter.Q.value  = profile.lowpass.Q;

    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }

  /* Reverb para campana */
  if (profile.useReverb && _reverbNode) {
    gain.connect(_reverbNode);
  }

  gain.connect(destination);

  osc.start(now);
  osc.stop(now + duration + profile.release + 0.05);

  /* ── Oscilador secundario (cuerpo/armónicos) ─────────── */
  if (profile.secondary) {
    const sec = profile.secondary;
    const osc2  = _ctx.createOscillator();
    const gain2 = _ctx.createGain();

    osc2.type = sec.type;
    osc2.frequency.value = freq;
    osc2.detune.value    = sec.detuneOffset;

    /* El secundario tiene su propia envolvente escalada */
    const secProfile = { ...profile };
    _applyADSR(gain2.gain, secProfile, duration, now, sec.gainRatio);

    osc2.connect(gain2);
    if (profile.useReverb && _reverbNode) gain2.connect(_reverbNode);
    gain2.connect(destination);

    osc2.start(now);
    osc2.stop(now + duration + profile.release + 0.05);
  }

  /* ── Oscilador terciario (campana inarmónica) ────────── */
  if (profile.tertiary) {
    const ter = profile.tertiary;
    const osc3  = _ctx.createOscillator();
    const gain3 = _ctx.createGain();

    osc3.type            = ter.type;
    osc3.frequency.value = freq;
    osc3.detune.value    = ter.detuneOffset;

    _applyADSR(gain3.gain, profile, duration, now, ter.gainRatio);

    osc3.connect(gain3);
    if (_reverbNode) gain3.connect(_reverbNode);
    gain3.connect(destination);

    osc3.start(now);
    osc3.stop(now + duration + profile.release + 0.05);
  }
}

/**
 * Aplicar envolvente ADSR a un AudioParam.
 *
 * @param {AudioParam} gainParam
 * @param {Object}     profile   - { attack, decay, sustain, release }
 * @param {number}     duration  - Duración total de la nota en segundos
 * @param {number}     now       - AudioContext.currentTime
 * @param {number}     [scale=1] - Factor de escala del volumen máximo
 */
function _applyADSR(gainParam, profile, duration, now, scale = 1) {
  const { attack, decay, sustain, release } = profile;
  const peak       = scale;
  const sustainVal = sustain * scale;

  /* Empezar en 0 para evitar clics */
  gainParam.setValueAtTime(0, now);

  /* Attack: subir al pico */
  gainParam.linearRampToValueAtTime(peak, now + attack);

  /* Decay: bajar al nivel de sustain */
  gainParam.linearRampToValueAtTime(sustainVal, now + attack + decay);

  /* Sustain: mantener hasta el final de la nota */
  const sustainEnd = now + duration;
  gainParam.setValueAtTime(sustainVal, sustainEnd);

  /* Release: bajar a 0 */
  gainParam.exponentialRampToValueAtTime(
    0.0001,  // nunca exactamente 0 con exponential
    sustainEnd + release
  );
}


/* ══════════════════════════════════════════════════════════
   CONTROL DE VOLUMEN
   ══════════════════════════════════════════════════════════ */

/**
 * Ajustar el volumen maestro.
 * @param {number} value - 0.0 a 1.0
 */
function setMasterVolume(value) {
  _volumes.master = Math.max(0, Math.min(1, value));
  if (_masterGain) {
    _masterGain.gain.setTargetAtTime(
      _volumes.master,
      _ctx.currentTime,
      0.05   // time constant para transición suave
    );
  }
}

/**
 * Ajustar el volumen de efectos de sonido.
 * @param {number} value - 0.0 a 1.0
 */
function setSFXVolume(value) {
  _volumes.sfx = Math.max(0, Math.min(1, value));
  if (_sfxGain) {
    _sfxGain.gain.setTargetAtTime(_volumes.sfx, _ctx.currentTime, 0.05);
  }
}

/**
 * Ajustar el volumen ambiental.
 * @param {number} value - 0.0 a 1.0
 */
function setAmbientVolume(value) {
  _volumes.ambient = Math.max(0, Math.min(1, value));
  if (_ambientGain) {
    _ambientGain.gain.setTargetAtTime(_volumes.ambient, _ctx.currentTime, 0.05);
  }
}

/**
 * Cambiar el instrumento activo.
 * @param {'piano'|'marimba'|'bell'|'retro'} name
 */
function setInstrument(name) {
  if (INSTRUMENT_PROFILES[name]) {
    _currentInstrument = name;
  }
}

/**
 * Aplicar todos los ajustes de volumen e instrumento de una vez.
 * Llamar desde settings.js cuando el usuario cambia ajustes.
 * @param {{ volume, sfxVolume, ambientVolume, instrument }} settings
 */
function applySettings(settings) {
  if (settings.volume        !== undefined) setMasterVolume(settings.volume);
  if (settings.sfxVolume     !== undefined) setSFXVolume(settings.sfxVolume);
  if (settings.ambientVolume !== undefined) setAmbientVolume(settings.ambientVolume);
  if (settings.instrument    !== undefined) setInstrument(settings.instrument);
}

/**
 * Comprobar si el audio está inicializado y disponible.
 * @returns {boolean}
 */
function isReady() {
  return _isUnlocked && _ctx !== null && _ctx.state === 'running';
}

/**
 * Previsualizar un instrumento (para el selector en ajustes).
 * Toca la nota C4 con el instrumento seleccionado.
 * @param {string} instrumentName
 */
function previewInstrument(instrumentName) {
  const prev = _currentInstrument;
  _currentInstrument = instrumentName;
  playCell(5);  // índice 5 = C4, la nota media
  _currentInstrument = prev;
}

/* Exportar las frecuencias para que grid.js pueda
   asignar el tono correcto a cada celda por índice. */
export { PENTATONIC_FREQS };

/* ── Exportaciones ───────────────────────────────────────── */
export const Synth = {
  /* Ciclo de vida */
  unlock,
  isReady,

  /* Celdas */
  playCell,
  playCellInput,

  /* Efectos de juego */
  playError,
  playRoundSuccess,
  playNewRecord,
  playLevelUp,
  playAchievement,
  playCountdownTick,
  playCountdownGo,
  playGameOver,

  /* UI */
  playUITap,
  playAmbientPulse,

  /* Melodía */
  playMelodySequence,

  /* Control */
  setMasterVolume,
  setSFXVolume,
  setAmbientVolume,
  setInstrument,
  applySettings,
  previewInstrument,
};

export default Synth;
