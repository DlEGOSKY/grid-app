/* ============================================================
   js/screens/settings.js — GRID App
   Ajustes: volumen, instrumento, tema, velocidad, toggles.
   Cada cambio se persiste inmediatamente sin botón "Guardar".
   ============================================================ */

import Router  from '../router.js';
import State   from '../state.js';
import Storage from '../data/storage.js';
import Synth   from '../audio/synth.js';
import { $, $q } from '../router.js';

export default {
  onMount(el) {
    const settings = State.getState('settings');
    _hydrate(el, settings);
    _bindControls(el);
  },

  onUnmount() {},
};

/* ── Hidratar controles con los valores actuales ─────────── */
function _hydrate(el, settings) {
  /* Sliders */
  _setSlider(el, 'vol-master',  settings.volume        * 100, 'vol-master-val');
  _setSlider(el, 'vol-sfx',     settings.sfxVolume     * 100, 'vol-sfx-val');
  _setSlider(el, 'vol-ambient', settings.ambientVolume * 100, 'vol-ambient-val');

  /* Option selectors */
  _setOption(el, 'instrument', settings.instrument);
  _setOption(el, 'flashSpeed', settings.flashSpeed);
  _setOption(el, 'language',   settings.language);

  /* Toggles */
  _setToggle(el, 'vibration',     settings.vibration);
  _setToggle(el, 'reducedMotion', settings.reducedMotion);

  /* Tema */
  _setTheme(el, settings.theme);
}

/* ── Conectar todos los controles ────────────────────────── */
function _bindControls(el) {
  /* Sliders de volumen */
  _bindSlider(el, 'vol-master',  'vol-master-val',  async (v) => {
    const val = v / 100;
    Synth.setMasterVolume(val);
    await _save({ volume: val });
  });

  _bindSlider(el, 'vol-sfx',     'vol-sfx-val',     async (v) => {
    const val = v / 100;
    Synth.setSFXVolume(val);
    await _save({ sfxVolume: val });
  });

  _bindSlider(el, 'vol-ambient', 'vol-ambient-val', async (v) => {
    const val = v / 100;
    Synth.setAmbientVolume(val);
    await _save({ ambientVolume: val });
  });

  /* Option selectors — delegación en el contenedor */
  el.addEventListener('click', async (e) => {
    const item = e.target.closest('.option-selector__item');
    if (!item) return;

    const setting = item.dataset.setting;
    const value   = item.dataset.value;
    if (!setting || !value) return;

    /* Actualizar selección visual */
    const siblings = el.querySelectorAll(
      `.option-selector__item[data-setting="${setting}"]`
    );
    siblings.forEach(s => s.classList.remove('is-selected'));
    item.classList.add('is-selected');

    /* Aplicar efecto inmediato */
    if (setting === 'instrument') {
      Synth.setInstrument(value);
      Synth.previewInstrument(value);
    }

    if (setting === 'flashSpeed') {
      /* Actualizar el multiplicador CSS */
      const mults = { slow:1.6, normal:1.0, fast:0.6, extreme:0.35 };
      document.documentElement.style.setProperty(
        '--flash-speed-multiplier', String(mults[value] ?? 1)
      );
    }

    await _save({ [setting]: value });
  });

  /* Toggles */
  _bindToggle(el, 'vibration',     async (checked) => {
    await _save({ vibration: checked });
  });

  _bindToggle(el, 'reducedMotion', async (checked) => {
    document.documentElement.dataset.reducedMotion = checked ? 'true' : 'false';
    await _save({ reducedMotion: checked });
  });

  /* Temas */
  el.addEventListener('click', async (e) => {
    const themeOpt = e.target.closest('[data-setting="theme"]');
    if (!themeOpt) return;

    const theme = themeOpt.dataset.value;
    if (!theme) return;

    el.querySelectorAll('[data-setting="theme"]')
      .forEach(t => t.classList.remove('is-selected'));
    themeOpt.classList.add('is-selected');

    document.documentElement.dataset.theme = theme;
    await _save({ theme });
  });
}

/* ── Guardar un cambio parcial ───────────────────────────── */
async function _save(partial) {
  const updated = await Storage.updateSettings(partial);
  State.dispatch('SETTINGS_UPDATE', partial);
}

/* ── Helpers de UI ───────────────────────────────────────── */
function _setSlider(el, inputId, value, bindVal) {
  const input = el.querySelector(`#${inputId}`);
  if (input) input.value = String(Math.round(value));
  const display = $(el, bindVal);
  if (display) display.textContent = String(Math.round(value));
}

function _bindSlider(el, inputId, bindVal, onChange) {
  const input = el.querySelector(`#${inputId}`);
  if (!input) return;
  input.addEventListener('input', () => {
    const v = Number(input.value);
    const display = $(el, bindVal);
    if (display) display.textContent = String(Math.round(v));
    onChange(v);
  });
}

function _setOption(el, setting, value) {
  el.querySelectorAll(`[data-setting="${setting}"]`).forEach(item => {
    item.classList.toggle('is-selected', item.dataset.value === value);
  });
}

function _setToggle(el, setting, checked) {
  const input = el.querySelector(`[data-setting="${setting}"]`);
  if (input && input.type === 'checkbox') input.checked = checked;
}

function _bindToggle(el, setting, onChange) {
  const input = el.querySelector(`[data-setting="${setting}"]`);
  if (!input) return;
  input.addEventListener('change', () => onChange(input.checked));
}

function _setTheme(el, theme) {
  el.querySelectorAll('[data-setting="theme"]').forEach(opt => {
    opt.classList.toggle('is-selected', opt.dataset.value === theme);
  });
}
