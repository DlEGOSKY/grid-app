/* ============================================================
   js/net/peer.js — GRID App  v3
   Multijugador via Supabase Realtime Broadcast.
   Reemplaza PeerJS/WebRTC — API pública idéntica.
   ============================================================ */

import { getSupabase } from '../data/supabase.js';

let _channel   = null;
let _role      = null;
let _roomCode  = null;
let _connected = false;
let _onMsg     = null;
let _onOpen    = null;
let _onDisc    = null;

function _generateRoomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function onMessage(cb)      { _onMsg  = cb; }
export function onConnected(cb)    { _onOpen = cb; }
export function onDisconnected(cb) { _onDisc = cb; }

/* ── HOST: crear sala ────────────────────────────────────── */
export async function host() {
  const sb  = await getSupabase();
  _role     = 'host';
  _roomCode = _generateRoomCode();

  _channel = sb.channel(`grid:${_roomCode}`, {
    config: {
      broadcast: { self: false },
      presence:  { key: 'room' },
    },
  });

  _channel.on('broadcast', { event: 'game' }, ({ payload }) => {
    if (payload?.type === 'PEER_JOIN') {
      _connected = true;
      _onOpen?.();
    } else {
      _onMsg?.(payload);
    }
  });

  _channel.on('presence', { event: 'leave' }, ({ leftPresences }) => {
    if (leftPresences?.some(p => p.role === 'guest')) {
      _connected = false;
      _onDisc?.();
    }
  });

  return new Promise((resolve, reject) => {
    _channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await _channel.track({ role: 'host' });
        resolve(_roomCode);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        reject(new Error('No se pudo crear la sala'));
      }
    });
  });
}

/* ── GUEST: unirse ───────────────────────────────────────── */
export async function join(roomCode) {
  const sb  = await getSupabase();
  _role     = 'guest';
  _roomCode = roomCode;

  _channel = sb.channel(`grid:${roomCode}`, {
    config: {
      broadcast: { self: false },
      presence:  { key: 'room' },
    },
  });

  _channel.on('broadcast', { event: 'game' }, ({ payload }) => {
    _onMsg?.(payload);
  });

  _channel.on('presence', { event: 'leave' }, ({ leftPresences }) => {
    if (leftPresences?.some(p => p.role === 'host')) {
      _connected = false;
      _onDisc?.();
    }
  });

  return new Promise((resolve, reject) => {
    _channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await _channel.track({ role: 'guest' });
        /* Notificar al HOST */
        await _channel.send({
          type: 'broadcast', event: 'game',
          payload: { type: 'PEER_JOIN' },
        });
        _connected = true;
        _onOpen?.();
        resolve();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        reject(new Error('No se pudo conectar. Verifica el código.'));
      }
    });
  });
}

/* ── Enviar ──────────────────────────────────────────────── */
export function send(data) {
  if (!_channel || !_connected) return;
  _channel.send({ type: 'broadcast', event: 'game', payload: data });
}

/* ── Destruir ────────────────────────────────────────────── */
export async function destroy() {
  if (_channel) {
    const sb = await getSupabase();
    await sb.removeChannel(_channel);
    _channel = null;
  }
  _role = _roomCode = null;
  _connected = false;
  _onMsg = _onOpen = _onDisc = null;
}

export function isConnected() { return _connected; }
export function getRole()     { return _role; }
export function getRoomCode() { return _roomCode; }

export const Peer = {
  host, join, send, destroy,
  onMessage, onConnected, onDisconnected,
  isConnected, getRole, getRoomCode,
};
export default Peer;
