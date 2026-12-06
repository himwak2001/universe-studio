import {
  createEpisode,
  deleteEpisode,
  listEpisodes,
  swapEpisodeOrder,
  updateEpisodeMetadata
} from '../../services/episodes.js';
import { listSeasons } from '../../services/seasons.js';
import { listStories } from '../../services/stories.js';
import { getCached, invalidateCache } from '../../services/studio-cache.js';
import { listUniverses } from '../../services/universes.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../../utils/dom.js';
import { formatStatusLabel, isValidSlug, slugify, statusBadgeClass } from '../../utils/format.js';
import { confirmAction, showToast } from '../../utils/modals.js';
import { setTopbar } from '../../utils/studio-shell.js';

export async function mountEpisodesView(root, params) {
  setTopbar({
    title: 'Episodes',
    actionsHtml: `<button type="button" id="new-episode-btn" class="btn btn--primary btn--sm">+ New Episode</button>`
  });

  root.innerHTML = `
    <div id="episodes-alert" class="alert" role="alert" hidden></div>

    <div class="command-bar">
      <div class="toolbar">
        <select id="ep-filter-universe" class="form-select" style="width: auto;" aria-label="Filter by universe">
          <option value="">All Universes</option>
        </select>
        <select id="ep-filter-story" class="form-select" style="width: auto;" aria-label="Filter by story"></select>
      </div>
      <a id="ep-manage-story-link" class="btn btn--secondary btn--sm" href="#/stories">Manage Story &amp; Seasons</a>
    </div>

    <div class="workspace-split">
      <!-- Episode Metadata Form -->
      <section class="card">
        <div class="section-header">
          <div>
            <div class="card__eyebrow" id="ep-form-eyebrow">New Episode</div>
            <h2 class="card__title" id="ep-form-title" style="margin: 0;">Create Episode</h2>
          </div>
          <span id="ep-form-status-badge" class="badge badge--warning">DRAFT</span>
        </div>

        <form id="episode-meta-form" class="form-stack" novalidate>
          <div class="form-field">
            <label class="form-label" for="ep-story-select">Story</label>
            <select id="ep-story-select" class="form-select" required></select>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="ep-number">Episode #</label>
              <input id="ep-number" class="form-input" type="number" min="1" value="1" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="ep-season">Season (Optional)</label>
              <select id="ep-season" class="form-select">
                <option value="">Standalone</option>
              </select>
            </div>
          </div>

          <div class="form-field">
            <label class="form-label" for="ep-title">Episode Title</label>
            <input id="ep-title" class="form-input" type="text" placeholder="e.g. Fracture at Sector 9" required>
          </div>

          <div class="form-field">
            <label class="form-label" for="ep-slug">URL Slug</label>
            <input id="ep-slug" class="form-input" type="text" placeholder="e.g. fracture-at-sector-9" required>
          </div>

          <div class="form-field">
            <label class="form-label" for="ep-summary">Summary</label>
            <textarea id="ep-summary" class="form-textarea" placeholder="Brief episode teaser..." style="min-height: 4.5rem;"></textarea>
          </div>

          <div class="toolbar" style="justify-content: space-between;">
            <button type="submit" id="ep-save-btn" class="btn btn--primary">Save Episode</button>
            <button type="button" id="ep-cancel-btn" class="btn btn--ghost" hidden>Cancel Edit</button>
          </div>
        </form>
      </section>

      <!-- Episodes List for Selected Story -->
      <section class="card">
        <div class="section-header">
          <div>
            <div class="card__eyebrow">Episode Order</div>
            <h2 id="episodes-list-heading" class="card__title" style="margin: 0;">Episodes</h2>
          </div>
        </div>
        <div id="episodes-list" class="item-list">
          <div class="muted">Loading episodes...</div>
        </div>
      </section>
    </div>
  `;

  const state = {
    universes: [],
    stories: [],
    seasons: [],
    episodes: [],
    selectedStoryId: '',
    editingEpisodeId: null,
    slugTouched: false
  };

  function populateStoryFilter(universeId = '', preferredStoryId = '') {
    const filteredStories = universeId
      ? state.stories.filter((s) => s.universe_id === universeId)
      : state.stories;

    const filterSelect = qs('#ep-filter-story');
    const formSelect = qs('#ep-story-select');

    if (filteredStories.length === 0) {
      filterSelect.innerHTML = '<option value="">No stories available</option>';
      formSelect.innerHTML = '<option value="">Create a story first</option>';
      state.selectedStoryId = '';
      return;
    }

    const opts = filteredStories.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.title)}</option>`).join('');
    filterSelect.innerHTML = opts;
    formSelect.innerHTML = opts;

    const chosen = filteredStories.some((s) => s.id === preferredStoryId)
      ? preferredStoryId
      : filteredStories[0].id;

    filterSelect.value = chosen;
    formSelect.value = chosen;
    state.selectedStoryId = chosen;
  }

  function populateSeasonSelect(selectedSeasonId = '') {
    const select = qs('#ep-season');
    select.innerHTML = '<option value="">Standalone / No Season</option>' +
      state.seasons
        .map((sn) => `<option value="${escapeHtml(sn.id)}">S${sn.season_number}: ${escapeHtml(sn.title)}</option>`)
        .join('');
    select.value = state.seasons.some((s) => s.id === selectedSeasonId) ? selectedSeasonId : '';
  }

  function renderEpisodesList() {
    const container = qs('#episodes-list');
    const story = state.stories.find((s) => s.id === state.selectedStoryId);
    qs('#episodes-list-heading').textContent = story ? `${story.title} — Episodes` : 'Episodes';
    if (story) {
      qs('#ep-manage-story-link').href = `#/stories?story=${encodeURIComponent(story.id)}`;
    }

    if (!state.selectedStoryId) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__title">Create a story first</div>
          <div class="empty-state__desc">Episodes belong to a story.</div>
          <a class="btn btn--primary btn--sm" href="#/stories?action=new">Go to Stories</a>
        </div>
      `;
      return;
    }

    if (state.episodes.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__title">No episodes in this story</div>
          <div class="empty-state__desc">Create your first episode on the left, then click Write to launch the Markdown Editor.</div>
        </div>
      `;
      return;
    }

    container.innerHTML = state.episodes
      .map((ep, idx) => `
        <div class="item-row${ep.id === state.editingEpisodeId ? ' item-row--selected' : ''}">
          <div class="item-row__main">
            <div class="item-row__title">Ep ${ep.episode_number}: ${escapeHtml(ep.title)}</div>
            <div class="item-row__meta">
              <span>${ep.seasons ? `Season ${ep.seasons.season_number}` : 'Standalone'}</span>
              <span>&middot;</span>
              <span>${ep.word_count} words</span>
              <span>&middot;</span>
              <span class="badge ${statusBadgeClass(ep.status)}">${escapeHtml(formatStatusLabel(ep.status))}</span>
            </div>
          </div>
          <div class="item-row__actions">
            <button type="button" class="btn btn--ghost btn--sm btn--icon" data-move="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Move up">&uarr;</button>
            <button type="button" class="btn btn--ghost btn--sm btn--icon" data-move="${idx}" data-dir="1" ${idx === state.episodes.length - 1 ? 'disabled' : ''} title="Move down">&darr;</button>
            <button type="button" class="btn btn--secondary btn--sm" data-edit-ep="${escapeHtml(ep.id)}">Details</button>
            <a class="btn btn--primary btn--sm" href="#/editor?id=${encodeURIComponent(ep.id)}">Write</a>
            <button type="button" class="btn btn--danger btn--sm" data-delete-ep="${escapeHtml(ep.id)}">Delete</button>
          </div>
        </div>
      `)
      .join('');

    container.querySelectorAll('[data-move]').forEach((btn) => {
      btn.addEventListener('click', () => handleMove(Number(btn.dataset.move), Number(btn.dataset.dir)));
    });
    container.querySelectorAll('[data-edit-ep]').forEach((btn) => {
      btn.addEventListener('click', () => resetForm(state.episodes.find((e) => e.id === btn.dataset.editEp) || null));
    });
    container.querySelectorAll('[data-delete-ep]').forEach((btn) => {
      btn.addEventListener('click', () => handleDelete(btn.dataset.deleteEp));
    });
  }

  function resetForm(episode = null) {
    clearAlert(qs('#episodes-alert'));
    if (!episode) {
      state.editingEpisodeId = null;
      state.slugTouched = false;
      qs('#ep-form-eyebrow').textContent = 'New Episode';
      qs('#ep-form-title').textContent = 'Create Episode';
      qs('#ep-form-status-badge').textContent = 'DRAFT';
      qs('#ep-form-status-badge').className = 'badge badge--warning';
      qs('#ep-cancel-btn').hidden = true;
      qs('#ep-story-select').disabled = false;
      qs('#ep-story-select').value = state.selectedStoryId;
      const nextNum = state.episodes.length ? Math.max(...state.episodes.map((e) => e.episode_number)) + 1 : 1;
      qs('#ep-number').value = String(nextNum);
      qs('#ep-title').value = '';
      qs('#ep-slug').value = '';
      qs('#ep-summary').value = '';
      populateSeasonSelect('');
      renderEpisodesList();
      return;
    }

    state.editingEpisodeId = episode.id;
    state.slugTouched = true;
    qs('#ep-form-eyebrow').textContent = `Episode ${episode.episode_number}`;
    qs('#ep-form-title').textContent = 'Edit Episode Details';
    qs('#ep-form-status-badge').textContent = formatStatusLabel(episode.status);
    qs('#ep-form-status-badge').className = `badge ${statusBadgeClass(episode.status)}`;
    qs('#ep-cancel-btn').hidden = false;
    qs('#ep-story-select').value = episode.story_id;
    qs('#ep-story-select').disabled = true;
    qs('#ep-number').value = String(episode.episode_number);
    qs('#ep-title').value = episode.title;
    qs('#ep-slug').value = episode.slug;
    qs('#ep-summary').value = episode.summary || '';
    populateSeasonSelect(episode.season_id || '');
    renderEpisodesList();
  }

  async function loadStoryData(storyId, force = false) {
    state.selectedStoryId = storyId;
    if (!storyId) {
      state.seasons = [];
      state.episodes = [];
      resetForm(null);
      return;
    }
    const [seasons, episodes] = await Promise.all([
      getCached(`seasons:${storyId}`, () => listSeasons(storyId), { force }),
      getCached(`episodes:${storyId}`, () => listEpisodes(storyId), { force })
    ]);
    state.seasons = seasons;
    state.episodes = episodes;
    resetForm(null);
  }

  async function handleMove(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= state.episodes.length) return;
    try {
      await swapEpisodeOrder(state.episodes[index], state.episodes[target]);
      invalidateCache(`episodes:${state.selectedStoryId}`, 'episodes_all');
      await loadStoryData(state.selectedStoryId, true);
    } catch (err) {
      showAlert(qs('#episodes-alert'), err?.message || 'Could not reorder episodes.', 'error');
    }
  }

  async function handleDelete(episodeId) {
    const ep = state.episodes.find((e) => e.id === episodeId);
    if (!ep) return;
    const ok = await confirmAction({
      title: `Delete "${ep.title}"?`,
      message: 'This permanently deletes the episode and all its revision snapshots.',
      confirmLabel: 'Delete Episode',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await deleteEpisode(episodeId);
      showToast('Episode deleted', 'info');
      invalidateCache(`episodes:${state.selectedStoryId}`, 'episodes_all');
      await loadStoryData(state.selectedStoryId, true);
    } catch (err) {
      showAlert(qs('#episodes-alert'), err?.message || 'Could not delete episode.', 'error');
    }
  }

  qs('#new-episode-btn').addEventListener('click', () => resetForm(null));
  qs('#ep-cancel-btn').addEventListener('click', () => resetForm(null));

  qs('#ep-filter-universe').addEventListener('change', async (e) => {
    populateStoryFilter(e.target.value);
    await loadStoryData(state.selectedStoryId);
  });

  qs('#ep-filter-story').addEventListener('change', async (e) => {
    await loadStoryData(e.target.value);
  });

  qs('#ep-story-select').addEventListener('change', async (e) => {
    qs('#ep-filter-story').value = e.target.value;
    await loadStoryData(e.target.value);
  });

  qs('#ep-title').addEventListener('input', (e) => {
    if (!state.editingEpisodeId && !state.slugTouched) qs('#ep-slug').value = slugify(e.target.value);
  });
  qs('#ep-slug').addEventListener('input', () => { state.slugTouched = true; });

  qs('#episode-meta-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const alertEl = qs('#episodes-alert');
    clearAlert(alertEl);

    const storyId = qs('#ep-story-select').value;
    const epNum = Number(qs('#ep-number').value);
    const title = qs('#ep-title').value.trim();
    const slug = qs('#ep-slug').value.trim().toLowerCase();

    if (!storyId) return showAlert(alertEl, 'Select a story first.', 'error');
    if (!epNum || epNum < 1 || !title) return showAlert(alertEl, 'Episode number and title are required.', 'error');
    if (!isValidSlug(slug)) return showAlert(alertEl, 'Slug must use lowercase letters, numbers, and hyphens.', 'error');

    const payload = {
      story_id: storyId,
      season_id: qs('#ep-season').value || null,
      episode_number: epNum,
      title,
      slug,
      summary: qs('#ep-summary').value.trim()
    };

    const btn = qs('#ep-save-btn');
    setButtonLoading(btn, true, 'Saving...');
    try {
      if (state.editingEpisodeId) {
        await updateEpisodeMetadata(state.editingEpisodeId, payload);
        showToast('Episode updated', 'success');
      } else {
        await createEpisode(payload);
        showToast('Draft episode created', 'success');
      }
      invalidateCache(`episodes:${storyId}`, 'episodes_all');
      await loadStoryData(storyId, true);
    } catch (err) {
      showAlert(alertEl, err?.message || 'Could not save episode.', 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  try {
    const [universes, stories] = await Promise.all([
      getCached('universes', listUniverses),
      getCached('stories', () => listStories())
    ]);
    state.universes = universes;
    state.stories = stories;

    qs('#ep-filter-universe').innerHTML = '<option value="">All Universes</option>' +
      universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');

    populateStoryFilter('', params.get('story') || '');
    await loadStoryData(state.selectedStoryId);
  } catch (err) {
    showAlert(qs('#episodes-alert'), err?.message || 'Failed to load episodes.', 'error');
  }
}
