import { APP_CONFIG, appUrl, isSupabaseConfigured } from '../config.js';
import { getSession } from '../services/auth.js';
import { getSupabaseClient } from '../services/supabase.js';

async function updateStudioNavLink() {
  const navLink = document.getElementById('nav-studio-link');
  if (!navLink) return;

  const session = await getSession();
  if (session) {
    navLink.href = appUrl('studio/index.html');
    navLink.textContent = 'Open Studio';
  } else {
    navLink.href = appUrl('auth/login.html');
    navLink.textContent = 'Studio Sign In';
  }
}

async function renderSystemStatus() {
  const basePathEl = document.getElementById('status-base-path');
  const supabaseEl = document.getElementById('status-supabase');
  const originEl = document.getElementById('status-origin');

  if (basePathEl) {
    basePathEl.textContent = APP_CONFIG.basePath;
  }

  if (originEl) {
    originEl.textContent = window.location.origin;
  }

  if (!supabaseEl) return;

  if (!isSupabaseConfigured()) {
    supabaseEl.textContent = 'Pending Phase 1B';
    supabaseEl.className = 'badge badge--warning';
    return;
  }

  const client = getSupabaseClient();
  supabaseEl.textContent = 'Testing connection...';
  supabaseEl.className = 'badge badge--info';

  try {
    const { error } = await client
      .from('public_universes')
      .select('id', { count: 'exact', head: true });

    if (error) {
      throw error;
    }

    supabaseEl.textContent = 'Connected (RLS Active)';
    supabaseEl.className = 'badge badge--success';
  } catch (err) {
    console.error('Supabase health check failed:', err);
    supabaseEl.textContent = 'Connection Error';
    supabaseEl.className = 'badge badge--warning';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  renderSystemStatus();
  updateStudioNavLink();
});
