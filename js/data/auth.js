/* ============================================================
   js/data/auth.js — GRID App
   Autenticación y perfil con Supabase Auth.
   ============================================================ */

import { getSupabase } from './supabase.js';
import State   from '../state.js';
import Storage from './storage.js';

/* ── Registro ────────────────────────────────────────────── */
export async function signUp(email, password, username, avatarColor = '#5b5bff') {
  const sb = await getSupabase();

  const { data: authData, error: authErr } = await sb.auth.signUp({
    email,
    password,
    options: { data: { username, avatar_color: avatarColor } },
  });
  if (authErr) throw authErr;

  const user = authData.user;
  if (!user) throw new Error('No se pudo crear la cuenta');

  /* Upsert del perfil (el trigger SQL ya lo crea, pero por si acaso) */
  const { data: profile, error: profErr } = await sb
    .from('profiles')
    .upsert({
      id:           user.id,
      username,
      avatar_color: avatarColor,
      xp:           0,
      level:        1,
      stats:        { gamesPlayed:0, gamesWon:0, totalRounds:0,
                      bestStreak:0, totalPlaytime:0, accuracyRate:0, bestScores:{} },
    })
    .select()
    .single();

  if (profErr) throw profErr;
  return { user, profile };
}

/* ── Login ───────────────────────────────────────────────── */
export async function signIn(email, password) {
  const sb = await getSupabase();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const profile = await fetchProfile(data.user.id);
  return { user: data.user, profile };
}

/* ── Logout ──────────────────────────────────────────────── */
export async function signOut() {
  const sb = await getSupabase();
  await sb.auth.signOut();
  Storage.clearLocalSession();
}

/* ── Sesión activa ───────────────────────────────────────── */
export async function getSession() {
  const sb = await getSupabase();
  const { data } = await sb.auth.getSession();
  return data.session ?? null;
}

/* ── Perfil ──────────────────────────────────────────────── */
export async function fetchProfile(userId) {
  const sb = await getSupabase();
  const { data, error } = await sb
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();
  if (error) { console.warn('[Auth] fetchProfile:', error.message); return null; }
  return data;
}

export async function updateProfile(userId, fields) {
  const sb = await getSupabase();
  const { error } = await sb.from('profiles').update(fields).eq('id', userId);
  if (error) console.warn('[Auth] updateProfile:', error.message);
}

export async function isUsernameAvailable(username) {
  const sb = await getSupabase();
  const { data } = await sb
    .from('profiles').select('id').eq('username', username).maybeSingle();
  return data === null;
}

/* ── Escuchar cambios de auth ────────────────────────────── */
export async function onAuthChange(callback) {
  const sb = await getSupabase();
  const { data } = sb.auth.onAuthStateChange(callback);
  return () => data.subscription.unsubscribe();
}

/* ── Convertir row de Supabase al formato State ──────────── */
export function profileToState(row) {
  if (!row) return null;
  return {
    id:          row.id,
    name:        row.username,
    avatarColor: row.avatar_color ?? '#5b5bff',
    xp:          row.xp    ?? 0,
    level:       row.level ?? 1,
    createdAt:   row.created_at,
    stats: {
      gamesPlayed:   row.stats?.gamesPlayed   ?? 0,
      gamesWon:      row.stats?.gamesWon      ?? 0,
      totalRounds:   row.stats?.totalRounds   ?? 0,
      bestStreak:    row.stats?.bestStreak     ?? 0,
      totalPlaytime: row.stats?.totalPlaytime  ?? 0,
      accuracyRate:  row.stats?.accuracyRate   ?? 0,
      bestScores:    row.stats?.bestScores     ?? {},
    },
  };
}
