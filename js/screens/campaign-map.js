/* ============================================================
   js/screens/campaign-map.js — GRID App
   Mapa de campaña: 30 nodos en 4 mundos con líneas SVG.
   ============================================================ */

import Router from '../router.js';
import State  from '../state.js';
import { CAMPAIGN_LEVELS } from '../game/modes/campaign.js';
import { $ }  from '../router.js';

const WORLD_NAMES = {
  1: 'Despertar',
  2: 'Expansión',
  3: 'Tormenta',
  4: 'El Abismo',
};

let _selectedLevel = null;

export default {
  onMount(el) {
    _render(el);

    /* Cerrar popup al hacer click fuera */
    el.addEventListener('click', (e) => {
      const popup = $(el, 'level-popup');
      if (!popup) return;
      if (!e.target.closest('.campaign__level-popup') &&
          !e.target.closest('.campaign-node')) {
        popup.classList.remove('is-visible');
        _selectedLevel = null;
      }
    });

    Router.onAction('close-popup', () => {
      $(el, 'level-popup')?.classList.remove('is-visible');
      _selectedLevel = null;
    });

    Router.onAction('play-level', () => {
      if (_selectedLevel === null) return;
      Router.navigate('game', {
        mode:       'campaign',
        levelIndex: _selectedLevel,
      });
    });
  },

  onResume(el) { _render(el); },
  onUnmount()  { _selectedLevel = null; },
};

function _render(el) {
  const campaign = State.getState('campaign');
  const scroll   = $(el, 'map-scroll');
  const counter  = $(el, 'levels-completed');

  if (counter) {
    const completed = campaign.stars.filter(s => s > 0).length;
    counter.textContent = String(completed);
  }

  if (!scroll) return;
  scroll.innerHTML = '';

  /* Agrupar niveles por mundo */
  const worlds = [1, 2, 3, 4];
  worlds.forEach(worldNum => {
    const levels = CAMPAIGN_LEVELS.filter(l => l.world === worldNum);
    scroll.appendChild(_buildWorld(worldNum, levels, campaign));
  });
}

function _buildWorld(worldNum, levels, campaign) {
  const worldEl = document.createElement('div');
  worldEl.className = 'campaign__world';

  /* Header del mundo */
  const header   = document.createElement('div');
  header.className = 'campaign__world-header';
  const isWorldComplete = campaign.worldProgress[`world${worldNum}`];

  header.innerHTML = `
    <span class="campaign__world-number">Mundo ${worldNum}</span>
    <span class="campaign__world-name">${WORLD_NAMES[worldNum]}</span>
    ${isWorldComplete
      ? '<span class="campaign__world-complete-badge">Completado</span>'
      : ''}
  `;
  worldEl.appendChild(header);

  /* Path de nodos */
  const path = document.createElement('div');
  path.className = 'campaign__path';

  /* Distribuir los niveles en filas de 3 */
  const rows = _chunkArray(levels, 3);
  rows.forEach((row, rowIdx) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'campaign__nodes-row';

    row.forEach(level => {
      rowEl.appendChild(
        _buildNode(level, campaign)
      );
    });

    path.appendChild(rowEl);
  });

  worldEl.appendChild(path);
  return worldEl;
}

function _buildNode(level, campaign) {
  const stars      = campaign.stars[level.id];
  const unlocked   = level.id < campaign.unlockedLevel;
  const available  = level.id === campaign.unlockedLevel - 1 ||
                     level.id === 0;
  const completed  = stars > 0;

  const node = document.createElement('div');
  node.className = [
    'campaign-node',
    completed  ? 'campaign-node--completed' : '',
    !unlocked && !completed ? 'campaign-node--locked' : '',
    available && !completed ? 'campaign-node--available' : '',
  ].filter(Boolean).join(' ');

  node.setAttribute('aria-label', `Nivel ${level.id + 1}: ${level.name}`);
  if (unlocked || completed) {
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', '0');
  }

  node.innerHTML = `
    <span class="campaign-node__number">${level.id + 1}</span>
    <div class="campaign-node__stars" aria-hidden="true">
      ${[1,2,3].map(i => `
        <span class="campaign-node__star${i <= stars ? ' is-earned' : ''}">★</span>
      `).join('')}
    </div>
  `;

  if (unlocked || completed) {
    node.addEventListener('click', (e) => {
      e.stopPropagation();
      _showLevelPopup(level, stars);
    });
  }

  return node;
}

function _showLevelPopup(level, currentStars) {
  _selectedLevel = level.id;

  /* Obtener el elemento del DOM del popup desde el screen activo */
  const el    = document.querySelector('[data-screen="campaign"]');
  if (!el) return;
  const popup = $(el, 'level-popup');
  if (!popup) return;

  const numEl = $(el, 'popup-level-number');
  const nameEl = $(el, 'popup-level-name');
  const objEl  = $(el, 'popup-objective');

  if (numEl)  numEl.textContent  = `Nivel ${level.id + 1} — Mundo ${level.world}`;
  if (nameEl) nameEl.textContent = level.name;
  if (objEl)  objEl.textContent  =
    `Llega a la ronda ${level.targetRounds[0]} para 1 estrella, ` +
    `${level.targetRounds[1]} para 2, ${level.targetRounds[2]} para 3.`;

  /* Estrellas previas */
  el.querySelectorAll('[data-star]').forEach(s => {
    const n = Number(s.dataset.star);
    s.classList.toggle('is-earned', n <= currentStars);
    s.style.color = n <= currentStars
      ? 'var(--accent-gold)' : 'var(--border-subtle)';
  });

  popup.classList.add('is-visible');
}

function _chunkArray(arr, size) {
  const result = [];
  for (let i = 0; i < arr.length; i += size) {
    result.push(arr.slice(i, i + size));
  }
  return result;
}
