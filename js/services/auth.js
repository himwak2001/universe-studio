/**
 * Universe Studio — Authentication & Protected Route Guard Service
 */

import { APP_CONFIG, appUrl } from '../config.js';
import { getSupabaseClient } from './supabase.js';

function assertClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured. Check js/config.js.');
  }
  return client;
}

/**
 * Validates an optional post-login redirect path so open-redirect attacks are impossible.
 * Only relative paths inside this application's origin and basePath are accepted.
 * @param {string|null} rawNext
 * @returns {string}
 */
export function getSafeNextUrl(rawNext) {
  const fallback = appUrl('studio/index.html');
  if (!rawNext) return fallback;

  try {
    const candidate = new URL(rawNext, window.location.origin);
    if (candidate.origin !== window.location.origin) {
      return fallback;
    }
    if (!candidate.pathname.startsWith(APP_CONFIG.basePath)) {
      return fallback;
    }
    if (candidate.pathname.endsWith('/auth/login.html')) {
      return fallback;
    }
    return candidate.href;
  } catch {
    return fallback;
  }
}

export async function getSession() {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client.auth.getSession();
  if (error) {
    console.error('Failed to read session:', error);
    return null;
  }
  return data.session ?? null;
}

export async function getCurrentUser() {
  const session = await getSession();
  return session?.user ?? null;
}

export async function signInWithPassword(email, password) {
  const client = assertClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signUpOwner(email, password) {
  const client = assertClient();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: appUrl('auth/login.html')
    }
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const client = assertClient();
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function requestPasswordReset(email) {
  const client = assertClient();
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: appUrl('auth/reset-password.html')
  });
  if (error) throw error;
}

export async function updatePassword(newPassword) {
  const client = assertClient();
  const { data, error } = await client.auth.updateUser({ password: newPassword });
  if (error) throw error;
  return data;
}

export function onAuthStateChange(callback) {
  const client = getSupabaseClient();
  if (!client) return { unsubscribe() {} };

  const { data } = client.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
  return data.subscription;
}

/**
 * Protects private Studio pages.
 * Verifies both local session and live user token (`getUser()`), redirecting
 * unauthenticated or expired visitors before any private data is fetched.
 * @returns {Promise<import('@supabase/supabase-js').User | null>}
 */
export async function requireAuth() {
  const client = getSupabaseClient();
  if (!client) {
    window.location.replace(appUrl('auth/login.html?reason=config'));
    return null;
  }

  const session = await getSession();
  if (!session) {
    const next = encodeURIComponent(window.location.pathname + window.location.search + window.location.hash);
    window.location.replace(appUrl(`auth/login.html?next=${next}`));
    return null;
  }

  // Verify the JWT is still valid on Supabase Auth (catches revoked/expired sessions)
  const { data, error } = await client.auth.getUser();
  if (error || !data?.user) {
    await client.auth.signOut().catch(() => {});
    const next = encodeURIComponent(window.location.pathname + window.location.search + window.location.hash);
    window.location.replace(appUrl(`auth/login.html?reason=expired&next=${next}`));
    return null;
  }

  // Keep monitoring session changes while the user stays in the Studio
  onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      window.location.replace(appUrl('auth/login.html?reason=signed_out'));
    }
  });

  return data.user;
}

/**
 * Redirects already-authenticated users away from login pages into Studio.
 */
export async function redirectIfAuthenticated() {
  const session = await getSession();
  if (!session) return false;

  const params = new URLSearchParams(window.location.search);
  const target = getSafeNextUrl(params.get('next'));
  window.location.replace(target);
  return true;
}
