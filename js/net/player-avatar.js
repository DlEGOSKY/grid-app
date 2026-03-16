/* ============================================================
   js/net/player-avatar.js — GRID App
   Sistema de avatar de jugador para el HUD online.
   Genera color único por nombre y muestra burbuja con iniciales.
   ============================================================ */

/* Paleta de colores para avatares — diseñados para verse
   bien sobre fondo oscuro con suficiente contraste entre sí */
const AVATAR_COLORS = [
  '#5b5bff',  // índigo
  '#22c55e',  // verde
  '#ec4899',  // rosa
  '#f97316',  // naranja
  '#06b6d4',  // cian
  '#eab308',  // amarillo
  '#8b5cf6',  // violeta
  '#ef4444',  // rojo
  '#10b981',  // esmeralda
  '#f59e0b',  // ámbar
];

/**
 * Obtener color de avatar para un jugador.
 * Si se provee un color guardado (profile.avatarColor), lo usa directamente.
 * Si no, genera uno determinista a partir del nombre.
 */
export function getAvatarColor(name = '', savedColor = null) {
  if (savedColor) return savedColor;
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) & 0xffffffff;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

/**
 * Obtener las iniciales de un nombre (máx 2 caracteres).
 */
export function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Crear el elemento DOM de una burbuja de jugador.
 *
 * @param {Object} opts
 * @param {string} opts.name         - Nombre del jugador
 * @param {string} [opts.savedColor] - Color guardado en el perfil (anula el hash)
 * @param {string} [opts.label]      - "Tú" | "Rival"
 * @param {boolean} [opts.isMe]      - true = jugador local
 * @param {number}  [opts.lives]     - vidas actuales (0-3)
 * @param {boolean} [opts.active]    - true = es su turno
 * @returns {HTMLElement}
 */
export function createAvatarBubble({ name, savedColor, label, isMe = false, lives = 3, active = false }) {
  const color    = getAvatarColor(name, savedColor);
  const initials = getInitials(name);

  const wrap = document.createElement('div');
  wrap.className = `player-bubble${isMe ? ' is-me' : ''}${active ? ' is-active' : ''}`;
  wrap.dataset.playerName = name;

  /* Dots de vida */
  const dots = [1,2,3].map(i =>
    `<div class="player-bubble__life${i <= lives ? ' on' : ''}"></div>`
  ).join('');

  wrap.innerHTML = `
    <div class="player-bubble__ring" style="--bubble-color:${color}">
      <div class="player-bubble__circle" style="background:${color}20;border-color:${color}">
        <span class="player-bubble__initials" style="color:${color}">${initials}</span>
      </div>
    </div>
    <div class="player-bubble__name">${name}</div>
    <div class="player-bubble__label">${label ?? (isMe ? 'Tú' : 'Rival')}</div>
    <div class="player-bubble__lives">${dots}</div>
  `;

  return wrap;
}

/**
 * Actualizar el estado de una burbuja existente.
 * @param {HTMLElement} bubble
 * @param {{ lives, active }} state
 */
export function updateAvatarBubble(bubble, { lives, active }) {
  if (!bubble) return;

  bubble.classList.toggle('is-active', !!active);

  /* Actualizar dots de vida */
  const lifeDots = bubble.querySelectorAll('.player-bubble__life');
  lifeDots.forEach((dot, i) => {
    dot.classList.toggle('on', i < lives);
  });
}
