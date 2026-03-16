/* ============================================================
   js/data/supabase.js — GRID App
   Cliente Supabase singleton.

   ⚠️  CONFIGURACIÓN REQUERIDA:
   1. Crea un proyecto en https://supabase.com (es gratis)
   2. Project Settings → API → copia URL y anon key
   3. Pégalos en las constantes de abajo
   4. Ejecuta supabase/schema.sql en el SQL Editor
   ============================================================ */

export const SUPABASE_URL  = 'https://kupacqcnskzrpzwdjqmv.supabase.co';
export const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt1cGFjcWNuc2t6cnB6d2RqcW12Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzEyNTg3NzUsImV4cCI6MjA4NjgzNDc3NX0.YClgPaLWyPrQ2HivyS3Te4_ob-AEYHam8P3k-m2Sv7U';

let _client = null;

export async function getSupabase() {
  if (_client) return _client;

  /* Intentar usar el global inyectado por el <script> en index.html */
  if (window.supabase?.createClient) {
    _client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, {
      auth: { persistSession: true, autoRefreshToken: true, storage: localStorage },
      realtime: { params: { eventsPerSecond: 20 } },
    });
    return _client;
  }

  /* Fallback: dynamic import desde CDN */
  const { createClient } = await import(
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'
  );
  _client = createClient(SUPABASE_URL, SUPABASE_ANON, {
    auth: { persistSession: true, autoRefreshToken: true, storage: localStorage },
    realtime: { params: { eventsPerSecond: 20 } },
  });
  return _client;
}

export function getSupabaseSync() { return _client; }
export const supabase = { get client() { return _client; }, async init() { return getSupabase(); } };
export default supabase;
