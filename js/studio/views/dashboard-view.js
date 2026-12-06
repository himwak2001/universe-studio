import { getDashboardData } from '../../services/dashboard.js';
import { invalidateCache } from '../../services/studio-cache.js';
import { escapeHtml, qs, setButtonLoading, showAlert } from '../../utils/dom.js';
import { formatRelativeTime, formatStatusLabel, statusBadgeClass } from '../../utils/format.js';
import { setTopbar } from '../../utils/studio-shell.js';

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
      hash: `#/editor?id=${encodeURIComponent(ep.id)}`
    })),
    ...recent.stories.map((story) => ({
      kind: 'Story',
      title: story.title,
      subtitle: story.universes?.title || 'Universe',
      status: story.status,
      updated_at: story.updated_at,
      hash: `#/stories?story=${encodeURIComponent(story.id)}`
    })),
    ...recent.universes.map((u) => ({
      kind: 'Universe',
      title: u.title,
      subtitle: 'Universe',
      status: u.status,
      updated_at: u.updated_at,
      hash: `#/universes?id=${encodeURIComponent(u.id)}`
    }))
  ]
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
    .slice(0, 6);

  if (combined.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No content yet</div>
        <div class="empty-state__desc">Create your first universe, then add stories, seasons, and episodes.</div>
        <a class="btn btn--primary btn--sm" href="#/universes?action=new">Create First Universe</a>
      </div>
    `;
    return;
  }

  container.innerHTML = combined
    .map((item) => `
      <a class="item-row" href="${item.hash}">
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

export async function mountDashboardView(root) {
  setTopbar({
    title: 'Dashboard',
    actionsHtml: `
      <button type="button" id="dash-refresh-btn" class="btn btn--secondary btn--sm">Refresh</button>
      <a class="btn btn--secondary btn--sm" href="#/universes?action=new">+ Universe</a>
      <a class="btn btn--primary btn--sm" href="#/stories?action=new">+ Story</a>
    `
  });

  root.innerHTML = `
    <div id="dashboard-alert" class="alert" role="alert" hidden></div>

    <section aria-label="Workspace metrics">
      <div class="stats-grid">
        <article class="stat-card">
          <div class="stat-card__label">Universes</div>
          <div id="stat-universes" class="stat-card__value">-</div>
          <div class="stat-card__hint">Creative worlds</div>
        </article>
        <article class="stat-card">
          <div class="stat-card__label">Stories</div>
          <div id="stat-stories" class="stat-card__value">-</div>
          <div class="stat-card__hint">Across universes</div>
        </article>
        <article class="stat-card">
          <div class="stat-card__label">Seasons</div>
          <div id="stat-seasons" class="stat-card__value">-</div>
          <div class="stat-card__hint">Structured arcs</div>
        </article>
        <article class="stat-card">
          <div class="stat-card__label">Episodes</div>
          <div id="stat-episodes" class="stat-card__value">-</div>
          <div class="stat-card__hint">All statuses</div>
        </article>
        <article class="stat-card">
          <div class="stat-card__label">Drafts</div>
          <div id="stat-drafts" class="stat-card__value">-</div>
          <div class="stat-card__hint">Work in progress</div>
        </article>
        <article class="stat-card">
          <div class="stat-card__label">Published</div>
          <div id="stat-published" class="stat-card__value">-</div>
          <div class="stat-card__hint">Live publicly</div>
        </article>
      </div>
    </section>

    <section class="grid-2">
      <article class="card">
        <div class="card__eyebrow">Quick Actions</div>
        <h2 class="card__title">Workspace Shortcuts</h2>
        <div class="item-list">
          <a class="item-row" href="#/universes?action=new">
            <div class="item-row__main">
              <div class="item-row__title">Create a Universe</div>
              <div class="item-row__meta">World rules, public overview, and private notes</div>
            </div>
            <span class="badge badge--accent">Open</span>
          </a>
          <a class="item-row" href="#/episodes">
            <div class="item-row__main">
              <div class="item-row__title">Manage Episodes</div>
              <div class="item-row__meta">Create, reorder, and open episodes in the editor</div>
            </div>
            <span class="badge badge--info">Episodes</span>
          </a>
          <a class="item-row" href="#/clues">
            <div class="item-row__main">
              <div class="item-row__title">Mystery &amp; Clue Registry</div>
              <div class="item-row__meta">Track clues, hidden meanings, and reveals</div>
            </div>
            <span class="badge badge--info">Registry</span>
          </a>
        </div>
      </article>

      <article class="card">
        <div class="card__eyebrow">Recently Updated</div>
        <h2 class="card__title">Latest Edits</h2>
        <div id="recent-activity-list" class="item-list">
          <div class="muted">Loading recent edits...</div>
        </div>
      </article>
    </section>
  `;

  async function load(force = false) {
    try {
      const data = await getDashboardData({ force });
      if (!qs('#stat-universes')) return;
      qs('#stat-universes').textContent = String(data.counts.universes);
      qs('#stat-stories').textContent = String(data.counts.stories);
      qs('#stat-seasons').textContent = String(data.counts.seasons);
      qs('#stat-episodes').textContent = String(data.counts.episodes);
      qs('#stat-drafts').textContent = String(data.counts.draftEpisodes);
      qs('#stat-published').textContent = String(data.counts.publishedEpisodes);
      renderRecentActivity(data.recent);
    } catch (err) {
      showAlert(qs('#dashboard-alert'), err?.message || 'Could not load dashboard metrics.', 'error');
    }
  }

  qs('#dash-refresh-btn').addEventListener('click', async () => {
    const btn = qs('#dash-refresh-btn');
    setButtonLoading(btn, true, 'Refreshing...');
    invalidateCache('universes', 'stories', 'episodes_all', 'seasons_count');
    await load(true);
    setButtonLoading(btn, false);
  });

  await load(false);
}
