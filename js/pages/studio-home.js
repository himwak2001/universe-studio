import { APP_CONFIG, appUrl } from '../config.js';
import { getDashboardData } from '../services/dashboard.js';
import { getSupabaseClient } from '../services/supabase.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../utils/dom.js';
import { formatRelativeTime, formatStatusLabel, statusBadgeClass } from '../utils/format.js';
import { initStudioShell } from '../utils/studio-shell.js';

function renderRecentActivity(recent) {
  const container = qs('#recent-activity-list');
  if (!container) return;

  const combined = [
    ...recent.episodes.map((ep) => ({
      kind: 'Episode',
      title: `Ep ${ep.episode_number}: ${ep.title}`,
      subtitle: ep.stories?.title || 'Story',
      status: ep.status,
      updated_at: ep.updated_at,
      href: appUrl(`studio/stories.html?story=${encodeURIComponent(ep.story_id)}`)
    })),
    ...recent.stories.map((story) => ({
      kind: 'Story',
      title: story.title,
      subtitle: story.universes?.title || 'Universe',
      status: story.status,
      updated_at: story.updated_at,
      href: appUrl(`studio/stories.html?story=${encodeURIComponent(story.id)}`)
    })),
    ...recent.universes.map((u) => ({
      kind: 'Universe',
      title: u.title,
      subtitle: 'Universe',
      status: u.status,
      updated_at: u.updated_at,
      href: appUrl(`studio/universes.html?id=${encodeURIComponent(u.id)}`)
    }))
  ]
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
    .slice(0, 6);

  if (combined.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No content yet</div>
        <div class="empty-state__desc">
          Start by creating your first fictional universe, then add stories, seasons, and episodes.
        </div>
        <a class="btn btn--primary btn--sm" href="${appUrl('studio/universes.html?action=new')}">Create First Universe</a>
      </div>
    `;
    return;
  }

  container.innerHTML = combined
    .map((item) => `
      <a class="item-row" href="${item.href}">
        <div class="item-row__main">
          <div class="item-row__title">${escapeHtml(item.title)}</div>
          <div class="item-row__meta">
            <span>${escapeHtml(item.kind)}</span>
            <span>&middot;</span>
            <span>${escapeHtml(item.subtitle)}</span>
            <span>&middot;</span>
            <span>Edited ${escapeHtml(formatRelativeTime(item.updated_at))}</span>
          </div>
        </div>
        <span class="badge ${statusBadgeClass(item.status)}">${escapeHtml(formatStatusLabel(item.status))}</span>
      </a>
    `)
    .join('');
}

async function loadDashboard() {
  const alertEl = qs('#dashboard-alert');
  clearAlert(alertEl);

  try {
    const data = await getDashboardData();
    qs('#stat-universes').textContent = String(data.counts.universes);
    qs('#stat-stories').textContent = String(data.counts.stories);
    qs('#stat-seasons').textContent = String(data.counts.seasons);
    qs('#stat-episodes').textContent = String(data.counts.episodes);
    qs('#stat-drafts').textContent = String(data.counts.draftEpisodes);
    qs('#stat-published').textContent = String(data.counts.publishedEpisodes);
    renderRecentActivity(data.recent);
  } catch (err) {
    console.error('Dashboard load error:', err);
    showAlert(alertEl, err?.message || 'Could not load dashboard summary.', 'error');
  }
}

async function probeAnonEndpoint(path) {
  const response = await fetch(`${APP_CONFIG.supabaseUrl}/rest/v1/${path}`, {
    method: 'GET',
    headers: {
      apikey: APP_CONFIG.supabaseAnonKey,
      Authorization: `Bearer ${APP_CONFIG.supabaseAnonKey}`
    }
  });
  return response.status;
}

async function runRlsVerification() {
  const btn = qs('#run-rls-test-btn');
  const listEl = qs('#rls-results-list');
  const alertEl = qs('#rls-test-alert');
  clearAlert(alertEl);
  setButtonLoading(btn, true, 'Testing...');

  const client = getSupabaseClient();
  const checks = [];

  try {
    for (const table of ['universes', 'episodes', 'clues']) {
      const { error } = await client.from(table).select('id', { head: true, count: 'exact' });
      checks.push({
        label: `Authenticated SELECT on "${table}"`,
        passed: !error,
        detail: error ? error.message : 'Allowed for owner'
      });
    }

    for (const table of ['universes', 'episodes', 'clues']) {
      const status = await probeAnonEndpoint(`${table}?select=*`);
      const blocked = status === 401 || status === 403;
      checks.push({
        label: `Anonymous SELECT on "${table}"`,
        passed: blocked,
        detail: blocked ? `Blocked (HTTP ${status})` : `Unexpected HTTP ${status}`
      });
    }

    const publicStatus = await probeAnonEndpoint('public_universes?select=*');
    checks.push({
      label: 'Anonymous SELECT on "public_universes"',
      passed: publicStatus === 200,
      detail: publicStatus === 200 ? 'Allowed (HTTP 200)' : `Unexpected HTTP ${publicStatus}`
    });

    listEl.hidden = false;
    listEl.innerHTML = checks
      .map((c) => `
        <li class="status-list__item">
          <div>
            <div>${escapeHtml(c.label)}</div>
            <div class="form-hint">${escapeHtml(c.detail)}</div>
          </div>
          <span class="badge ${c.passed ? 'badge--success' : 'badge--danger'}">${c.passed ? 'PASS' : 'FAIL'}</span>
        </li>
      `)
      .join('');

    const allPassed = checks.every((c) => c.passed);
    showAlert(
      alertEl,
      allPassed ? 'All 7 authenticated & anonymous RLS checks passed.' : 'One or more RLS checks failed.',
      allPassed ? 'success' : 'error'
    );
  } catch (err) {
    showAlert(alertEl, err?.message || 'Verification failed.', 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

async function init() {
  const user = await initStudioShell({
    activeNav: 'dashboard',
    pageTitle: 'Dashboard'
  });
  if (!user) return;

  await loadDashboard();
  qs('#run-rls-test-btn').addEventListener('click', runRlsVerification);
}

document.addEventListener('DOMContentLoaded', init);
