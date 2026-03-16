/* ============================================================
   js/session-intent.js — GRID App
   Almacén temporal en memoria para deep links y flags
   entre pantallas. Módulo independiente para evitar
   imports circulares entre main.js y screens/splash.js.
   ============================================================ */

export const SessionIntent = {
  _map: new Map(),
  set(key, value)  { this._map.set(key, value); },
  get(key)         { return this._map.get(key); },
  take(key) {
    const v = this._map.get(key);
    this._map.delete(key);
    return v;
  },
  clear() { this._map.clear(); },
};

export default SessionIntent;
