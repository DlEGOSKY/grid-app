/* ============================================================
   js/screens/leaderboard.js — GRID App
   Tabla de puntuaciones: top 10 por modo con tabs.
   ============================================================ */

import Router from '../router.js';
import DB     from '../data/db.js';
import State  from '../state.js';
import { $, $q } from '../router.js';

const MODES = [
  { id:'classic3',   label:'Clásico 3×3' },
  { id:'classic2',   label:'Clásico 2×2' },
  { id:'expansion',  label:'Expansión'   },
  { id:'chaos',      label:'Caos'        },
  { id:'nightmare',  label:'Pesadilla'   },
  { id:'timeattack', label:'Contrarreloj'},
  { id:'melody',     label:'Melodía'     },
];

let _currentMode = 'classic3';

export default {
  async onMount(el) {
    _renderTabs(el);
    await _loadAndRender(el, _currentMode);

    /* Delegación en el contenedor de tabs */
    $(el, 'leaderboard-tabs')?.addEventListener('click', async (e) => {
      const item = e.target.closest('.tabs__item');
      if (!item) return;
      const mode = item.dataset.mode;
      if (!mode || mode === _currentMode) return;

      _currentMode = mode;
      el.querySelectorAll('.tabs__item')
        .forEach(t => t.classList.toggle('is-active', t.dataset.mode === mode));

      await _loadAndRender(el, mode);
    });
  },

  onUnmount() { _currentMode = 'classic3'; },
};

function _renderTabs(el) {
  const container = $(el, 'leaderboard-tabs');
  if (!container) return;

  container.setAttribute('role', 'tablist');
  container.innerHTML = MODES.map(m => `
    <button class="tabs__item${m.id === _currentMode ? ' is-active' : ''}"
            data-mode="${m.id}" role="tab"
            aria-selected="${m.id === _currentMode}">
      ${m.label}
    </button>
  `).join('');
}

async function _loadAndRender(el, mode) {
  const list = $(el, 'leaderboard-list');
  if (!list) return;

  list.innerHTML = '<div class="spinner" style="margin:32px auto"></div>';

  const scores  = await DB.getTopScores(mode, 10);
  const myName  = State.getState('profile').name;

  if (!scores.length) {
    list.innerHTML = `
      <p style="text-align:center;color:var(--text-secondary);padding:32px 0;font-size:var(--text-small)">
        Aún no hay puntuaciones para este modo.
      </p>`;
    return;
  }

  list.innerHTML = scores.map((s, i) => {
    const rank     = i + 1;
    const isMe     = s.playerName === myName;
    const rankEmoji= rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : String(rank);

    return `
      <div class="leaderboard-row${isMe ? '" style="border-color:var(--mode-accent,var(--accent-primary))' : ''}"
           data-rank="${rank}" role="listitem">
        <div class="leaderboard-row__rank">${rankEmoji}</div>
        <div class="leaderboard-row__name">${_escape(s.playerName)}${isMe ? ' ★' : ''}</div>
        <div class="leaderboard-row__score">${s.score.toLocaleString()}</div>
      </div>
    `;
  }).join('');
}

function _escape(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
