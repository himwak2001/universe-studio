import { APP_CONFIG, isSupabaseConfigured } from '../config.js';

function renderSystemStatus() {
  const basePathEl = document.getElementById('status-base-path');
  const supabaseEl = document.getElementById('status-supabase');
  const originEl = document.getElementById('status-origin');

  if (basePathEl) {
    basePathEl.textContent = APP_CONFIG.basePath;
  }

  if (originEl) {
    originEl.textContent = window.location.origin;
  }

  if (supabaseEl) {
    if (isSupabaseConfigured()) {
      supabaseEl.textContent = 'Configured';
      supabaseEl.className = 'badge badge--success';
    } else {
      supabaseEl.textContent = 'Pending Phase 1B';
      supabaseEl.className = 'badge badge--warning';
    }
  }
}

document.addEventListener('DOMContentLoaded', renderSystemStatus);
