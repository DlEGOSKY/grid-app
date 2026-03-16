/* ============================================================
   js/screens/leaderboard.js — GRID App  v2
   Rankings globales con burbujas de jugador, top 10 por modo.
   ============================================================ */

import Router from '../router.js';
import DB     from '../data/db.js';
import State  from '../state.js';
import { $, $q } from '../router.js';
import { getAvatarColor, getInitials } from '../net/player-avatar.js';

/* ── Fetch scores: Supabase global con fallback a DB local ── */
async function _fetchScores(mode, limit = 15) {
  try {
    const { getSupabase } = await import('../data/supabase.js');
    const sb = await getSupabase();
    const { data, error } = await sb
      .from('scores')
      .select('username, avatar_color, score, max_level, created_at')
      .eq('mode', mode)
      .order('score', { ascending: false })
      .limit(limit);

    if (!error && data?.length) {
      /* Normalizar al formato local */
      return data.map(r => ({
        playerName:  r.username,
        avatarColor: r.avatar_color,
        score:       r.score,
        maxLevel:    r.max_level,
        date:        r.created_at,
      }));
    }
  } catch { /* sin red → usar local */ }

  /* Fallback: IndexedDB local */
  return DB.getTopScores(mode, limit);
}

const MODES = [
  { id:'classic3',   label:'Clásico' },
  { id:'expansion',  label:'Expansión' },
  { id:'chaos',      label:'Caos' },
  { id:'nightmare',  label:'Pesadilla' },
  { id:'timeattack', label:'Tiempo' },
  { id:'melody',     label:'Melodía' },
  { id:'online',     label:'Online' },
];

const MEDAL = ['🥇','🥈','🥉'];

let _currentMode = 'classic3';

const CSS = `
.leaderboard-v2 {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg-base);
}

.lb-header {
  display: flex;
  align-items: center;
  padding: var(--space-5) var(--padding-screen-x) var(--space-3);
  gap: var(--space-3);
  flex-shrink: 0;
}

.lb-title {
  flex: 1;
  font-family: var(--font-display);
  font-size: var(--text-heading);
  font-weight: var(--weight-black);
  color: var(--text-primary);
  letter-spacing: var(--tracking-tight);
}

/* Scroll horizontal de tabs */
.lb-tabs-wrap {
  overflow-x: auto;
  padding: 0 var(--padding-screen-x) var(--space-3);
  flex-shrink: 0;
  scrollbar-width: none;
}
.lb-tabs-wrap::-webkit-scrollbar { display: none; }

.lb-tabs {
  display: flex;
  gap: var(--space-2);
  width: max-content;
}

.lb-tab {
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-full);
  border: 1.5px solid var(--border-subtle);
  background: var(--bg-surface);
  font-family: var(--font-display);
  font-weight: var(--weight-bold);
  font-size: 0.68rem;
  letter-spacing: var(--tracking-wider);
  text-transform: uppercase;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--dur-fast);
  white-space: nowrap;
  touch-action: manipulation;
}

.lb-tab.is-active {
  background: var(--accent-primary);
  border-color: var(--accent-primary);
  color: white;
  box-shadow: 0 0 12px rgba(91,91,255,0.35);
}

/* Mi posición destacada arriba */
.lb-my-rank {
  margin: 0 var(--padding-screen-x) var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--accent-primary) 10%, var(--bg-surface));
  border: 1.5px solid color-mix(in srgb, var(--accent-primary) 35%, transparent);
  display: none;
  align-items: center;
  gap: var(--space-3);
  flex-shrink: 0;
}
.lb-my-rank.is-visible { display: flex; }

.lb-my-rank__label {
  font-family: var(--font-ui);
  font-size: 0.6rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent-primary);
}
.lb-my-rank__pos {
  font-family: var(--font-display);
  font-size: 1.4rem;
  font-weight: var(--weight-black);
  color: var(--accent-primary);
  min-width: 28px;
}
.lb-my-rank__score {
  margin-left: auto;
  font-family: var(--font-display);
  font-weight: var(--weight-bold);
  font-size: 1rem;
  color: var(--text-primary);
}

/* Lista de scores */
.lb-list {
  flex: 1;
  overflow-y: auto;
  padding: 0 var(--padding-screen-x) var(--space-6);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.lb-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  border: 1.5px solid transparent;
  transition: border-color var(--dur-fast);
  position: relative;
  overflow: hidden;
}

.lb-row.is-me {
  border-color: var(--accent-primary);
  background: color-mix(in srgb, var(--accent-primary) 6%, var(--bg-surface));
}

.lb-row.is-top3 {
  background: color-mix(in srgb, var(--accent-gold) 5%, var(--bg-surface));
}

/* Shine bar on left for top 3 */
.lb-row.is-top3::before {
  content: '';
  position: absolute;
  left: 0; top: 0; bottom: 0;
  width: 3px;
  background: var(--accent-gold);
}

.lb-row.is-top3:nth-child(1)::before { background: #ffd700; }
.lb-row.is-top3:nth-child(2)::before { background: #c0c0c0; }
.lb-row.is-top3:nth-child(3)::before { background: #cd7f32; }

/* Rank number / medal */
.lb-row__rank {
  font-family: var(--font-display);
  font-size: 1.05rem;
  font-weight: var(--weight-black);
  min-width: 28px;
  text-align: center;
  flex-shrink: 0;
}

/* Mini bubble */
.lb-bubble {
  width: 36px; height: 36px;
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
  border: 2px solid;
  font-family: var(--font-display);
  font-weight: var(--weight-black);
  font-size: 0.7rem;
  letter-spacing: -0.01em;
  transition: box-shadow var(--dur-fast);
}

.lb-row.is-me .lb-bubble {
  box-shadow: 0 0 10px var(--bubble-glow, rgba(91,91,255,0.4));
}

.lb-row__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.lb-row__name {
  font-family: var(--font-display);
  font-weight: var(--weight-bold);
  font-size: 0.85rem;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lb-row__meta {
  font-family: var(--font-ui);
  font-size: 0.6rem;
  color: var(--text-secondary);
  letter-spacing: 0.05em;
}

.lb-row__score {
  font-family: var(--font-display);
  font-weight: var(--weight-black);
  font-size: 1rem;
  color: var(--text-primary);
  flex-shrink: 0;
}

.lb-row.is-me .lb-row__score {
  color: var(--accent-primary);
}

.lb-empty {
  text-align: center;
  padding: var(--space-8) 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
}

.lb-empty__icon {
  font-size: 2.5rem;
}

.lb-empty__text {
  font-family: var(--font-ui);
  font-size: var(--text-small);
  color: var(--text-secondary);
}

.lb-empty__sub {
  font-family: var(--font-ui);
  font-size: 0.7rem;
  color: var(--text-disabled);
}
`;

let _cssInjected = false;

export default {
  async onMount(el) {
    if (!_cssInjected) {
      const s = document.createElement('style');
      s.textContent = CSS;
      document.head.appendChild(s);
      _cssInjected = true;
    }

    /* Reconstruir el interior del elemento (la plantilla está vacía excepto por el wrapper) */
    el.innerHTML = `
      <div class="leaderboard-v2">
        <header class="lb-header">
          <button class="btn btn--icon" data-action="back" aria-label="Volver">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
          </button>
          <h2 class="lb-title">Rankings</h2>
        </header>

        <div class="lb-tabs-wrap">
          <div class="lb-tabs" id="lb-tabs"></div>
        </div>

        <div class="lb-my-rank" id="lb-my-rank">
          <div style="display:flex;flex-direction:column;gap:2px">
            <div class="lb-my-rank__label">Tu posición</div>
            <div class="lb-my-rank__pos" id="lb-my-pos">—</div>
          </div>
          <div id="lb-my-bubble"></div>
          <div style="flex:1;min-width:0">
            <div style="font-family:var(--font-display);font-weight:var(--weight-bold);font-size:0.85rem;color:var(--text-primary)" id="lb-my-name"></div>
            <div style="font-family:var(--font-ui);font-size:0.6rem;color:var(--text-secondary)" id="lb-my-meta"></div>
          </div>
          <div class="lb-my-rank__score" id="lb-my-score"></div>
        </div>

        <div class="lb-list" id="lb-list"></div>
      </div>
    `;

    Router.onAction('back', () => Router.back());

    _renderTabs(el);
    await _loadAndRender(el, _currentMode);

    el.querySelector('#lb-tabs')?.addEventListener('click', async (e) => {
      const tab = e.target.closest('.lb-tab');
      if (!tab) return;
      const mode = tab.dataset.mode;
      if (!mode || mode === _currentMode) return;

      _currentMode = mode;
      el.querySelectorAll('.lb-tab')
        .forEach(t => t.classList.toggle('is-active', t.dataset.mode === mode));

      await _loadAndRender(el, mode);
    });
  },

  onUnmount() { _currentMode = 'classic3'; },
};

function _renderTabs(el) {
  const container = el.querySelector('#lb-tabs');
  if (!container) return;
  container.innerHTML = MODES.map(m => `
    <button class="lb-tab${m.id === _currentMode ? ' is-active' : ''}" data-mode="${m.id}">
      ${m.label}
    </button>
  `).join('');
}

async function _loadAndRender(el, mode) {
  const list = el.querySelector('#lb-list');
  if (!list) return;

  list.innerHTML = '<div class="spinner" style="margin:40px auto"></div>';

  const profile  = State.getState('profile');
  const myName   = profile.name;
  const myColor  = profile.avatarColor ?? getAvatarColor(myName);
  const scores   = await _fetchScores(mode, 15);

  /* Mi posición */
  const myRankEl  = el.querySelector('#lb-my-rank');
  const myPosEl   = el.querySelector('#lb-my-pos');
  const myBubbleEl = el.querySelector('#lb-my-bubble');
  const myNameEl  = el.querySelector('#lb-my-name');
  const myMetaEl  = el.querySelector('#lb-my-meta');
  const myScoreEl = el.querySelector('#lb-my-score');

  const myIdx = scores.findIndex(s => s.playerName === myName);

  if (myIdx >= 0 && myRankEl) {
    const myEntry = scores[myIdx];
    myRankEl.classList.add('is-visible');
    if (myPosEl) myPosEl.textContent = myIdx < 3 ? MEDAL[myIdx] : `#${myIdx + 1}`;
    if (myBubbleEl) myBubbleEl.innerHTML = _bubbleHTML(myName, myColor, true);
    if (myNameEl)  myNameEl.textContent  = myName;
    if (myMetaEl)  myMetaEl.textContent  = `${myEntry.maxLevel} rondas · ${_fmtDate(myEntry.date)}`;
    if (myScoreEl) myScoreEl.textContent = myEntry.score.toLocaleString();
  } else {
    myRankEl?.classList.remove('is-visible');
  }

  if (!scores.length) {
    list.innerHTML = `
      <div class="lb-empty">
        <div class="lb-empty__icon">🏆</div>
        <div class="lb-empty__text">Aún no hay puntuaciones</div>
        <div class="lb-empty__sub">¡Juega una partida para aparecer aquí!</div>
      </div>`;
    return;
  }

  list.innerHTML = scores.map((s, i) => {
    const isMe    = s.playerName === myName;
    const color   = isMe ? myColor : (s.avatarColor ?? getAvatarColor(s.playerName));
    const isTop3  = i < 3;
    const rankStr = isTop3 ? MEDAL[i] : `<span style="color:var(--text-secondary)">#${i+1}</span>`;

    return `
      <div class="lb-row${isMe ? ' is-me' : ''}${isTop3 ? ' is-top3' : ''}"
           style="${isMe ? `--bubble-glow:${color}66` : ''}">
        <div class="lb-row__rank">${rankStr}</div>
        ${_bubbleHTML(s.playerName, color, isMe)}
        <div class="lb-row__info">
          <div class="lb-row__name">${_esc(s.playerName)}${isMe ? ' ★' : ''}</div>
          <div class="lb-row__meta">${s.maxLevel} rondas · ${_fmtDate(s.date)}</div>
        </div>
        <div class="lb-row__score">${s.score.toLocaleString()}</div>
      </div>
    `;
  }).join('');
}

function _bubbleHTML(name, color, isMe) {
  const initials = getInitials(name);
  return `
    <div class="lb-bubble"
         style="background:${color}18;border-color:${color};color:${color}${isMe ? `;box-shadow:0 0 10px ${color}55` : ''}">
      ${initials}
    </div>
  `;
}

function _fmtDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('es', { day:'2-digit', month:'short' });
  } catch { return ''; }
}

function _esc(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
