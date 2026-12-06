import { appUrl } from '../config.js';
import { listPublicStories, listPublicUniverses } from '../services/public.js';
import { escapeHtml, qs, showAlert } from '../utils/dom.js';
import { formatDate } from '../utils/format.js';
import { initPublicShell } from '../utils/public-shell.js';

const state = {
  universes: [],
  stories: [],
  universeMap: new Map()
};

function renderUniverses() {
  const section = qs('#universes-section');
  const grid = qs('#public-universes-grid');
  if (state.universes.length === 0) {
    section.hidden = true;
    return;
  }

  // Personalize the hero when a single published universe is featured
  if (state.universes.length === 1) {
    const primary = state.universes[0];
    qs('#hero-title').textContent = primary.title;
    if (primary.tagline || primary.description) {
      qs('#hero-subtitle').textContent = primary.tagline || primary.description;
    }
  }

  section.hidden = false;
  grid.innerHTML = state.universes
    .map((u) => `
      <article class="card card--interactive">
        <div class="card__eyebrow">Published Universe</div>
        <h3 class="card__title">${escapeHtml(u.title)}</h3>
        ${u.tagline ? `<p style="color: var(--color-cyan); font-size: var(--text-sm); margin-bottom: var(--space-2);">${escapeHtml(u.tagline)}</p>` : ''}
        <p class="muted" style="margin-bottom: var(--space-4);">
          ${escapeHtml(u.description || 'Explore stories, characters, and lore from this universe.')}
        </p>
        <a class="btn btn--secondary btn--sm" href="${appUrl(`lore.html?universe=${encodeURIComponent(u.id)}`)}">
          Explore World Rules &amp; Lore
        </a>
      </article>
    `)
    .join('');
}

function populateUniverseFilter() {
  const select = qs('#public-universe-filter');
  select.innerHTML = '<option value="">All Universes</option>' +
    state.universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');
}

function renderStories() {
  const grid = qs('#public-stories-grid');
  const universeFilter = qs('#public-universe-filter').value;
  const search = qs('#public-story-search').value.trim().toLowerCase();

  const filtered = state.stories.filter((s) => {
    if (universeFilter && s.universe_id !== universeFilter) return false;
    if (search) {
      const hay = `${s.title} ${s.synopsis} ${s.genre}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <div class="empty-state__title">No published stories yet</div>
        <div class="empty-state__desc">
          Stories appear here once both the universe and story are published and marked publicly visible in the Studio.
        </div>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered
    .map((story) => {
      const universe = state.universeMap.get(story.universe_id);
      return `
        <article class="card card--interactive story-card">
          <div>
            <div class="toolbar" style="justify-content: space-between; margin-bottom: var(--space-3);">
              <span class="badge badge--accent">${escapeHtml(universe?.title || 'Universe')}</span>
              ${story.genre ? `<span class="badge badge--info">${escapeHtml(story.genre)}</span>` : ''}
            </div>
            <h3 class="card__title">${escapeHtml(story.title)}</h3>
            <p class="muted" style="margin-bottom: 0;">
              ${escapeHtml(story.synopsis || 'Begin reading this story.')}
            </p>
          </div>
          <div class="story-card__footer">
            <span class="form-hint">
              ${story.published_at ? `Published ${escapeHtml(formatDate(story.published_at))}` : 'Published'}
            </span>
            <a class="btn btn--primary btn--sm" href="${appUrl(`story.html?id=${encodeURIComponent(story.id)}`)}">
              Read Story &rarr;
            </a>
          </div>
        </article>
      `;
    })
    .join('');
}

async function init() {
  await initPublicShell('stories');

  try {
    const [universes, stories] = await Promise.all([
      listPublicUniverses(),
      listPublicStories()
    ]);
    state.universes = universes;
    state.stories = stories;
    state.universeMap = new Map(universes.map((u) => [u.id, u]));

    renderUniverses();
    populateUniverseFilter();
    renderStories();
  } catch (err) {
    showAlert(qs('#home-alert'), err?.message || 'Unable to load published content.', 'error');
    qs('#public-stories-grid').innerHTML = '';
  }

  qs('#public-universe-filter').addEventListener('change', renderStories);
  qs('#public-story-search').addEventListener('input', renderStories);
}

document.addEventListener('DOMContentLoaded', init);
