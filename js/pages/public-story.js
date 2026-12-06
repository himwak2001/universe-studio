import { appUrl } from '../config.js';
import {
  getPublicStory,
  listPublicConnections,
  listPublicEpisodes,
  listPublicSeasons,
  listPublicUniverses
} from '../services/public.js';
import { escapeHtml, qs, showAlert } from '../utils/dom.js';
import { estimateReadingTime, formatConnectionType, formatDate } from '../utils/format.js';
import { initPublicShell } from '../utils/public-shell.js';

function renderEpisodeRow(ep) {
  return `
    <a class="item-row" href="${appUrl(`episode.html?id=${encodeURIComponent(ep.id)}`)}">
      <div class="item-row__main">
        <div class="item-row__title">Episode ${ep.episode_number}: ${escapeHtml(ep.title)}</div>
        ${ep.summary ? `<p class="muted" style="font-size: var(--text-sm); margin: var(--space-1) 0;">${escapeHtml(ep.summary)}</p>` : ''}
        <div class="item-row__meta">
          <span>${ep.word_count} words</span>
          <span>&middot;</span>
          <span>${escapeHtml(estimateReadingTime(ep.word_count))}</span>
          ${ep.published_at ? `<span>&middot;</span><span>${escapeHtml(formatDate(ep.published_at))}</span>` : ''}
        </div>
      </div>
      <span class="btn btn--primary btn--sm">Read &rarr;</span>
    </a>
  `;
}

function renderEpisodesGrouped(seasons, episodes) {
  const container = qs('#story-episodes-container');
  if (episodes.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No published episodes yet</div>
        <div class="empty-state__desc">Check back soon for new chapters in this story.</div>
      </div>
    `;
    return;
  }

  const parts = [];

  for (const season of seasons) {
    const seasonEps = episodes.filter((ep) => ep.season_id === season.id);
    if (seasonEps.length === 0) continue;
    parts.push(`
      <article class="card">
        <div class="card__eyebrow">Season ${season.season_number}</div>
        <h3 class="card__title">${escapeHtml(season.title)}</h3>
        ${season.description ? `<p class="muted">${escapeHtml(season.description)}</p>` : ''}
        <div class="item-list">
          ${seasonEps.map(renderEpisodeRow).join('')}
        </div>
      </article>
    `);
  }

  const ungrouped = episodes.filter((ep) => !ep.season_id || !seasons.some((sn) => sn.id === ep.season_id));
  if (ungrouped.length > 0) {
    parts.push(`
      <article class="card">
        ${seasons.length > 0 ? '<h3 class="card__title">Additional Episodes</h3>' : ''}
        <div class="item-list">
          ${ungrouped.map(renderEpisodeRow).join('')}
        </div>
      </article>
    `);
  }

  container.innerHTML = parts.join('');
}

function renderStoryUnavailable() {
  qs('#story-loading').hidden = true;
  qs('#story-content').hidden = true;
  showAlert(
    qs('#story-alert'),
    'This story does not exist or has not been published yet.',
    'warning'
  );
}

async function init() {
  await initPublicShell('stories');

  const storyId = new URLSearchParams(window.location.search).get('id');
  if (!storyId) {
    renderStoryUnavailable();
    return;
  }

  try {
    const story = await getPublicStory(storyId);
    if (!story) {
      renderStoryUnavailable();
      return;
    }

    const [universes, seasons, episodes, connections] = await Promise.all([
      listPublicUniverses(),
      listPublicSeasons(story.id),
      listPublicEpisodes(story.id),
      listPublicConnections(story.universe_id)
    ]);

    const universe = universes.find((u) => u.id === story.universe_id);
    document.title = `${story.title} — Universe Studio`;

    qs('#story-universe-name').textContent = universe?.title || 'Universe';
    qs('#story-title').textContent = story.title;
    qs('#story-synopsis').textContent = story.synopsis || 'No synopsis provided.';

    if (story.genre) {
      const genreBadge = qs('#story-genre-badge');
      genreBadge.textContent = story.genre;
      genreBadge.hidden = false;
    }
    if (story.published_at) {
      qs('#story-published-date').textContent = `Published ${formatDate(story.published_at)}`;
    }

    renderEpisodesGrouped(seasons, episodes);

    const storyConns = connections.filter(
      (c) => (c.source_type === 'STORY' && c.source_id === story.id) || (c.target_type === 'STORY' && c.target_id === story.id)
    );
    if (storyConns.length > 0) {
      qs('#story-connections-section').hidden = false;
      qs('#story-connections-list').innerHTML = storyConns
        .map((c) => `
          <div class="item-row">
            <div class="item-row__main">
              <div class="item-row__title">${escapeHtml(c.title)}</div>
              <div class="item-row__meta">
                <span>${escapeHtml(c.source_label)} &rarr; ${escapeHtml(c.target_label)}</span>
              </div>
              ${c.description ? `<p class="muted" style="font-size: var(--text-sm); margin: var(--space-2) 0 0;">${escapeHtml(c.description)}</p>` : ''}
            </div>
            <span class="badge badge--accent">${escapeHtml(formatConnectionType(c.connection_type))}</span>
          </div>
        `)
        .join('');
    }

    qs('#story-loading').hidden = true;
    qs('#story-content').hidden = false;
  } catch (err) {
    qs('#story-loading').hidden = true;
    showAlert(qs('#story-alert'), err?.message || 'Unable to load story.', 'error');
  }
}

document.addEventListener('DOMContentLoaded', init);
