import { APP_CONFIG, appUrl } from '../config.js';
import { requireAuth, signOut } from '../services/auth.js';
import { getSupabaseClient } from '../services/supabase.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../utils/dom.js';
import { showToast } from '../utils/modals.js';

async function probeAnonEndpoint(path) {
  const url = `${APP_CONFIG.supabaseUrl}/rest/v1/${path}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      apikey: APP_CONFIG.supabaseAnonKey,
      Authorization: `Bearer ${APP_CONFIG.supabaseAnonKey}`
    }
  });
  return response.status;
}

function renderCheckRow(label, passed, detail) {
  const badgeClass = passed ? 'badge--success' : 'badge--danger';
  const badgeLabel = passed ? 'PASS' : 'FAIL';
  return `
    <li class="status-list__item">
      <div>
        <div>${escapeHtml(label)}</div>
        <div class="form-hint">${escapeHtml(detail)}</div>
      </div>
      <span class="badge ${badgeClass}">${badgeLabel}</span>
    </li>
  `;
}

async function runRlsVerification() {
  const btn = qs('#run-rls-test-btn');
  const listEl = qs('#rls-results-list');
  const alertEl = qs('#rls-test-alert');
  clearAlert(alertEl);
  setButtonLoading(btn, true, 'Testing RLS...');

  const client = getSupabaseClient();
  const checks = [];

  try {
    // 1. Authenticated owner read checks on private base tables
    for (const table of ['universes', 'episodes', 'clues']) {
      const { error } = await client.from(table).select('id', { head: true, count: 'exact' });
      checks.push({
        label: `Authenticated SELECT on private "${table}"`,
        passed: !error,
        detail: error ? `Error: ${error.message}` : 'Allowed for authenticated owner (200 OK)'
      });
    }

    // 2. Unauthenticated anon REST checks on private base tables (must be 401/403)
    for (const table of ['universes', 'episodes', 'clues']) {
      const status = await probeAnonEndpoint(`${table}?select=*`);
      const blocked = status === 401 || status === 403;
      checks.push({
        label: `Anonymous SELECT on private "${table}"`,
        passed: blocked,
        detail: blocked
          ? `Blocked as expected (HTTP ${status})`
          : `Unexpected HTTP ${status} — check REVOKE/RLS in 001_initial_schema.sql`
      });
    }

    // 3. Unauthenticated anon REST check on public view (must be 200)
    const publicStatus = await probeAnonEndpoint('public_universes?select=*');
    checks.push({
      label: 'Anonymous SELECT on "public_universes" view',
      passed: publicStatus === 200,
      detail: publicStatus === 200
        ? 'Allowed for public readers (HTTP 200)'
        : `Unexpected HTTP ${publicStatus}`
    });

    listEl.innerHTML = checks
      .map((c) => renderCheckRow(c.label, c.passed, c.detail))
      .join('');

    const allPassed = checks.every((c) => c.passed);
    if (allPassed) {
      showAlert(alertEl, 'All 7 authenticated and anonymous RLS security checks passed.', 'success');
    } else {
      showAlert(alertEl, 'One or more RLS checks failed. Review the details below.', 'error');
    }
  } catch (err) {
    console.error('RLS verification failed:', err);
    showAlert(alertEl, err?.message || 'Verification encountered an unexpected error.', 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

function setupMobileSidebar() {
  const toggleBtn = qs('#mobile-nav-toggle');
  const sidebar = qs('#studio-sidebar');
  if (!toggleBtn || !sidebar) return;

  toggleBtn.addEventListener('click', () => {
    const isOpen = sidebar.classList.toggle('is-open');
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
  });

  document.addEventListener('click', (event) => {
    if (
      sidebar.classList.contains('is-open') &&
      !sidebar.contains(event.target) &&
      !toggleBtn.contains(event.target)
    ) {
      sidebar.classList.remove('is-open');
      toggleBtn.setAttribute('aria-expanded', 'false');
    }
  });
}

async function init() {
  const user = await requireAuth();
  if (!user) return; // Redirect already triggered

  // Reveal Studio UI only after authentication succeeds
  qs('#auth-gate-loader').hidden = true;
  qs('#studio-shell').hidden = false;

  qs('#studio-user-email').textContent = user.email || 'Authenticated User';
  qs('#detail-user-email').textContent = user.email || '-';
  qs('#detail-user-id').textContent = user.id;

  setupMobileSidebar();

  qs('#signout-btn').addEventListener('click', async () => {
    const btn = qs('#signout-btn');
    setButtonLoading(btn, true, 'Signing out...');
    try {
      await signOut();
      showToast('Signed out', 'info');
      window.location.replace(appUrl('auth/login.html?reason=signed_out'));
    } catch (err) {
      console.error('Sign out failed:', err);
      showToast('Could not sign out cleanly. Try again.', 'error');
      setButtonLoading(btn, false);
    }
  });

  qs('#run-rls-test-btn').addEventListener('click', runRlsVerification);
}

document.addEventListener('DOMContentLoaded', init);
