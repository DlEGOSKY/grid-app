/* ============================================================
   js/net/peer.js — GRID App
   Capa WebRTC usando PeerJS (cargado dinámicamente desde CDN).
   Solo se activa al entrar al modo Online.
   ============================================================ */

let _Peer     = null;
let _peer     = null;
let _conn     = null;
let _role     = null;
let _onMsg    = null;
let _onOpen   = null;
let _onDisc   = null;
let _roomCode = null;

async function _loadPeerJS() {
  if (_Peer) return _Peer;
  return new Promise((resolve, reject) => {
    const s   = document.createElement('script');
    s.src     = 'https://unpkg.com/peerjs@1.5.2/dist/peerjs.min.js';
    s.onload  = () => { _Peer = window.Peer; resolve(_Peer); };
    s.onerror = () => reject(new Error('No se pudo cargar PeerJS'));
    document.head.appendChild(s);
  });
}

function _generateRoomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function onMessage(cb)      { _onMsg  = cb; }
function onConnected(cb)    { _onOpen = cb; }
function onDisconnected(cb) { _onDisc = cb; }

async function host() {
  const PeerClass = await _loadPeerJS();
  _role     = 'host';
  _roomCode = _generateRoomCode();

  return new Promise((resolve, reject) => {
    _peer = new PeerClass(_roomCode, {
      host: '0.peerjs.com', port: 443, secure: true, debug: 0,
    });

    _peer.on('open', () => resolve(_roomCode));
    _peer.on('error', reject);

    _peer.on('connection', (conn) => {
      _conn = conn;
      _setupConnection(conn);
    });
  });
}

async function join(roomCode) {
  const PeerClass = await _loadPeerJS();
  _role     = 'guest';
  _roomCode = roomCode;

  return new Promise((resolve, reject) => {
    _peer = new PeerClass(undefined, {
      host: '0.peerjs.com', port: 443, secure: true, debug: 0,
    });

    _peer.on('open', () => {
      _conn = _peer.connect(roomCode, { reliable: true, serialization: 'json' });
      _setupConnection(_conn);
      resolve();
    });

    _peer.on('error', reject);
  });
}

function _setupConnection(conn) {
  conn.on('open',  () => _onOpen?.());
  conn.on('data',  (d) => _onMsg?.(d));
  conn.on('close', () => { _onDisc?.(); destroy(); });
  conn.on('error', () => { _onDisc?.(); });
}

function send(data) {
  if (_conn?.open) _conn.send(data);
}

function destroy() {
  _conn?.close();
  _peer?.destroy();
  _conn = _peer = _role = _onMsg = _onOpen = _onDisc = null;
}

function isConnected() { return _conn?.open === true; }
function getRole()     { return _role; }
function getRoomCode() { return _roomCode; }

export const Peer = {
  host, join, send, destroy,
  onMessage, onConnected, onDisconnected,
  isConnected, getRole, getRoomCode,
};

export default Peer;
