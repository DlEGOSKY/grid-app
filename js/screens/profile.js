/* ============================================================
   js/screens/profile.js — GRID App
   Perfil: avatar, nivel, stats, mejores scores, logros.
   ============================================================ */

import Router  from '../router.js';
import State   from '../state.js';
import Storage from '../data/storage.js';
import { ACHIEVEMENTS } from '../game/achievements.js';
import { $, $q } from '../router.js';
import { getAvatarColor, getInitials } from '../net/player-avatar.js';
import { updateProfile as updateSupabaseProfile } from '../data/auth.js';

const AVATARS = ['🟣','🔵','🟢','🟡','🔴','⚪','🟠','🟤',
                 '👾','🤖','🎮','🕹️','⚡','🔥','💎','🌟',
                 '🎯','🏆','🌀','💫','🎪','🦊','🐉','🦁'];

let _editMode = false;
let _unsub    = null;

export default {
  onMount(el) {
    _render(el);
    _unsub = State.subscribe('profile', () => _render(el));

    Router.onAction('edit-profile', () => {
      _editMode = !_editMode;
      _toggleEditSection(el, _editMode);
    });
  },

  onResume(el) { _render(el); },

  onUnmount() {
    _unsub?.();
    _unsub = null;
    _editMode = false;
  },
};

function _render(el) {
  const profile  = State.getState('profile');
  const xpInfo   = State.getXPInfo(profile.xp);
  const achieved = State.getState('achievements').unlocked;

  /* Identidad */
  _renderProfileBubble(el, profile);
  _setText(el, 'player-name',  profile.name);
  _setText(el, 'level',        String(xpInfo.level));
  _setText(el, 'level-title',  xpInfo.title);
  _setText(el, 'xp-current',   `${profile.xp.toLocaleString()} XP`);
  _setText(el, 'xp-next',      `/ ${_xpForLevel(xpInfo.level + 1).toLocaleString()} XP`);

  const xpFill = $(el, 'xp-fill');
  if (xpFill) xpFill.style.width = `${Math.round(xpInfo.progress * 100)}%`;

  /* Stats grid */
  _renderStats(el, profile);

  /* Mejores scores */
  _renderBestScores(el, profile);

  /* Logros */
  _renderAchievements(el, achieved);
}

function _renderStats(el, profile) {
  const s = profile.stats;
  const grid = $(el, 'stats-grid');
  if (!grid) return;

  const stats = [
    { value: s.gamesPlayed,                        label: 'Partidas'    },
    { value: `${Math.round(s.accuracyRate * 100)}%`, label: 'Precisión'  },
    { value: s.bestStreak,                          label: 'Mejor racha' },
    { value: _formatTime(s.totalPlaytime),          label: 'Tiempo total'},
    { value: s.totalRounds,                         label: 'Rondas totales'},
  ];

  grid.innerHTML = stats.map(s => `
    <div class="stat-item">
      <div class="stat-item__value">${s.value}</div>
      <div class="stat-item__label">${s.label}</div>
    </div>
  `).join('');
}

function _renderBestScores(el, profile) {
  const container = $(el, 'best-scores');
  if (!container) return;

  const scores = profile.stats.bestScores;
  const labels = {
    classic2:'Clásico 2×2', classic3:'Clásico 3×3',
    expansion:'Expansión',  chaos:'Caos',
    nightmare:'Pesadilla',  timeattack:'Contrarreloj',
    melody:'Melodía',
  };

  const allScores = Object.entries(scores);
  const maxScore  = Math.max(...allScores.map(([,v]) => v));

  container.innerHTML = allScores.map(([mode, score]) => `
    <div class="best-score-row">
      <span class="best-score-row__mode">${labels[mode] ?? mode}</span>
      <span class="best-score-row__value ${score === maxScore && score > 0 ? 'is-best' : ''}">
        ${score.toLocaleString()}
      </span>
    </div>
  `).join('');
}

function _renderAchievements(el, unlocked) {
  const list    = $(el, 'achievements-list');
  const counter = $(el, 'achievements-count');
  if (!list) return;

  const unlockedIds = new Set(unlocked.map(a => a.id));
  if (counter) counter.textContent = `${unlockedIds.size}/30`;

  /* Primero los desbloqueados, luego los bloqueados */
  const sorted = [
    ...ACHIEVEMENTS.filter(a => unlockedIds.has(a.id)),
    ...ACHIEVEMENTS.filter(a => !unlockedIds.has(a.id)),
  ];

  list.innerHTML = sorted.map(a => {
    const isUnlocked = unlockedIds.has(a.id);
    return `
      <div class="achievement-item ${isUnlocked ? 'is-unlocked' : 'is-locked'}">
        <div class="achievement-item__icon">${isUnlocked ? a.icon : '🔒'}</div>
        <div class="achievement-item__info">
          <div class="achievement-item__name">${isUnlocked ? a.name : '???'}</div>
          <div class="achievement-item__desc">${isUnlocked ? a.desc : 'Logro bloqueado'}</div>
        </div>
      </div>
    `;
  }).join('');
}

function _renderProfileBubble(el, profile) {
  const avatarEl = $(el, 'avatar');
  if (!avatarEl) return;

  const color    = getAvatarColor(profile.name, profile.avatarColor ?? null);
  const initials = getInitials(profile.name);

  avatarEl.innerHTML = '';
  avatarEl.style.cssText = `
    width:72px; height:72px; border-radius:50%;
    display:flex; align-items:center; justify-content:center;
    padding:3px;
    background: conic-gradient(${color} 100%, ${color} 100%);
    box-shadow: 0 0 18px ${color}55, 0 0 36px ${color}22;
    flex-shrink:0;
  `;

  const inner = document.createElement('div');
  inner.style.cssText = `
    width:64px; height:64px; border-radius:50%;
    display:flex; align-items:center; justify-content:center;
    background:${color}20; border:2px solid ${color};
  `;

  const span = document.createElement('span');
  span.style.cssText = `
    font-family:var(--font-display); font-weight:var(--weight-black);
    font-size:1.5rem; color:${color}; letter-spacing:-0.02em;
  `;
  span.textContent = initials;
  inner.appendChild(span);
  avatarEl.appendChild(inner);
}

function _toggleEditSection(el, show) {
  let section = $q(el, '.profile__edit-section');

  if (show && !section) {
    section = _buildEditSection(el);
    const divider = $q(el, '.profile__body .divider');
    divider?.insertAdjacentElement('beforebegin', section);
  } else if (!show && section) {
    section.remove();
  }
}

function _buildEditSection(el) {
  const profile = State.getState('profile');
  const section = document.createElement('div');
  section.className = 'profile__edit-section';

  /* Input de nombre */
  const nameInput = document.createElement('input');
  nameInput.type        = 'text';
  nameInput.className   = 'text-input text-selectable';
  nameInput.maxLength   = 20;
  nameInput.value       = profile.name;
  nameInput.placeholder = 'Tu nombre (máx 20)';
  nameInput.setAttribute('aria-label', 'Nombre del jugador');

  /* ── Color de burbuja ── */
  const PALETTE = [
    '#5b5bff','#22c55e','#ec4899','#f97316',
    '#06b6d4','#eab308','#8b5cf6','#ef4444',
    '#10b981','#f59e0b',
  ];
  const colorLabel = document.createElement('div');
  colorLabel.textContent = 'Color de burbuja';
  colorLabel.style.cssText = `
    font-family:var(--font-ui);font-size:0.65rem;
    letter-spacing:0.18em;text-transform:uppercase;
    color:var(--text-secondary);margin-top:var(--space-4);
    margin-bottom:var(--space-2);
  `;

  const colorGrid = document.createElement('div');
  colorGrid.style.cssText = `
    display:flex;flex-wrap:wrap;gap:8px;justify-content:center;
    margin-bottom:var(--space-4);
  `;

  let selectedColor = profile.avatarColor ?? PALETTE[0];

  PALETTE.forEach(color => {
    const swatch = document.createElement('button');
    swatch.style.cssText = `
      width:34px;height:34px;border-radius:50%;
      background:${color};
      border:2.5px solid ${color === selectedColor ? 'var(--text-primary)' : 'transparent'};
      box-shadow:${color === selectedColor ? '0 0 0 2px rgba(255,255,255,0.25)' : 'none'};
      cursor:pointer;transition:transform 0.15s,border-color 0.15s;
      touch-action:manipulation;
    `;
    swatch.addEventListener('click', () => {
      selectedColor = color;
      colorGrid.querySelectorAll('button').forEach(s => {
        s.style.borderColor = 'transparent';
        s.style.boxShadow   = 'none';
        s.style.transform   = 'scale(1)';
      });
      swatch.style.borderColor = 'var(--text-primary)';
      swatch.style.boxShadow   = '0 0 0 2px rgba(255,255,255,0.25)';
      swatch.style.transform   = 'scale(1.18)';
    });
    colorGrid.appendChild(swatch);
  });

  /* Grid de avatares emoji (legacy) */
  const avatarGrid = document.createElement('div');
  avatarGrid.className = 'avatar-picker';

  AVATARS.forEach(emoji => {
    const opt = document.createElement('div');
    opt.className = `avatar-picker__option${emoji === profile.avatar ? ' is-selected' : ''}`;
    opt.textContent = emoji;
    opt.setAttribute('role', 'button');
    opt.setAttribute('aria-label', `Avatar ${emoji}`);
    opt.addEventListener('click', () => {
      avatarGrid.querySelectorAll('.avatar-picker__option')
        .forEach(o => o.classList.remove('is-selected'));
      opt.classList.add('is-selected');
    });
    avatarGrid.appendChild(opt);
  });

  /* Botón guardar */
  const saveBtn = document.createElement('button');
  saveBtn.className   = 'btn btn--primary';
  saveBtn.textContent = 'Guardar';
  saveBtn.addEventListener('click', async () => {
    const newName   = nameInput.value.trim() || profile.name;
    const selected  = avatarGrid.querySelector('.is-selected');
    const newAvatar = selected?.textContent ?? profile.avatar;

    const updated = await Storage.updateProfile({
      name:        newName,
      avatar:      newAvatar,
      avatarColor: selectedColor,
    });
    State.dispatch('SET_PROFILE', updated);

    /* Persistir en Supabase si hay sesión */
    const userId = State.getState('profile').id;
    if (userId) {
      updateSupabaseProfile(userId, {
        username:     newName,
        avatar_color: selectedColor,
      }).catch(err => console.warn('[Profile] Supabase update failed:', err));
    }

    _editMode = false;
    section.remove();
  });

  section.appendChild(nameInput);
  section.appendChild(colorLabel);
  section.appendChild(colorGrid);
  section.appendChild(avatarGrid);
  section.appendChild(saveBtn);
  return section;
}

/* ── Helpers ─────────────────────────────────────────────── */
function _setText(el, bind, text) {
  const node = $(el, bind);
  if (node) node.textContent = text;
}

function _formatTime(seconds) {
  if (seconds < 60)   return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

function _xpForLevel(level) {
  return State.XP_TABLE[Math.min(50, level)] ?? 0;
}
